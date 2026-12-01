using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Domain.Patients;
using Domain.Procedures;
using Domain.Scheduling;
using Domain.Users;
using Infrastructure.Persistence;
using Infrastructure.Tests;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace WebApiRest.Tests.DemoData;

/// <summary>
/// In Development, the API fills an empty database with demo data at startup (Seed:Demo:Password). Each test has its
/// own database, with the migrations applied and no clinic data. Development also reads the developer's settings
/// and user-secrets, so before any start that may write, <see cref="StartAsync"/> checks that the test's own
/// connection wins. All data is fictitious.
/// </summary>
public sealed class DemoDataSeedingTests : IDisposable
{
    private const string Password = "Clave-Demo-2026";
    private const string ReceptionEmail = "recepcion.demo@citadent.test";
    private const string DentistEmail = "valeria.demo@citadent.test";

    private readonly PostgresFixture _database = new();

    public DemoDataSeedingTests()
    {
        // The fixture saves a patient and a procedure for other tests; here the clinic must be empty.
        using var context = _database.CreateContext();
        context.Set<Patient>().ExecuteDelete();
        context.Set<Procedure>().ExecuteDelete();
    }

    public void Dispose() => _database.Dispose();

    private sealed record Counts(int Users, int Dentists, int Chairs, int Procedures, int Patients);

    // The fixture's own user is the only record before the seeding.
    private static readonly Counts Empty = new(Users: 1, Dentists: 0, Chairs: 0, Procedures: 0, Patients: 0);
    private static readonly Counts Seeded = new(Users: 5, Dentists: 3, Chairs: 2, Procedures: 8, Patients: 12);

    private async Task<Counts> CountAsync()
    {
        await using var context = _database.CreateContext();

        return new Counts(
            await context.Set<User>().CountAsync(),
            await context.Set<Dentist>().CountAsync(),
            await context.Set<Chair>().CountAsync(),
            await context.Set<Procedure>().CountAsync(),
            await context.Set<Patient>().CountAsync());
    }

    private sealed class Api(string connectionString, string environment, string demoPassword)
        : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment(environment);
            builder.UseSetting("ConnectionStrings:Default", connectionString);
            builder.UseSetting("Jwt:SigningKey", CitaDentApiFactory.SigningKey);
            builder.UseSetting("Jwt:Issuer", CitaDentApiFactory.Issuer);
            builder.UseSetting("Jwt:Audience", CitaDentApiFactory.Audience);

