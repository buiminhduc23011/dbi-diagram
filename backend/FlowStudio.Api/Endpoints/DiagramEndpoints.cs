using FlowStudio.Api.Data;
using FlowStudio.Api.DTOs;
using FlowStudio.Api.Hubs;
using FlowStudio.Api.Models;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
namespace FlowStudio.Api.Endpoints;

public static class DiagramEndpoints
{
    public static void MapDiagrams(this WebApplication app)
    {
        var api = app.MapGroup("/api/diagrams");
        api.MapGet("/", async (AppDbContext db) => await db.Diagrams.AsNoTracking().OrderByDescending(d => d.UpdatedAt).Select(d => new { d.Id, d.Title, d.UpdatedAt }).ToListAsync());
        api.MapGet("/{id:guid}", async (Guid id, AppDbContext db) => await db.Diagrams.FindAsync(id) is { } d ? Results.Ok(d) : Results.NotFound());
        api.MapPost("/", async (DiagramWrite input, DiagramValidator validator, AppDbContext db) =>
        {
            var check = validator.Validate(input); if (!check.IsValid) return Results.ValidationProblem(check.ToDictionary());
            var doc = new DiagramDocument { Id = input.Id ?? Guid.NewGuid(), Title = input.Title.Trim(), PagesJson = input.PagesJson, Description = input.Description };
            db.Add(doc);
            try { await db.SaveChangesAsync(); } catch (DbUpdateException) { return Results.Conflict(); }
            return Results.Created($"/api/diagrams/{doc.Id}", doc);
        });
        api.MapPut("/{id:guid}", async (Guid id, DiagramWrite input, DiagramValidator validator, AppDbContext db, IHubContext<DiagramHub> hub) =>
        {
            var check = validator.Validate(input); if (!check.IsValid) return Results.ValidationProblem(check.ToDictionary());
            var d = await db.Diagrams.FindAsync(id); if (d is null) return Results.NotFound();
            if (input.UpdatedAt.HasValue && input.UpdatedAt.Value.ToUniversalTime().Ticks != d.UpdatedAt.Ticks) return Results.Conflict();
            d.Title = input.Title.Trim(); d.PagesJson = input.PagesJson; d.UpdatedAt = DateTime.UtcNow;
            try { await db.SaveChangesAsync(); } catch (DbUpdateConcurrencyException) { return Results.Conflict(); }
            await hub.Clients.Group(id.ToString()).SendAsync("Saved", d);
            return Results.Ok(d);
        });
        api.MapDelete("/{id:guid}", async (Guid id, AppDbContext db) => await db.Diagrams.Where(d => d.Id == id).ExecuteDeleteAsync() > 0 ? Results.NoContent() : Results.NotFound());
        api.MapGet("/{id:guid}/versions", async (Guid id, AppDbContext db) => await db.Versions.AsNoTracking().Where(v => v.DiagramId == id).OrderByDescending(v => v.VersionNumber).ToListAsync());
        api.MapPost("/{id:guid}/versions", async (Guid id, VersionWrite input, AppDbContext db) =>
        {
            if (string.IsNullOrWhiteSpace(input.CommitMessage) || input.CommitMessage.Length > 300) return Results.BadRequest("Enter a commit message of 1–300 characters.");
            await using var tx = await db.Database.BeginTransactionAsync();
            var doc = await db.Diagrams.FindAsync(id); if (doc is null) return Results.NotFound();
            var number = await db.Versions.Where(v => v.DiagramId == id).MaxAsync(v => (int?)v.VersionNumber) ?? 0;
            var version = new DiagramVersion { Id = Guid.NewGuid(), DiagramId = id, VersionNumber = number + 1, CommitMessage = input.CommitMessage.Trim(), PagesJson = doc.PagesJson };
            db.Add(version); await db.SaveChangesAsync(); await tx.CommitAsync();
            return Results.Ok(version);
        });
    }
}