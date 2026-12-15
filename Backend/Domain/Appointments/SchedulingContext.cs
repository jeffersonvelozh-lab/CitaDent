using Domain.Common;
using Domain.Scheduling;

namespace Domain.Appointments;

/// <summary>
/// The data the domain needs to decide whether a new appointment fits, or which times are free. The
/// application layer loads it (only the records near the requested time, not whole tables) and the domain
/// applies the rules. Booking and availability share the checks below, so they cannot disagree.
/// </summary>
/// <param name="ClinicTimeZone">The clinic's local time zone, used to read the dentists' working hours.</param>
/// <param name="Blocks">Vacations and holidays that may overlap that time, for the dentist or the whole clinic.</param>
/// <param name="ExistingAppointments">
/// Appointments that may overlap that time: to book, those of the dentist or the chair; to find free times,
/// those of every dentist and chair.
/// </param>
public sealed record SchedulingContext(
    TimeZoneInfo ClinicTimeZone,
    IReadOnlyCollection<ScheduleBlock> Blocks,
    IReadOnlyCollection<Appointment> ExistingAppointments)
{
    /// <summary>True when a block of the dentist or of the whole clinic overlaps the slot (RN-05).</summary>
    public bool IsBlocked(Guid dentistId, TimeRange slot) =>
        Blocks.Any(block => block.Affects(dentistId, slot));

    /// <summary>True when the dentist has a scheduled appointment that overlaps the slot (RN-02).</summary>
    public bool IsDentistBusy(Guid dentistId, TimeRange slot) =>
        ExistingAppointments.Any(a => a.DentistId == dentistId && Occupies(a, slot));

    /// <summary>True when the chair has a scheduled appointment that overlaps the slot (RN-03).</summary>
    public bool IsChairBusy(Guid chairId, TimeRange slot) =>
        ExistingAppointments.Any(a => a.ChairId == chairId && Occupies(a, slot));

    // Only scheduled appointments occupy time, and back-to-back ones do not overlap (RN-04).
    private static bool Occupies(Appointment appointment, TimeRange slot) =>
        appointment.Status == AppointmentStatus.Scheduled && appointment.Slot.OverlapsWith(slot);
}
