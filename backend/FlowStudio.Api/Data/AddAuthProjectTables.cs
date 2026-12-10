using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace FlowStudio.Api.Data;

// This migration only introduces the new tables. Ownership is intentionally
// not assigned until the migration and authorization cutover are implemented.
[DbContext(typeof(AppDbContext)), Migration("20261210000000_AddAuthProjectTables")]
public class AddAuthProjectTables : Migration
{
    protected override void Up(MigrationBuilder m) => m.Sql("""
        CREATE TABLE Users (
          Id TEXT NOT NULL PRIMARY KEY, AuthProvider TEXT NOT NULL, GoogleSub TEXT,
          Username TEXT, Email TEXT, PasswordHash TEXT, DisplayName TEXT NOT NULL,
          AvatarUrl TEXT, Role TEXT NOT NULL, Status TEXT NOT NULL, BlockedReason TEXT,
          BlockedAt TEXT, SecurityStamp TEXT NOT NULL, CreatedAt TEXT NOT NULL, LastLoginAt TEXT
        );
        CREATE UNIQUE INDEX IX_Users_GoogleSub ON Users(GoogleSub);
        CREATE UNIQUE INDEX IX_Users_Username ON Users(Username);
        CREATE UNIQUE INDEX IX_Users_Email ON Users(Email);
        CREATE TABLE Projects (
          Id TEXT NOT NULL PRIMARY KEY, OwnerId TEXT NOT NULL REFERENCES Users(Id) ON DELETE CASCADE,
          Name TEXT NOT NULL, Description TEXT, Color TEXT NOT NULL, IsArchived INTEGER NOT NULL,
          CreatedAt TEXT NOT NULL, UpdatedAt TEXT NOT NULL
        );
        CREATE INDEX IX_Projects_OwnerId_IsArchived_UpdatedAt ON Projects(OwnerId, IsArchived, UpdatedAt);
        CREATE TABLE BlockedEmails (
          Id TEXT NOT NULL PRIMARY KEY, Email TEXT NOT NULL, Reason TEXT,
          BlockedByAdminId TEXT NOT NULL REFERENCES Users(Id) ON DELETE RESTRICT, CreatedAt TEXT NOT NULL
        );
        CREATE UNIQUE INDEX IX_BlockedEmails_Email ON BlockedEmails(Email);
        CREATE INDEX IX_BlockedEmails_BlockedByAdminId ON BlockedEmails(BlockedByAdminId);
        CREATE TABLE AdminAuditLogs (
          Id TEXT NOT NULL PRIMARY KEY, AdminId TEXT NOT NULL REFERENCES Users(Id) ON DELETE RESTRICT,
          Action TEXT NOT NULL, TargetUserId TEXT, TargetEmail TEXT, Reason TEXT, CreatedAt TEXT NOT NULL
        );
        CREATE INDEX IX_AdminAuditLogs_AdminId ON AdminAuditLogs(AdminId);
        """);
    protected override void Down(MigrationBuilder m) => m.Sql("""
        DROP TABLE AdminAuditLogs;
        DROP TABLE BlockedEmails;
        DROP TABLE Projects;
        DROP TABLE Users;
        """);
}
