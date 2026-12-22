using System.Net.Http.Headers;
using System.Security.Claims;
using System.Threading.RateLimiting;
using System.Text.Json;
using FlowStudio.Api.Auth;
using FlowStudio.Api.Data;
using FlowStudio.Api.Models;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace FlowStudio.Api.Endpoints;

public static class AuthEndpoints
{
    public record TokenName(string Name);
    public record Login(string Username, string Password);
    public record PasswordChange(string CurrentPassword, string NewPassword);
    public static Guid UserId(this ClaimsPrincipal principal) => Guid.Parse(principal.FindFirstValue(ClaimTypes.NameIdentifier)!);
    public static object Profile(User u) => new { u.Id, u.DisplayName, u.Username, u.Email, u.AvatarUrl, u.Role, u.Status };
    static string LocalPath(string? path) => path?.StartsWith('/') == true && !path.StartsWith("//") && !path.Contains('\\') && !path.Any(char.IsControl) ? path : "/projects";
    static async Task<ClaimsPrincipal> Session(AppDbContext db, User user)
    {
        await db.UserSessions.Where(s => s.UserId == user.Id && s.CreatedAt <= DateTime.UtcNow.AddDays(-30)).ExecuteDeleteAsync();
        var session = new UserSession { UserId = user.Id };
        db.UserSessions.Add(session);
        user.LastLoginAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return new(new ClaimsIdentity([
            new(ClaimTypes.NameIdentifier,user.Id.ToString()), new(ClaimTypes.Role,user.Role),
            new("stamp",user.SecurityStamp), new("session",session.Id.ToString())], "Cookies"));
    }

