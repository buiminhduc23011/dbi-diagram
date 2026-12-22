using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace FlowStudio.Api.Data;

[DbContext(typeof(AppDbContext)), Migration("20261222000000_AddStars")]
public class AddStars : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.AddColumn<bool>("IsStarred", "Projects", nullable: false, defaultValue: false);
        m.AddColumn<bool>("IsStarred", "Diagrams", nullable: false, defaultValue: false);
    }

    protected override void Down(MigrationBuilder m) => m.Sql("""
        ALTER TABLE Projects DROP COLUMN IsStarred;
        ALTER TABLE Diagrams DROP COLUMN IsStarred;
        """);
}
