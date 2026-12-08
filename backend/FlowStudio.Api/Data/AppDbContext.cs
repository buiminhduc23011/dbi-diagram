using FlowStudio.Api.Models;
using Microsoft.EntityFrameworkCore;
namespace FlowStudio.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<DiagramDocument> Diagrams => Set<DiagramDocument>();
    public DbSet<DiagramVersion> Versions => Set<DiagramVersion>();
    protected override void ConfigureConventions(ModelConfigurationBuilder builder)
    {
        builder.Properties<DateTime>().HaveConversion<UtcTimestamp>();
    }
    protected override void OnModelCreating(ModelBuilder m)
    {
        m.Entity<DiagramDocument>().Property(x => x.Title).HasMaxLength(200);
        m.Entity<DiagramDocument>().Property(x => x.UpdatedAt).IsConcurrencyToken();
        m.Entity<DiagramVersion>().Property(x => x.CommitMessage).HasMaxLength(300);
        m.Entity<DiagramVersion>().HasIndex(x => new { x.DiagramId, x.VersionNumber }).IsUnique();
        m.Entity<DiagramVersion>().HasOne<DiagramDocument>().WithMany().HasForeignKey(x => x.DiagramId).OnDelete(DeleteBehavior.Cascade);
    }
}
public class UtcTimestamp() : Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime, DateTime>(v => v.ToUniversalTime(), v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
