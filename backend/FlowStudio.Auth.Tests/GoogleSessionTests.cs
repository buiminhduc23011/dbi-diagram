using System.Net;
using System.Net.WebSockets;
using System.Text;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication.OAuth;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.DependencyInjection;

internal static class GoogleSessionTests
{
    static void Check(bool condition, string description)
    {
        if (!condition) throw new InvalidOperationException(description);
    }
    static async Task<string> GoogleLogin(HttpClient client, string identity, Action<string>? captureCookie=null)
    {
        var challenge = await client.GetAsync("/api/auth/google/login?returnUrl=/projects");
        var redirect = challenge.Headers.Location!;
        Check(redirect.Host == "accounts.google.com","Expected Google challenge");
        var state = QueryHelpers.ParseQuery(redirect.Query)["state"].ToString();
        var callback = await client.GetAsync(QueryHelpers.AddQueryString("/api/auth/google/callback",
            new Dictionary<string,string?> { ["state"]=state,["code"]=identity }));
        if (captureCookie != null)
            captureCookie(callback.Headers.GetValues("Set-Cookie").Single(c => c.StartsWith("FlowStudio.Session=")).Split(';')[0]);
        return callback.Headers.Location!.OriginalString;
    }
    public static async Task Main()
    {
        var folder = Directory.CreateTempSubdirectory("flow-auth-");
        try
        {
            using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(web =>
            {
                web.UseSetting("ConnectionStrings:FlowStudio",$"Data Source={Path.Combine(folder.FullName,"test.db")};Pooling=False");
                web.UseSetting("Auth:Google:ClientId","test-client");
                web.UseSetting("Auth:Google:ClientSecret","test-secret");
                web.ConfigureServices(s => s.PostConfigure<OAuthOptions>("Google",o => o.Backchannel=new HttpClient(new GoogleBackchannel())));
            });
            HttpClient Client()
            {
                var c = factory.CreateClient(new() { BaseAddress=new Uri("https://localhost"),AllowAutoRedirect=false });
                c.DefaultRequestHeaders.Add("X-Requested-With","XMLHttpRequest");
                return c;
            }
            using var admin = Client();
            using var alice = Client();
            using var bob = Client();
            (await admin.PostAsJsonAsync("/api/auth/admin/login",new { username="ducne", password="202699" })).EnsureSuccessStatusCode();
            string aliceCookie="";
            Check(await GoogleLogin(alice,"alice",c => aliceCookie=c)=="/projects","Google callback failed");
            Check(await GoogleLogin(bob,"bob")=="/projects","Second account failed");
            var profile = await alice.GetFromJsonAsync<JsonElement>("/api/auth/me");
            var id = profile.GetProperty("id").GetString();
            var moderate = "/api/admin/users/"+id;
            var projects = await alice.GetFromJsonAsync<JsonElement>("/api/projects");
            Check(projects.GetArrayLength()==1,"Expected a single default project");
            var project = projects[0].GetProperty("id").GetString();
            Check((await bob.GetAsync("/api/projects/"+project)).StatusCode==HttpStatusCode.NotFound,"Cross-user project access");
            Check((await alice.GetAsync("/api/admin/users")).StatusCode==HttpStatusCode.Forbidden,"Admin role check failed");
            var pages = """[{"id":"p","name":"P","nodes":[],"edges":[],"layers":[{"id":"l","name":"L","locked":false,"visible":true}],"viewport":{"x":0,"y":0,"zoom":1}}]""";
            var foreign = await bob.PostAsJsonAsync("/api/diagrams",new {title="Bob",pagesJson=pages});
            var doc = (await foreign.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString();
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
            var sockets=factory.Server.CreateWebSocketClient();
            sockets.ConfigureRequest=r => r.Headers.Cookie=aliceCookie;
            using var socket=await sockets.ConnectAsync(new Uri("wss://localhost/hubs/diagram"), timeout.Token);
            async Task Send(object frame)
            {
                var bytes=Encoding.UTF8.GetBytes(JsonSerializer.Serialize(frame)+"\u001e");
                await socket.SendAsync(new ArraySegment<byte>(bytes),WebSocketMessageType.Text,true,timeout.Token);
            }
            async Task<string> Receive()
            {
                var bytes=new byte[8192];
                var received=await socket.ReceiveAsync(new ArraySegment<byte>(bytes),timeout.Token);
                return Encoding.UTF8.GetString(bytes,0,received.Count);
            }
            await Send(new {protocol="json",version=1});
            Check((await Receive()).Contains("{}"),"Hub handshake failed");
            await Send(new {type=1,invocationId="1",target="Join",arguments=new[]{doc}});
            Check((await Receive()).Contains("Forbidden"),"Hub allowed another owner's diagram");
            var block = await admin.PostAsJsonAsync(moderate+"/block",new { reason="test" });
            block.EnsureSuccessStatusCode();
            Check((await Receive()).Contains("ForceLogout"),"Missing forced logout notification");
            Check((await alice.GetAsync("/api/auth/me")).StatusCode==HttpStatusCode.Unauthorized,"Revoked session accepted");
            Check((await GoogleLogin(alice,"alice")).EndsWith("error=account_blocked"),"Blocked account could sign in");
            (await admin.PostAsJsonAsync(moderate+"/unblock",new {})).EnsureSuccessStatusCode();
            Check(await GoogleLogin(alice,"alice")=="/projects","Unblocked login failed");
            Check((await alice.GetAsync("/api/projects/"+project)).IsSuccessStatusCode,"Unblock lost project");
            (await admin.DeleteAsync(moderate+"?banEmail=true")).EnsureSuccessStatusCode();
            Check((await GoogleLogin(alice,"alice")).EndsWith("error=email_blocked"),"Banned email could sign in");
            var bans=await admin.GetFromJsonAsync<JsonElement>("/api/admin/blocked-emails");
            (await admin.DeleteAsync("/api/admin/blocked-emails/"+bans[0].GetProperty("id").GetString())).EnsureSuccessStatusCode();
            Check(await GoogleLogin(alice,"alice")=="/projects","Released email failed to register");
            var recreated=await alice.GetFromJsonAsync<JsonElement>("/api/auth/me");
            Check(recreated.GetProperty("id").GetString()!=id,"Deleted identity was reused");
            Console.WriteLine("PASS: Google challenge, callback, provisioning, isolation, moderation and session revocation");
        }
        finally { folder.Delete(recursive:true); }
    }

    // Only the Google backchannel is substituted. The app handles real OAuth state,
    // correlation cookies, sessions, authorization and the SQLite migration.
    sealed class GoogleBackchannel : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken cancellationToken)
        {
            if (request.Method == HttpMethod.Post)
            {
                var form=QueryHelpers.ParseQuery(await request.Content!.ReadAsStringAsync(cancellationToken));
                return new(HttpStatusCode.OK) { Content=JsonContent.Create(new { access_token=form["code"].ToString(),token_type="Bearer" }) };
            }
            var sub=request.Headers.Authorization!.Parameter!;
            return new(HttpStatusCode.OK) { Content=JsonContent.Create(new {sub,email=sub+"@example.test",name=sub,email_verified=true}) };
        }
    }
}
