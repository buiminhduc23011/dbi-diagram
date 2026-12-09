using FlowStudio.Api.Data;
using FlowStudio.Api.DTOs;
using FlowStudio.Api.Hubs;
using FlowStudio.Api.Models;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
namespace FlowStudio.Api.Services;

public sealed class DiagramFailure(int status, string message) : Exception(message)
{
    public int Status { get; } = status;
}

// Shared write boundary for the web editor and MCP agents.
public sealed class DiagramService(AppDbContext db, DiagramValidator validator, IHubContext<DiagramHub> hub)
{
    public Task<DiagramDocument?> Find(Guid id) => db.Diagrams.AsNoTracking().FirstOrDefaultAsync(d => d.Id == id);
    public async Task<DiagramDocument> Create(DiagramWrite input)
    {
        Validate(input);
        var doc = new DiagramDocument { Id = input.Id ?? Guid.NewGuid(), Title = input.Title.Trim(), PagesJson = input.PagesJson, Description = input.Description };
        db.Add(doc);
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException) { throw new DiagramFailure(409, "Diagram ID already exists."); }
        return doc;
    }
    public async Task<DiagramDocument> Update(Guid id, DiagramWrite input)
    {
        Validate(input);
        var doc = await db.Diagrams.FindAsync(id) ?? throw new DiagramFailure(404, "Diagram not found.");
        if (input.UpdatedAt.HasValue && input.UpdatedAt.Value.ToUniversalTime().Ticks != doc.UpdatedAt.Ticks)
            throw new DiagramFailure(409, "Diagram changed. Read the latest diagram and reapply your changes.");
        doc.Title = input.Title.Trim();
        doc.PagesJson = input.PagesJson;
        doc.UpdatedAt = new DateTime(Math.Max(DateTime.UtcNow.Ticks, doc.UpdatedAt.Ticks + 1), DateTimeKind.Utc);
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateConcurrencyException) { throw new DiagramFailure(409, "Diagram changed. Read the latest diagram and reapply your changes."); }
        await hub.Clients.Group(id.ToString()).SendAsync("Saved", doc);
        return doc;
    }
    public async Task<DiagramVersion> Snapshot(Guid id, string commitMessage)
    {
        if (string.IsNullOrWhiteSpace(commitMessage) || commitMessage.Length > 300)
            throw new DiagramFailure(400, "Enter a commit message of 1-300 characters.");
        await using var tx = await db.Database.BeginTransactionAsync();
        var doc = await db.Diagrams.FindAsync(id) ?? throw new DiagramFailure(404, "Diagram not found.");
        var number = await db.Versions.Where(v => v.DiagramId == id).MaxAsync(v => (int?)v.VersionNumber) ?? 0;
        var version = new DiagramVersion { Id = Guid.NewGuid(), DiagramId = id, VersionNumber = number + 1, CommitMessage = commitMessage.Trim(), PagesJson = doc.PagesJson };
        db.Add(version);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return version;
    }
    private void Validate(DiagramWrite input)
    {
        var result = validator.Validate(input);
        if (!result.IsValid) throw new DiagramFailure(400, string.Join(" ", result.Errors.Select(e => e.ErrorMessage)));
    }
}
