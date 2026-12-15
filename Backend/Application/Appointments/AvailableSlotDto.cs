using Domain.Appointments;

namespace Application.Appointments;

/// <summary>
/// A free time: the slot in UTC and half-open [StartsAt, EndsAt), with the chairs that are free for all of it,
/// because booking asks for one.
/// </summary>
public sealed record AvailableSlotDto(
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    IReadOnlyList<AvailableChairDto> FreeChairs)
{
    public static AvailableSlotDto From(AvailableSlot slot) => new(
        slot.Range.Start,
        slot.Range.End,
        slot.FreeChairs.Select(chair => new AvailableChairDto(chair.Id, chair.Name)).ToList());
}

/// <summary>A chair that is free in an <see cref="AvailableSlotDto"/>.</summary>
public sealed record AvailableChairDto(Guid Id, string Name);
