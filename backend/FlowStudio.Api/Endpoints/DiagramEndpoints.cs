using FlowStudio.Api.Data;
using FlowStudio.Api.DTOs;
using FlowStudio.Api.Services;
using Microsoft.EntityFrameworkCore;
namespace FlowStudio.Api.Endpoints;

public record Move(Guid TargetProjectId);
public static class DiagramEndpoints
{
    public static void MapDiagrams(this WebApplication app)
    {
        var api = app.MapGroup("/api/diagrams").RequireAuthorization();
        api.AddEndpointFilter(async (context, next) =>
        {
            try { return await next(context); }
            catch (DiagramFailure e) { return Results.Problem(e.Message, statusCode: e.Status); }
        });
        api.MapGet("/", async (DiagramService service, Guid? projectId, string? q, bool? archived) =>
            await service.Documents.Where(d => (!projectId.HasValue || d.ProjectId == projectId)
                    && (q == null || d.Title.Contains(q)) && (!archived.HasValue || d.Project!.IsArchived == archived))
                .OrderByDescending(d => d.UpdatedAt).ThenBy(d => d.Id)
                .Select(d => new { d.Id, d.Title, d.ProjectId, d.Description, d.UpdatedAt, d.IsStarred }).ToListAsync());
        api.MapGet("/previews", async (Guid[] ids, DiagramService service, CancellationToken cancellation) =>
        {
            if (ids.Length is < 1 or > 12) return Results.BadRequest();
            var previews = new List<DiagramPreview>();
            var rows = service.Documents.Where(d => ids.Contains(d.Id))
                .Select(d => new { d.Id, d.PagesJson }).AsAsyncEnumerable();
            await foreach (var row in rows.WithCancellation(cancellation))
                previews.Add(DiagramPreview.Create(row.Id, row.PagesJson));
            return Results.Ok(previews);
        });
        // A star changes personal organization only. Do not invalidate an editor's revision.
        api.MapPatch("/{id:guid}/star", async (Guid id, StarRequest input, DiagramService service) =>
            await service.Documents.Where(d => d.Id == id)
                .ExecuteUpdateAsync(s => s.SetProperty(d => d.IsStarred, input.IsStarred)) > 0
                ? Results.NoContent() : Results.NotFound());
        api.MapGet("/{id:guid}", async (Guid id, DiagramService service) => await service.Find(id) is { } d ? Results.Ok(d) : Results.NotFound());
        api.MapPost("/", async (DiagramWrite input, DiagramService service) =>
        {
            var doc = await service.Create(input);
            return Results.Created($"/api/diagrams/{doc.Id}", doc);
        });
        api.MapPut("/{id:guid}", async (Guid id, DiagramWrite input, DiagramService service) => Results.Ok(await service.Update(id, input)));
        api.MapPatch("/{id:guid}/move", async (Guid id, Move input, DiagramService service) =>
        {
            var doc = await service.Find(id);
            return doc == null ? Results.NotFound() : Results.Ok(await service.Update(id, new(doc.Title, doc.PagesJson, id, doc.Description, doc.UpdatedAt, input.TargetProjectId)));
        });
        api.MapDelete("/{id:guid}", async (Guid id, DiagramService service) => await service.Documents.Where(d => d.Id == id).ExecuteDeleteAsync() > 0 ? Results.NoContent() : Results.NotFound());
        api.MapGet("/{id:guid}/versions", async (Guid id, bool? summary, DiagramService service, AppDbContext db) =>
        {
            if (!await service.Documents.AnyAsync(d => d.Id == id)) return Results.NotFound();
            var versions = db.Versions.AsNoTracking().Where(v => v.DiagramId == id).OrderByDescending(v => v.VersionNumber);
            // Keep the full response for existing API clients. The editor requests a single snapshot on demand.
            if (summary == true)
                return Results.Ok(await versions.Select(v => new { v.Id, v.VersionNumber, v.CommitMessage, v.CreatedAt }).ToListAsync());
            return Results.Ok(await versions.ToListAsync());
        });
        api.MapGet("/{id:guid}/versions/{versionId:guid}", async (Guid id, Guid versionId, DiagramService service, AppDbContext db) =>
        {
            var version = await db.Versions.AsNoTracking().FirstOrDefaultAsync(v =>
                v.Id == versionId && v.DiagramId == id && service.Documents.Any(d => d.Id == v.DiagramId));
            return version == null ? Results.NotFound() : Results.Ok(version);
        });
        api.MapPost("/{id:guid}/versions", async (Guid id, VersionWrite input, DiagramService service) =>
            Results.Ok(await service.Snapshot(id, input.CommitMessage, input.ExpectedUpdatedAt)));
    }
}
