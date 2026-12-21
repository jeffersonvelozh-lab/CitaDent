using Application.DemoData;
using Domain.Common;

namespace WebApiRest.Startup;

/// <summary>
/// Fills an empty database with fictitious data at startup. "Seed:Demo:Password" is the password of every demo
/// account; in Development it is enough to turn this on. Anywhere else "Seed:Demo:Enabled" must be true too, so
/// demo data never appears by accident. The password is a secret: user-secrets or an environment variable.
/// </summary>
public static class DemoDataSeeding
{
    public const string SectionName = "Seed:Demo";

    public static async Task SeedDemoDataAsync(this WebApplication app, StartupOptions options)
    {
        // Checked first: outside Development the password alone changes nothing.
        if (!app.Environment.IsDevelopment() && !options.DemoDataEnabled)
        {
            return;
        }

        var password = options.DemoDataPassword;

        if (string.IsNullOrEmpty(password))
        {
            app.Logger.LogWarning("Demo data not seeded: {Section}:Password is not configured.", SectionName);
            return;
        }

        await using var scope = app.Services.CreateAsyncScope();
        var handler = scope.ServiceProvider.GetRequiredService<SeedDemoDataHandler>();

        SeedDemoDataResult result;
        try
        {
            result = await handler.HandleAsync(new SeedDemoDataCommand(password));
        }
        catch (DomainException ex)
        {
            // Stops the start, like a bad initial admin configuration.
            throw new InvalidOperationException($"Invalid {SectionName} configuration or data: {ex.Message}", ex);
        }

        switch (result)
        {
            case SeedDemoDataResult.Created:
                app.Logger.LogInformation("Demo data created.");
                break;
            case SeedDemoDataResult.EmailAlreadyInUse:
                app.Logger.LogWarning("Demo data not seeded: another user already has the email of a demo account.");
                break;
            case SeedDemoDataResult.DataAlreadyExists:
                app.Logger.LogInformation("Demo data not seeded: the database already has clinic data.");
                break;
        }
    }
}