    public static void AddWorkspaceAuth(this WebApplicationBuilder builder)
    {
        var config = builder.Configuration;
        builder.Services.AddHttpContextAccessor();
        builder.Services.AddMemoryCache();
        // One password verification at a time per IP. The endpoint counts only failed
        // passwords per username and IP, so successful logins do not exhaust the budget.
        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy("admin-login", ctx => RateLimitPartition.GetConcurrencyLimiter(
                ctx.Connection.RemoteIpAddress?.ToString() ?? "local",
                _ => new ConcurrencyLimiterOptions { PermitLimit = 1, QueueLimit = 32, QueueProcessingOrder = QueueProcessingOrder.OldestFirst }));
        });
        builder.Services.AddAuthorization();
        var auth = builder.Services.AddAuthentication(o =>
        {
            // Pick the cookie session or a personal bearer token per request.
            o.DefaultScheme = "CookieOrToken";
            o.DefaultChallengeScheme = "CookieOrToken";
        })
        .AddPolicyScheme("CookieOrToken", "Web cookie or personal token", o =>
        {
            o.ForwardDefaultSelector = ctx => PersonalTokenAuth.IsBearer(ctx.Request)
                ? PersonalTokenAuth.Scheme
                : "Cookies";
        })
        .AddScheme<Microsoft.AspNetCore.Authentication.AuthenticationSchemeOptions, PersonalTokenAuthenticationHandler>(PersonalTokenAuth.Scheme, _ => { })
        .AddCookie("Cookies", o =>
        {
            o.Cookie.Name = "FlowStudio.Session";
            o.Cookie.HttpOnly = true;
            o.Cookie.SameSite = SameSiteMode.Lax;
            o.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
            o.ExpireTimeSpan = TimeSpan.FromDays(7);
            o.SlidingExpiration = true;
            o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; };
            o.Events.OnRedirectToAccessDenied = c => { c.Response.StatusCode = 403; return Task.CompletedTask; };
            o.Events.OnValidatePrincipal = async c =>
            {
                var db = c.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
                var p = c.Principal!;
                var stamp = p.FindFirstValue("stamp");
                var owner = p.UserId();
                var cutoff = DateTime.UtcNow.AddDays(-30);
                if (!Guid.TryParse(p.FindFirstValue("session"), out var session) ||
                    !await db.UserSessions.AnyAsync(s => s.Id == session && s.UserId == owner && s.CreatedAt > cutoff && db.Users.Any(u => u.Id == s.UserId && u.SecurityStamp == stamp && u.Status == "Active")))
                    c.RejectPrincipal();
            };
        });
        if (string.IsNullOrWhiteSpace(config["Auth:Google:ClientId"]) || string.IsNullOrWhiteSpace(config["Auth:Google:ClientSecret"])) return;
        auth.AddOAuth("Google", o =>
        {
            o.ClientId = config["Auth:Google:ClientId"]!;
            o.ClientSecret = config["Auth:Google:ClientSecret"]!;
            o.CallbackPath = config["Auth:Google:CallbackPath"] ?? "/api/auth/google/callback";
            o.AuthorizationEndpoint = "https://accounts.google.com/o/oauth2/v2/auth";
            o.TokenEndpoint = "https://oauth2.googleapis.com/token";
            o.UserInformationEndpoint = "https://openidconnect.googleapis.com/v1/userinfo";
            foreach (var scope in new[] { "openid", "profile", "email" }) o.Scope.Add(scope);
            o.UsePkce = true;
            o.Events.OnCreatingTicket = async c =>
            {
                using var request = new HttpRequestMessage(HttpMethod.Get, c.Options.UserInformationEndpoint);
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", c.AccessToken);
                using var response = await c.Backchannel.SendAsync(request, c.HttpContext.RequestAborted);
                response.EnsureSuccessStatusCode();
                using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
                var info = json.RootElement;
                if (!info.GetProperty("email_verified").GetBoolean()) throw new InvalidOperationException("unverified_email");
                var sub = info.GetProperty("sub").GetString()!;
                var email = info.GetProperty("email").GetString()!.Trim().ToLowerInvariant();
                var db = c.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
                await using var tx = await db.Database.BeginTransactionAsync();
                if (await db.BlockedEmails.AnyAsync(e => e.Email == email)) throw new InvalidOperationException("email_blocked");
                var user = await db.Users.SingleOrDefaultAsync(u => u.GoogleSub == sub)
                    ?? await db.Users.SingleOrDefaultAsync(u => u.AuthProvider == "Google" && u.GoogleSub == null && u.Email == email);
                if (user == null)
                {
                    user = new User { GoogleSub = sub };
                    db.Users.Add(user);
                    db.Projects.Add(new Project { OwnerId = user.Id, Name = "My First Project" });
                }
                if (user.Status != "Active") throw new InvalidOperationException("account_blocked");
                user.GoogleSub = sub;
                user.Email = email;
                user.DisplayName = info.TryGetProperty("name", out var name) ? name.GetString() ?? email : email;
                user.AvatarUrl = info.TryGetProperty("picture", out var picture) ? picture.GetString() : null;
                c.Principal = await Session(db, user);
                c.Properties.IsPersistent = true;
                await tx.CommitAsync();
            };
            o.Events.OnRemoteFailure = c =>
            {
                var error = c.Failure?.GetBaseException().Message;
                c.Response.Redirect((config["Auth:FrontendBaseUrl"] ?? "").TrimEnd('/') + "/login?error=" + (error is "account_blocked" or "email_blocked" ? error : "google_failed"));
                c.HandleResponse();
                return Task.CompletedTask;
            };
        });
    }

    public static void MapAuth(this WebApplication app)
    {
        var api = app.MapGroup("/api/auth");
        var tokens = api.MapGroup("/tokens").RequireAuthorization();
        tokens.MapGet("/", async (ClaimsPrincipal p, AppDbContext db) => await db.PersonalTokens.Where(t => t.UserId == p.UserId()).OrderByDescending(t => t.CreatedAt).Select(t => new { t.Id, t.Name, t.CreatedAt }).ToListAsync());
        tokens.MapPost("/", async (TokenName input, ClaimsPrincipal p, AppDbContext db) =>
        {
            if (string.IsNullOrWhiteSpace(input.Name) || input.Name.Length > 100) return Results.BadRequest();
            var value = "fs_pat_" + Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
            var hash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(value)));
            db.PersonalTokens.Add(new() { Name = input.Name.Trim(), UserId = p.UserId(), Hash = hash });
            await db.SaveChangesAsync();
            return Results.Ok(new { token = value });
        });
        tokens.MapDelete("/{id:guid}", async (Guid id, ClaimsPrincipal p, AppDbContext db) => await db.PersonalTokens.Where(t => t.Id == id && t.UserId == p.UserId()).ExecuteDeleteAsync() > 0 ? Results.NoContent() : Results.NotFound());
        api.MapGet("/providers", async (IAuthenticationSchemeProvider schemes) =>
            new { google = await schemes.GetSchemeAsync("Google") != null });
        api.MapGet("/google/login", async (string? returnUrl, IAuthenticationSchemeProvider schemes) =>
            await schemes.GetSchemeAsync("Google") == null ? Results.Redirect("/login?error=google_unconfigured") :
            Results.Challenge(new AuthenticationProperties { RedirectUri = (app.Configuration["Auth:FrontendBaseUrl"] ?? "").TrimEnd('/') + LocalPath(returnUrl) }, ["Google"]));
        api.MapPost("/admin/login", async (Login input, AppDbContext db, HttpContext ctx, IMemoryCache cache) =>
        {
            var key = (ctx.Connection.RemoteIpAddress, input.Username?.Trim().ToLowerInvariant());
            var user = await db.Users.SingleOrDefaultAsync(u => u.Username == input.Username && u.Role == "Admin" && u.Status == "Active");
            if (cache.Get<int>(key) >= 5) return Results.StatusCode(429);
            if (user?.PasswordHash == null || user.AuthProvider != "Local" || string.IsNullOrEmpty(input.Password) ||
                new PasswordHasher<User>().VerifyHashedPassword(user, user.PasswordHash, input.Password) == PasswordVerificationResult.Failed)
            {
                cache.Set(key, cache.Get<int>(key) + 1, TimeSpan.FromMinutes(15));
                return Results.Unauthorized();
            }
            cache.Remove(key);
            await ctx.SignInAsync(await Session(db, user), new AuthenticationProperties { IsPersistent = true });
            return Results.Ok(Profile(user));
        }).RequireRateLimiting("admin-login");
        api.MapGet("/me", async (HttpContext ctx, AppDbContext db) => Profile(await db.Users.SingleAsync(u => u.Id == ctx.User.UserId()))).RequireAuthorization();
        api.MapPost("/logout", async (HttpContext ctx, AppDbContext db) =>
        {
            // A personal-token request has no browser session; nothing to revoke.
            if (!Guid.TryParse(ctx.User.FindFirstValue("session"), out var id)) return Results.NoContent();
            await db.UserSessions.Where(s => s.Id == id).ExecuteDeleteAsync();
            FlowStudio.Api.Hubs.DiagramHub.DisconnectSession(id);
            await ctx.SignOutAsync();
            return Results.NoContent();
        }).RequireAuthorization();
        api.MapPost("/admin/change-password", async (PasswordChange input, HttpContext ctx, AppDbContext db) =>
        {
            var u = await db.Users.SingleAsync(u => u.Id == ctx.User.UserId());
            var hasher = new PasswordHasher<User>();
            if (string.IsNullOrEmpty(input.CurrentPassword) || string.IsNullOrWhiteSpace(input.NewPassword) || hasher.VerifyHashedPassword(u, u.PasswordHash!, input.CurrentPassword) == PasswordVerificationResult.Failed) return Results.BadRequest();
            await using var tx = await db.Database.BeginTransactionAsync();
            u.PasswordHash = hasher.HashPassword(u, input.NewPassword);
            u.SecurityStamp = Guid.NewGuid().ToString("N");
            await db.UserSessions.Where(s => s.UserId == u.Id).ExecuteDeleteAsync();
            db.AdminAuditLogs.Add(new() { AdminId = u.Id, Action = "CHANGE_PASSWORD" });
            var principal = await Session(db, u);
            await tx.CommitAsync();
            FlowStudio.Api.Hubs.DiagramHub.Disconnect(u.Id);
            await ctx.SignInAsync(principal, new AuthenticationProperties { IsPersistent = true });
            return Results.NoContent();
        }).RequireAuthorization(p => p.RequireRole("Admin"));
    }
}
