using Domain.Common;

namespace Domain.Clinical;

/// <summary>
/// One change in a patient's odontogram, with its date and dentist. Entries are append-only (RN-14):
/// there is no edit, a correction is a new entry. <see cref="Odontogram"/> works out the current state.
/// </summary>
public sealed class OdontogramEntry : Entity<Guid>
{
    public Guid PatientId { get; private set; }

    public Guid DentistId { get; private set; }

    public ToothNumber Tooth { get; private set; }

    /// <summary>The surface the condition applies to, or null when it applies to the whole tooth.</summary>
    public ToothSurface? Surface { get; private set; }

    public ToothCondition Condition { get; private set; }

    /// <summary>When the change was recorded, in UTC.</summary>
    public DateTimeOffset RecordedAt { get; private set; }

    // Required by EF Core when it materializes entities.
    private OdontogramEntry()
    {
        Tooth = null!;
    }

    /// <param name="surface">Null for a condition of the whole tooth.</param>
    /// <param name="recordedAt">
    /// The current moment, supplied by the caller so the domain has no clock; stored in UTC.
    /// </param>
    public static OdontogramEntry Create(
        Guid patientId,
        Guid dentistId,
        ToothNumber tooth,
        ToothSurface? surface,
        ToothCondition condition,
        DateTimeOffset recordedAt)
    {
        ArgumentNullException.ThrowIfNull(tooth);

        if (patientId == Guid.Empty)
        {
            throw new DomainException(Guard.ValidationCode, "The patient id is not valid.");
        }

        if (dentistId == Guid.Empty)
        {
            throw new DomainException(Guard.ValidationCode, "The dentist id is not valid.");
        }

        if (surface is { } value && !Enum.IsDefined(value))
        {
            throw new DomainException("RN-13", "Unknown tooth surface.");
        }

        if (!Enum.IsDefined(condition))
        {
            throw new DomainException(Guard.ValidationCode, "Unknown tooth condition.");
        }

        if (AppliesToWholeTooth(condition) != surface is null)
        {
            throw new DomainException(
                Guard.ValidationCode,
                surface is null
                    ? $"The condition {condition} needs a surface."
                    : $"The condition {condition} applies to the whole tooth, not to a surface.");
        }

        return new OdontogramEntry
        {
            Id = Guid.CreateVersion7(),
            PatientId = patientId,
            DentistId = dentistId,
            Tooth = tooth,
            Surface = surface,
            Condition = condition,
            RecordedAt = recordedAt.ToUniversalTime()
        };
    }

    private static bool AppliesToWholeTooth(ToothCondition condition) => condition
        is ToothCondition.Present
        or ToothCondition.Missing
        or ToothCondition.Crown
        or ToothCondition.ExtractionIndicated;
}
