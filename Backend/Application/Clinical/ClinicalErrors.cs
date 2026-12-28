using Domain.Common;

namespace Application.Clinical;

internal static class ClinicalErrors
{
    public const string NotesNotAllowedCode = "RN-15";

    public static DomainException NotesNotAllowed() =>
        new(NotesNotAllowedCode, "Only a dentist or an administrator can see the clinical notes.");

    public static DomainException NotADentist() =>
        new(DomainException.ValidationCode, "The signed-in user has no dentist record, so it cannot be the author.");
}
