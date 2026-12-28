using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Domain.Patients;
using Domain.Users;

namespace WebApiRest.Tests.Clinical;

/// <summary>Integration tests of /api/patients/{id}/medical-history. All data is fictitious.</summary>
public class MedicalHistoryEndpointTests(CitaDentApiFactory factory) : IClassFixture<CitaDentApiFactory>
{
    private readonly HttpClient _dentist = factory.CreateClientWithToken(UserRole.Dentist);

    private static readonly object FullHistory = new
    {
        bloodType = "ONegative",
        allergies = "Penicilina",
        medicalConditions = "Hipertensión",
        currentMedications = "Losartán",
        observations = "Ansiedad en consulta"
    };

    private static string Url(Guid patientId) => $"/api/patients/{patientId}/medical-history";

    private Guid SavePatient()
    {
        var patient = Patient.Create(
            DocumentType.Passport,
            $"P{Guid.NewGuid():N}"[..12].ToUpperInvariant(),
            "Lucía",
            "Andrade",
            new DateOnly(1990, 3, 15),
            new DateOnly(2026, 12, 28));
        factory.SaveInDatabase(patient);
        return patient.Id;
    }

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();

    private static async Task AssertProblemAsync(HttpResponseMessage response, HttpStatusCode status, string code)
    {
        Assert.Equal(status, response.StatusCode);
        Assert.Equal(code, (await ReadAsync(response)).GetProperty("code").GetString());
    }

    [Theory]
    [InlineData(UserRole.Dentist)]
    [InlineData(UserRole.Admin)]
    public async Task Get_AsClinicalRole_ReturnsWhatTheDentistSaved(UserRole role)
    {
        var patientId = SavePatient();

        var saved = await _dentist.PutAsJsonAsync(Url(patientId), FullHistory);
        var response = await factory.CreateClientWithToken(role).GetAsync(Url(patientId));

        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync(response);
        Assert.Equal(patientId, body.GetProperty("patientId").GetGuid());
        Assert.Equal("ONegative", body.GetProperty("bloodType").GetString());
        Assert.Equal("Penicilina", body.GetProperty("allergies").GetString());
        Assert.Equal("Hipertensión", body.GetProperty("medicalConditions").GetString());
        Assert.Equal("Losartán", body.GetProperty("currentMedications").GetString());
        Assert.Equal("Ansiedad en consulta", body.GetProperty("observations").GetString());
        Assert.Equal(body.GetRawText(), (await ReadAsync(saved)).GetRawText());
    }

    [Fact]
    public async Task Get_WhenNothingWasRecorded_Returns200WithEmptyFields()
    {
        var patientId = SavePatient();

        var response = await _dentist.GetAsync(Url(patientId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync(response);
        Assert.Equal(patientId, body.GetProperty("patientId").GetGuid());
        Assert.Equal(JsonValueKind.Null, body.GetProperty("bloodType").ValueKind);
        Assert.Equal(JsonValueKind.Null, body.GetProperty("allergies").ValueKind);
    }

    [Fact]
    public async Task Put_ASecondTime_ReplacesTheWholeHistory()
    {
        var patientId = SavePatient();
        await _dentist.PutAsJsonAsync(Url(patientId), FullHistory);

        var response = await _dentist.PutAsJsonAsync(Url(patientId), new { allergies = "Látex", observations = "  " });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync(await _dentist.GetAsync(Url(patientId)));
        Assert.Equal("Látex", body.GetProperty("allergies").GetString());
        Assert.Equal(JsonValueKind.Null, body.GetProperty("bloodType").ValueKind);
        Assert.Equal(JsonValueKind.Null, body.GetProperty("medicalConditions").ValueKind);
        Assert.Equal(JsonValueKind.Null, body.GetProperty("observations").ValueKind);
    }

    [Theory]
    [InlineData("""{ "bloodType": "XPositive" }""")]
    [InlineData("""{ "bloodType": 1 }""")]
    [InlineData("")]
    public async Task Put_WithAMalformedBody_Returns400Validation(string json)
    {
        var response = await _dentist.PutAsync(
            Url(SavePatient()), new StringContent(json, Encoding.UTF8, "application/json"));

        await AssertProblemAsync(response, HttpStatusCode.BadRequest, "VALIDATION");
    }

    [Fact]
    public async Task Put_WithATooLongText_Returns400Validation()
    {
        var response = await _dentist.PutAsJsonAsync(Url(SavePatient()), new { allergies = new string('a', 1001) });

        await AssertProblemAsync(response, HttpStatusCode.BadRequest, "VALIDATION");
    }

    [Fact]
    public async Task AnUnknownPatient_Returns404()
    {
        var url = Url(Guid.CreateVersion7());

        await AssertProblemAsync(await _dentist.GetAsync(url), HttpStatusCode.NotFound, "NOT-FOUND");
        await AssertProblemAsync(
            await _dentist.PutAsJsonAsync(url, FullHistory), HttpStatusCode.NotFound, "NOT-FOUND");
    }

    [Fact]
    public async Task Get_AsReception_Returns403()
    {
        var response = await factory.CreateClientWithToken(UserRole.Reception).GetAsync(Url(SavePatient()));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Theory]
    [InlineData(UserRole.Reception)]
    [InlineData(UserRole.Admin)]
    public async Task Put_WhenNotADentist_Returns403AndSavesNothing(UserRole role)
    {
        var patientId = SavePatient();

        var response = await factory.CreateClientWithToken(role).PutAsJsonAsync(Url(patientId), FullHistory);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var body = await ReadAsync(await _dentist.GetAsync(Url(patientId)));
        Assert.Equal(JsonValueKind.Null, body.GetProperty("allergies").ValueKind);
    }

    [Fact]
    public async Task WithoutToken_Returns401()
    {
        var url = Url(SavePatient());
        var anonymous = factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.PutAsJsonAsync(url, FullHistory)).StatusCode);
    }
}
