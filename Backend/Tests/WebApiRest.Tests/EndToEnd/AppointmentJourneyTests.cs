using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace WebApiRest.Tests.EndToEnd;

/// <summary>
/// End-to-end journey of the API, only through HTTP and with tokens from the login (no data saved straight
/// into the database and no tokens issued by the tests): the Admin prepares the catalog, Reception registers a
/// patient, books the first free time and cancels it. Each step uses the ids the previous ones returned.
/// It asks for Wednesday, December 4, 2030, because the API runs on the real clock. All data is fictitious.
/// </summary>
public class AppointmentJourneyTests(CitaDentApiFactory factory) : IClassFixture<CitaDentApiFactory>
{
    private const string Day = "2030-12-04";

    [Fact]
    public async Task Reception_CanScheduleAndCancel_AFullAppointment()
    {
        // 1. The Admin created at startup (Seed:Admin) logs in and prepares the catalog.
        var admin = await LogInAsync(CitaDentApiFactory.SeedAdminEmail, CitaDentApiFactory.SeedAdminPassword, "Admin");

        var procedureId = await CreateAsync(admin, "/api/procedures", new
        {
            name = "Limpieza dental",
            durationMinutes = 30,
            basePrice = 25m
        });
        var chairId = await CreateAsync(admin, "/api/chairs", new { name = "Sillón 1" });
        var dentistId = await CreateAsync(admin, "/api/dentists", new
        {
            email = "carla.mora@citadent.test",
            password = "Clave-Segura-123",
            firstName = "Carla",
            lastName = "Mora",
            licenseNumber = "LIC-E2E-001"
        });

        var schedule = await admin.PutAsJsonAsync($"/api/dentists/{dentistId}/schedule", new[]
        {
            new { day = "Wednesday", start = "08:00", end = "12:00" }
        });
        Assert.Equal(HttpStatusCode.OK, schedule.StatusCode);

        // 2. Reception logs in with its real password and registers a patient.
        var reception = await LogInAsync(CitaDentApiFactory.ActiveEmail, CitaDentApiFactory.Password, "Reception");

        var patientId = await CreateAsync(reception, "/api/patients", new
        {
            documentType = "Cedula",
            documentNumber = "1712345675",
            firstName = "Lucía",
            lastName = "Andrade",
            birthDate = "1992-07-15",
            phone = "0000000001"
        });

        // 3. Reception asks for the free times and books the first one, in its first free chair.
        var freeBefore = await GetAvailabilityAsync(reception, dentistId, procedureId);
        var firstSlot = freeBefore[0];
        var startsAt = firstSlot.GetProperty("startsAt").GetDateTimeOffset();
        var freeChair = firstSlot.GetProperty("freeChairs")[0];
        Assert.Equal(chairId, freeChair.GetProperty("id").GetGuid());
        Assert.Equal(new DateTimeOffset(2030, 12, 4, 8, 0, 0, TimeSpan.FromHours(-5)), startsAt);

        var booking = await reception.PostAsJsonAsync("/api/appointments", new
        {
            patientId,
            dentistId,
            chairId,
            procedureId,
            startsAt
        });
        Assert.Equal(HttpStatusCode.Created, booking.StatusCode);
        var appointment = await ReadAsync(booking);
        var appointmentId = appointment.GetProperty("id").GetGuid();
        Assert.Equal("Scheduled", appointment.GetProperty("status").GetString());
        Assert.Equal(startsAt.AddMinutes(30), appointment.GetProperty("endsAt").GetDateTimeOffset());

        // 4. The agenda shows it with the names, and that time is no longer offered.
        var scheduled = await GetAgendaItemAsync(reception, appointmentId);
        Assert.Equal("Scheduled", scheduled.GetProperty("status").GetString());
        Assert.Equal("Lucía Andrade", scheduled.GetProperty("patientName").GetString());
        Assert.Equal("Carla Mora", scheduled.GetProperty("dentistName").GetString());
        Assert.Equal("Sillón 1", scheduled.GetProperty("chairName").GetString());
        Assert.Equal("Limpieza dental", scheduled.GetProperty("procedureName").GetString());

        var freeWhileBooked = await GetAvailabilityAsync(reception, dentistId, procedureId);
        Assert.DoesNotContain(freeWhileBooked, s => s.GetProperty("startsAt").GetDateTimeOffset() == startsAt);

        // 5. Reception cancels it: the agenda shows it cancelled and the time is offered again.
        var cancel = await reception.PostAsJsonAsync(
            $"/api/appointments/{appointmentId}/cancel", new { reason = "El paciente pidió otro día" });
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);
        Assert.Equal("Cancelled", (await ReadAsync(cancel)).GetProperty("status").GetString());

        var cancelled = await GetAgendaItemAsync(reception, appointmentId);
        Assert.Equal("Cancelled", cancelled.GetProperty("status").GetString());
        Assert.Equal("El paciente pidió otro día", cancelled.GetProperty("cancelReason").GetString());

        var freeAfterCancelling = await GetAvailabilityAsync(reception, dentistId, procedureId);
        Assert.Contains(freeAfterCancelling, s => s.GetProperty("startsAt").GetDateTimeOffset() == startsAt);
    }

    [Fact]
    public async Task Scheduling_WithoutLoggingIn_Returns401()
    {
        var response = await factory.CreateClient().PostAsJsonAsync("/api/appointments", new
        {
            patientId = Guid.NewGuid(),
            dentistId = Guid.NewGuid(),
            chairId = Guid.NewGuid(),
            procedureId = Guid.NewGuid(),
            startsAt = $"{Day}T08:00:00-05:00"
        });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    private async Task<HttpClient> LogInAsync(string email, string password, string expectedRole)
    {
        var response = await factory.CreateClient().PostAsJsonAsync("/api/auth/login", new { email, password });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var login = await ReadAsync(response);
        Assert.Equal(expectedRole, login.GetProperty("role").GetString());

        return factory.CreateClientWithToken(login.GetProperty("accessToken").GetString()!);
    }

    private static async Task<Guid> CreateAsync(HttpClient client, string url, object body)
    {
        var response = await client.PostAsJsonAsync(url, body);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await ReadAsync(response)).GetProperty("id").GetGuid();
    }

    private static async Task<List<JsonElement>> GetAvailabilityAsync(HttpClient client, Guid dentistId, Guid procedureId)
    {
        var response = await client.GetAsync(
            $"/api/appointments/availability?dentistId={dentistId}&procedureId={procedureId}&day={Day}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await ReadAsync(response)).EnumerateArray().ToList();
    }

    private static async Task<JsonElement> GetAgendaItemAsync(HttpClient client, Guid appointmentId)
    {
        var response = await client.GetAsync($"/api/appointments?from={Day}&to={Day}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return Assert.Single(
            (await ReadAsync(response)).EnumerateArray(),
            item => item.GetProperty("id").GetGuid() == appointmentId);
    }

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();
}
