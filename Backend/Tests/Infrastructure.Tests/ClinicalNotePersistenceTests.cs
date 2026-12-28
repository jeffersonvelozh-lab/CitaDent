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
        Assert.Null(loaded.AppointmentId);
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

    [Fact]
    public async Task SavesSeveralNotesOfAnAppointment_WhichCannotBeDeletedThen()
    {
        var (user, dentist) = NewDentist();
        var chair = NewChair();
        fixture.Save(user, dentist, chair);
        var appointment = ScheduleBlindly(fixture, dentist, chair, MondayAt(9, 0));
        appointment.Complete();
        fixture.Save(appointment);
        var note = ClinicalNote.CreateForAppointment(appointment, dentist.Id, "Control", MondayAt(9, 30));
        var correction = ClinicalNote.CreateForAppointment(appointment, dentist.Id, "Corrección", MondayAt(9, 40));
        fixture.Save(note, correction);

        await using var context = fixture.CreateContext();
        var loaded = await context.ClinicalNotes.AsNoTracking()
            .Where(n => n.AppointmentId == appointment.Id)
            .OrderBy(n => n.WrittenAt)
            .Select(n => n.Id)
            .ToListAsync();
        var error = await Assert.ThrowsAsync<PostgresException>(
            () => context.Appointments.Where(a => a.Id == appointment.Id).ExecuteDeleteAsync());

        Assert.Equal([note.Id, correction.Id], loaded);
        Assert.Equal("fk_clinical_notes_appointments_appointment_id", error.ConstraintName);
    }
}
