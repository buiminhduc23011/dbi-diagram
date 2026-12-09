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
        if (string.IsNullOrWhiteSpace(token))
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
        await next();
    }
}
