using System.ComponentModel;
using FlowStudio.Api.Data;
using FlowStudio.Api.DTOs;
using FlowStudio.Api.Services;
using Microsoft.EntityFrameworkCore;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace FlowStudio.Api.Mcp;

// Project-level tools so an agent can organise its own workspace instead of
// asking the user to create a project and move diagrams by hand.
[McpServerToolType]
public sealed class ProjectTools(ProjectService projects, DiagramService diagrams, AppDbContext db, IConfiguration configuration)
{
    private string BaseUrl => (configuration["Mcp:PublicBaseUrl"] ?? "http://localhost:5173").TrimEnd('/');
    private string ProjectLink(Guid id) => $"{BaseUrl}/projects/{id}";
    private string DiagramLink(Guid id) => $"{BaseUrl}/?diagram={id}";

    [McpServerTool(Name = "list_projects", ReadOnly = true), Description("List the authenticated user's projects with their IDs, names, colors and diagram counts. Use a projectId from this list when creating or moving a diagram.")]
    public async Task<object> ListProjects(string? q = null, bool includeArchived = false)
    {
        var owner = diagrams.Owner;
        var query = db.Projects.AsNoTracking().Where(p => p.OwnerId == owner && (includeArchived || !p.IsArchived));
        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim();
            query = query.Where(p => p.Name.Contains(term) || (p.Description != null && p.Description.Contains(term)));
        }
        var list = await query.OrderByDescending(p => p.UpdatedAt).Select(p => new
        {
            p.Id,
            p.Name,
            p.Description,
            p.Color,
            p.IsArchived,
            p.UpdatedAt,
            diagramCount = db.Diagrams.Count(d => d.OwnerId == owner && d.ProjectId == p.Id)
        }).ToListAsync();
        return list.Select(p => new { p.Id, p.Name, p.Description, p.Color, p.IsArchived, p.UpdatedAt, p.diagramCount, url = ProjectLink(p.Id) });
    }

    [McpServerTool(Name = "create_project", Destructive = false), Description("Create a project owned by the authenticated user. Pass its id to create_diagram or move_diagram to place diagrams inside it. The color is an optional six-digit hex value such as #2563EB.")]
    public Task<object> CreateProject(string name,
        [Description("Optional short description, up to 500 characters.")] string? description = null,
        [Description("Optional six-digit hex color, for example #2563EB.")] string? color = null) => Run(async () =>
    {
        var project = await projects.Create(diagrams.Owner, new ProjectWrite(name, description, color));
        return new { project.Id, project.Name, project.Description, project.Color, project.IsArchived, project.UpdatedAt, diagramCount = 0, url = ProjectLink(project.Id) };
    });

    [McpServerTool(Name = "update_project", Destructive = true), Description("Update a project's name, description, color or archived state. Call list_projects first and pass the current values you are not changing, because the supplied values replace the stored ones.")]
    public Task<object> UpdateProject(Guid id, string name, string? description = null, string? color = null, bool isArchived = false) => Run(async () =>
    {
        var project = await projects.Update(diagrams.Owner, id, new ProjectWrite(name, description, color, isArchived))
            ?? throw new McpException("Project not found.");
        return new { project.Id, project.Name, project.Description, project.Color, project.IsArchived, project.UpdatedAt, url = ProjectLink(project.Id) };
    });

    [McpServerTool(Name = "move_diagram", Destructive = true), Description("Move an existing diagram into a project. Use list_projects to obtain the target projectId. The diagram's pages, title and updatedAt are preserved.")]
    public Task<object> MoveDiagram(Guid id, Guid projectId) => Run(async () =>
    {
        var doc = await diagrams.Find(id) ?? throw new McpException("Diagram not found.");
        var project = await projects.Find(diagrams.Owner, projectId) ?? throw new McpException("Project not found.");
        var updated = await diagrams.Update(id, new DiagramWrite(doc.Title, doc.PagesJson, id, doc.Description, doc.UpdatedAt, projectId));
        return new { updated.Id, updated.Title, projectId = project.Id, project = project.Name, updated.UpdatedAt, url = DiagramLink(id) };
    });

    private static async Task<object> Run(Func<Task<object>> action)
    {
        try { return await action(); }
        catch (DiagramFailure e) { throw new McpException(e.Message); }
    }
}
