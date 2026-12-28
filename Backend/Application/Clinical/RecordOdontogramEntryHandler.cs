using Application.Common;
using Application.Dentists;
using Application.Patients;
using Domain.Clinical;

namespace Application.Clinical;

/// <summary>
/// Records a change of a patient's odontogram, signed by the dentist who is signed in and dated now. It always adds
/// an entry and never touches the previous ones (RN-14). The domain validates the tooth and the surface (RN-13).
/// </summary>
public sealed class RecordOdontogramEntryHandler(
    IPatientRepository patients,
    IDentistRepository dentists,
    IOdontogramRepository odontograms,
    ClinicClock clock,
    IUnitOfWork unitOfWork) : ICommandHandler<RecordOdontogramEntryCommand, OdontogramEntryDto>
{
    public async Task<OdontogramEntryDto> HandleAsync(
        RecordOdontogramEntryCommand command,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(command);

        var patient = await patients.GetByIdAsync(command.PatientId, cancellationToken)
            ?? throw PatientErrors.NotFound(command.PatientId);

        var dentist = await dentists.GetByUserIdAsync(command.ActorUserId, cancellationToken)
            ?? throw ClinicalErrors.NotADentist();

        var entry = OdontogramEntry.Create(
            patient.Id,
            dentist.Id,
            ToothNumber.From(command.Tooth),
            command.Surface,
            command.Condition,
            clock.Now);

        odontograms.Add(entry);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return OdontogramEntryDto.From(entry, dentist);
    }
}
