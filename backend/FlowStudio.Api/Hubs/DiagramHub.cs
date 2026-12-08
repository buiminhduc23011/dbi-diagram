using Microsoft.AspNetCore.SignalR;
using System.Text.Json;
namespace FlowStudio.Api.Hubs;

public class DiagramHub : Hub
{
    public Task Join(Guid diagramId) => Groups.AddToGroupAsync(Context.ConnectionId, diagramId.ToString());
    public Task Leave(Guid diagramId) => Groups.RemoveFromGroupAsync(Context.ConnectionId, diagramId.ToString());
    public Task Cursor(Guid diagramId, string page, double x, double y) => Clients.OthersInGroup(diagramId.ToString()).SendAsync("Cursor", Context.ConnectionId, page, x, y);
    public Task Delta(Guid diagramId, string page, JsonElement delta) => Clients.OthersInGroup(diagramId.ToString()).SendAsync("Delta", page, delta);
}