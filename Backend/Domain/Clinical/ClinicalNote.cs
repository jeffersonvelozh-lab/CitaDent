using Domain.Appointments;
using Domain.Common;

namespace Domain.Clinical;

/// <summary>
/// A note a dentist writes in the patient's clinical record. Notes are append-only:
/// there is no edit, a correction is a new note. Who may read them (RN-15) is decided
/// by the use cases, not here.
/// </summary>
public sealed class ClinicalNote : Entity<Guid>
{
    public const int TextMaxLength = 4000;

    public Guid PatientId { get; private set; }

    public Guid DentistId { get; private set; }

    /// <summary>The completed appointment the note is about; null for a note written outside a visit.</summary>
    public Guid? AppointmentId { get; private set; }

    public string Text { get; private set; }

    /// <summary>When the note was written, in UTC.</summary>
    public DateTimeOffset WrittenAt { get; private set; }

    // Required by EF Core when it materializes entities.
    private ClinicalNote()
    {
        Text = null!;
    }

    /// <param name="writtenAt">
    /// The current moment, supplied by the caller so the domain has no clock; stored in UTC.
    /// </param>
    public static ClinicalNote Create(Guid patientId, Guid dentistId, string text, DateTimeOffset writtenAt)
    {
        if (patientId == Guid.Empty)
        {
            throw new DomainException(Guard.ValidationCode, "The patient id is not valid.");
        }

        if (dentistId == Guid.Empty)
        {
            throw new DomainException(Guard.ValidationCode, "The dentist id is not valid.");
        }

        return new ClinicalNote
        {
            Id = Guid.CreateVersion7(),
            PatientId = patientId,
            DentistId = dentistId,
            Text = Guard.NotBlank(text, "Text", TextMaxLength),
            WrittenAt = writtenAt.ToUniversalTime()
        };
    }

    /// <summary>
    /// A note about a visit, for the patient of <paramref name="appointment"/>. The visit must have taken place
    /// (Completed) and its assigned dentist signs the note. An appointment can have several notes, because a
    /// correction is a new one.
    /// </summary>
    /// <param name="writtenAt">As in <see cref="Create"/>.</param>
    public static ClinicalNote CreateForAppointment(
        Appointment appointment,
        Guid dentistId,
        string text,
        DateTimeOffset writtenAt)
    {
        ArgumentNullException.ThrowIfNull(appointment);

        if (appointment.Status != AppointmentStatus.Completed)
        {
            throw new DomainException(
                Guard.ValidationCode,
                $"Only a completed appointment can have a clinical note, and this one is {appointment.Status}.");
        }

        if (appointment.DentistId != dentistId)
        {
            throw new DomainException(
                Guard.ValidationCode, "Only the dentist of the appointment can sign its clinical note.");
        }

        var note = Create(appointment.PatientId, dentistId, text, writtenAt);
        note.AppointmentId = appointment.Id;
        return note;
    }
}
