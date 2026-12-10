using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using FlowStudio.Api.Data;
using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace FlowStudio.Api.Auth;

// Personal tokens ("fs_pat_...") are not only an MCP credential: the REST API
// accepts the same bearer token, so an agent can use every endpoint its owner
// can use (projects, diagram moves, versions, and so on).
public static class PersonalTokenAuth
{
    public const string Scheme = "PersonalToken";
    public const string Prefix = "fs_pat_";

    public static bool IsBearer(HttpRequest request) =>
        request.Headers.Authorization.ToString().StartsWith("Bearer " + Prefix, StringComparison.Ordinal);

    public static string Hash(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}

public sealed class PersonalTokenAuthenticationHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    AppDbContext db) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer " + PersonalTokenAuth.Prefix, StringComparison.Ordinal))
            return AuthenticateResult.NoResult();

        var token = header["Bearer ".Length..].Trim();
        if (token.Length == 0) return AuthenticateResult.Fail("Missing personal token.");
        var hash = PersonalTokenAuth.Hash(token);
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u =>
            u.Status == "Active" &&
            db.PersonalTokens.Any(t => t.Hash == hash && t.UserId == u.Id));
        if (user is null) return AuthenticateResult.Fail("Invalid or revoked personal token.");

        var identity = new ClaimsIdentity(
        [
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Role, user.Role),
            new(ClaimTypes.Name, user.Username ?? user.Email ?? user.DisplayName)
        ], PersonalTokenAuth.Scheme);
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name));
    }

    protected override Task HandleChallengeAsync(AuthenticationProperties properties)
    {
        Response.StatusCode = StatusCodes.Status401Unauthorized;
        Response.Headers.WWWAuthenticate = "Bearer";
        return Task.CompletedTask;
    }
}
