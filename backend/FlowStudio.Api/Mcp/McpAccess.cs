using System.Net;
using System.Security.Cryptography;
using System.Text;

namespace FlowStudio.Api.Mcp;

public static class McpAccess
{
    public static async Task Check(HttpContext context, Func<Task> next)
    {
        var config = context.RequestServices.GetRequiredService<IConfiguration>();
        var token = config["Mcp:ApiKey"];
        var request = context.Request;
        if (request.Headers.TryGetValue("Origin", out var origins))
        {
            var allowed = config.GetSection("Mcp:AllowedOrigins").Get<string[]>() ?? ["http://localhost:5173"];
            if (origins.Count != 1 || !allowed.Contains(origins[0], StringComparer.OrdinalIgnoreCase))
            {
                context.Response.StatusCode = 403;
                return;
            }
        }
        var db = context.RequestServices.GetRequiredService<FlowStudio.Api.Data.AppDbContext>();
        var authorization = request.Headers.Authorization.ToString();
        FlowStudio.Api.Models.User? personalOwner = null;
        if (authorization.StartsWith("Bearer fs_pat_", StringComparison.Ordinal))
        {
            var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(authorization[7..])));
            personalOwner = db.Users.FirstOrDefault(u => u.Status == "Active" && db.PersonalTokens.Any(t => t.Hash == hash && t.UserId == u.Id));
            if (personalOwner == null) { context.Response.StatusCode = 401; return; }
        }
        else if (string.IsNullOrWhiteSpace(token))
        {
            var host = request.Host.Host;
            var localHost = host.Equals("localhost", StringComparison.OrdinalIgnoreCase) ||
                (IPAddress.TryParse(host.Trim('[', ']'), out var hostIp) && IPAddress.IsLoopback(hostIp));
            if (!localHost || context.Connection.RemoteIpAddress is not { } ip || !IPAddress.IsLoopback(ip))
            {
                context.Response.StatusCode = 403;
                await context.Response.WriteAsync("MCP without an API key is only available on loopback. Configure Mcp:ApiKey for remote access.");
                return;
            }
        }
        else
        {
            var provided = request.Headers.Authorization.ToString();
            var expected = "Bearer " + token;
            if (!CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(provided)), SHA256.HashData(Encoding.UTF8.GetBytes(expected))))
            {
                context.Response.StatusCode = 401;
                context.Response.Headers.WWWAuthenticate = "Bearer";
                return;
            }
        }
        var ownerName = config["Mcp:OwnerUsername"] ?? config["Auth:DefaultAdmin:Username"] ?? "ducne";
        var owner = personalOwner ?? db.Users.SingleOrDefault(u => u.Username == ownerName && u.Status == "Active");
        if (owner == null) { context.Response.StatusCode = 403; return; }
        context.User = new(new System.Security.Claims.ClaimsIdentity([new(System.Security.Claims.ClaimTypes.NameIdentifier, owner.Id.ToString())], "MCP"));
        await next();
    }
}
