using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
namespace FlowStudio.Api.Data;

[DbContext(typeof(AppDbContext)), Migration("20260101000000_InitialSchema")]
public class InitialSchema : Migration
{
    protected override void Up(MigrationBuilder m) => m.Sql("""
        CREATE TABLE Diagrams (Id TEXT PRIMARY KEY, Title TEXT NOT NULL, Description TEXT, SchemaVersion TEXT NOT NULL, PagesJson TEXT NOT NULL, CreatedAt TEXT NOT NULL, UpdatedAt TEXT NOT NULL);
        CREATE TABLE Versions (Id TEXT PRIMARY KEY, DiagramId TEXT NOT NULL REFERENCES Diagrams(Id) ON DELETE CASCADE, VersionNumber INTEGER NOT NULL, CommitMessage TEXT NOT NULL, PagesJson TEXT NOT NULL, CreatedAt TEXT NOT NULL);
        CREATE UNIQUE INDEX IX_Versions_DiagramId_VersionNumber ON Versions(DiagramId,VersionNumber);
        """);
    protected override void Down(MigrationBuilder m) => m.Sql("DROP TABLE Versions; DROP TABLE Diagrams;");
}