using Domain.Clinical;

namespace Application.Clinical;

/// <summary>The full medical history of the patient: a null or blank field is cleared.</summary>
public sealed record SaveMedicalHistoryCommand(
    Guid PatientId,
    BloodType? BloodType,
    string? Allergies,
    string? MedicalConditions,
    string? CurrentMedications,
    string? Observations);
