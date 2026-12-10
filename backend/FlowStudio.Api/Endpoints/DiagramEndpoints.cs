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
        api.MapGet("/", async (DiagramService service, Guid? projectId, string? q) => await service.Documents.Where(d => (!projectId.HasValue || d.ProjectId == projectId) && (q == null || d.Title.Contains(q))).AsNoTracking().OrderByDescending(d => d.UpdatedAt).Select(d => new { d.Id, d.Title, d.ProjectId, d.Description, d.UpdatedAt }).ToListAsync());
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
        api.MapGet("/{id:guid}/versions", async (Guid id, DiagramService service, AppDbContext db) => await service.Find(id) == null ? Results.NotFound() : Results.Ok(await db.Versions.AsNoTracking().Where(v => v.DiagramId == id).OrderByDescending(v => v.VersionNumber).ToListAsync()));
        api.MapPost("/{id:guid}/versions", async (Guid id, VersionWrite input, DiagramService service) => Results.Ok(await service.Snapshot(id, input.CommitMessage)));
    }
}
