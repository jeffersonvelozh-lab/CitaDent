using Domain.Common;

namespace Domain.Clinical;

/// <summary>
/// The patient's medical background, one per patient: blood type, allergies, conditions,
/// current medications and free observations. Every field is optional.
/// Who may read or change it (RN-15) is decided by the use cases, not here.
/// </summary>
public sealed class MedicalHistory : Entity<Guid>
{
    public const int TextMaxLength = 1000;

    public Guid PatientId { get; private set; }

    public BloodType? BloodType { get; private set; }

    public string? Allergies { get; private set; }

    public string? MedicalConditions { get; private set; }

    public string? CurrentMedications { get; private set; }

    public string? Observations { get; private set; }

    // Required by EF Core when it materializes entities.
    private MedicalHistory()
    {
    }

    public static MedicalHistory Create(
        Guid patientId,
        BloodType? bloodType = null,
        string? allergies = null,
        string? medicalConditions = null,
        string? currentMedications = null,
        string? observations = null)
    {
        if (patientId == Guid.Empty)
        {
            throw new DomainException(Guard.ValidationCode, "The patient id is not valid.");
        }

        var history = new MedicalHistory
        {
            Id = Guid.CreateVersion7(),
            PatientId = patientId
        };

        history.Update(bloodType, allergies, medicalConditions, currentMedications, observations);

        return history;
    }

    /// <summary>
    /// Replaces the whole history; a null or blank text clears that field.
    /// The id and the patient do not change. If a value is invalid, nothing changes.
    /// </summary>
    public void Update(
        BloodType? bloodType,
        string? allergies,
        string? medicalConditions,
        string? currentMedications,
        string? observations)
    {
        if (bloodType is { } value && !Enum.IsDefined(value))
        {
            throw new DomainException(Guard.ValidationCode, "Unknown blood type.");
        }

        var validAllergies = Guard.OptionalMax(allergies, "Allergies", TextMaxLength);
        var validConditions = Guard.OptionalMax(medicalConditions, "Medical conditions", TextMaxLength);
        var validMedications = Guard.OptionalMax(currentMedications, "Current medications", TextMaxLength);
        var validObservations = Guard.OptionalMax(observations, "Observations", TextMaxLength);

        BloodType = bloodType;
        Allergies = validAllergies;
        MedicalConditions = validConditions;
        CurrentMedications = validMedications;
        Observations = validObservations;
    }
}
