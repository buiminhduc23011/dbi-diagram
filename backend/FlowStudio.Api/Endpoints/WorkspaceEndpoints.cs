using System.Security.Claims;
using FlowStudio.Api.Data;
using FlowStudio.Api.Models;
using FlowStudio.Api.Services;
using FlowStudio.Api.Hubs;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace FlowStudio.Api.Endpoints;

public record StarRequest(bool IsStarred);

public static class WorkspaceEndpoints
{
    public record BlockInput(string? Reason);
    public static void MapWorkspace(this WebApplication app)
    {
        var projects = app.MapGroup("/api/projects").RequireAuthorization();
        projects.MapGet("/", async (ClaimsPrincipal user, bool? archived, string? q, AppDbContext db) =>
            await db.Projects.Where(p => p.OwnerId == user.UserId() && p.IsArchived == (archived ?? false) &&
                (q == null || p.Name.Contains(q) || (p.Description != null && p.Description.Contains(q))))
            .OrderByDescending(p => p.UpdatedAt).Select(p => new
            {
                p.Id,
                p.Name,
                p.Description,
                p.Color,
                p.IsStarred,
                p.IsArchived,
                p.UpdatedAt,
                diagramCount = db.Diagrams.Count(d => d.OwnerId == p.OwnerId && d.ProjectId == p.Id)
            }).ToListAsync());
        projects.MapGet("/{id:guid}", async (Guid id, ClaimsPrincipal user, ProjectService service, DiagramService diagrams) =>
            await service.Find(user.UserId(), id) is { } p ? Results.Ok(new
            {
                p.Id,
                p.Name,
                p.Description,
                p.Color,
                p.IsStarred,
                p.IsArchived,
                p.UpdatedAt,
                diagrams = await diagrams.Documents.Where(d => d.ProjectId == id).OrderByDescending(d => d.UpdatedAt).Select(d => new { d.Id, d.ProjectId, d.Title, d.Description, d.IsStarred, d.UpdatedAt, pageCount = AppDbContext.PageCount(d.PagesJson) }).ToListAsync()
            }) : Results.NotFound());
        projects.MapPatch("/{id:guid}/star", async (Guid id, StarRequest input, ClaimsPrincipal user, AppDbContext db) =>
            await db.Projects.Where(p => p.Id == id && p.OwnerId == user.UserId())
                .ExecuteUpdateAsync(s => s.SetProperty(p => p.IsStarred, input.IsStarred)) > 0
                ? Results.NoContent() : Results.NotFound());
        projects.MapPost("/", async (ProjectWrite input, ClaimsPrincipal user, ProjectService service) => Results.Ok(await service.Create(user.UserId(), input)));
        projects.MapPut("/{id:guid}", async (Guid id, ProjectWrite input, ClaimsPrincipal user, ProjectService service) => await service.Update(user.UserId(), id, input) is { } p ? Results.Ok(p) : Results.NotFound());
        projects.MapDelete("/{id:guid}", async (Guid id, ClaimsPrincipal user, ProjectService service) => await service.Delete(user.UserId(), id) > 0 ? Results.NoContent() : Results.NotFound());

        var admin = app.MapGroup("/api/admin").RequireAuthorization(p => p.RequireRole("Admin"));
        admin.MapGet("/users", async (AppDbContext db, string? status, string? q, int? page, int? pageSize) =>
        {
            var users = db.Users.Where(u => (status == null || u.Status == status) && (q == null || u.DisplayName.Contains(q) ||
                (u.Email != null && u.Email.Contains(q)) || (u.Username != null && u.Username.Contains(q))));
            var size = Math.Clamp(pageSize ?? 20, 1, 100);
            return new
            {
                total = await users.CountAsync(),
                items = await users.OrderBy(u => u.CreatedAt).ThenBy(u => u.Id)
                .Skip((Math.Max(1, page ?? 1) - 1) * size).Take(size).Select(u => new
                {
                    u.Id,
                    u.Username,
                    u.Email,
                    u.DisplayName,
                    u.AvatarUrl,
                    u.Role,
                    u.Status,
                    u.AuthProvider,
                    u.LastLoginAt,
                    u.BlockedReason,
                    projectCount = db.Projects.Count(p => p.OwnerId == u.Id),
                    diagramCount = db.Diagrams.Count(d => d.OwnerId == u.Id)
                }).ToListAsync()
            };
        });
        admin.MapGet("/stats", async (AppDbContext db) => new { users = await db.Users.CountAsync(), active = await db.Users.CountAsync(u => u.Status == "Active"), blocked = await db.Users.CountAsync(u => u.Status == "Blocked"), projects = await db.Projects.CountAsync(), diagrams = await db.Diagrams.CountAsync() });
        admin.MapGet("/users/{id:guid}", async (Guid id, AppDbContext db) => await db.Users.FindAsync(id) is { } u ? Results.Ok(new { user = AuthEndpoints.Profile(u), u.LastLoginAt, u.BlockedReason, projects = await db.Projects.Where(p => p.OwnerId == id).Select(p => p.Name).ToListAsync() }) : Results.NotFound());
        admin.MapPost("/users/{id:guid}/block", (Guid id, BlockInput input, HttpContext c) => Moderate(c, id, "BLOCK_USER", input.Reason, false));
        admin.MapPost("/users/{id:guid}/unblock", (Guid id, HttpContext c) => Moderate(c, id, "UNBLOCK_USER", null, false));
        admin.MapDelete("/users/{id:guid}", (Guid id, bool? banEmail, HttpContext c) => Moderate(c, id, "DELETE_USER", null, banEmail == true));
        admin.MapGet("/blocked-emails", async (AppDbContext db) => await db.BlockedEmails.OrderByDescending(e => e.CreatedAt).ToListAsync());
        admin.MapDelete("/blocked-emails/{id:guid}", async (Guid id, ClaimsPrincipal user, AppDbContext db) =>
        {
            var e = await db.BlockedEmails.FindAsync(id);
            if (e == null) return Results.NotFound();
            db.Remove(e);
            db.AdminAuditLogs.Add(new() { AdminId = user.UserId(), Action = "UNBLOCK_EMAIL", TargetEmail = e.Email });
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
        admin.MapGet("/audit-logs", async (AppDbContext db, int? page, int? pageSize) =>
        {
            var size = Math.Clamp(pageSize ?? 50, 1, 100);
            return new
            {
                total = await db.AdminAuditLogs.CountAsync(),
                items = await db.AdminAuditLogs.OrderByDescending(l => l.CreatedAt).ThenBy(l => l.Id).Skip((Math.Max(1, page ?? 1) - 1) * size).Take(size)
                .Select(l => new { l.Id, l.Action, l.TargetUserId, l.TargetEmail, l.CreatedAt, l.Reason, l.AdminId, adminName = db.Users.Where(u => u.Id == l.AdminId).Select(u => u.DisplayName).First() }).ToListAsync()
            };
        });
    }

    static async Task<IResult> Moderate(HttpContext ctx, Guid id, string action, string? reason, bool ban)
    {
        var admin = ctx.User.UserId();
        if (id == admin || reason?.Length > 500) return Results.BadRequest();
        var db = ctx.RequestServices.GetRequiredService<AppDbContext>();
        await using var tx = await db.Database.BeginTransactionAsync();
        var u = await db.Users.FindAsync(id);
        if (u == null) return Results.NotFound();
        if (action == "UNBLOCK_USER") { u.Status = "Active"; u.BlockedReason = null; u.BlockedAt = null; }
        else
        {
            u.SecurityStamp = Guid.NewGuid().ToString("N");
            await db.UserSessions.Where(s => s.UserId == id).ExecuteDeleteAsync();
            if (action == "DELETE_USER")
            {
                if (ban && u.Email != null && !await db.BlockedEmails.AnyAsync(e => e.Email == u.Email))
                    db.BlockedEmails.Add(new() { Email = u.Email, BlockedByAdminId = admin, Reason = reason ?? u.BlockedReason });
                db.Remove(u);
            }
            else { u.Status = "Blocked"; u.BlockedAt = DateTime.UtcNow; u.BlockedReason = reason; }
        }
        db.AdminAuditLogs.Add(new() { AdminId = admin, Action = action, TargetUserId = id, TargetEmail = u.Email, Reason = reason });
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        if (action != "UNBLOCK_USER")
        {
            var hub = ctx.RequestServices.GetRequiredService<IHubContext<DiagramHub>>();
            try { await hub.Clients.User(id.ToString()).SendAsync("ForceLogout", "account_blocked"); }
            finally { DiagramHub.Disconnect(id); }
        }
        return Results.NoContent();
    }
}
