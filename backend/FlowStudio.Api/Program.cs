using FlowStudio.Api.Data;
using FlowStudio.Api.DTOs;
using FlowStudio.Api.Endpoints;
using FlowStudio.Api.Hubs;
using Microsoft.EntityFrameworkCore;
using FlowStudio.Api.Services;
using FlowStudio.Api.Mcp;
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddDbContext<AppDbContext>(o => o.UseSqlite(builder.Configuration.GetConnectionString("FlowStudio") ?? "Data Source=flow-studio.db"));
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins("http://localhost:5173").AllowAnyMethod().AllowAnyHeader().AllowCredentials()));
builder.Services.AddSignalR();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddSingleton<DiagramValidator>();
builder.Services.AddScoped<DiagramService>();
var mcpEnabled = builder.Configuration.GetValue("Mcp:Enabled", true);
if (mcpEnabled)
    builder.Services.AddMcpServer().WithHttpTransport(o => o.Stateless = true).WithTools<DiagramTools>();
var app = builder.Build();
using (var scope = app.Services.CreateScope()) scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.Migrate();
if (app.Environment.IsDevelopment()) { app.UseSwagger(); app.UseSwaggerUI(); }
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseCors();
if (mcpEnabled)
{
    app.UseWhen(c => c.Request.Path.StartsWithSegments("/mcp"), branch => branch.Use(McpAccess.Check));
    app.MapMcp("/mcp");
}
app.MapDiagrams();
app.MapHub<DiagramHub>("/hubs/diagram");
app.Run();
