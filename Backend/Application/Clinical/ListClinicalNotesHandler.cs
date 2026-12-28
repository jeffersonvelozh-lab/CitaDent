using Application.Appointments;
using Application.Common;
using Application.Dentists;
using Application.Patients;
using Domain.Users;

namespace Application.Clinical;

/// <summary>
/// The clinical notes of a patient, active or not, newest first. RN-15: only a dentist or an admin sees them, and a
/// dentist sees the ones of every dentist. The role is checked first, so nobody else learns anything about the patient.
/// </summary>
public sealed class ListClinicalNotesHandler(
    IPatientRepository patients,
    IClinicalNoteRepository notes,
    IDentistRepository dentists,
    IAppointmentRepository appointments) : IQueryHandler<ListClinicalNotesQuery, PagedResult<ClinicalNoteDto>>
{
    public async Task<PagedResult<ClinicalNoteDto>> HandleAsync(
        ListClinicalNotesQuery query,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);

        if (query.ActorRole is not (UserRole.Dentist or UserRole.Admin))
        {
            throw ClinicalErrors.NotesNotAllowed();
        }

        Paging.Validate(query.Page, query.PageSize);

        var patient = await patients.GetByIdAsync(query.PatientId, cancellationToken)
            ?? throw PatientErrors.NotFound(query.PatientId);

        var result = await notes.ListByPatientIdAsync(patient.Id, query.Page, query.PageSize, cancellationToken);

        // Inactive ones too: they may have written some of the notes. A clinic has only a few dentists.
        var dentistsById = (await dentists.ListAsync(includeInactive: true, cancellationToken)).ToDictionary(d => d.Id);

        var appointmentIds = result.Items.Select(n => n.AppointmentId).OfType<Guid>().Distinct().ToList();
        var appointmentsById = (await appointments.ListByIdsAsync(appointmentIds, cancellationToken))
            .ToDictionary(a => a.Id);

        return result.Map(note => ClinicalNoteDto.From(
            note,
            dentistsById[note.DentistId],
            note.AppointmentId is { } id ? appointmentsById[id] : null));
    }
}
