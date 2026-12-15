using Application.DemoData;
using Domain.Common;

namespace WebApiRest.Startup;

/// <summary>
/// Fills an empty database with fictitious data at startup, only in Development. "Seed:Demo:Password" turns it on
/// and is the password of every demo account. It is a secret, so it goes in user-secrets.
/// </summary>
public static class DemoDataSeeding
{
    public const string SectionName = "Seed:Demo";

    public static async Task SeedDemoDataAsync(this WebApplication app)
    {
        // Checked first: in any other environment the password changes nothing.
        if (!app.Environment.IsDevelopment())
        {
            return;
        }

        var password = app.Configuration.GetSection(SectionName)["Password"];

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
