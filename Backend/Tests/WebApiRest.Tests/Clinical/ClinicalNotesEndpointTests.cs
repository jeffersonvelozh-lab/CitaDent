using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Domain.Appointments;
using Domain.Patients;
using Domain.Procedures;
using Domain.Scheduling;
using Domain.Users;

namespace WebApiRest.Tests.Clinical;

/// <summary>Integration tests of /api/patients/{id}/clinical-notes. All data is fictitious.</summary>
public class ClinicalNotesEndpointTests : IClassFixture<CitaDentApiFactory>
{
    private const string NoteText = "Caries en la pieza 16. Se indica resina.";

    private readonly CitaDentApiFactory _factory;
    private readonly Dentist _dentist;
    private readonly HttpClient _client;

    public ClinicalNotesEndpointTests(CitaDentApiFactory factory)
    {
        _factory = factory;

        // The author of a note must exist, so this dentist is saved with its user.
        var user = User.Create($"dentist-{Guid.NewGuid():N}@citadent.test", "Carla Mora", "hash", UserRole.Dentist);
        _dentist = Dentist.Create(user.Id, "Carla", "Mora", $"LIC-{Guid.NewGuid():N}"[..20]);
        _dentist.SetWeeklySchedule(Enum.GetValues<DayOfWeek>()
            .Select(day => new WorkingHours(day, new TimeOnly(8, 0), new TimeOnly(18, 0)))
            .ToList());
        factory.SaveInDatabase(user, _dentist);
        _client = factory.CreateClientForUser(user);
    }

    private static string Url(Guid patientId) => $"/api/patients/{patientId}/clinical-notes";

    private Guid SavePatient() => SaveNewPatient().Id;

    private Patient SaveNewPatient()
    {
        var patient = Patient.Create(
            DocumentType.Passport,
            $"P{Guid.NewGuid():N}"[..12].ToUpperInvariant(),
            "Lucía",
            "Andrade",
            new DateOnly(1990, 3, 15),
            new DateOnly(2026, 12, 28));
        _factory.SaveInDatabase(patient);
        return patient;
    }

    private async Task AddNoteAsync(Guid patientId, string text = NoteText)
    {
        var response = await _client.PostAsJsonAsync(Url(patientId), new { text });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();

    private static async Task AssertProblemAsync(HttpResponseMessage response, HttpStatusCode status, string code)
    {
        Assert.Equal(status, response.StatusCode);
        Assert.Equal(code, (await ReadAsync(response)).GetProperty("code").GetString());
    }

    [Fact]
    public async Task Post_Returns201WithTheNoteSignedByTheDentistOfTheToken()
    {
        var patientId = SavePatient();
        var before = DateTimeOffset.UtcNow;

        // A dentist or a date in the body is ignored.
        var response = await _client.PostAsJsonAsync(
            Url(patientId),
            new { text = NoteText, dentistId = Guid.CreateVersion7(), writtenAt = "2020-01-01T00:00:00Z" });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.EndsWith(Url(patientId), response.Headers.Location!.ToString());
        var body = await ReadAsync(response);
        Assert.Equal(patientId, body.GetProperty("patientId").GetGuid());
        Assert.Equal(_dentist.Id, body.GetProperty("dentistId").GetGuid());
        Assert.Equal("Carla Mora", body.GetProperty("dentistName").GetString());
        Assert.Equal(NoteText, body.GetProperty("text").GetString());
        Assert.InRange(body.GetProperty("writtenAt").GetDateTimeOffset(), before, DateTimeOffset.UtcNow);
    }

    [Theory]
    [InlineData(UserRole.Dentist)]
    [InlineData(UserRole.Admin)]
    public async Task Get_AsClinicalRole_ReturnsAPageNewestFirst(UserRole role)
    {
        var patientId = SavePatient();
        await AddNoteAsync(patientId, "Primera");
        await AddNoteAsync(patientId, "Segunda");
        await AddNoteAsync(patientId, "Tercera");

        var response = await _factory.CreateClientWithToken(role).GetAsync($"{Url(patientId)}?page=1&pageSize=2");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync(response);
        Assert.Equal(
            ["Tercera", "Segunda"],
            body.GetProperty("items").EnumerateArray().Select(n => n.GetProperty("text").GetString()));
        Assert.Equal(3, body.GetProperty("totalCount").GetInt32());
        Assert.Equal(2, body.GetProperty("totalPages").GetInt32());
    }

    [Fact]
    public async Task Get_AsReception_Returns403Rn15WithoutTheNotes()
    {
        var patientId = SavePatient();
        await AddNoteAsync(patientId);

        var response = await _factory.CreateClientWithToken(UserRole.Reception).GetAsync(Url(patientId));

        await AssertProblemAsync(response, HttpStatusCode.Forbidden, "RN-15");
        Assert.DoesNotContain("Caries", await response.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData(UserRole.Reception)]
    [InlineData(UserRole.Admin)]
    public async Task Post_WhenNotADentist_Returns403AndSavesNothing(UserRole role)
    {
        var patientId = SavePatient();

        var response = await _factory.CreateClientWithToken(role)
            .PostAsJsonAsync(Url(patientId), new { text = NoteText });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var body = await ReadAsync(await _client.GetAsync(Url(patientId)));
        Assert.Equal(0, body.GetProperty("totalCount").GetInt32());
    }

    [Fact]
    public async Task Post_WithoutAValidText_Returns400Validation()
    {
        var url = Url(SavePatient());

        foreach (var body in new object[] { new { }, new { text = "   " }, new { text = new string('a', 4001) } })
        {
            await AssertProblemAsync(
                await _client.PostAsJsonAsync(url, body), HttpStatusCode.BadRequest, "VALIDATION");
        }
    }

    [Theory]
    [InlineData("page=0")]
    [InlineData("pageSize=101")]
    [InlineData("page=abc")]
    public async Task Get_WithAnInvalidPage_Returns400Validation(string query)
    {
        var response = await _client.GetAsync($"{Url(SavePatient())}?{query}");

        await AssertProblemAsync(response, HttpStatusCode.BadRequest, "VALIDATION");
    }

    [Fact]
    public async Task AnUnknownPatient_Returns404()
    {
        var url = Url(Guid.CreateVersion7());

        await AssertProblemAsync(await _client.GetAsync(url), HttpStatusCode.NotFound, "NOT-FOUND");
        await AssertProblemAsync(
            await _client.PostAsJsonAsync(url, new { text = NoteText }), HttpStatusCode.NotFound, "NOT-FOUND");
    }

    [Fact]
    public async Task WithoutToken_Returns401()
    {
        var url = Url(SavePatient());
        var anonymous = _factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync(url)).StatusCode);
        Assert.Equal(
            HttpStatusCode.Unauthorized, (await anonymous.PostAsJsonAsync(url, new { text = NoteText })).StatusCode);
    }

