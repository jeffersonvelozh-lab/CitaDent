using Domain.Clinical;
using Domain.Common;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Xunit;
using static Infrastructure.Tests.TestData;

namespace Infrastructure.Tests;

/// <summary>All data is fictitious.</summary>
public class OdontogramEntryPersistenceTests(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    private static readonly ToothNumber Tooth = ToothNumber.From(16);

    [Theory]
    [InlineData(ToothSurface.Occlusal, ToothCondition.Caries)]
    [InlineData(null, ToothCondition.Missing)]
    public async Task SavesAndLoadsAnEntry(ToothSurface? surface, ToothCondition condition)
    {
        var (patientId, dentistId) = SavePatientAndDentist();
        var entry = OdontogramEntry.Create(patientId, dentistId, Tooth, surface, condition, MondayAt(9, 30));
        fixture.Save(entry);

        await using var context = fixture.CreateContext();
        var loaded = await context.OdontogramEntries.AsNoTracking().SingleAsync(e => e.Id == entry.Id);

        Assert.Equal(patientId, loaded.PatientId);
        Assert.Equal(dentistId, loaded.DentistId);
        Assert.Equal(Tooth, loaded.Tooth);
        Assert.Equal(surface, loaded.Surface);
        Assert.Equal(condition, loaded.Condition);
        Assert.Equal(new DateTimeOffset(2026, 12, 7, 14, 30, 0, TimeSpan.Zero), loaded.RecordedAt);
        Assert.Equal(TimeSpan.Zero, loaded.RecordedAt.Offset);
    }

    [Fact]
    public async Task TheOdontogram_IsWorkedOutFromTheStoredEntries()
    {
        // RN-14: the change is a new row and the previous one is still there.
        var (patientId, dentistId) = SavePatientAndDentist();
        fixture.Save(
            OdontogramEntry.Create(
                patientId, dentistId, Tooth, ToothSurface.Occlusal, ToothCondition.Restoration, MondayAt(11, 0)),
            OdontogramEntry.Create(
                patientId, dentistId, Tooth, ToothSurface.Occlusal, ToothCondition.Caries, MondayAt(9, 0)),
            OdontogramEntry.Create(patientId, dentistId, Tooth, null, ToothCondition.Crown, MondayAt(10, 0)));

        await using var context = fixture.CreateContext();
        var entries = await context.OdontogramEntries.AsNoTracking()
            .Where(e => e.PatientId == patientId)
            .ToListAsync();
        var odontogram = Odontogram.From(patientId, entries);

        Assert.Equal(3, odontogram.History.Count);
        Assert.Equal(ToothCondition.Restoration, odontogram.ConditionOf(Tooth, ToothSurface.Occlusal));
        Assert.Equal(ToothCondition.Crown, odontogram.ConditionOf(Tooth));
    }

    [Fact]
    public void TheDatabase_AcceptsTheSameTeethAsTheDomain()
    {
        // RN-13
        var (patientId, dentistId) = SavePatientAndDentist();
        var candidates = Enumerable.Range(-20, 140).ToList();

        var accepted = candidates.Where(tooth => Insert(patientId, dentistId, tooth, null, 7) is null).ToList();

        Assert.Equal(52, accepted.Count);
        Assert.Equal(candidates.Where(IsValidInTheDomain), accepted);
    }

    [Theory]
    [InlineData(0, 2, "ck_odontogram_entries_surface")]
    [InlineData(6, 2, "ck_odontogram_entries_surface")]
    [InlineData(1, 0, "ck_odontogram_entries_condition")]
    [InlineData(1, 6, "ck_odontogram_entries_condition")]
    [InlineData(null, 5, "ck_odontogram_entries_condition")]
    [InlineData(null, 10, "ck_odontogram_entries_condition")]
    public void TheDatabase_RejectsInvalidSurfacesAndConditions(int? surface, int condition, string constraint)
    {
        var (patientId, dentistId) = SavePatientAndDentist();

        Assert.Equal(constraint, Insert(patientId, dentistId, 16, surface, condition));
    }

    [Fact]
    public async Task APatientOrDentistWithEntries_CannotBeDeleted()
    {
        var (patientId, dentistId) = SavePatientAndDentist();
        fixture.Save(OdontogramEntry.Create(
            patientId, dentistId, Tooth, null, ToothCondition.Missing, MondayAt(9, 0)));

        await using var context = fixture.CreateContext();
        var patientError = await Assert.ThrowsAsync<PostgresException>(
            () => context.Patients.Where(p => p.Id == patientId).ExecuteDeleteAsync());
        var dentistError = await Assert.ThrowsAsync<PostgresException>(
            () => context.Dentists.Where(d => d.Id == dentistId).ExecuteDeleteAsync());

        Assert.Equal("fk_odontogram_entries_patients_patient_id", patientError.ConstraintName);
        Assert.Equal("fk_odontogram_entries_dentists_dentist_id", dentistError.ConstraintName);
    }

    private (Guid PatientId, Guid DentistId) SavePatientAndDentist()
    {
        var patient = NewPatient();
        var (user, dentist) = NewDentist();
        fixture.Save(patient, user, dentist);

        return (patient.Id, dentist.Id);
    }

    private static bool IsValidInTheDomain(int tooth)
    {
        try
        {
            ToothNumber.From(tooth);
            return true;
        }
        catch (DomainException)
        {
            return false;
        }
    }

    /// <summary>Inserts with plain SQL, skipping the domain. Returns the check that rejected it, or null.</summary>
    private string? Insert(Guid patientId, Guid dentistId, int tooth, int? surface, int condition)
    {
        using var connection = new NpgsqlConnection(fixture.ConnectionString);
        connection.Open();

        using var command = new NpgsqlCommand(
            """
            INSERT INTO odontogram_entries
                (id, patient_id, dentist_id, tooth_number, surface, condition, recorded_at, created_at, updated_at)
            VALUES (gen_random_uuid(), @patient, @dentist, @tooth, @surface, @condition, now(), now(), now())
            """,
            connection);
        command.Parameters.AddWithValue("patient", patientId);
        command.Parameters.AddWithValue("dentist", dentistId);
        command.Parameters.AddWithValue("tooth", (short)tooth);
        command.Parameters.AddWithValue("surface", surface is { } value ? (short)value : DBNull.Value);
        command.Parameters.AddWithValue("condition", (short)condition);

        try
        {
            command.ExecuteNonQuery();
            return null;
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.CheckViolation)
        {
            return ex.ConstraintName;
        }
    }
}
