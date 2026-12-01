using Domain.Common;
using Domain.Procedures;
using Domain.Scheduling;

namespace Domain.Appointments;

/// <summary>
/// Finds when a procedure can be booked with a dentist on one day. It applies the same rules as
/// <see cref="Appointment.Schedule"/> (RN-01 to RN-05), so booking accepts every time and chair it offers
/// while nothing else changes.
/// </summary>
public static class AvailabilityFinder
{
    /// <summary>Time between the starts offered, counted from the start of each working block.</summary>
    public static readonly TimeSpan Step = TimeSpan.FromMinutes(15);

    /// <summary>
    /// The free slots ordered by start, each with its free chairs in the order of <paramref name="chairs"/>.
    /// Inactive chairs are skipped; an inactive dentist or procedure is a validation error.
    /// </summary>
    /// <param name="dentist">The dentist, with the weekly schedule.</param>
    /// <param name="procedure">What would be booked; it decides how long each slot lasts (RN-01).</param>
    /// <param name="chairs">The chairs that could be used.</param>
    /// <param name="day">The day at the clinic, in its local time zone.</param>
    /// <param name="notBefore">Earlier starts are left out. The domain has no clock: the caller passes "now".</param>
    /// <param name="context">
    /// The blocks and appointments that may overlap the day, including other dentists' appointments,
    /// because they occupy chairs.
    /// </param>
    public static IReadOnlyList<AvailableSlot> Find(
        Dentist dentist,
        Procedure procedure,
        IReadOnlyCollection<Chair> chairs,
        DateOnly day,
        DateTimeOffset notBefore,
        SchedulingContext context)
    {
        ArgumentNullException.ThrowIfNull(dentist);
        ArgumentNullException.ThrowIfNull(procedure);
        ArgumentNullException.ThrowIfNull(chairs);
        ArgumentNullException.ThrowIfNull(context);

        Appointment.EnsureActive(dentist.IsActive, "dentist");
        Appointment.EnsureActive(procedure.IsActive, "procedure");

        var activeChairs = chairs.Where(chair => chair.IsActive).ToList();
        var available = new List<AvailableSlot>();

        foreach (var slot in CandidateSlots(dentist, procedure.Duration, day, context.ClinicTimeZone))
        {
            if (slot.Start < notBefore
                || !dentist.WorksDuring(slot, context.ClinicTimeZone)
                || context.IsBlocked(dentist.Id, slot)
                || context.IsDentistBusy(dentist.Id, slot))
            {
                continue;
            }

            var freeChairs = activeChairs.Where(chair => !context.IsChairBusy(chair.Id, slot)).ToList();

            if (freeChairs.Count > 0)
            {
                available.Add(new AvailableSlot(slot, freeChairs));
            }
        }

        return available;
    }

    // Every step of each working block of the day where the whole procedure fits. Times are counted as
    // TimeSpan because TimeOnly starts over at midnight, and a block can end right before it.
    private static IEnumerable<TimeRange> CandidateSlots(
        Dentist dentist,
        TimeSpan duration,
        DateOnly day,
        TimeZoneInfo clinicTimeZone)
    {
        foreach (var block in dentist.WeeklySchedule.Where(h => h.Day == day.DayOfWeek).OrderBy(h => h.Start))
        {
            var lastStart = block.End.ToTimeSpan() - duration;

            for (var time = block.Start.ToTimeSpan(); time <= lastStart; time += Step)
            {
                var local = day.ToDateTime(TimeOnly.FromTimeSpan(time), DateTimeKind.Unspecified);

                // A local time skipped by a daylight saving change does not exist. Ecuador has none.
                if (clinicTimeZone.IsInvalidTime(local))
                {
                    continue;
                }

                var start = new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(local, clinicTimeZone), TimeSpan.Zero);

                yield return TimeRange.FromStartAndDuration(start, duration);
            }
        }
    }
}