    // About an appointment

    // Monday, December 7, 2026, 09:00 at the clinic.
    private static readonly DateTimeOffset Visit = new(2026, 12, 7, 9, 0, 0, TimeSpan.FromHours(-5));

    private Guid SaveAppointment(Patient patient, bool completed = true)
    {
        var zone = TimeZoneInfo.CreateCustomTimeZone("ecuador-test", TimeSpan.FromHours(-5), "Ecuador", "Ecuador");
        var chair = Chair.Create($"Sillon {Guid.NewGuid():N}");
        var procedure = Procedure.Create($"Limpieza {Guid.NewGuid():N}", null, 30, 25m);
        var appointment = Appointment.Schedule(
            patient, _dentist, chair, procedure, Visit, _factory.ActiveUser.Id, new SchedulingContext(zone, [], []));
        if (completed)
        {
            appointment.Complete();
        }

        _factory.SaveInDatabase(chair, procedure, appointment);
        return appointment.Id;
    }

    [Fact]
    public async Task Post_AboutACompletedAppointment_Returns201_AndTheListTellsWhenItWas()
    {
        var patient = SaveNewPatient();
        var appointmentId = SaveAppointment(patient);
        await AddNoteAsync(patient.Id, "Sin consulta");

        var response = await _client.PostAsJsonAsync(Url(patient.Id), new { text = NoteText, appointmentId });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = await ReadAsync(response);
        Assert.Equal(appointmentId, created.GetProperty("appointmentId").GetGuid());
        Assert.Equal(Visit, created.GetProperty("appointmentStartsAt").GetDateTimeOffset());

        var items = (await ReadAsync(await _client.GetAsync(Url(patient.Id)))).GetProperty("items");
        Assert.Equal(appointmentId, items[0].GetProperty("appointmentId").GetGuid());
        Assert.Equal(Visit, items[0].GetProperty("appointmentStartsAt").GetDateTimeOffset());
        Assert.Equal(JsonValueKind.Null, items[1].GetProperty("appointmentId").ValueKind);
        Assert.Equal(JsonValueKind.Null, items[1].GetProperty("appointmentStartsAt").ValueKind);
    }

    [Fact]
    public async Task Post_AboutAnAppointmentThatIsNotCompleted_Returns400Validation()
    {
        var patient = SaveNewPatient();
        var appointmentId = SaveAppointment(patient, completed: false);

        var response = await _client.PostAsJsonAsync(Url(patient.Id), new { text = NoteText, appointmentId });

        await AssertProblemAsync(response, HttpStatusCode.BadRequest, "VALIDATION");
    }

    [Fact]
    public async Task Post_AboutTheAppointmentOfAColleague_Returns400Validation()
    {
        var patient = SaveNewPatient();
        var appointmentId = SaveAppointment(patient);
        var user = User.Create($"dentist-{Guid.NewGuid():N}@citadent.test", "Andrés Vega", "hash", UserRole.Dentist);
        _factory.SaveInDatabase(user, Dentist.Create(user.Id, "Andrés", "Vega", $"LIC-{Guid.NewGuid():N}"[..20]));

        var response = await _factory.CreateClientForUser(user)
            .PostAsJsonAsync(Url(patient.Id), new { text = NoteText, appointmentId });

        await AssertProblemAsync(response, HttpStatusCode.BadRequest, "VALIDATION");
    }

    [Fact]
    public async Task Post_AboutAnUnknownAppointmentOrOneOfAnotherPatient_Returns404()
    {
        var url = Url(SavePatient());
        var ofAnotherPatient = SaveAppointment(SaveNewPatient());

        foreach (var appointmentId in new[] { Guid.CreateVersion7(), ofAnotherPatient })
        {
            await AssertProblemAsync(
                await _client.PostAsJsonAsync(url, new { text = NoteText, appointmentId }),
                HttpStatusCode.NotFound,
                "NOT-FOUND");
        }
    }
}
