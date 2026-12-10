using FlowStudio.Api.Data;
using FlowStudio.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace FlowStudio.Api.Services;

public record ProjectWrite(string Name, string? Description, string? Color, bool IsArchived = false);

// All operations take an explicit owner: callers must obtain it from a validated
// identity, never from the request body.
public sealed class ProjectService(AppDbContext db)
{
    public async Task<List<Project>> List(Guid ownerId, bool archived, string? query)
    {
        var projects = db.Projects.AsNoTracking().Where(p => p.OwnerId == ownerId && p.IsArchived == archived);
        if (!string.IsNullOrWhiteSpace(query))
        {
            var term = query.Trim();
            projects = projects.Where(p => p.Name.Contains(term) || (p.Description != null && p.Description.Contains(term)));
        }
        return await projects.OrderByDescending(p => p.UpdatedAt).ToListAsync();
    }

    public Task<Project?> Find(Guid ownerId, Guid id) =>
        db.Projects.AsNoTracking().FirstOrDefaultAsync(p => p.OwnerId == ownerId && p.Id == id);

    public async Task<Project> Create(Guid ownerId, ProjectWrite input)
    {
        Validate(input);
        var project = new Project { OwnerId = ownerId, Name = input.Name.Trim(), Description = Clean(input.Description), Color = input.Color?.Trim() ?? "#2563EB" };
        db.Projects.Add(project);
        await db.SaveChangesAsync();
        return project;
    }

    public async Task<Project?> Update(Guid ownerId, Guid id, ProjectWrite input)
    {
        Validate(input);
        var project = await db.Projects.FirstOrDefaultAsync(p => p.OwnerId == ownerId && p.Id == id);
        if (project is null) return null;
        project.Name = input.Name.Trim();
        project.Description = Clean(input.Description);
        project.Color = input.Color?.Trim() ?? "#2563EB";
        project.IsArchived = input.IsArchived;
        project.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return project;
    }

    public Task<int> Delete(Guid ownerId, Guid id) =>
        db.Projects.Where(p => p.OwnerId == ownerId && p.Id == id).ExecuteDeleteAsync();

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    private static void Validate(ProjectWrite input)
    {
        if (string.IsNullOrWhiteSpace(input.Name) || input.Name.Trim().Length > 150)
            throw new DiagramFailure(400, "Project name must contain 1–150 characters.");
        if (input.Description?.Length > 500)
            throw new DiagramFailure(400, "Project description must contain at most 500 characters.");
        if (input.Color is not null && !System.Text.RegularExpressions.Regex.IsMatch(input.Color, "^#[0-9a-fA-F]{6}$"))
            throw new DiagramFailure(400, "Project color must be a six-digit hex color.");
    }
}
