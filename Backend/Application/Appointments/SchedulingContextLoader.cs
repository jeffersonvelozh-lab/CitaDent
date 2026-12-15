using Application.Common;
using Application.ScheduleBlocks;
using Domain.Appointments;
using Domain.Common;

namespace Application.Appointments;

/// <summary>
/// Builds the <see cref="SchedulingContext"/> the domain needs, loading only what overlaps the requested time:
/// the blocks of the dentist and of the whole clinic (RN-05), and the Scheduled appointments (RN-02, RN-03).
/// The domain only checks overlaps, so anything outside that time would change no decision. It does not check
/// that the dentist or chair exist: the use case loads them anyway.
/// </summary>
public sealed class SchedulingContextLoader(
    IScheduleBlockRepository blocks,
    IAppointmentRepository appointments,
    ClinicClock clock)
{
    /// <summary>To decide whether one slot fits: only the appointments of that dentist or that chair.</summary>
    public async Task<SchedulingContext> LoadAsync(
        Guid dentistId,
        Guid chairId,
        TimeRange slot,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(slot);

        // One after the other: both use the same DbContext, which does not allow parallel queries.
        var blocksInSlot = await blocks.ListAsync(slot, dentistId, includeClinicWide: true, cancellationToken);
        var appointmentsInSlot = await appointments.ListScheduledOverlappingAsync(slot, dentistId, chairId, cancellationToken);

        return new SchedulingContext(clock.TimeZone, blocksInSlot, appointmentsInSlot);
    }

    /// <summary>
    /// To find the dentist's free times in a range: the appointments of every dentist, because the others'
    /// occupy chairs too.
    /// </summary>
    public async Task<SchedulingContext> LoadForRangeAsync(
        Guid dentistId,
        TimeRange range,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(range);

        var blocksInRange = await blocks.ListAsync(range, dentistId, includeClinicWide: true, cancellationToken);
        var appointmentsInRange = await appointments.ListAllScheduledOverlappingAsync(range, cancellationToken);

        return new SchedulingContext(clock.TimeZone, blocksInRange, appointmentsInRange);
    }
}
