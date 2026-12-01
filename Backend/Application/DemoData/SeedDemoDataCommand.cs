namespace Application.DemoData;

/// <summary>The password shared by every demo account, read from configuration (Seed:Demo:Password).</summary>
public sealed record SeedDemoDataCommand(string Password);
