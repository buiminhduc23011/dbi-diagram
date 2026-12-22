using FlowStudio.Api.Data;
using FlowStudio.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace FlowStudio.Api.Services;

public static class AdminSeeder
{
    public static async Task<User> EnsureAdmin(AppDbContext db, IConfiguration configuration, bool development)
    {
        var username = configuration["Auth:DefaultAdmin:Username"] ?? "ducne";
        var existing = await db.Users.SingleOrDefaultAsync(u => u.Username == username);
        if (existing is not null) return existing;

        var password = configuration["Auth:DefaultAdmin:Password"];
        if (string.IsNullOrWhiteSpace(password))
        {
            if (!development)
                throw new InvalidOperationException("Set Auth__DefaultAdmin__Password before creating the initial administrator.");
            password = "202699";
        }
        var user = await db.Users.SingleOrDefaultAsync(u => u.Username == null && u.AuthProvider == "Local" && u.PasswordHash == null) ?? new User
        {
            Username = username,
            AuthProvider = "Local",
            DisplayName = "System Admin",
            Role = "Admin"
        };
        user.PasswordHash = new PasswordHasher<User>().HashPassword(user, password);
        user.Username = username;
        if (db.Entry(user).State == EntityState.Detached) db.Users.Add(user);
        await db.SaveChangesAsync();
        return user;
    }
}
