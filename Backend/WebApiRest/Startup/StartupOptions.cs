namespace WebApiRest.Startup;

/// <summary>
/// What the API does to the database at startup, besides creating the initial admin. Everything is off unless the
/// configuration asks for it. It is read and checked before touching the database, so a typo changes nothing.
/// </summary>
public sealed record StartupOptions(bool MigrateDatabase, bool DemoDataEnabled, string? DemoDataPassword)
{
    public const string MigrateKey = "Database:MigrateOnStartup";
    public const string DemoDataEnabledKey = "Seed:Demo:Enabled";
    public const string DemoDataPasswordKey = "Seed:Demo:Password";

    public static StartupOptions ReadFrom(IConfiguration configuration)
    {
        var options = new StartupOptions(
            ReadFlag(configuration, MigrateKey),
            ReadFlag(configuration, DemoDataEnabledKey),
            configuration[DemoDataPasswordKey]);

        if (options.DemoDataEnabled && string.IsNullOrEmpty(options.DemoDataPassword))
        {
            throw new InvalidOperationException(
                $"{DemoDataPasswordKey} is required when {DemoDataEnabledKey} is true.");
        }

        return options;
    }

    // Blank means "not configured": docker compose passes an empty value for a variable that is not set.
    private static bool ReadFlag(IConfiguration configuration, string key)
    {
        var value = configuration[key];

        if (string.IsNullOrWhiteSpace(value))
        {
            return false;
        }

        return bool.TryParse(value, out var flag)
            ? flag
            : throw new InvalidOperationException($"{key} must be true or false.");
    }
}