            // Blank values win over the developer's user-secrets too, so no admin is created here.
            builder.UseSetting("Seed:Admin:Email", "");
            builder.UseSetting("Seed:Admin:FullName", "");
            builder.UseSetting("Seed:Admin:Password", "");
            builder.UseSetting("Seed:Demo:Password", demoPassword);
        }
    }

    // Starts the API with both seedings off and checks that it only sees this test's settings.
    private async Task AssertOnlyTheTestDatabaseIsUsedAsync(string environment)
    {
        await using var api = new Api(_database.ConnectionString, environment, demoPassword: "");
        using var scope = api.Services.CreateScope();

        var configuration = scope.ServiceProvider.GetRequiredService<IConfiguration>();
        var context = scope.ServiceProvider.GetRequiredService<CitaDentDbContext>();

        await using var expected = _database.CreateContext();
        Assert.Equal(_database.ConnectionString, configuration.GetConnectionString("Default"));
        Assert.Equal(expected.Database.GetDbConnection().Database, context.Database.GetDbConnection().Database);
        Assert.Equal("", configuration["Seed:Admin:Email"]);
        Assert.Equal("", configuration["Seed:Admin:FullName"]);
        Assert.Equal("", configuration["Seed:Admin:Password"]);
        Assert.Equal("", configuration["Seed:Demo:Password"]);
    }

    /// <summary>Starts the API, after checking that it cannot write to another database.</summary>
    private async Task<Api> StartAsync(string environment = "Development", string demoPassword = Password)
    {
        await AssertOnlyTheTestDatabaseIsUsedAsync(environment);

        var api = new Api(_database.ConnectionString, environment, demoPassword);
        try
        {
            api.CreateClient().Dispose();
            return api;
        }
        catch
        {
            await api.DisposeAsync();
            throw;
        }
    }

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();

    private static async Task<JsonElement> GetAsync(HttpClient client, string url)
    {
        var response = await client.GetAsync(url);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await ReadAsync(response);
    }

    private static async Task<HttpClient> LogInAsync(Api api, string email, string expectedRole)
    {
        var client = api.CreateClient();

        var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password = Password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var body = await ReadAsync(login);
        Assert.Equal(expectedRole, body.GetProperty("role").GetString());

        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", body.GetProperty("accessToken").GetString());
        return client;
    }

    // A Wednesday after today at the clinic, when the three dentists work.
    private static DateOnly NextWednesday()
    {
        var day = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(1);

        while (day.DayOfWeek != DayOfWeek.Wednesday)
        {
            day = day.AddDays(1);
        }

        return day;
    }

    [Fact]
    public async Task Development_UsesTheTestSettings_NotTheOnesOfTheDeveloper()
    {
        await AssertOnlyTheTestDatabaseIsUsedAsync("Development");

        Assert.Equal(Empty, await CountAsync());
    }

    [Fact]
    public async Task Development_OnAnEmptyDatabase_ReceptionCanBookWithTheDemoData()
    {
        await using var api = await StartAsync();

        Assert.Equal(Seeded, await CountAsync());

        var reception = await LogInAsync(api, ReceptionEmail, "Reception");
        var dentists = await GetAsync(reception, "/api/dentists");
        var procedures = await GetAsync(reception, "/api/procedures");
        var patients = await GetAsync(reception, "/api/patients");
        Assert.Equal(3, dentists.GetArrayLength());

        var dentistId = dentists[0].GetProperty("id").GetGuid();
        var procedureId = procedures[0].GetProperty("id").GetGuid();
        var slots = await GetAsync(
            reception,
            $"/api/appointments/availability?dentistId={dentistId}&procedureId={procedureId}&day={NextWednesday():yyyy-MM-dd}");
        Assert.NotEqual(0, slots.GetArrayLength());
        Assert.Equal(2, slots[0].GetProperty("freeChairs").GetArrayLength());

        var booking = await reception.PostAsJsonAsync("/api/appointments", new
        {
            patientId = patients.GetProperty("items")[0].GetProperty("id").GetGuid(),
            dentistId,
            chairId = slots[0].GetProperty("freeChairs")[0].GetProperty("id").GetGuid(),
            procedureId,
            startsAt = slots[0].GetProperty("startsAt").GetString()
        });

        Assert.Equal(HttpStatusCode.Created, booking.StatusCode);
    }

    [Fact]
    public async Task Development_ADemoDentistCanLogIn()
    {
        await using var api = await StartAsync();

        var dentist = await LogInAsync(api, DentistEmail, "Dentist");

        Assert.Equal(3, (await GetAsync(dentist, "/api/dentists")).GetArrayLength());
    }

    [Fact]
    public async Task Development_StartingAgain_DoesNotRepeatAnything()
    {
        await using (await StartAsync())
        {
            Assert.Equal(Seeded, await CountAsync());
        }

        await using var again = await StartAsync();

        Assert.Equal(Seeded, await CountAsync());
    }

    [Theory]
    [InlineData("Testing")]
    [InlineData("Staging")]
    [InlineData("Production")]
    public async Task OutsideDevelopment_CreatesNothing_EvenWithAPassword(string environment)
    {
        await using var api = await StartAsync(environment);

        Assert.Equal(Empty, await CountAsync());
    }

    [Fact]
    public async Task Development_WithoutAPassword_StartsAndCreatesNothing()
    {
        await using var api = await StartAsync(demoPassword: "");

        Assert.Equal(HttpStatusCode.OK, (await api.CreateClient().GetAsync("/health")).StatusCode);
        Assert.Equal(Empty, await CountAsync());
    }

    [Fact]
    public async Task Development_WithAShortPassword_DoesNotStart()
    {
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => StartAsync(demoPassword: "corta"));

        Assert.Contains("Seed:Demo", ex.Message);
        Assert.Equal(Empty, await CountAsync());
    }
}
