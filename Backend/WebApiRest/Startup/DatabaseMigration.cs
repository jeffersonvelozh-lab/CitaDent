using Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace WebApiRest.Startup;

/// <summary>
/// Applies the pending migrations at startup, for a hosting that cannot run "dotnet ef". EF Core takes a lock in the
/// database, so two copies starting at once do not apply them twice. A migration that fails stops the start.
/// </summary>
public static class DatabaseMigration
{
    public static async Task MigrateDatabaseAsync(this WebApplication app, StartupOptions options)
    {
        if (!options.MigrateDatabase)
        {
            return;
        }

        await using var scope = app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<CitaDentDbContext>().Database.MigrateAsync();

        app.Logger.LogInformation("Database migrations are up to date.");
    }
}
