using Domain.Clinical;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Xunit;
using static Infrastructure.Tests.TestData;

namespace Infrastructure.Tests;

/// <summary>All data is fictitious.</summary>
public class ClinicalNotePersistenceTests(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task SavesAndLoadsANoteOfTheMaximumLengthInUtc()
    {
        var patient = NewPatient();
        var (user, dentist) = NewDentist();
        var text = new string('ñ', ClinicalNote.TextMaxLength);
        var note = ClinicalNote.Create(patient.Id, dentist.Id, text, MondayAt(9, 30));
        fixture.Save(patient, user, dentist, note);

        await using var context = fixture.CreateContext();
        var loaded = await context.ClinicalNotes.AsNoTracking().SingleAsync(n => n.Id == note.Id);

        Assert.Equal(patient.Id, loaded.PatientId);
        Assert.Equal(dentist.Id, loaded.DentistId);
        Assert.Equal(text, loaded.Text);
        Assert.Equal(new DateTimeOffset(2026, 12, 7, 14, 30, 0, TimeSpan.Zero), loaded.WrittenAt);
        Assert.Equal(TimeSpan.Zero, loaded.WrittenAt.Offset);
    }

    [Fact]
    public async Task APatientOrDentistWithNotes_CannotBeDeleted()
    {
        var patient = NewPatient();
        var (user, dentist) = NewDentist();
        fixture.Save(patient, user, dentist, ClinicalNote.Create(patient.Id, dentist.Id, "Control", MondayAt(9, 0)));

        await using var context = fixture.CreateContext();
        var patientError = await Assert.ThrowsAsync<PostgresException>(
            () => context.Patients.Where(p => p.Id == patient.Id).ExecuteDeleteAsync());
        var dentistError = await Assert.ThrowsAsync<PostgresException>(
            () => context.Dentists.Where(d => d.Id == dentist.Id).ExecuteDeleteAsync());

        Assert.Equal("fk_clinical_notes_patients_patient_id", patientError.ConstraintName);
        Assert.Equal("fk_clinical_notes_dentists_dentist_id", dentistError.ConstraintName);
    }
}
