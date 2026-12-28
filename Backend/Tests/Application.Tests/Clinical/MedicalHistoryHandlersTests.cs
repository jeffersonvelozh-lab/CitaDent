using Application.Clinical;
using Application.Common;
using Application.Tests.Fakes;
using Domain.Clinical;
using Domain.Common;
using Domain.Patients;

namespace Application.Tests.Clinical;

/// <summary>Read and save the medical history, with in-memory doubles. All data is fictitious.</summary>
public class MedicalHistoryHandlersTests
{
    private readonly FakePatientRepository _patients = new();
    private readonly FakeMedicalHistoryRepository _histories = new();
    private readonly FakeUnitOfWork _unitOfWork = new();

    private GetMedicalHistoryHandler Get => new(_patients, _histories);
    private SaveMedicalHistoryHandler Save => new(_patients, _histories, _unitOfWork);

    private Patient SeedPatient() => _patients.Seed(Patient.Create(
        DocumentType.Cedula, "0923456784", "Lucía", "Andrade", new DateOnly(1990, 3, 15), new DateOnly(2026, 11, 1)));

    [Fact]
    public async Task Get_ReturnsTheHistoryOfThatPatient()
    {
        var patient = SeedPatient();
        _histories.Seed(MedicalHistory.Create(Guid.CreateVersion7(), BloodType.BPositive, "Otra persona"));
        _histories.Seed(MedicalHistory.Create(
            patient.Id, BloodType.ONegative, "Penicilina", "Asma", "Salbutamol", "Prefiere la mañana"));

        var result = await Get.HandleAsync(new GetMedicalHistoryQuery(patient.Id));

        Assert.Equal(
            new MedicalHistoryDto(
                patient.Id, BloodType.ONegative, "Penicilina", "Asma", "Salbutamol", "Prefiere la mañana"),
            result);
    }

    [Fact]
    public async Task Get_WhenNothingWasRecorded_ReturnsAnEmptyHistory()
    {
        var patient = SeedPatient();

        var result = await Get.HandleAsync(new GetMedicalHistoryQuery(patient.Id));

        Assert.Equal(new MedicalHistoryDto(patient.Id, null, null, null, null, null), result);
        Assert.Empty(_histories.All); // Reading creates nothing.
    }

    [Fact]
    public async Task Get_OfAnUnknownPatient_ThrowsNotFound()
    {
        var ex = await Assert.ThrowsAsync<DomainException>(
            () => Get.HandleAsync(new GetMedicalHistoryQuery(Guid.CreateVersion7())));

        Assert.Equal(ApplicationErrorCodes.NotFound, ex.Code);
    }

    [Fact]
    public async Task Save_TheFirstTime_CreatesTheHistory()
    {
        var patient = SeedPatient();

        var result = await Save.HandleAsync(new SaveMedicalHistoryCommand(
            patient.Id, BloodType.APositive, "Látex", "Diabetes", "Metformina", "Ninguna"));

        var saved = Assert.Single(_histories.All);
        Assert.Equal(patient.Id, saved.PatientId);
        Assert.Equal("Látex", saved.Allergies);
        Assert.Equal(
            new MedicalHistoryDto(patient.Id, BloodType.APositive, "Látex", "Diabetes", "Metformina", "Ninguna"),
            result);
        Assert.Equal(1, _unitOfWork.SaveCount);
    }

    [Fact]
    public async Task Save_WhenThereIsAHistory_ReplacesItWithoutAddingAnother()
    {
        var patient = SeedPatient();
        var history = _histories.Seed(MedicalHistory.Create(patient.Id, BloodType.APositive, "Látex", "Diabetes"));

        var result = await Save.HandleAsync(new SaveMedicalHistoryCommand(
            patient.Id, BloodType.APositive, " ", null, "Metformina", null));

        Assert.Same(history, Assert.Single(_histories.All));
        Assert.Null(history.Allergies);
        Assert.Null(history.MedicalConditions);
        Assert.Equal("Metformina", history.CurrentMedications);
        Assert.Equal("Metformina", result.CurrentMedications);
        Assert.Equal(1, _unitOfWork.SaveCount);
    }

    [Fact]
    public async Task Save_ForAnInactivePatient_Works()
    {
        var patient = SeedPatient();
        patient.Deactivate();

        await Save.HandleAsync(new SaveMedicalHistoryCommand(patient.Id, null, "Látex", null, null, null));

        Assert.Single(_histories.All);
        Assert.False(patient.IsActive);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Save_WithInvalidData_ThrowsValidationAndDoesNotSave(bool hasHistory)
    {
        var patient = SeedPatient();
        if (hasHistory)
        {
            _histories.Seed(MedicalHistory.Create(patient.Id, allergies: "Látex"));
        }

        var tooLong = new string('a', MedicalHistory.TextMaxLength + 1);

        var ex = await Assert.ThrowsAsync<DomainException>(() => Save.HandleAsync(
            new SaveMedicalHistoryCommand(patient.Id, null, "Penicilina", tooLong, null, null)));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
        Assert.Equal(hasHistory ? ["Látex"] : [], _histories.All.Select(h => h.Allergies));
        Assert.Equal(0, _unitOfWork.SaveCount);
    }

    [Fact]
    public async Task Save_ForAnUnknownPatient_ThrowsNotFoundAndDoesNotSave()
    {
        var ex = await Assert.ThrowsAsync<DomainException>(() => Save.HandleAsync(
            new SaveMedicalHistoryCommand(Guid.CreateVersion7(), null, "Látex", null, null, null)));

        Assert.Equal(ApplicationErrorCodes.NotFound, ex.Code);
        Assert.Empty(_histories.All);
        Assert.Equal(0, _unitOfWork.SaveCount);
    }
}
