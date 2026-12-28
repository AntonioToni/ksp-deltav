// Released 0.8.0 or 0.9.0 core, synthetic service only. No Unity or game assemblies.
using System.Diagnostics;
using System.Net;
using System.Text.Json;
using KRPC;
using KRPC.Server;
using KRPC.Server.TCP;
using KRPC.Service;
using KRPC.Service.Attributes;
using Vector = System.Tuple<double, double, double>;

var size = Array.IndexOf(args, "--vessels");
var count = size < 0 ? 200 : int.Parse(args[size + 1]);
if (count is < 1 or > 1001) throw new ArgumentOutOfRangeException(nameof(count));
string Option(string key, string fallback) {
    var i = Array.IndexOf(args, key);
    return i < 0 ? fallback : args[i + 1];
}
var profile = Option("--profile", "stock");
Clock.Configure(int.Parse(Option("--warp", "0")), args);
SpaceCenter.Populate(count, profile, Option("--fault", ""), Option("--region", "legacy"));
// Independent synthetic full-vector controls. This path never opens a listener.
if (args.Contains("--vectors")) {
    foreach (var time in new[] { -.25, 0, 1650000, 12345678, 987654321 }) {
        Clock.SetFrozen(time);
        var frame = SpaceCenter.Bodies["Sun"].NonRotatingReferenceFrame;
        Console.WriteLine(JsonSerializer.Serialize(new {
            time, rows = SpaceCenter.Bodies.Values.Select(b => new { b.Name, p = b.Position(frame), v = b.Velocity(frame) })
        }));
    }
    return;
}
#if PROTOCOL3
Configuration.RegisterProtocol(new KRPC.Server.WebSockets.Protocol());
using var core = new Core(new KRPC.Settings.SettingsStore(new Configuration()));
var settings = core.Configuration;
const string version = "0.9.0";
#else
var core = Core.Instance;
var settings = Configuration.Instance;
const string version = "0.8.0";
#endif
settings.AutoAcceptConnections = false;
settings.AutoStartServers = false;
core.Version = args.Contains("--wrong-version") ? "0.7.0" : version;
CallContext.GameScene = GameScene.Flight;
CallContext.IsPaused = () => Clock.Paused;
var origin = args.Contains("--https") ? "https://127.0.0.1:4180" : "http://127.0.0.1:4179";
#if PROTOCOL3
var config = new Configuration.Server(new KRPC.Server.WebSockets.Protocol());
config.Settings["ws_address"] = "127.0.0.1";
config.Settings["ws_port"] = "50011";
config.Settings["ws_allowed_origins"] = origin;
var server = config.Create();
#else
var transport = new KRPC.Server.WebSockets.Server(new TCPServer(IPAddress.Loopback, 50011), new AllowedOrigins(origin));
var server = new Server(Guid.NewGuid(), Protocol.ProtocolBuffersOverWebsockets, "Synthetic", transport);
#endif
core.Add(server);
core.OnClientRequestingConnection += (_, e) => {
    Console.WriteLine("Approval requested");
    if (args.Contains("--deny") || (args.Contains("--manual") && Console.ReadLine() != "allow")) e.Request.Deny();
    else e.Request.Allow();
};

core.OnClientDisconnected += (_, _) => Console.WriteLine("Disconnected");
core.StartAll();
if (!server.Running) throw new InvalidOperationException("Synthetic listener unavailable");
Console.WriteLine($"Synthetic {SpaceCenter.Bodies.Count} bodies / {count} vessels, {origin}, kRPC {version}");
var delay = args.Contains("--fast") ? 1 : 16;
var trace = args.Contains("--trace");
ulong lastCount = 0;
while (server.Running) {
    Clock.Advance();
    core.Update();
    if (trace && lastCount != core.RPCsExecuted) {
        lastCount = core.RPCsExecuted;
        Console.WriteLine($"Counts {lastCount} {SpaceCenter.MotionCalls}");
    }
    Thread.Sleep(delay);
}

