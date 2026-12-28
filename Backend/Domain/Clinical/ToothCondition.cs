namespace Domain.Clinical;

/// <summary>What the dentist finds, either on one surface or on the whole tooth.</summary>
public enum ToothCondition : byte
{
    // On one surface.
    Healthy = 1,
    Caries = 2,
    Restoration = 3,
    Sealant = 4,
    Fracture = 5,

    // On the whole tooth.
    Present = 6,
    Missing = 7,
    Crown = 8,
    ExtractionIndicated = 9,
}
