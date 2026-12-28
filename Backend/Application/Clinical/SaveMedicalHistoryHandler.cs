using Application.Common;
using Application.Patients;
using Domain.Clinical;

namespace Application.Clinical;

/// <summary>
/// Records the medical history of a patient, active or not: creates it the first time and replaces it whole
/// afterwards. The domain validates the data.
/// </summary>
public sealed class SaveMedicalHistoryHandler(
    IPatientRepository patients,
    IMedicalHistoryRepository histories,
    IUnitOfWork unitOfWork) : ICommandHandler<SaveMedicalHistoryCommand, MedicalHistoryDto>
{
    public async Task<MedicalHistoryDto> HandleAsync(
        SaveMedicalHistoryCommand command,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(command);

        var patient = await patients.GetByIdAsync(command.PatientId, cancellationToken)
            ?? throw PatientErrors.NotFound(command.PatientId);

        var history = await histories.GetByPatientIdAsync(patient.Id, cancellationToken);

        if (history is null)
        {
            history = MedicalHistory.Create(
                patient.Id,
                command.BloodType,
                command.Allergies,
                command.MedicalConditions,
                command.CurrentMedications,
                command.Observations);
            histories.Add(history);
        }
        else
        {
            history.Update(
                command.BloodType,
                command.Allergies,
                command.MedicalConditions,
                command.CurrentMedications,
                command.Observations);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return MedicalHistoryDto.From(history);
    }
}
