using Domain.Common;

namespace Application.Common;

/// <summary>
/// The clinic's local time. The domain has no clock: use cases ask this class for "today" or "now"
/// in the clinic's time zone (America/Guayaquil) and pass it to the domain. Near midnight the
/// date in UTC is already the next day, so never use the UTC date as "today".
/// </summary>
public sealed class ClinicClock(TimeProvider timeProvider, TimeZoneInfo timeZone)
{
    public TimeZoneInfo TimeZone { get; } = timeZone ?? throw new ArgumentNullException(nameof(timeZone));

    /// <summary>The current instant, with the clinic's offset (for example -05:00).</summary>
    public DateTimeOffset Now => TimeZoneInfo.ConvertTime(timeProvider.GetUtcNow(), TimeZone);

    /// <summary>Today's date at the clinic.</summary>
    public DateOnly Today => DateOnly.FromDateTime(Now.DateTime);

    /// <summary>
    /// The whole <paramref name="day"/> at the clinic, as instants: from its midnight to the next one (half-open).
    /// The last day of the calendar has no next midnight, so it fails with VALIDATION.
    /// </summary>
    public TimeRange DayRange(DateOnly day)
    {
        if (day == DateOnly.MaxValue)
        {
            throw DayOutOfRange();
        }

        return new TimeRange(StartOfDay(day), StartOfDay(day.AddDays(1)));
    }

    private DateTimeOffset StartOfDay(DateOnly day)
    {
        var localMidnight = day.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified);

        try
        {
            return new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(localMidnight, TimeZone), TimeSpan.Zero);
        }
        catch (ArgumentException)
        {
            throw DayOutOfRange();
        }
    }

    private static DomainException DayOutOfRange() =>
        new(DomainException.ValidationCode, "The day is out of range.");
}
