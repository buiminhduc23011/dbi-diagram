using FlowStudio.Api.Models;
using Microsoft.EntityFrameworkCore;
namespace FlowStudio.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    [DbFunction("json_array_length", IsBuiltIn = true)]
    public static int PageCount(string json) => throw new NotSupportedException();
    public DbSet<DiagramDocument> Diagrams => Set<DiagramDocument>();
    public DbSet<DiagramVersion> Versions => Set<DiagramVersion>();
    public DbSet<PersonalToken> PersonalTokens => Set<PersonalToken>();
    public DbSet<UserSession> UserSessions => Set<UserSession>();
    public DbSet<User> Users => Set<User>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<BlockedEmail> BlockedEmails => Set<BlockedEmail>();
    public DbSet<AdminAuditLog> AdminAuditLogs => Set<AdminAuditLog>();
    protected override void ConfigureConventions(ModelConfigurationBuilder builder)
    {
        builder.Properties<DateTime>().HaveConversion<UtcTimestamp>();
    }
    protected override void OnModelCreating(ModelBuilder m)
    {
        m.Entity<PersonalToken>().HasOne<User>().WithMany().HasForeignKey(t => t.UserId);
        m.Entity<PersonalToken>().HasIndex(t => t.Hash).IsUnique();
        m.Entity<UserSession>().HasOne<User>().WithMany().HasForeignKey(x => x.UserId);
        m.Entity<User>().HasIndex(x => x.GoogleSub).IsUnique();
        m.Entity<User>().HasIndex(x => x.Username).IsUnique();
        m.Entity<User>().HasIndex(x => x.Email).IsUnique();
        m.Entity<User>().Property(x => x.Username).HasMaxLength(100);
        m.Entity<User>().Property(x => x.Email).HasMaxLength(256);
        m.Entity<User>().Property(x => x.DisplayName).HasMaxLength(150);
        m.Entity<User>().Property(x => x.AvatarUrl).HasMaxLength(500);
        m.Entity<User>().Property(x => x.BlockedReason).HasMaxLength(500);
        m.Entity<Project>().Property(x => x.Name).HasMaxLength(150);
        m.Entity<Project>().Property(x => x.Description).HasMaxLength(500);
        m.Entity<Project>().Property(x => x.Color).HasMaxLength(20);
        m.Entity<Project>().HasIndex(x => new { x.OwnerId, x.IsArchived, x.UpdatedAt });
        m.Entity<Project>().HasOne<User>().WithMany().HasForeignKey(x => x.OwnerId).OnDelete(DeleteBehavior.Cascade);
        m.Entity<BlockedEmail>().HasIndex(x => x.Email).IsUnique();
        m.Entity<BlockedEmail>().HasOne<User>().WithMany().HasForeignKey(x => x.BlockedByAdminId).OnDelete(DeleteBehavior.Restrict);
        m.Entity<AdminAuditLog>().HasOne<User>().WithMany().HasForeignKey(x => x.AdminId).OnDelete(DeleteBehavior.Restrict);
        m.Entity<Project>().HasAlternateKey(p => new { p.OwnerId, p.Id });
        m.Entity<DiagramDocument>().HasOne(x => x.Project).WithMany().HasForeignKey(x => new { x.OwnerId, x.ProjectId }).HasPrincipalKey(p => new { p.OwnerId, p.Id });
        m.Entity<DiagramDocument>().HasIndex(d => new { d.OwnerId, d.ProjectId, d.UpdatedAt });
        m.Entity<DiagramDocument>().Property(x => x.Title).HasMaxLength(200);
        m.Entity<DiagramDocument>().Property(x => x.UpdatedAt).IsConcurrencyToken();
        m.Entity<DiagramVersion>().Property(x => x.CommitMessage).HasMaxLength(300);
        m.Entity<DiagramVersion>().HasIndex(x => new { x.DiagramId, x.VersionNumber }).IsUnique();
        m.Entity<DiagramVersion>().HasOne<DiagramDocument>().WithMany().HasForeignKey(x => x.DiagramId).OnDelete(DeleteBehavior.Cascade);
    }
}
public class UtcTimestamp() : Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime, DateTime>(v => v.ToUniversalTime(), v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
