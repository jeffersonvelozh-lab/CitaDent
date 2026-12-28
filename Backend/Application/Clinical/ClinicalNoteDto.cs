using Domain.Appointments;
using Domain.Clinical;
using Domain.Scheduling;

namespace Application.Clinical;

/// <summary>
/// A clinical note. The dentist's name is the current one, not the one when it was written. The appointment and its
/// start are null when the note is not about a visit.
/// </summary>
public sealed record ClinicalNoteDto(
    Guid Id,
    Guid PatientId,
    Guid DentistId,
    string DentistName,
    string Text,
    DateTimeOffset WrittenAt,
    Guid? AppointmentId,
    DateTimeOffset? AppointmentStartsAt)
{
    public static ClinicalNoteDto From(ClinicalNote note, Dentist dentist, Appointment? appointment)
    {
        ArgumentNullException.ThrowIfNull(note);
        ArgumentNullException.ThrowIfNull(dentist);

        return new ClinicalNoteDto(
            note.Id,
            note.PatientId,
            note.DentistId,
            $"{dentist.FirstName} {dentist.LastName}",
            note.Text,
            note.WrittenAt,
            note.AppointmentId,
            appointment?.Slot.Start);
    }
}
