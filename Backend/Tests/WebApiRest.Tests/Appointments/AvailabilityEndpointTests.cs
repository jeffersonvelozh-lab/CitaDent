using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Domain.Users;

namespace WebApiRest.Tests.Appointments;

/// <summary>
/// Integration tests of GET /api/appointments/availability. Each test creates its own dentist (Mondays
/// 08:00-10:00), chair and 30-minute procedure through the API, and asks for Monday, December 2, 2030, because the
/// API runs on the real clock. The chairs of every test share the database, so each test only looks for its own.
/// All data is fictitious.
/// </summary>
public class AvailabilityEndpointTests(CitaDentApiFactory factory) : IClassFixture<CitaDentApiFactory>
{
    private const string Url = "/api/appointments/availability";
    private const string Monday = "2030-12-02";

    private static readonly string[] WholeMorning = ["08:00", "08:15", "08:30", "08:45", "09:00", "09:15", "09:30"];

    private readonly HttpClient _admin = factory.CreateClientWithToken(UserRole.Admin);

    // Booking stores who did it, and that column references users, so this one is a real user.
    private readonly HttpClient _reception = factory.CreateClientForUser(factory.ActiveUser);

    private sealed record Scenario(Guid DentistId, Guid ProcedureId, Guid ChairId, string ChairName);

    private static string MondayAt(string time) => $"{Monday}T{time}:00-05:00";

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();

