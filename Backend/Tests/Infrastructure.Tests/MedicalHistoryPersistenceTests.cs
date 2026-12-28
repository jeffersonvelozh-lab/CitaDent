using Domain.Clinical;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Xunit;
using static Infrastructure.Tests.TestData;

namespace Infrastructure.Tests;

/// <summary>All data is fictitious.</summary>
public class MedicalHistoryPersistenceTests(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task SavesAndLoadsEveryField()
    {
        var patient = NewPatient();
        var history = MedicalHistory.Create(
            patient.Id, BloodType.ONegative, "Penicilina", "Hipertensión", "Losartán", "Ansiedad en consulta");
        fixture.Save(patient, history);

        var loaded = await LoadAsync(history.Id);

        Assert.Equal(patient.Id, loaded.PatientId);
        Assert.Equal(BloodType.ONegative, loaded.BloodType);
        Assert.Equal("Penicilina", loaded.Allergies);
        Assert.Equal("Hipertensión", loaded.MedicalConditions);
        Assert.Equal("Losartán", loaded.CurrentMedications);
        Assert.Equal("Ansiedad en consulta", loaded.Observations);
    }

    [Fact]
    public async Task AnEmptyHistory_KeepsItsFieldsNull()
    {
        var patient = NewPatient();
        var history = MedicalHistory.Create(patient.Id);
        fixture.Save(patient, history);

        var loaded = await LoadAsync(history.Id);

        Assert.Null(loaded.BloodType);
        Assert.Null(loaded.Allergies);
        Assert.Null(loaded.MedicalConditions);
        Assert.Null(loaded.CurrentMedications);
        Assert.Null(loaded.Observations);
    }

    [Fact]
    public async Task Update_ReplacesTheStoredHistory()
    {
        var patient = NewPatient();
        var history = MedicalHistory.Create(patient.Id, BloodType.APositive, allergies: "Látex");
        fixture.Save(patient, history);

        await using (var context = fixture.CreateContext())
        {
            var tracked = await context.MedicalHistories.SingleAsync(h => h.Id == history.Id);
            tracked.Update(BloodType.ANegative, null, "Asma", null, null);
            await context.SaveChangesAsync();
        }

        var loaded = await LoadAsync(history.Id);
        Assert.Equal(BloodType.ANegative, loaded.BloodType);
        Assert.Null(loaded.Allergies);
        Assert.Equal("Asma", loaded.MedicalConditions);
    }

    [Fact]
    public void ASecondHistoryOfTheSamePatient_IsRejected()
    {
        var patient = NewPatient();
        fixture.Save(patient, MedicalHistory.Create(patient.Id));

        var ex = Assert.Throws<DbUpdateException>(() => fixture.Save(MedicalHistory.Create(patient.Id)));

        var postgres = Assert.IsType<PostgresException>(ex.InnerException);
        Assert.Equal(PostgresErrorCodes.UniqueViolation, postgres.SqlState);
        Assert.Equal("ix_medical_histories_patient_id", postgres.ConstraintName);
    }

    [Fact]
    public async Task APatientWithAHistory_CannotBeDeleted()
    {
        var patient = NewPatient();
        fixture.Save(patient, MedicalHistory.Create(patient.Id));

        await using var context = fixture.CreateContext();
        var ex = await Assert.ThrowsAsync<PostgresException>(
            () => context.Patients.Where(p => p.Id == patient.Id).ExecuteDeleteAsync());

        Assert.Equal(PostgresErrorCodes.ForeignKeyViolation, ex.SqlState);
        Assert.Equal("fk_medical_histories_patients_patient_id", ex.ConstraintName);
    }

    private async Task<MedicalHistory> LoadAsync(Guid id)
    {
        await using var context = fixture.CreateContext();
        return await context.MedicalHistories.AsNoTracking().SingleAsync(h => h.Id == id);
    }
}
