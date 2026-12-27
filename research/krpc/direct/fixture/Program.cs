// Released 0.8.0 or 0.9.0 core, synthetic service only. No Unity or game assemblies.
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
SpaceCenter.Populate(count);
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
SpaceCenter.Skew = args.Contains("--skew");
CallContext.IsPaused = () => !SpaceCenter.Skew;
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
Console.WriteLine($"Synthetic {SpaceCenter.Bodies.Count} bodies / {SpaceCenter.Vessels.Count} vessels, {origin}, kRPC {version}");
while (server.Running) {
    core.Update();
    Thread.Sleep(16);
}

public record Vec(double x, double y, double z) {
    public static Vec operator +(Vec a, Vec b) => new(a.x+b.x,a.y+b.y,a.z+b.z);
    public Vector Relative(Vec b) => new(x-b.x,z-b.z,y-b.y);
}

[KRPCService]
public static class SpaceCenter {
    internal static bool Skew;
    static int clock;
    [KRPCProperty] public static double UT => -0.25 + (Skew ? 4 * clock++ : 0);
    [KRPCProperty] public static IDictionary<string, CelestialBody> Bodies { get; } =
        JsonDocument.Parse(File.ReadAllText("stock.json")).RootElement.EnumerateArray()
            .Select(row => new CelestialBody(row)).ToDictionary(b => b.Name);
    [KRPCProperty] public static IList<Vessel> Vessels { get; } = new List<Vessel>();
    internal static void Populate(int count) {
        foreach (var i in Enumerable.Range(1, count)) Vessels.Add(new Vessel(i));
    }
}

[KRPCClass(Service = "SpaceCenter")]
public class ReferenceFrame(CelestialBody origin) {
    public CelestialBody Origin => origin;
}

[KRPCClass(Service = "SpaceCenter")]
public class CelestialBody(JsonElement row) {
    [KRPCProperty] public string Name => row.GetProperty("name").GetString();
    [KRPCProperty] public double EquatorialRadius => row.GetProperty("radius").GetDouble();
    [KRPCProperty] public double GravitationalParameter => row.GetProperty("mu").GetDouble();
    [KRPCProperty(Nullable = true)] public Orbit Orbit { get; } =
        row.TryGetProperty("parent", out var parent) ? new Orbit(parent.GetString(), row.GetProperty("orbit")) : null;
    [KRPCProperty] public ReferenceFrame NonRotatingReferenceFrame => frame ??= new(this);
    ReferenceFrame frame;
    public Vec P => row.GetProperty("p").Deserialize<Vec>() + (Orbit?.Body.P ?? new Vec(0,0,0));
    public Vec V => row.GetProperty("v").Deserialize<Vec>() + (Orbit?.Body.V ?? new Vec(0,0,0));
    [KRPCMethod] public Vector Position(ReferenceFrame frame) => P.Relative(frame.Origin.P);
    [KRPCMethod] public Vector Velocity(ReferenceFrame frame) => V.Relative(frame.Origin.V);
}

[KRPCClass(Service = "SpaceCenter")]
public class Orbit(string parent, JsonElement values) {
    [KRPCMethod] public static Vector ReferencePlaneDirection(ReferenceFrame frame) => new(1,0,0);
    [KRPCMethod] public static Vector ReferencePlaneNormal(ReferenceFrame frame) => new(0,1,0);
    [KRPCProperty] public CelestialBody Body => SpaceCenter.Bodies[parent];
    [KRPCProperty] public double SemiMajorAxis => values.GetProperty("semiMajorAxisM").GetDouble();
    [KRPCProperty] public double Eccentricity => values.GetProperty("eccentricity").GetDouble();
    [KRPCProperty] public double Inclination => Rad("inclinationDeg");
    [KRPCProperty] public double LongitudeOfAscendingNode => Rad("longitudeAscendingNodeDeg");
    [KRPCProperty] public double ArgumentOfPeriapsis => Rad("argumentOfPeriapsisDeg");
    [KRPCProperty] public double MeanAnomalyAtEpoch => values.GetProperty("meanAnomalyAtEpochRad").GetDouble();
    [KRPCProperty] public double Epoch => values.GetProperty("epochS").GetDouble();
    double Rad(string key) => values.GetProperty(key).GetDouble() * Math.PI / 180;
}

[KRPCEnum(Service = "SpaceCenter")]
public enum VesselSituation { PreLaunch, Orbiting, SubOrbital, Escaping, Flying, Landed, Splashed, Docked }

[KRPCClass(Service = "SpaceCenter")]
public class Vessel(int index) {
    [KRPCProperty] public string Name => index <= 3 ? "Twin" : index == 4 ? "" : $"Test {index}";
    [KRPCProperty] public bool Loaded => index == 1;
    [KRPCProperty] public bool Packed => !Loaded;
    [KRPCProperty] public VesselSituation Situation => VesselSituation.Orbiting;
    [KRPCProperty] public Orbit Orbit { get; } = new(index switch {
        2 => "Kerbin", 3 => "Minmus", _ => "Mun"
    }, default);
    Vec Offset => index switch {
        1 => new(300000, 0, 0), 2 => new(700000, 0, 0), 3 => new(100000, 0, 0),
        _ => new(250000, index*1000, 0)
    };
    Vec Speed => index switch {
        1 => new(0, 465.970, 0), 2 => new(0, 2246.139, 0),
        3 => new(0, 132.883 * Math.Sqrt(3) / 2, 132.883 / 2), _ => new(0, 510, 0)
    };
    [KRPCMethod] public Vector Position(ReferenceFrame frame) =>
        (Orbit.Body.P + Offset).Relative(frame.Origin.P);
    [KRPCMethod] public Vector Velocity(ReferenceFrame frame) =>
        (Orbit.Body.V + Speed).Relative(frame.Origin.V);
}
