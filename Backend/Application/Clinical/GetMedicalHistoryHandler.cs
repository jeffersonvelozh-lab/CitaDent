using Application.Common;
using Application.Patients;

namespace Application.Clinical;

/// <summary>
/// The medical history of a patient, active or not. A patient without one gets an empty history, so NOT-FOUND
/// always means that the patient does not exist.
/// </summary>
public sealed class GetMedicalHistoryHandler(IPatientRepository patients, IMedicalHistoryRepository histories)
    : IQueryHandler<GetMedicalHistoryQuery, MedicalHistoryDto>
{
    public async Task<MedicalHistoryDto> HandleAsync(
        GetMedicalHistoryQuery query,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);

        var patient = await patients.GetByIdAsync(query.PatientId, cancellationToken)
            ?? throw PatientErrors.NotFound(query.PatientId);

        var history = await histories.GetByPatientIdAsync(patient.Id, cancellationToken);

        return history is null ? MedicalHistoryDto.Empty(patient.Id) : MedicalHistoryDto.From(history);
    }
}
