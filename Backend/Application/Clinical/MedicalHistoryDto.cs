using Domain.Clinical;

namespace Application.Clinical;

/// <summary>A patient's medical history. Every field is null when nothing was recorded.</summary>
public sealed record MedicalHistoryDto(
    Guid PatientId,
    BloodType? BloodType,
    string? Allergies,
    string? MedicalConditions,
    string? CurrentMedications,
    string? Observations)
{
    public static MedicalHistoryDto From(MedicalHistory history)
    {
        ArgumentNullException.ThrowIfNull(history);

        return new MedicalHistoryDto(
            history.PatientId,
            history.BloodType,
            history.Allergies,
            history.MedicalConditions,
            history.CurrentMedications,
            history.Observations);
    }

    public static MedicalHistoryDto Empty(Guid patientId) => new(patientId, null, null, null, null, null);
}
