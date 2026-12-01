using Application.Tests.Fakes;
using Domain.Common;

namespace Application.Tests.Common;

public class ClinicClockTests
{
    [Fact]
    public void Today_LateAtNightInEcuador_IsStillTheEcuadorianDate()
    {
        // 2026-12-02 03:30 UTC is 2026-12-01 22:30 in Ecuador.
        var clock = TestClinic.ClockAt(new DateTimeOffset(2026, 12, 2, 3, 30, 0, TimeSpan.Zero));

        Assert.Equal(new DateOnly(2026, 12, 1), clock.Today);
    }

    [Fact]
    public void Today_InTheMorning_IsTheSameDateAsUtc()
    {
        var clock = TestClinic.ClockAt(new DateTimeOffset(2026, 12, 2, 14, 0, 0, TimeSpan.Zero));

        Assert.Equal(new DateOnly(2026, 12, 2), clock.Today);
    }

    [Fact]
    public void Now_CarriesTheClinicOffset()
    {
        var clock = TestClinic.ClockAt(new DateTimeOffset(2026, 12, 2, 14, 0, 0, TimeSpan.Zero));

        Assert.Equal(TimeSpan.FromHours(-5), clock.Now.Offset);
        Assert.Equal(9, clock.Now.Hour);
    }

    [Fact]
    public void DayRange_GoesFromOneClinicMidnightToTheNext()
    {
        var clock = TestClinic.ClockAt(new DateTimeOffset(2026, 12, 2, 14, 0, 0, TimeSpan.Zero));

        var range = clock.DayRange(new DateOnly(2026, 12, 31));

        Assert.Equal(new DateTimeOffset(2026, 12, 31, 5, 0, 0, TimeSpan.Zero), range.Start);
        Assert.Equal(new DateTimeOffset(2027, 1, 1, 5, 0, 0, TimeSpan.Zero), range.End);
    }

    [Fact]
    public void DayRange_AtTheStartOfTheCalendar_Works()
    {
        var clock = TestClinic.ClockAt(new DateTimeOffset(2026, 12, 2, 14, 0, 0, TimeSpan.Zero));

        Assert.Equal(TimeSpan.FromDays(1), clock.DayRange(DateOnly.MinValue).Duration);
    }

    [Fact]
    public void DayRange_OfTheLastDayOfTheCalendar_ThrowsValidation()
    {
        var clock = TestClinic.ClockAt(new DateTimeOffset(2026, 12, 2, 14, 0, 0, TimeSpan.Zero));

        var ex = Assert.Throws<DomainException>(() => clock.DayRange(DateOnly.MaxValue));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }
}