// The moving fixture steps every 20 ms of wall time. Every response inside
// one core update sees the same game time, including body and vessel vectors.
static class Clock {
    static readonly Stopwatch Watch = Stopwatch.StartNew();
    static int warp, reads;
    static long tick, centiseconds = -25;
    static bool skew, uncertain, stall, reverse, recover;
    public static bool Moving => warp != 0;
    public static bool Paused => !Moving && !skew;
    // Accumulate whole ticks, with one conversion at read time. Otherwise
    // repeated floating additions can move a bracket across a boundary.
    public static double Time => centiseconds / 100.0;
    public static void Configure(int factor, string[] flags) {
        if (factor is not (0 or 1 or 5 or 100)) throw new ArgumentOutOfRangeException(nameof(factor));
        warp = factor;
        skew = flags.Contains("--skew");
        uncertain = flags.Contains("--uncertain");
        stall = flags.Contains("--stall");
        recover = flags.Contains("--recover");
        reverse = flags.Contains("--reverse");
    }
    internal static void SetFrozen(double ut) {
        if (Moving) throw new InvalidOperationException();
        centiseconds = (long)(ut * 100);
    }
    public static void Advance() {
        if (uncertain) return;
        var next = Watch.ElapsedMilliseconds / 20;
        centiseconds += (next - tick) * 2 * warp;
        tick = next;
    }
    public static double Read() {
        ++reads;
        if (skew) return -.25 + 4 * (reads - 1);
        // A 12-tick step at closing UT. Exercise the independent 50 km
        // spatial cap with a valid frame and less than one second of UT.
        if (uncertain && reads % 2 == 0) centiseconds += 24;
        if (stall && reads == 4) {
            Thread.Sleep(60);
            Advance();
            if (recover) warp = 1;
        }
        if (reverse && reads == 4) centiseconds -= 1000000;
        return Time;
    }
}

public record Vec(double x, double y, double z) {
    public static Vec operator +(Vec a, Vec b) => new(a.x+b.x,a.y+b.y,a.z+b.z);
    public Vector Relative(Vec b) => new(x-b.x,z-b.z,y-b.y);
}

[KRPCService]
public static class SpaceCenter {
#if BAD_SIGNATURE
    [KRPCProperty] public static float UT => (float)Clock.Read();
#else
    [KRPCProperty] public static double UT => Clock.Read();
#endif
    [KRPCProperty] public static IDictionary<string, CelestialBody> Bodies { get; } = new Dictionary<string, CelestialBody>();
    static readonly List<Vessel> inventory = new();
    [KRPCProperty] public static IList<Vessel> Vessels {
        get { Console.WriteLine("Inventory requested"); return inventory; }
    }
    internal static string Fault { get; private set; }
    internal static int MotionCalls;
    internal static string Region { get; private set; }
    internal static void Populate(int count, string profile, string fault, string region) {
        Region = region;
        Fault = fault;
        var rows = JsonDocument.Parse(File.ReadAllText("stock.json")).RootElement.GetProperty(profile);
        foreach (var row in rows.EnumerateArray()) {
            var body = new CelestialBody(row);
            if (fault == "partial" && body.Name == "WH3141B") continue;
            Bodies.Add(body.Name, body);
        }
        foreach (var i in Enumerable.Range(1, count)) inventory.Add(new Vessel(i));
    }
}

[KRPCClass(Service = "SpaceCenter")]
public class ReferenceFrame(CelestialBody origin) {
    public CelestialBody Origin => origin;
}

