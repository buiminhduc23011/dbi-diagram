using FlowStudio.Api.Data;
using FlowStudio.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace FlowStudio.Api.Services;

public static class AdminSeeder
{
    public static async Task<User> EnsureAdmin(AppDbContext db, IConfiguration configuration)
    {
        var username = configuration["Auth:DefaultAdmin:Username"] ?? "ducne";
        var existing = await db.Users.SingleOrDefaultAsync(u => u.Username == username);
        if (existing is not null) return existing;

        var user = await db.Users.SingleOrDefaultAsync(u => u.Username == null && u.AuthProvider == "Local" && u.PasswordHash == null) ?? new User
        {
            Username = username,
            AuthProvider = "Local",
            DisplayName = "System Admin",
            Role = "Admin"
        };
        user.PasswordHash = new PasswordHasher<User>().HashPassword(user, configuration["Auth:DefaultAdmin:Password"] ?? "202699");
        user.Username = username;
        if (db.Entry(user).State == EntityState.Detached) db.Users.Add(user);
        await db.SaveChangesAsync();
        return user;
    }
}