    private static async Task<Guid> CreateAsync(HttpClient client, string url, object body)
    {
        var response = await client.PostAsJsonAsync(url, body);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await ReadAsync(response)).GetProperty("id").GetGuid();
    }

    private async Task<Guid> NewDentistAsync()
    {
        var id = await CreateAsync(_admin, "/api/dentists", new
        {
            email = $"dentist-{Guid.NewGuid():N}@citadent.test",
            password = "Clave-Segura-123",
            firstName = "Carla",
            lastName = "Mora",
            licenseNumber = $"LIC-{Guid.NewGuid():N}"[..20]
        });

        var schedule = await _admin.PutAsJsonAsync($"/api/dentists/{id}/schedule", new[]
        {
            new { day = "Monday", start = "08:00", end = "10:00" }
        });
        Assert.Equal(HttpStatusCode.OK, schedule.StatusCode);

        return id;
    }

    private async Task<Scenario> NewScenarioAsync()
    {
        var procedureId = await CreateAsync(_admin, "/api/procedures", new
        {
            name = $"Limpieza {Guid.NewGuid():N}",
            durationMinutes = 30,
            basePrice = 25m
        });
        var chairName = $"Sillon {Guid.NewGuid():N}";
        var chairId = await CreateAsync(_admin, "/api/chairs", new { name = chairName });

        return new Scenario(await NewDentistAsync(), procedureId, chairId, chairName);
    }

    private async Task<Guid> BookAsync(Guid dentistId, Guid procedureId, Guid chairId, string startsAt)
    {
        var patientId = await CreateAsync(_reception, "/api/patients", new
        {
            documentType = "Passport",
            documentNumber = $"P{Guid.NewGuid():N}"[..12].ToUpperInvariant(),
            firstName = "Ana",
            lastName = "Pérez",
            birthDate = "1990-05-20"
        });

        return await CreateAsync(
            _reception, "/api/appointments", new { patientId, dentistId, chairId, procedureId, startsAt });
    }

    private static string Query(object dentistId, object procedureId, string day = Monday) =>
        $"{Url}?dentistId={dentistId}&procedureId={procedureId}&day={day}";

    private async Task<List<JsonElement>> GetAsync(Scenario s, string day = Monday, HttpClient? client = null)
    {
        var response = await (client ?? _reception).GetAsync(Query(s.DentistId, s.ProcedureId, day));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await ReadAsync(response)).EnumerateArray().ToList();
    }

    private async Task AssertValidationAsync(string url)
    {
        var response = await _reception.GetAsync(url);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("VALIDATION", (await ReadAsync(response)).GetProperty("code").GetString());
    }

    // The start as a clinic time (UTC-5), which is how a person reads it.
    private static string StartOf(JsonElement slot) =>
        TimeOnly.FromDateTime(slot.GetProperty("startsAt").GetDateTimeOffset().ToOffset(TimeSpan.FromHours(-5)).DateTime)
            .ToString("HH:mm");

    private static List<string> Starts(IEnumerable<JsonElement> slots) => slots.Select(StartOf).ToList();

    private static bool HasFreeChair(JsonElement slot, Guid chairId) =>
        slot.GetProperty("freeChairs").EnumerateArray().Any(chair => chair.GetProperty("id").GetGuid() == chairId);

    // 200

    [Fact]
    public async Task Get_Returns200WithTheSlotsInUtcAndTheirFreeChairs()
    {
        var s = await NewScenarioAsync();

        var slots = await GetAsync(s);

        Assert.Equal(WholeMorning, Starts(slots));
        Assert.Equal("2030-12-02T13:00:00+00:00", slots[0].GetProperty("startsAt").GetString());
        Assert.Equal("2030-12-02T13:30:00+00:00", slots[0].GetProperty("endsAt").GetString()); // RN-01
        var chair = Assert.Single(
            slots[0].GetProperty("freeChairs").EnumerateArray(),
            c => c.GetProperty("id").GetGuid() == s.ChairId);
        Assert.Equal(s.ChairName, chair.GetProperty("name").GetString());
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Reception)]
    [InlineData(UserRole.Dentist)]
    public async Task Get_AsAnyRole_Returns200(UserRole role)
    {
        var s = await NewScenarioAsync();

        var slots = await GetAsync(s, client: factory.CreateClientWithToken(role));

        Assert.Equal(WholeMorning, Starts(slots));
    }

    [Fact]
    public async Task Get_AnOfferedSlotCanBeBooked_IsNoLongerOffered_AndComesBackWhenCancelled()
    {
        var s = await NewScenarioAsync();

        // Books exactly what the response offers, as the booking screen will do.
        var offered = (await GetAsync(s))[0];
        Assert.Equal("08:00", StartOf(offered));
        var chairId = offered.GetProperty("freeChairs")[0].GetProperty("id").GetGuid();
        var appointmentId = await BookAsync(
            s.DentistId, s.ProcedureId, chairId, offered.GetProperty("startsAt").GetString()!);

        // 08:15 overlaps the appointment too (RN-02); 08:30 is back to back (RN-04).
        Assert.Equal(WholeMorning[2..], Starts(await GetAsync(s)));

        var cancel = await _reception.PostAsJsonAsync(
            $"/api/appointments/{appointmentId}/cancel", new { reason = "El paciente viaja" });
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);

        Assert.Equal(WholeMorning, Starts(await GetAsync(s)));
    }

    [Fact]
    public async Task Get_WhenAnotherDentistUsesTheChair_DoesNotOfferThatChair_RN03()
    {
        var s = await NewScenarioAsync();
        // Another chair stays free, so these times are still offered.
        await CreateAsync(_admin, "/api/chairs", new { name = $"Sillon {Guid.NewGuid():N}" });
        await BookAsync(await NewDentistAsync(), s.ProcedureId, s.ChairId, MondayAt("08:30"));

        var slots = await GetAsync(s);

        Assert.Equal(WholeMorning, Starts(slots));
        Assert.Equal(
            ["08:00", "09:00", "09:15", "09:30"], // 08:00 and 09:00 are back to back (RN-04).
            Starts(slots.Where(slot => HasFreeChair(slot, s.ChairId))));
    }

    [Fact]
    public async Task Get_LeavesOutTheTimesOfABlockCreatedThroughTheApi_RN05()
    {
        var s = await NewScenarioAsync();
        await CreateAsync(_reception, "/api/schedule-blocks", new
        {
            dentistId = s.DentistId,
            startsAt = MondayAt("08:00"),
            endsAt = MondayAt("09:00"),
            reason = "Curso"
        });

        Assert.Equal(["09:00", "09:15", "09:30"], Starts(await GetAsync(s)));
    }

    [Theory]
    [InlineData("2020-12-07")] // A Monday in the past.
    [InlineData("2030-12-03")] // A Tuesday: the dentist does not work.
    public async Task Get_OfAPastDayOrOneWithoutWork_ReturnsAnEmptyList(string day)
    {
        Assert.Empty(await GetAsync(await NewScenarioAsync(), day));
    }

    // 400

    [Theory]
    [InlineData("dentistId")]
    [InlineData("procedureId")]
    [InlineData("day")]
    public async Task Get_WithAMissingOrEmptyParameter_Returns400Validation(string parameter)
    {
        var s = await NewScenarioAsync();
        var values = new Dictionary<string, string>
        {
            ["dentistId"] = s.DentistId.ToString(),
            ["procedureId"] = s.ProcedureId.ToString(),
            ["day"] = Monday
        };

        string UrlWithValues() => $"{Url}?{string.Join('&', values.Select(v => $"{v.Key}={v.Value}"))}";

        values[parameter] = string.Empty;
        await AssertValidationAsync(UrlWithValues());

        values.Remove(parameter);
        await AssertValidationAsync(UrlWithValues());
    }

    [Theory]
    [InlineData("dentistId")]
    [InlineData("procedureId")]
    public async Task Get_WithoutAnId_SaysWhichOneIsMissing(string parameter)
    {
        var other = parameter == "dentistId" ? "procedureId" : "dentistId";

        var response = await _reception.GetAsync($"{Url}?{other}={Guid.CreateVersion7()}&day={Monday}");

        // Not "the dentist 00000000-... does not exist".
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var error = Assert.Single((await ReadAsync(response)).GetProperty("errors").EnumerateObject());
        Assert.Equal(parameter, error.Name, ignoreCase: true);
    }

    [Fact]
    public async Task Get_WithAMalformedId_Returns400Validation()
    {
        var s = await NewScenarioAsync();

        await AssertValidationAsync(Query("not-a-guid", s.ProcedureId));
        await AssertValidationAsync(Query(s.DentistId, "not-a-guid"));
    }

    [Theory]
    [InlineData("02/12/2030")] // Not yyyy-MM-dd.
    [InlineData("2030-02-30")] // Does not exist.
    [InlineData("9999-12-31")] // The last day of the calendar.
    public async Task Get_WithAnInvalidDay_Returns400Validation(string day)
    {
        var s = await NewScenarioAsync();

        await AssertValidationAsync(Query(s.DentistId, s.ProcedureId, day));
    }

    [Fact]
    public async Task Get_WithAnUnknownDentistOrProcedure_Returns400Validation()
    {
        var s = await NewScenarioAsync();

        await AssertValidationAsync(Query(Guid.CreateVersion7(), s.ProcedureId));
        await AssertValidationAsync(Query(s.DentistId, Guid.CreateVersion7()));
    }

    [Theory]
    [InlineData("dentists")]
    [InlineData("procedures")]
    public async Task Get_WithAnInactiveDentistOrProcedure_Returns400Validation(string resource)
    {
        var s = await NewScenarioAsync();
        var id = resource == "dentists" ? s.DentistId : s.ProcedureId;
        var deactivate = await _admin.PostAsync($"/api/{resource}/{id}/deactivate", null);
        Assert.Equal(HttpStatusCode.NoContent, deactivate.StatusCode);

        await AssertValidationAsync(Query(s.DentistId, s.ProcedureId));
    }

    // 401

    [Fact]
    public async Task Get_WithoutToken_Returns401()
    {
        var response = await factory.CreateClient().GetAsync(Query(Guid.CreateVersion7(), Guid.CreateVersion7()));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
