using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Domain.Patients;
using Domain.Scheduling;
using Domain.Users;

namespace WebApiRest.Tests.Clinical;

/// <summary>Integration tests of /api/patients/{id}/odontogram. All data is fictitious.</summary>
public class OdontogramEndpointTests : IClassFixture<CitaDentApiFactory>
{
    private readonly CitaDentApiFactory _factory;
    private readonly Dentist _dentist;
    private readonly HttpClient _client;

    public OdontogramEndpointTests(CitaDentApiFactory factory)
    {
        _factory = factory;

        // The author of an entry must exist, so this dentist is saved with its user.
        var user = User.Create($"dentist-{Guid.NewGuid():N}@citadent.test", "Carla Mora", "hash", UserRole.Dentist);
        _dentist = Dentist.Create(user.Id, "Carla", "Mora", $"LIC-{Guid.NewGuid():N}"[..20]);
        factory.SaveInDatabase(user, _dentist);
        _client = factory.CreateClientForUser(user);
    }

    private static readonly object Caries = new { tooth = 16, surface = "Occlusal", condition = "Caries" };

    private static string Url(Guid patientId) => $"/api/patients/{patientId}/odontogram";

    private static string EntriesUrl(Guid patientId) => $"{Url(patientId)}/entries";

    private Guid SavePatient()
    {
        var patient = Patient.Create(
            DocumentType.Passport,
            $"P{Guid.NewGuid():N}"[..12].ToUpperInvariant(),
            "Lucía",
            "Andrade",
            new DateOnly(1990, 3, 15),
            new DateOnly(2026, 12, 28));
        _factory.SaveInDatabase(patient);
        return patient.Id;
    }

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();

    private static async Task AssertProblemAsync(HttpResponseMessage response, HttpStatusCode status, string code)
    {
        Assert.Equal(status, response.StatusCode);
        Assert.Equal(code, (await ReadAsync(response)).GetProperty("code").GetString());
    }

    [Fact]
    public async Task Post_Returns201WithTheEntrySignedByTheDentistOfTheToken()
    {
        var patientId = SavePatient();
        var before = DateTimeOffset.UtcNow;

        // A dentist or a date in the body is ignored.
        var response = await _client.PostAsJsonAsync(EntriesUrl(patientId), new
        {
            tooth = 16,
            surface = "Occlusal",
            condition = "Caries",
            dentistId = Guid.CreateVersion7(),
            recordedAt = "2020-01-01T00:00:00Z"
        });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.EndsWith(Url(patientId), response.Headers.Location!.ToString());
        var body = await ReadAsync(response);
        Assert.Equal(16, body.GetProperty("tooth").GetInt32());
        Assert.Equal("Occlusal", body.GetProperty("surface").GetString());
        Assert.Equal("Caries", body.GetProperty("condition").GetString());
        Assert.Equal(_dentist.Id, body.GetProperty("dentistId").GetGuid());
        Assert.Equal("Carla Mora", body.GetProperty("dentistName").GetString());
        Assert.InRange(body.GetProperty("recordedAt").GetDateTimeOffset(), before, DateTimeOffset.UtcNow);
    }

    [Theory]
    [InlineData(UserRole.Reception)]
    [InlineData(UserRole.Dentist)]
    [InlineData(UserRole.Admin)]
    public async Task Get_AsAnyRole_ReturnsTheCurrentStateAndTheWholeHistory(UserRole role)
    {
        // RN-14: caries, then a restoration on the same surface.
        var patientId = SavePatient();
        await _client.PostAsJsonAsync(EntriesUrl(patientId), Caries);
        await _client.PostAsJsonAsync(
            EntriesUrl(patientId), new { tooth = 16, surface = "Occlusal", condition = "Restoration" });
        await _client.PostAsJsonAsync(EntriesUrl(patientId), new { tooth = 16, condition = "Crown" });

        var response = await _factory.CreateClientWithToken(role).GetAsync(Url(patientId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync(response);
        Assert.Equal(patientId, body.GetProperty("patientId").GetGuid());
        Assert.Equal(["Crown", "Restoration"], Conditions(body, "current"));
        Assert.Equal(["Caries", "Restoration", "Crown"], Conditions(body, "history"));
        Assert.Equal(JsonValueKind.Null, body.GetProperty("current")[0].GetProperty("surface").ValueKind);

        static IEnumerable<string?> Conditions(JsonElement odontogram, string list) =>
            odontogram.GetProperty(list).EnumerateArray().Select(e => e.GetProperty("condition").GetString());
    }

    [Fact]
    public async Task Get_WhenNothingWasRecorded_Returns200WithEmptyLists()
    {
        var response = await _client.GetAsync(Url(SavePatient()));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync(response);
        Assert.Equal(0, body.GetProperty("current").GetArrayLength());
        Assert.Equal(0, body.GetProperty("history").GetArrayLength());
    }

    [Theory]
    [InlineData(19)]
    [InlineData(56)]
    public async Task Post_WithAToothOutsideTheFdiChart_Returns422Rn13(int tooth)
    {
        var response = await _client.PostAsJsonAsync(
            EntriesUrl(SavePatient()), new { tooth, surface = "Occlusal", condition = "Caries" });

        await AssertProblemAsync(response, HttpStatusCode.UnprocessableEntity, "RN-13");
    }

    [Theory]
    [InlineData("""{ "surface": "Occlusal", "condition": "Caries" }""")]
    [InlineData("""{ "tooth": 16, "surface": "Occlusal" }""")]
    [InlineData("""{ "tooth": 16, "surface": "Palatal", "condition": "Caries" }""")]
    [InlineData("""{ "tooth": 16, "surface": "Occlusal", "condition": "Broken" }""")]
    [InlineData("""{ "tooth": 16, "condition": "Caries" }""")]
    [InlineData("""{ "tooth": 16, "surface": "Occlusal", "condition": "Missing" }""")]
    public async Task Post_WithMissingOrInvalidData_Returns400Validation(string json)
    {
        var response = await _client.PostAsync(
            EntriesUrl(SavePatient()), new StringContent(json, Encoding.UTF8, "application/json"));

        await AssertProblemAsync(response, HttpStatusCode.BadRequest, "VALIDATION");
    }

    [Fact]
    public async Task AnUnknownPatient_Returns404()
    {
        var patientId = Guid.CreateVersion7();

        await AssertProblemAsync(await _client.GetAsync(Url(patientId)), HttpStatusCode.NotFound, "NOT-FOUND");
        await AssertProblemAsync(
            await _client.PostAsJsonAsync(EntriesUrl(patientId), Caries), HttpStatusCode.NotFound, "NOT-FOUND");
    }

    [Theory]
    [InlineData(UserRole.Reception)]
    [InlineData(UserRole.Admin)]
    public async Task Post_WhenNotADentist_Returns403AndSavesNothing(UserRole role)
    {
        var patientId = SavePatient();

        var response = await _factory.CreateClientWithToken(role).PostAsJsonAsync(EntriesUrl(patientId), Caries);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var body = await ReadAsync(await _client.GetAsync(Url(patientId)));
        Assert.Equal(0, body.GetProperty("history").GetArrayLength());
    }

    [Fact]
    public async Task WithoutToken_Returns401()
    {
        var patientId = SavePatient();
        var anonymous = _factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync(Url(patientId))).StatusCode);
        Assert.Equal(
            HttpStatusCode.Unauthorized, (await anonymous.PostAsJsonAsync(EntriesUrl(patientId), Caries)).StatusCode);
    }
}
