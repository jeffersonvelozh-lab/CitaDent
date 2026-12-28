using Domain.Clinical;
using Domain.Scheduling;

namespace Application.Clinical;

/// <summary>
/// One change of the odontogram. <paramref name="Tooth"/> is the FDI number; a null <paramref name="Surface"/>
/// means the whole tooth. The dentist's name is the current one, not the one at the time of the change.
/// </summary>
public sealed record OdontogramEntryDto(
    Guid Id,
    int Tooth,
    ToothSurface? Surface,
    ToothCondition Condition,
    Guid DentistId,
    string DentistName,
    DateTimeOffset RecordedAt)
{
    public static OdontogramEntryDto From(OdontogramEntry entry, Dentist dentist)
    {
        ArgumentNullException.ThrowIfNull(entry);
        ArgumentNullException.ThrowIfNull(dentist);

        return new OdontogramEntryDto(
            entry.Id,
            entry.Tooth.Value,
            entry.Surface,
            entry.Condition,
            entry.DentistId,
            $"{dentist.FirstName} {dentist.LastName}",
            entry.RecordedAt);
    }
}
