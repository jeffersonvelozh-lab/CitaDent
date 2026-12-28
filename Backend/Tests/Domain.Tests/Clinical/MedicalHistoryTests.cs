using Domain.Clinical;
using Domain.Common;
using Xunit;

namespace Domain.Tests.Clinical;

public class MedicalHistoryTests
{
    private static readonly Guid PatientId = Guid.CreateVersion7();

    [Fact]
    public void Create_KeepsAllTheData()
    {
        var history = MedicalHistory.Create(
            PatientId, BloodType.OPositive, "Penicilina", "Hipertensión", "Losartán 50 mg", "Ansiedad dental");

        Assert.NotEqual(Guid.Empty, history.Id);
        Assert.Equal(PatientId, history.PatientId);
        Assert.Equal(BloodType.OPositive, history.BloodType);
        Assert.Equal("Penicilina", history.Allergies);
        Assert.Equal("Hipertensión", history.MedicalConditions);
        Assert.Equal("Losartán 50 mg", history.CurrentMedications);
        Assert.Equal("Ansiedad dental", history.Observations);
    }

    [Fact]
    public void Create_AcceptsAnEmptyHistory()
    {
        var history = MedicalHistory.Create(PatientId);

        Assert.Null(history.BloodType);
        Assert.Null(history.Allergies);
        Assert.Null(history.MedicalConditions);
        Assert.Null(history.CurrentMedications);
        Assert.Null(history.Observations);
    }

    [Fact]
    public void Create_TrimsTheTexts_AndTurnsBlankTextsIntoNull()
    {
        var history = MedicalHistory.Create(PatientId, allergies: "  Látex  ", observations: "   ");

        Assert.Equal("Látex", history.Allergies);
        Assert.Null(history.Observations);
    }

    [Fact]
    public void Create_Throws_Validation_WhenThePatientIdIsEmpty()
    {
        var ex = Assert.Throws<DomainException>(() => MedicalHistory.Create(Guid.Empty));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void Create_Throws_Validation_WhenTheBloodTypeIsUnknown()
    {
        var ex = Assert.Throws<DomainException>(() => MedicalHistory.Create(PatientId, (BloodType)99));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Theory]
    [InlineData("allergies")]
    [InlineData("conditions")]
    [InlineData("medications")]
    [InlineData("observations")]
    public void Create_Throws_Validation_WhenATextIsTooLong(string field)
    {
        var tooLong = new string('a', MedicalHistory.TextMaxLength + 1);

        var ex = Assert.Throws<DomainException>(() => MedicalHistory.Create(
            PatientId,
            allergies: field == "allergies" ? tooLong : null,
            medicalConditions: field == "conditions" ? tooLong : null,
            currentMedications: field == "medications" ? tooLong : null,
            observations: field == "observations" ? tooLong : null));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void Create_AcceptsTextsWithTheMaximumLength()
    {
        var longest = new string('a', MedicalHistory.TextMaxLength);

        var history = MedicalHistory.Create(PatientId, allergies: longest);

        Assert.Equal(longest, history.Allergies);
    }

    [Fact]
    public void Update_ReplacesTheData_AndKeepsTheIdAndThePatient()
    {
        var history = MedicalHistory.Create(PatientId, BloodType.APositive, "Penicilina");
        var id = history.Id;

        history.Update(BloodType.BNegative, null, "Diabetes tipo 2", "Metformina", null);

        Assert.Equal(id, history.Id);
        Assert.Equal(PatientId, history.PatientId);
        Assert.Equal(BloodType.BNegative, history.BloodType);
        Assert.Null(history.Allergies);
        Assert.Equal("Diabetes tipo 2", history.MedicalConditions);
        Assert.Equal("Metformina", history.CurrentMedications);
        Assert.Null(history.Observations);
    }

    [Fact]
    public void Update_ChangesNothing_WhenAValueIsInvalid()
    {
        var history = MedicalHistory.Create(PatientId, BloodType.APositive, "Penicilina", "Asma", "Salbutamol", "Nota");
        var tooLong = new string('a', MedicalHistory.TextMaxLength + 1);

        Assert.Throws<DomainException>(() => history.Update(BloodType.ONegative, "Látex", "Ninguna", "Ninguno", tooLong));

        Assert.Equal(BloodType.APositive, history.BloodType);
        Assert.Equal("Penicilina", history.Allergies);
        Assert.Equal("Asma", history.MedicalConditions);
        Assert.Equal("Salbutamol", history.CurrentMedications);
        Assert.Equal("Nota", history.Observations);
    }

    [Fact]
    public void Update_ChangesNothing_WhenTheBloodTypeIsUnknown()
    {
        var history = MedicalHistory.Create(PatientId, BloodType.APositive, "Penicilina");

        Assert.Throws<DomainException>(() => history.Update((BloodType)0, "Látex", null, null, null));

        Assert.Equal(BloodType.APositive, history.BloodType);
        Assert.Equal("Penicilina", history.Allergies);
    }
}
