using Domain.Appointments;
using Domain.Clinical;
using Domain.Common;
using Domain.Patients;
using Domain.Procedures;
using Domain.Scheduling;
using Xunit;

namespace Domain.Tests.Clinical;

public class ClinicalNoteTests
{
    private static readonly Guid PatientId = Guid.CreateVersion7();
    private static readonly Guid DentistId = Guid.CreateVersion7();
    private static readonly DateTimeOffset WrittenAt = new(2026, 12, 24, 15, 30, 0, TimeSpan.Zero);

    [Fact]
    public void Create_KeepsTheData()
    {
        var note = ClinicalNote.Create(PatientId, DentistId, "Caries en pieza 16. Se indica resina.", WrittenAt);

        Assert.NotEqual(Guid.Empty, note.Id);
        Assert.Equal(PatientId, note.PatientId);
        Assert.Equal(DentistId, note.DentistId);
        Assert.Equal("Caries en pieza 16. Se indica resina.", note.Text);
        Assert.Equal(WrittenAt, note.WrittenAt);
        Assert.Null(note.AppointmentId);
    }

    [Fact]
    public void Create_GivesEachNoteItsOwnId()
    {
        var first = ClinicalNote.Create(PatientId, DentistId, "Primera", WrittenAt);
        var second = ClinicalNote.Create(PatientId, DentistId, "Segunda", WrittenAt);

        Assert.NotEqual(first.Id, second.Id);
    }

    [Fact]
    public void Create_TrimsTheText()
    {
        var note = ClinicalNote.Create(PatientId, DentistId, "  Control en 6 meses.  ", WrittenAt);

        Assert.Equal("Control en 6 meses.", note.Text);
    }

    [Fact]
    public void Create_StoresTheMomentInUtc()
    {
        var inEcuador = new DateTimeOffset(2026, 12, 24, 10, 30, 0, TimeSpan.FromHours(-5));

        var note = ClinicalNote.Create(PatientId, DentistId, "Nota", inEcuador);

        Assert.Equal(TimeSpan.Zero, note.WrittenAt.Offset);
        Assert.Equal(WrittenAt, note.WrittenAt);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Create_Throws_Validation_WhenTheTextIsBlank(string? text)
    {
        var ex = Assert.Throws<DomainException>(() => ClinicalNote.Create(PatientId, DentistId, text!, WrittenAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void Create_Throws_Validation_WhenTheTextIsTooLong()
    {
        var tooLong = new string('a', ClinicalNote.TextMaxLength + 1);

        var ex = Assert.Throws<DomainException>(() => ClinicalNote.Create(PatientId, DentistId, tooLong, WrittenAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void Create_AcceptsATextWithTheMaximumLength()
    {
        var longest = new string('a', ClinicalNote.TextMaxLength);

        var note = ClinicalNote.Create(PatientId, DentistId, longest, WrittenAt);

        Assert.Equal(longest, note.Text);
    }

    [Fact]
    public void Create_Throws_Validation_WhenThePatientIdIsEmpty()
    {
        var ex = Assert.Throws<DomainException>(() => ClinicalNote.Create(Guid.Empty, DentistId, "Nota", WrittenAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void Create_Throws_Validation_WhenTheDentistIdIsEmpty()
    {
        var ex = Assert.Throws<DomainException>(() => ClinicalNote.Create(PatientId, Guid.Empty, "Nota", WrittenAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    // ---- About an appointment ----

    // Monday, December 7, 2026, 09:00 in Ecuador.
    private static Appointment NewAppointment(AppointmentStatus status)
    {
        var ecuador = TimeSpan.FromHours(-5);
        var dentist = Dentist.Create(Guid.CreateVersion7(), "Carla", "Mora", "LIC-123");
        dentist.SetWeeklySchedule([new WorkingHours(DayOfWeek.Monday, new TimeOnly(8, 0), new TimeOnly(12, 0))]);

        var appointment = Appointment.Schedule(
            Patient.Create(
                DocumentType.Cedula, "1710034065", "Ana", "Pérez", new DateOnly(1990, 5, 20), new DateOnly(2026, 11, 18)),
            dentist,
            Chair.Create("Sillón 1"),
            Procedure.Create("Limpieza", null, 30, 25m),
            new DateTimeOffset(2026, 12, 7, 9, 0, 0, ecuador),
            Guid.CreateVersion7(),
            new SchedulingContext(TimeZoneInfo.CreateCustomTimeZone("ecuador-test", ecuador, "Ecuador", "Ecuador"), [], []));

        switch (status)
        {
            case AppointmentStatus.Completed: appointment.Complete(); break;
            case AppointmentStatus.Cancelled: appointment.Cancel("El paciente viajó"); break;
            case AppointmentStatus.NoShow: appointment.MarkNoShow(); break;
        }

        Assert.Equal(status, appointment.Status);
        return appointment;
    }

    [Fact]
    public void CreateForAppointment_KeepsTheAppointmentAndItsPatient()
    {
        var appointment = NewAppointment(AppointmentStatus.Completed);

        var note = ClinicalNote.CreateForAppointment(appointment, appointment.DentistId, "  Control  ", WrittenAt);

        Assert.Equal(appointment.Id, note.AppointmentId);
        Assert.Equal(appointment.PatientId, note.PatientId);
        Assert.Equal(appointment.DentistId, note.DentistId);
        Assert.Equal("Control", note.Text);
        Assert.Equal(WrittenAt, note.WrittenAt);
    }

    [Theory]
    [InlineData(AppointmentStatus.Scheduled)]
    [InlineData(AppointmentStatus.Cancelled)]
    [InlineData(AppointmentStatus.NoShow)]
    public void CreateForAppointment_Throws_Validation_WhenItIsNotCompleted(AppointmentStatus status)
    {
        var appointment = NewAppointment(status);

        var ex = Assert.Throws<DomainException>(
            () => ClinicalNote.CreateForAppointment(appointment, appointment.DentistId, "Control", WrittenAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void CreateForAppointment_Throws_Validation_WhenAnotherDentistSigns()
    {
        var appointment = NewAppointment(AppointmentStatus.Completed);

        var ex = Assert.Throws<DomainException>(
            () => ClinicalNote.CreateForAppointment(appointment, DentistId, "Control", WrittenAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void CreateForAppointment_Throws_Validation_WhenTheTextIsBlank()
    {
        var appointment = NewAppointment(AppointmentStatus.Completed);

        var ex = Assert.Throws<DomainException>(
            () => ClinicalNote.CreateForAppointment(appointment, appointment.DentistId, " ", WrittenAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }
}
