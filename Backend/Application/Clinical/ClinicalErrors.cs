using Domain.Common;

namespace Application.Clinical;

internal static class ClinicalErrors
{
    public static DomainException NotADentist() =>
        new(DomainException.ValidationCode, "The signed-in user has no dentist record, so it cannot be the author.");
}
