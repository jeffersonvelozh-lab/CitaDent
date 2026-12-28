using Application.Clinical;
using Application.Common;
using Application.Tests.Fakes;
using Domain.Clinical;
using Domain.Common;
using Domain.Patients;
using Domain.Scheduling;

namespace Application.Tests.Clinical;

/// <summary>Read the odontogram and record its changes, with in-memory doubles. All data is fictitious.</summary>
public class OdontogramHandlersTests
{
    private static readonly DateTimeOffset UtcNow = new(2026, 12, 28, 15, 0, 0, TimeSpan.Zero);

    private readonly FakePatientRepository _patients = new();
    private readonly FakeDentistRepository _dentists = new();
    private readonly FakeOdontogramRepository _odontograms = new();
    private readonly FakeUnitOfWork _unitOfWork = new();
    private readonly Patient _patient;
    private readonly Dentist _dentist;

    public OdontogramHandlersTests()
    {
        _patient = _patients.Seed(Patient.Create(
            DocumentType.Cedula, "0923456784", "Lucía", "Andrade", new DateOnly(1990, 3, 15), new DateOnly(2026, 11, 1)));
        _dentists.Seed(Dentist.Create(Guid.CreateVersion7(), "Otra", "Persona", "LIC-0"));
        _dentist = _dentists.Seed(Dentist.Create(Guid.CreateVersion7(), "Carla", "Mora", "LIC-1"));
    }

    private Task<OdontogramDto> GetAsync(Guid? patientId = null) =>
        new GetOdontogramHandler(_patients, _odontograms, _dentists)
            .HandleAsync(new GetOdontogramQuery(patientId ?? _patient.Id));

    private Task<OdontogramEntryDto> RecordAsync(
        int tooth,
        ToothSurface? surface,
        ToothCondition condition,
        int minutesLater = 0,
        Guid? patientId = null,
        Guid? userId = null) =>
        new RecordOdontogramEntryHandler(
                _patients, _dentists, _odontograms, TestClinic.ClockAt(UtcNow.AddMinutes(minutesLater)), _unitOfWork)
            .HandleAsync(new RecordOdontogramEntryCommand(
                patientId ?? _patient.Id, tooth, surface, condition, userId ?? _dentist.UserId));

    private async Task AssertRejectedAsync(string code, Func<Task> record)
    {
        var ex = await Assert.ThrowsAsync<DomainException>(record);

        Assert.Equal(code, ex.Code);
        Assert.Empty(_odontograms.All);
        Assert.Equal(0, _unitOfWork.SaveCount);
    }

    [Fact]
    public async Task Record_SignsTheEntryWithTheDentistOfTheUserAndTheCurrentMoment()
    {
        var result = await RecordAsync(16, ToothSurface.Occlusal, ToothCondition.Caries);

        var saved = Assert.Single(_odontograms.All);
        Assert.Equal(_patient.Id, saved.PatientId);
        Assert.Equal(_dentist.Id, saved.DentistId);
        Assert.Equal(UtcNow, saved.RecordedAt);
        Assert.Equal(
            new OdontogramEntryDto(
                saved.Id, 16, ToothSurface.Occlusal, ToothCondition.Caries, _dentist.Id, "Carla Mora", UtcNow),
            result);
        Assert.Equal(1, _unitOfWork.SaveCount);
    }

    [Fact]
    public async Task Record_OnTheSameSurface_ChangesTheCurrentStateAndKeepsThePreviousEntry()
    {
        // RN-14
        var caries = await RecordAsync(16, ToothSurface.Occlusal, ToothCondition.Caries);
        var restoration = await RecordAsync(16, ToothSurface.Occlusal, ToothCondition.Restoration, minutesLater: 30);

        var odontogram = await GetAsync();

        Assert.Equal([restoration], odontogram.Current);
        Assert.Equal([caries, restoration], odontogram.History);
    }

    [Fact]
    public async Task Record_AToothOutsideTheFdiChart_ThrowsRn13AndDoesNotSave() =>
        await AssertRejectedAsync("RN-13", () => RecordAsync(19, ToothSurface.Occlusal, ToothCondition.Caries));

    [Fact]
    public async Task Record_AConditionThatDoesNotFitTheSurface_ThrowsValidationAndDoesNotSave() =>
        await AssertRejectedAsync(
            DomainException.ValidationCode, () => RecordAsync(16, ToothSurface.Occlusal, ToothCondition.Missing));

    [Fact]
    public async Task Record_ByAUserWithoutADentistRecord_ThrowsValidationAndDoesNotSave() =>
        await AssertRejectedAsync(
            DomainException.ValidationCode,
            () => RecordAsync(16, null, ToothCondition.Missing, userId: Guid.CreateVersion7()));

    [Fact]
    public async Task Record_ForAnUnknownPatient_ThrowsNotFoundAndDoesNotSave() =>
        await AssertRejectedAsync(
            ApplicationErrorCodes.NotFound,
            () => RecordAsync(16, null, ToothCondition.Missing, patientId: Guid.CreateVersion7()));

    [Fact]
    public async Task Get_WhenNothingWasRecorded_ReturnsAnEmptyOdontogram()
    {
        var odontogram = await GetAsync();

        Assert.Equal(_patient.Id, odontogram.PatientId);
        Assert.Empty(odontogram.Current);
        Assert.Empty(odontogram.History);
    }

    [Fact]
    public async Task Get_OrdersTheCurrentStateByTooth_WithTheWholeToothFirst()
    {
        await RecordAsync(26, ToothSurface.Mesial, ToothCondition.Caries);
        await RecordAsync(16, ToothSurface.Occlusal, ToothCondition.Sealant, minutesLater: 1);
        await RecordAsync(16, ToothSurface.Vestibular, ToothCondition.Caries, minutesLater: 2);
        await RecordAsync(16, null, ToothCondition.Crown, minutesLater: 3);

        var odontogram = await GetAsync();

        Assert.Equal(
            [(16, null), (16, ToothSurface.Vestibular), (16, ToothSurface.Occlusal), (26, ToothSurface.Mesial)],
            odontogram.Current.Select(e => (e.Tooth, e.Surface)));
    }

    [Fact]
    public async Task Get_KeepsTheNameOfADentistWhoIsNowInactive()
    {
        await RecordAsync(16, null, ToothCondition.Missing);
        _dentist.Deactivate();

        Assert.Equal("Carla Mora", Assert.Single((await GetAsync()).History).DentistName);
    }

    [Fact]
    public async Task Get_OfAnUnknownPatient_ThrowsNotFound()
    {
        var ex = await Assert.ThrowsAsync<DomainException>(() => GetAsync(Guid.CreateVersion7()));

        Assert.Equal(ApplicationErrorCodes.NotFound, ex.Code);
    }
}
