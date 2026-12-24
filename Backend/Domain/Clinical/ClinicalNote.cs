using Domain.Common;

namespace Domain.Clinical;

/// <summary>
/// A note a dentist writes in the patient's clinical record. Notes are append-only:
/// there is no edit, a correction is a new note. Who may read them (RN-15) is decided
/// by the use cases, not here.
/// </summary>
public sealed class ClinicalNote : Entity<Guid>
{
    public const int TextMaxLength = 4000;

    public Guid PatientId { get; private set; }

    public Guid DentistId { get; private set; }

    public string Text { get; private set; }

    /// <summary>When the note was written, in UTC.</summary>
    public DateTimeOffset WrittenAt { get; private set; }

    // Required by EF Core when it materializes entities.
    private ClinicalNote()
    {
        Text = null!;
    }

    /// <param name="writtenAt">
    /// The current moment, supplied by the caller so the domain has no clock; stored in UTC.
    /// </param>
    public static ClinicalNote Create(Guid patientId, Guid dentistId, string text, DateTimeOffset writtenAt)
    {
        if (patientId == Guid.Empty)
        {
            throw new DomainException(Guard.ValidationCode, "The patient id is not valid.");
        }

        if (dentistId == Guid.Empty)
        {
            throw new DomainException(Guard.ValidationCode, "The dentist id is not valid.");
        }

        return new ClinicalNote
        {
            Id = Guid.CreateVersion7(),
            PatientId = patientId,
            DentistId = dentistId,
            Text = Guard.NotBlank(text, "Text", TextMaxLength),
            WrittenAt = writtenAt.ToUniversalTime()
        };
    }
}
