using System.Collections.Concurrent;
using System.Security.Claims;
using System.Text.Json;
using FlowStudio.Api.Data;
using FlowStudio.Api.Endpoints;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
namespace FlowStudio.Api.Hubs;

[Authorize]
public class DiagramHub(AppDbContext db) : Hub
{
    static readonly ConcurrentDictionary<string, (Guid User, Guid Session, Action Abort)> Connections = new();
    public static void Disconnect(Guid id)
    {
        foreach (var c in Connections.Values.Where(c => c.User == id)) c.Abort();
    }
    public static void DisconnectSession(Guid session)
    {
        foreach (var c in Connections.Values.Where(c => c.Session == session)) c.Abort();
    }
    async Task<bool> Active()
    {
        var session = Guid.Parse(Context.User!.FindFirstValue("session")!);
        return await db.UserSessions.AnyAsync(s => s.Id == session && s.UserId == Context.User!.UserId() && s.CreatedAt > DateTime.UtcNow.AddDays(-30));
    }
    public override async Task OnConnectedAsync()
    {
        Connections[Context.ConnectionId] = (Context.User!.UserId(), Guid.Parse(Context.User!.FindFirstValue("session")!), Context.Abort);
        if (!await Active()) Context.Abort();
        await base.OnConnectedAsync();
    }
    public override Task OnDisconnectedAsync(Exception? error)
    {
        Connections.TryRemove(Context.ConnectionId, out _);
        return base.OnDisconnectedAsync(error);
    }
    async Task Check(Guid id)
    {
        if (!await Active() || !await db.Diagrams.AnyAsync(d => d.Id == id && d.OwnerId == Context.User!.UserId())) throw new HubException("Forbidden");
    }
    string Group(Guid id) => $"{Context.User!.UserId()}:{id}";
    public async Task Join(Guid diagramId) { await Check(diagramId); await Groups.AddToGroupAsync(Context.ConnectionId, Group(diagramId)); }
    public Task Leave(Guid diagramId) => Groups.RemoveFromGroupAsync(Context.ConnectionId, Group(diagramId));
    public async Task Cursor(Guid diagramId, string page, double x, double y) { await Check(diagramId); await Clients.OthersInGroup(Group(diagramId)).SendAsync("Cursor", Context.ConnectionId, page, x, y); }
    public async Task Delta(Guid diagramId, string page, JsonElement delta) { await Check(diagramId); await Clients.OthersInGroup(Group(diagramId)).SendAsync("Delta", page, delta); }
}
