using Domain.Clinical;

namespace WebApiRest.Contracts.Clinical;

/// <summary>
/// Body of PUT /api/patients/{id}/medical-history: the full history, so fields left out are cleared.
/// </summary>
public sealed record MedicalHistoryRequest(
    BloodType? BloodType = null,
    string? Allergies = null,
    string? MedicalConditions = null,
    string? CurrentMedications = null,
    string? Observations = null);
