using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
namespace FlowStudio.Api.Data;

[DbContext(typeof(AppDbContext)), Migration("20261210000001_AssignOwnership")]
public class AssignOwnership : Migration
{
    protected override void Up(MigrationBuilder m) => m.Sql("""
        CREATE TABLE PersonalTokens (Id TEXT PRIMARY KEY, UserId TEXT NOT NULL REFERENCES Users(Id) ON DELETE CASCADE, Name TEXT NOT NULL, Hash TEXT NOT NULL UNIQUE, CreatedAt TEXT NOT NULL);
        CREATE INDEX IX_PersonalTokens_UserId ON PersonalTokens(UserId);
        CREATE TABLE UserSessions (Id TEXT PRIMARY KEY, UserId TEXT NOT NULL REFERENCES Users(Id) ON DELETE CASCADE, CreatedAt TEXT NOT NULL);
        CREATE INDEX IX_UserSessions_UserId ON UserSessions(UserId);
        CREATE UNIQUE INDEX AK_Projects_OwnerId_Id ON Projects(OwnerId, Id);
        CREATE TEMP TABLE LegacyOwner AS SELECT COALESCE(
            (SELECT Id FROM Users WHERE Role='Admin' AND AuthProvider='Local' ORDER BY CreatedAt LIMIT 1),
            '00000000-0000-4000-8000-000000000001') AS Id;
        INSERT INTO Users(Id, AuthProvider, DisplayName, Role, Status, SecurityStamp, CreatedAt)
            SELECT Id, 'Local','System Admin','Admin','Active',hex(randomblob(16)),CURRENT_TIMESTAMP FROM LegacyOwner
            WHERE EXISTS(SELECT 1 FROM Diagrams) AND NOT EXISTS(SELECT 1 FROM Users WHERE Users.Id=LegacyOwner.Id);
        INSERT INTO Projects SELECT '00000000-0000-4000-8000-000000000002',Id,'Legacy Diagrams',NULL,'#2563EB',0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
            FROM LegacyOwner WHERE EXISTS(SELECT 1 FROM Diagrams);
        ALTER TABLE Diagrams RENAME TO LegacyDiagrams;
        CREATE TABLE Diagrams (Id TEXT PRIMARY KEY, Title TEXT NOT NULL, Description TEXT, SchemaVersion TEXT NOT NULL,
            PagesJson TEXT NOT NULL, CreatedAt TEXT NOT NULL, UpdatedAt TEXT NOT NULL, OwnerId TEXT NOT NULL REFERENCES Users(Id) ON DELETE CASCADE,
            ProjectId TEXT NOT NULL, FOREIGN KEY(OwnerId,ProjectId) REFERENCES Projects(OwnerId,Id) ON DELETE CASCADE);
        INSERT INTO Diagrams SELECT d.*,o.Id,'00000000-0000-4000-8000-000000000002' FROM LegacyDiagrams d CROSS JOIN LegacyOwner o;
        ALTER TABLE Versions RENAME TO LegacyVersions;
        CREATE TABLE Versions (Id TEXT PRIMARY KEY, DiagramId TEXT NOT NULL REFERENCES Diagrams(Id) ON DELETE CASCADE,
            VersionNumber INTEGER NOT NULL, CommitMessage TEXT NOT NULL, PagesJson TEXT NOT NULL, CreatedAt TEXT NOT NULL);
        INSERT INTO Versions SELECT * FROM LegacyVersions;
        DROP TABLE LegacyVersions;
        DROP TABLE LegacyDiagrams;
        DROP TABLE LegacyOwner;
        CREATE UNIQUE INDEX IX_Versions_DiagramId_VersionNumber ON Versions(DiagramId,VersionNumber);
        CREATE INDEX IX_Diagrams_Owner_Project_Updated ON Diagrams(OwnerId,ProjectId,UpdatedAt DESC);
        """);
    protected override void Down(MigrationBuilder m) => throw new NotSupportedException("Restore the pre-upgrade backup to roll back ownership.");
}
