// Test server only. No Unity, KSP, game service DLLs, saves or upstream connection.
using System.Net;
using KRPC;
using KRPC.Server;
using KRPC.Server.TCP;
using KRPC.Service;
using KRPC.Service.Attributes;
using Vector = System.Tuple<double, double, double>;

var core = Core.Instance;
core.Version = "0.8.0";
CallContext.GameScene = GameScene.Flight;
CallContext.IsPaused = () => false;
var origin = args.Contains("--https") ? "https://127.0.0.1:4180" : "http://127.0.0.1:4179";
var address = args.Contains("--ipv6") ? IPAddress.IPv6Loopback : IPAddress.Loopback;
var socket = new TCPServer(address, 50011);
var transport = new KRPC.Server.WebSockets.Server(socket, new AllowedOrigins(origin));
var server = new Server(Guid.NewGuid(), Protocol.ProtocolBuffersOverWebsockets, "Synthetic", transport);
core.Add(server);
core.OnClientRequestingConnection += (_, e) => {
    if (args.Contains("--deny")) e.Request.Deny();
    else e.Request.Allow();
};
core.OnClientConnected += (_, _) => Console.WriteLine("Connected");
core.OnClientDisconnected += (_, _) => Console.WriteLine("Disconnected");
core.StartAll();
Console.WriteLine($"Synthetic fixture on {address}, origin {origin}, {SpaceCenter.Vessels.Count} vessels");
while (server.Running) {
    core.Update();
    Thread.Sleep(16);
}

[KRPCService]
public static class Fixture {
    // Harmless, in-memory write to test dispatch after admission.
    [KRPCProperty] public static int Counter { get; set; }
}

[KRPCService]
public static class SpaceCenter {
    private static readonly System.Diagnostics.Stopwatch Clock = System.Diagnostics.Stopwatch.StartNew();
    [KRPCProperty] public static double UT => 12345 + Clock.Elapsed.TotalSeconds;
    [KRPCProperty] public static IDictionary<string, CelestialBody> Bodies { get; } =
        new[] { "Kerbin", "Mun", "Minmus" }.ToDictionary(name => name, name => new CelestialBody(name));
    [KRPCProperty] public static IList<Vessel> Vessels { get; } =
        Enumerable.Range(1, 200).Select(i => new Vessel(i)).ToList();
}

[KRPCClass(Service = "SpaceCenter")]
public class ReferenceFrame { }

[KRPCClass(Service = "SpaceCenter")]
public class CelestialBody(string name) {
    [KRPCProperty] public string Name => name;
    [KRPCProperty] public ReferenceFrame NonRotatingReferenceFrame { get; } = new();
    [KRPCMethod] public Vector Position(ReferenceFrame frame) =>
        name == "Mun" ? new(12000000, 0, 0) : new(0, 3000000, 46200000);
}

[KRPCClass(Service = "SpaceCenter")]
public class Orbit {
    [KRPCMethod] public static Vector ReferencePlaneDirection(ReferenceFrame frame) => new(1, 0, 0);
    [KRPCMethod] public static Vector ReferencePlaneNormal(ReferenceFrame frame) => new(0, 1, 0);
    [KRPCProperty] public CelestialBody Body => SpaceCenter.Bodies["Mun"];
    [KRPCProperty] public double SemiMajorAxis => 250000;
    [KRPCProperty] public double Eccentricity => 0;
    [KRPCProperty] public double Inclination => 0;
    [KRPCProperty] public double LongitudeOfAscendingNode => 0;
    [KRPCProperty] public double ArgumentOfPeriapsis => 0;
    [KRPCProperty] public double MeanAnomalyAtEpoch => 0;
    [KRPCProperty] public double Epoch => 12345;
}

[KRPCClass(Service = "SpaceCenter")]
public class Vessel(int index) {
    [KRPCProperty] public string Name => $"Synthetic relay {index}";
    [KRPCProperty] public bool Loaded => index == 1;
    [KRPCProperty] public Orbit Orbit { get; } = new();
    [KRPCMethod] public Vector Position(ReferenceFrame frame) =>
        new(frame == SpaceCenter.Bodies["Kerbin"].NonRotatingReferenceFrame ? 12250000 : 250000, 0, 0);
    [KRPCMethod] public Vector Velocity(ReferenceFrame frame) => new(0, 0, 510);
}
