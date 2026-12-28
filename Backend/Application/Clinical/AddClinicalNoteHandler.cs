using Application.Appointments;
using Application.Common;
using Application.Dentists;
using Application.Patients;
using Domain.Appointments;
using Domain.Clinical;

namespace Application.Clinical;

/// <summary>
/// Adds a note to a patient's record, signed by the dentist who is signed in and dated now. Only a user with a
/// dentist record can be the author. The previous notes never change. A note about an appointment needs one of this
/// patient (NOT-FOUND otherwise), completed and assigned to the author (VALIDATION, checked by the domain).
/// </summary>
public sealed class AddClinicalNoteHandler(
    IPatientRepository patients,
    IDentistRepository dentists,
    IClinicalNoteRepository notes,
    IAppointmentRepository appointments,
    ClinicClock clock,
    IUnitOfWork unitOfWork) : ICommandHandler<AddClinicalNoteCommand, ClinicalNoteDto>
{
    public async Task<ClinicalNoteDto> HandleAsync(
        AddClinicalNoteCommand command,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(command);

        var patient = await patients.GetByIdAsync(command.PatientId, cancellationToken)
            ?? throw PatientErrors.NotFound(command.PatientId);

        var dentist = await dentists.GetByUserIdAsync(command.ActorUserId, cancellationToken)
            ?? throw ClinicalErrors.NotADentist();

        var appointment = await FindAppointmentAsync(command, cancellationToken);

        var note = appointment is null
            ? ClinicalNote.Create(patient.Id, dentist.Id, command.Text, clock.Now)
            : ClinicalNote.CreateForAppointment(appointment, dentist.Id, command.Text, clock.Now);

        notes.Add(note);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return ClinicalNoteDto.From(note, dentist, appointment);
    }

    private async Task<Appointment?> FindAppointmentAsync(
        AddClinicalNoteCommand command,
        CancellationToken cancellationToken)
    {
        if (command.AppointmentId is not { } id)
        {
            return null;
        }

        var appointment = await appointments.GetByIdAsync(id, cancellationToken);

        // One of another patient is answered like one that does not exist.
        return appointment?.PatientId == command.PatientId ? appointment : throw AppointmentErrors.NotFound(id);
    }
}
