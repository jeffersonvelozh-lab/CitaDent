using Application.Common;
using Application.Dentists;
using Application.Patients;
using Domain.Clinical;

namespace Application.Clinical;

/// <summary>
/// Adds a note to a patient's record, signed by the dentist who is signed in and dated now. Only a user with a
/// dentist record can be the author. The previous notes never change.
/// </summary>
public sealed class AddClinicalNoteHandler(
    IPatientRepository patients,
    IDentistRepository dentists,
    IClinicalNoteRepository notes,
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

        var note = ClinicalNote.Create(patient.Id, dentist.Id, command.Text, clock.Now);

        notes.Add(note);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return ClinicalNoteDto.From(note, dentist);
    }
}
