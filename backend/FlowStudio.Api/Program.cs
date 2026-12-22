using FlowStudio.Api.Auth;
using FlowStudio.Api.Data;
using FlowStudio.Api.DTOs;
using FlowStudio.Api.Endpoints;
using FlowStudio.Api.Hubs;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using FlowStudio.Api.Services;
using FlowStudio.Api.Mcp;
var builder = WebApplication.CreateBuilder(args);
// Kestrel chi nghe localhost sau Caddy reverse proxy, tin header X-Forwarded-*
// de nhan dung scheme/host goc (can thiet cho redirect_uri Google OAuth).
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
});
builder.Services.AddDbContext<AppDbContext>(o => o.UseSqlite(builder.Configuration.GetConnectionString("FlowStudio") ?? "Data Source=flow-studio.db"));
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(builder.Configuration["Auth:FrontendBaseUrl"]?.TrimEnd('/') ?? "http://localhost:5173").AllowAnyMethod().AllowAnyHeader().AllowCredentials()));
builder.AddWorkspaceAuth();
builder.Services.AddScoped<ProjectService>();
builder.Services.AddResponseCompression(options => options.EnableForHttps = true);
builder.Services.AddSignalR();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddSingleton<DiagramValidator>();
builder.Services.AddScoped<DiagramService>();
var mcpEnabled = builder.Configuration.GetValue("Mcp:Enabled", true);
if (mcpEnabled)
    builder.Services.AddMcpServer().WithHttpTransport(o => o.Stateless = true).WithTools<DiagramTools>().WithTools<ProjectTools>();
var app = builder.Build();
app.UseForwardedHeaders();
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.Migrate();
    await AdminSeeder.EnsureAdmin(db, builder.Configuration, app.Environment.IsDevelopment());
}
if (app.Environment.IsDevelopment()) { app.UseSwagger(); app.UseSwaggerUI(); }
app.UseDefaultFiles();
// Compress only public build artifacts. API responses may contain private data.
app.UseWhen(ctx => ctx.Request.Path.StartsWithSegments("/assets"), assets => assets.UseResponseCompression());
app.Use(async (ctx, next) =>
{
    ctx.Response.Headers.XContentTypeOptions = "nosniff";
    if (ctx.Request.Path.StartsWithSegments("/api"))
        ctx.Response.Headers.CacheControl = "no-store";
    else if (!ctx.Request.Path.StartsWithSegments("/assets"))
        ctx.Response.Headers.CacheControl = "no-cache";
    await next();
});
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        if (ctx.Context.Request.Path.StartsWithSegments("/assets"))
            ctx.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
    }
});
app.UseRouting();
app.UseCors();
app.UseRateLimiter();
app.Use(async (ctx, next) =>
{
    if (ctx.Request.Path.StartsWithSegments("/hubs") && ctx.Request.Headers.Origin is { Count: > 0 } origin &&
        origin.ToString() != $"{ctx.Request.Scheme}://{ctx.Request.Host}" &&
        origin.ToString() != (app.Configuration["Auth:FrontendBaseUrl"] ?? (app.Environment.IsDevelopment() ? "http://localhost:5173" : "")).TrimEnd('/'))
    { ctx.Response.StatusCode = 403; return; }
    await next();
});
app.Use(async (ctx, next) =>
{
    // The X-Requested-With header is a CSRF guard for cookie sessions. Bearer
    // personal tokens are not sent by browsers automatically, so API clients
    // using them do not need that header.
    if (ctx.Request.Path.StartsWithSegments("/api") && !HttpMethods.IsGet(ctx.Request.Method) && !HttpMethods.IsHead(ctx.Request.Method) &&
        !PersonalTokenAuth.IsBearer(ctx.Request) && ctx.Request.Headers["X-Requested-With"] != "XMLHttpRequest")
    { ctx.Response.StatusCode = 403; return; }
    try { await next(); }
    catch (DiagramFailure e) { await Results.Problem(e.Message, statusCode: e.Status).ExecuteAsync(ctx); }
});
app.UseAuthentication();
app.UseAuthorization();
app.Use(async (ctx, next) =>
{
    if (ctx.Request.Path == "/admin" && ctx.User.Identity?.IsAuthenticated == true && !ctx.User.IsInRole("Admin"))
    { ctx.Response.StatusCode = 403; return; }
    if (ctx.Request.Headers.TryGetValue("X-Workspace-User", out var owner) &&
        ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value != owner.ToString())
    { ctx.Response.StatusCode = 401; return; }
    await next();
});
app.MapAuth();
app.MapWorkspace();
if (mcpEnabled)
{
    app.UseWhen(c => c.Request.Path.StartsWithSegments("/mcp"), branch => branch.Use(McpAccess.Check));
    app.MapMcp("/mcp");
}
app.MapDiagrams();
app.MapHub<DiagramHub>("/hubs/diagram", o => o.CloseOnAuthenticationExpiration = true);
foreach (var route in new[] { "/", "/login", "/admin", "/projects", "/projects/{id}", "/editor/{id}" })
    app.MapFallbackToFile(route, "index.html");
app.Run();

public partial class Program { }
