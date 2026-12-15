using Domain.Common;
using Domain.Scheduling;

namespace Domain.Appointments;

/// <summary>
/// A time when a procedure can be booked with a dentist, with the chairs that are free for all of it
/// (at least one). It reserves nothing: booking checks the rules again.
/// </summary>
public sealed record AvailableSlot(TimeRange Range, IReadOnlyList<Chair> FreeChairs);