[KRPCClass(Service = "SpaceCenter")]
public class CelestialBody(JsonElement row) {
    [KRPCProperty] public string Name => row.GetProperty("name").GetString() switch {
        "Noi" when SpaceCenter.Fault == "alias" => "<unknown private device>",
        var other => other
    };
    [KRPCProperty] public double RotationalPeriod => Name == "Kerbin" ? 21549.425183090 : throw new InvalidOperationException();
    [KRPCProperty] public double EquatorialRadius => row.GetProperty("radius").GetDouble();
    [KRPCProperty] public double GravitationalParameter => row.GetProperty("mu").GetDouble();
    [KRPCProperty(Nullable = true)] public Orbit Orbit { get; } =
        row.TryGetProperty("parent", out var parent) ? new Orbit(parent.GetString(), row.GetProperty("orbit"), row.GetProperty("name").GetString()) : null;
    [KRPCProperty] public ReferenceFrame NonRotatingReferenceFrame => frame ??= new(this);
    ReferenceFrame frame;
    double last = double.NaN;
    Vec position = new(0,0,0), velocity = new(0,0,0);
    void Update() {
        if (Orbit == null || last == Clock.Time) return;
        var (p, v) = Orbit.State(Clock.Time);
        position = Orbit.Body.P + p;
        velocity = Orbit.Body.V + v;
        last = Clock.Time;
    }
    public Vec P { get { Update(); return position; } }
    public Vec V { get { Update(); return velocity; } }
    [KRPCMethod] public Vector Position(ReferenceFrame frame) {
        SpaceCenter.MotionCalls++;
        var p = P;
        if (SpaceCenter.Fault == "mirror" && Name == "Duna") p = p with { x = -p.x };
        return p.Relative(frame.Origin.P);
    }
    [KRPCMethod] public Vector Velocity(ReferenceFrame frame) {
        SpaceCenter.MotionCalls++;
        return V.Relative(frame.Origin.V);
    }
}

[KRPCClass(Service = "SpaceCenter")]
public class Orbit(string parent, JsonElement values, string name = "") {
    [KRPCMethod] public static Vector ReferencePlaneDirection(ReferenceFrame frame) => new(1,0,0);
    [KRPCMethod] public static Vector ReferencePlaneNormal(ReferenceFrame frame) => new(0,1,0);
    [KRPCProperty] public CelestialBody Body => SpaceCenter.Bodies[parent];
    [KRPCProperty] public double SemiMajorAxis => values.GetProperty("semiMajorAxisM").GetDouble()
        * (name == "Kcalbeloh" && SpaceCenter.Fault == "distance" ? 10 : 1);
    [KRPCProperty] public double Period => values.GetProperty("periodS").GetDouble();
    [KRPCProperty] public double Eccentricity => values.GetProperty("eccentricity").GetDouble();
    [KRPCProperty] public double Inclination => Rad("inclinationDeg");
    [KRPCProperty] public double LongitudeOfAscendingNode => Rad("longitudeAscendingNodeDeg");
    [KRPCProperty] public double ArgumentOfPeriapsis => Rad("argumentOfPeriapsisDeg");
    [KRPCProperty] public double MeanAnomalyAtEpoch => values.GetProperty("meanAnomalyAtEpochRad").GetDouble();
    [KRPCProperty] public double Epoch => name == "Kcalbeloh" && SpaceCenter.Fault == "epoch" ? 180 : values.GetProperty("epochS").GetDouble();
    // Separate implementation from the JS verifier. Bisect Kepler's equation
    // and use the radial/transverse velocity at the resulting true anomaly.
    public (Vec, Vec) State(double time) {
        double n = Math.Tau / Period, e = Eccentricity, a = SemiMajorAxis;
        var mean = Math.IEEERemainder(MeanAnomalyAtEpoch + n * (time - Epoch), Math.Tau);
        double lo = -Math.PI, hi = Math.PI;
        for (int i = 0; i < 60; ++i) {
            double mid = (lo + hi) / 2;
            if (mid - e * Math.Sin(mid) < mean) lo = mid;
            else hi = mid;
        }
        double E = (lo + hi) / 2, b = Math.Sqrt(1 - e*e);
        double f = Math.Atan2(b * Math.Sin(E), Math.Cos(E) - e);
        double r = a * (1 - e * Math.Cos(E)), u = f + ArgumentOfPeriapsis;
        var (sl, cl) = Math.SinCos(LongitudeOfAscendingNode);
        var (si, ci) = Math.SinCos(Inclination);
        var (su, cu) = Math.SinCos(u);
        Vec Plane(double x, double y) => new(x*cl - y*sl*ci, x*sl + y*cl*ci, y*si);
        double vr = n*a/b * e*Math.Sin(f), vt = n*a/b * (1 + e*Math.Cos(f));
        return (Plane(r*cu, r*su), Plane(vr*cu-vt*su, vr*su+vt*cu));
    }
    double Rad(string key) => values.GetProperty(key).GetDouble() * Math.PI / 180;
}

[KRPCEnum(Service = "SpaceCenter")]
public enum VesselSituation { PreLaunch, Orbiting, SubOrbital, Escaping, Flying, Landed, Splashed, Docked }

[KRPCClass(Service = "SpaceCenter")]
public class Vessel(int index) {
    [KRPCProperty] public string Name => index == 1 && SpaceCenter.Fault == "label"
        ? "<b>private-label</b>" : index <= 3 ? "Twin" : index == 4 ? "" : $"Test {index}";
    [KRPCProperty] public bool Loaded => index == 1;
    [KRPCProperty] public bool Packed => !Loaded;
    [KRPCProperty] public VesselSituation Situation => VesselSituation.Orbiting;
    [KRPCProperty] public Orbit Orbit { get; } = new(SpaceCenter.Region switch {
        "duna" => "Duna", "moon" => "Mun", "outer" => "Efil", "fast" => "Onrefni",
        "cross" => index % 2 == 0 ? "Efil" : "Duna",
        "legacy" => index switch {
            1 when Clock.Moving && SpaceCenter.Bodies.ContainsKey("Efil") => "Efil",
            2 => "Kerbin", 3 => "Minmus", _ => "Mun"
        },
        _ => throw new ArgumentOutOfRangeException()
    }, default);
    Vec Offset => index switch {
        1 => new(300000, 0, 0), 2 => new(700000, 0, 0), 3 => new(100000, 0, 0),
        _ => new(250000, index*1000, 0)
    };
    Vec Speed => index switch {
        1 => new(0, 465.970, 0), 2 => new(0, 2246.139, 0),
        3 => new(0, 132.883 * Math.Sqrt(3) / 2, 132.883 / 2), _ => new(0, 510, 0)
    };
    // Keep the frozen workload fixed for the before/after comparison.
    // In advancing tests a craft follows a local circular orbit. Return the
    // local answer directly, without subtracting two interstellar positions.
    Vector Read(ReferenceFrame frame, bool velocity) {
        var parent = Orbit.Body;
        if (!Clock.Moving && SpaceCenter.Region == "legacy") return velocity ? (parent.V + Speed).Relative(frame.Origin.V)
            : (parent.P + Offset).Relative(frame.Origin.P);
        var start = Offset;
        bool outer = parent.Name == "Efil";
        // Efil has a 450 km radius and 72 km atmosphere in the release.
        double radius = SpaceCenter.Region != "legacy" ? parent.EquatorialRadius + 100000 + index * 1000 : outer ? 550000 : Math.Sqrt(start.x*start.x + start.y*start.y);
        double speed = Math.Sqrt(parent.GravitationalParameter / radius);
        double angle = Math.Atan2(start.y, start.x) + speed / radius * Clock.Time;
        var (s, c) = Math.SinCos(angle);
        var (si, ci) = Math.SinCos(outer || index == 3 ? Math.PI/6 : 0);
        var local = velocity ? new Vec(-speed*s, speed*c*ci, speed*c*si)
            : new Vec(radius*c, radius*s*ci, radius*s*si);
        if (parent == frame.Origin) return new(local.x, local.z, local.y);
        if (velocity && SpaceCenter.Fault == "reflect") local = local with { z = -local.z };
        return velocity ? (parent.V + local).Relative(frame.Origin.V)
            : (parent.P + local).Relative(frame.Origin.P);
    }
    [KRPCMethod] public Vector Position(ReferenceFrame frame) => Read(frame, false);
    [KRPCMethod] public Vector Velocity(ReferenceFrame frame) => Read(frame, true);
}
