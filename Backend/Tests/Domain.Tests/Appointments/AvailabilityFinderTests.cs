using Domain.Appointments;
using Domain.Common;
using Domain.Patients;
using Domain.Procedures;
using Domain.Scheduling;
using Xunit;

namespace Domain.Tests.Appointments;

/// <summary>The free starts of a dentist on one day. All data is fictitious.</summary>
public class AvailabilityFinderTests
{
    // Ecuador has no daylight saving time, so a fixed UTC-5 zone behaves the same on any machine.
    private static readonly TimeZoneInfo Ecuador =
        TimeZoneInfo.CreateCustomTimeZone("ecuador-test", TimeSpan.FromHours(-5), "Ecuador", "Ecuador");

    private static readonly DateOnly Monday = new(2026, 12, 7);
    private static readonly DateTimeOffset LongBefore = new(2026, 12, 1, 7, 0, 0, TimeSpan.FromHours(-5));

    private readonly Patient _patient = Patient.Create(
        DocumentType.Cedula, "1710034065", "Ana", "Pérez", new DateOnly(1990, 5, 20), new DateOnly(2026, 11, 18));

    private readonly Chair _chair1 = Chair.Create("Chair 1");
    private readonly Chair _chair2 = Chair.Create("Chair 2");

    private static DateTimeOffset MondayAt(int hour, int minute = 0) =>
        new(2026, 12, 7, hour, minute, 0, TimeSpan.FromHours(-5));

    private static WorkingHours OnMonday(string start, string end) =>
        new(DayOfWeek.Monday, TimeOnly.ParseExact(start, "HH:mm"), TimeOnly.ParseExact(end, "HH:mm"));

    private static Dentist NewDentist(params WorkingHours[] hours)
    {
        var dentist = Dentist.Create(Guid.CreateVersion7(), "Carla", "Mora", "LIC-123");
        dentist.SetWeeklySchedule(hours);
        return dentist;
    }

    // With a 30-minute procedure, its free starts are 08:00, 08:15, 08:30, 08:45, 09:00, 09:15 and 09:30.
    private static Dentist NewMorningDentist() => NewDentist(OnMonday("08:00", "10:00"));

    private static Procedure Lasting(int minutes) => Procedure.Create($"Procedure {minutes}", null, minutes, 25m);

    private static ScheduleBlock Block(Guid? dentistId, DateTimeOffset start, DateTimeOffset end) =>
        ScheduleBlock.Create(dentistId, new TimeRange(start, end), "Block");

    // Built with an empty context: the test decides what exists, not the rules.
    private Appointment Booked(Dentist dentist, Chair chair, DateTimeOffset start, int minutes = 30) =>
        Appointment.Schedule(
            _patient, dentist, chair, Lasting(minutes), start, Guid.CreateVersion7(), new SchedulingContext(Ecuador, [], []));

    private static IReadOnlyList<AvailableSlot> Find(
        Dentist dentist,
        IReadOnlyCollection<Chair> chairs,
        int minutes = 30,
        IReadOnlyCollection<Appointment>? existing = null,
        IReadOnlyCollection<ScheduleBlock>? blocks = null,
        DateTimeOffset? notBefore = null,
        DateOnly? day = null) =>
        AvailabilityFinder.Find(
            dentist,
            Lasting(minutes),
            chairs,
            day ?? Monday,
            notBefore ?? LongBefore,
            new SchedulingContext(Ecuador, blocks ?? [], existing ?? []));

    // The starts as clinic times, which is how a person reads them.
    private static string Starts(IEnumerable<AvailableSlot> slots) =>
        string.Join(' ', slots.Select(s =>
            TimeOnly.FromDateTime(TimeZoneInfo.ConvertTime(s.Range.Start, Ecuador).DateTime).ToString("HH:mm")));

    // ---- Working hours (RN-01, RN-05) ----

    [Fact]
    public void Find_OffersAStartEvery15Minutes_UpToTheLastOneThatFits()
    {
        var slots = Find(NewMorningDentist(), [_chair1]);

        Assert.Equal("08:00 08:15 08:30 08:45 09:00 09:15 09:30", Starts(slots));
    }

    [Fact]
    public void Find_EachSlotLastsTheProcedure_AndIsInUtc_RN01()
    {
        var slot = Find(NewMorningDentist(), [_chair1], minutes: 45)[0];

        Assert.Equal(new TimeRange(MondayAt(8), MondayAt(8, 45)), slot.Range);
        Assert.Equal(TimeSpan.Zero, slot.Range.Start.Offset);
    }

    [Fact]
    public void Find_CountsTheStepFromTheStartOfEachWorkingBlock()
    {
        var dentist = NewDentist(OnMonday("08:20", "09:20"));

        Assert.Equal("08:20 08:35 08:50", Starts(Find(dentist, [_chair1])));
    }

    [Fact]
    public void Find_DoesNotCrossTheBreakBetweenBlocks_AndOrdersByStart()
    {
        var dentist = NewDentist(OnMonday("14:00", "15:00"), OnMonday("11:00", "12:00"));

        Assert.Equal("11:00 11:15 11:30 14:00 14:15 14:30", Starts(Find(dentist, [_chair1])));
    }

    [Fact]
    public void Find_DoesNotCrossFromOneBlockToTheNext_EvenIfTheyTouch()
    {
        var dentist = NewDentist(OnMonday("08:00", "09:00"), OnMonday("09:00", "10:00"));

        Assert.Equal("08:00 08:15 08:30 09:00 09:15 09:30", Starts(Find(dentist, [_chair1])));
    }

    [Fact]
    public void Find_OnADayTheDentistDoesNotWork_IsEmpty()
    {
        Assert.Empty(Find(NewMorningDentist(), [_chair1], day: Monday.AddDays(1)));
    }

    [Theory]
    [InlineData(120, "08:00")] // Exactly the block.
    [InlineData(121, "")]
    [InlineData(int.MaxValue, "")]
    public void Find_OnlyOffersAProcedureThatFitsInTheBlock(int minutes, string expected)
    {
        Assert.Equal(expected, Starts(Find(NewMorningDentist(), [_chair1], minutes)));
    }

    [Fact]
    public void Find_LateAtNight_StopsAtTheEndOfTheBlock()
    {
        // After 23:45 the next step is midnight: it must stop there and not start over at 00:00.
        var dentist = NewDentist(OnMonday("23:00", "23:59"));

        Assert.Equal("23:00 23:15 23:30 23:45", Starts(Find(dentist, [_chair1], minutes: 10)));
    }

    // ---- Blocks (RN-05) ----

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Find_LeavesOutWhatOverlapsABlockOfTheDentistOrTheClinic_RN05(bool ofTheDentist)
    {
        var dentist = NewMorningDentist();
        var block = Block(ofTheDentist ? dentist.Id : null, MondayAt(8, 30), MondayAt(9));

        // 08:00 ends when the block starts, and 09:00 starts when it ends.
        Assert.Equal("08:00 09:00 09:15 09:30", Starts(Find(dentist, [_chair1], blocks: [block])));
    }

    [Fact]
    public void Find_IgnoresTheBlocksOfOtherDentists()
    {
        var block = Block(Guid.CreateVersion7(), MondayAt(8), MondayAt(10));

        Assert.Equal(7, Find(NewMorningDentist(), [_chair1], blocks: [block]).Count);
    }

    [Fact]
    public void Find_WhenTheWholeDayIsBlocked_IsEmpty()
    {
        var block = Block(null, MondayAt(0), MondayAt(0).AddDays(1));

        Assert.Empty(Find(NewMorningDentist(), [_chair1], blocks: [block]));
    }

    [Fact]
    public void Find_RespectsABlockThatStartedTheDayBefore()
    {
        var dentist = NewMorningDentist();
        var block = Block(dentist.Id, MondayAt(9).AddDays(-1), MondayAt(9));

        Assert.Equal("09:00 09:15 09:30", Starts(Find(dentist, [_chair1], blocks: [block])));
    }

    // ---- Appointments of the dentist (RN-02, RN-04) ----

    [Fact]
    public void Find_LeavesOutWhatOverlapsAnAppointmentOfTheDentist_ButAllowsBackToBack_RN02_RN04()
    {
        var dentist = NewMorningDentist();
        var existing = Booked(dentist, _chair1, MondayAt(8, 30));

        // Chair 2 is always free, so only the dentist can be the reason.
        Assert.Equal("08:00 09:00 09:15 09:30", Starts(Find(dentist, [_chair1, _chair2], existing: [existing])));
    }

    [Fact]
    public void Find_CountsAnAppointmentOfTheDentistInAChairThatIsNowInactive_RN02()
    {
        var dentist = NewMorningDentist();
        var existing = Booked(dentist, _chair2, MondayAt(8, 30));
        _chair2.Deactivate();

        Assert.Equal("08:00 09:00 09:15 09:30", Starts(Find(dentist, [_chair1], existing: [existing])));
    }

    [Theory]
    [InlineData(AppointmentStatus.Cancelled)]
    [InlineData(AppointmentStatus.Completed)]
    [InlineData(AppointmentStatus.NoShow)]
    public void Find_IgnoresAppointmentsThatNoLongerOccupyTime(AppointmentStatus status)
    {
        var dentist = NewMorningDentist();
        var existing = Booked(dentist, _chair1, MondayAt(8), minutes: 120);

        switch (status)
        {
            case AppointmentStatus.Cancelled:
                existing.Cancel("The patient is travelling");
                break;
            case AppointmentStatus.Completed:
                existing.Complete();
                break;
            default:
                existing.MarkNoShow();
                break;
        }

        Assert.Equal(7, Find(dentist, [_chair1], existing: [existing]).Count);
    }

    // ---- Chairs (RN-03) ----

    [Fact]
    public void Find_WithOneChairTaken_OffersTheOther_RN03()
    {
        var existing = Booked(NewMorningDentist(), _chair1, MondayAt(8, 30));

        var slots = Find(NewMorningDentist(), [_chair1, _chair2], existing: [existing]);

        Assert.Equal("08:00 08:15 08:30 08:45 09:00 09:15 09:30", Starts(slots));
        Assert.Equal([_chair1, _chair2], slots[0].FreeChairs); // 08:00, back to back (RN-04).
        Assert.Equal([_chair2], slots[1].FreeChairs);
        Assert.Equal([_chair2], slots[2].FreeChairs);
        Assert.Equal([_chair2], slots[3].FreeChairs);
        Assert.Equal([_chair1, _chair2], slots[4].FreeChairs); // 09:00, back to back (RN-04).
    }

    [Fact]
    public void Find_WithEveryChairTaken_DoesNotOfferThatTime_RN03()
    {
        Appointment[] existing =
        [
            Booked(NewMorningDentist(), _chair1, MondayAt(8, 30)),
            Booked(NewMorningDentist(), _chair2, MondayAt(8, 30))
        ];

        Assert.Equal(
            "08:00 09:00 09:15 09:30",
            Starts(Find(NewMorningDentist(), [_chair1, _chair2], existing: existing)));
    }

    [Fact]
    public void Find_NeverOffersAnInactiveChair()
    {
        _chair1.Deactivate();

        var slots = Find(NewMorningDentist(), [_chair1, _chair2]);

        Assert.Equal(7, slots.Count);
        Assert.All(slots, slot => Assert.Equal([_chair2], slot.FreeChairs));
        Assert.Empty(Find(NewMorningDentist(), [_chair1]));
    }

    [Fact]
    public void Find_WithoutChairs_IsEmpty()
    {
        Assert.Empty(Find(NewMorningDentist(), []));
    }

    // ---- Not before a given instant ----

    [Theory]
    [InlineData(9, 0, "09:00 09:15 09:30")] // Starting right then is allowed.
    [InlineData(9, 1, "09:15 09:30")]
    [InlineData(10, 0, "")]
    public void Find_LeavesOutTheStartsBeforeTheGivenInstant(int hour, int minute, string expected)
    {
        var slots = Find(NewMorningDentist(), [_chair1], notBefore: MondayAt(hour, minute));

        Assert.Equal(expected, Starts(slots));
    }

    [Fact]
    public void Find_OnAPastDay_IsEmpty()
    {
        Assert.Empty(Find(NewMorningDentist(), [_chair1], notBefore: MondayAt(0).AddDays(1)));
    }

    // ---- Inactive records ----

    [Fact]
    public void Find_WithAnInactiveDentist_ThrowsValidation()
    {
        var dentist = NewMorningDentist();
        dentist.Deactivate();

        var ex = Assert.Throws<DomainException>(() => Find(dentist, [_chair1]));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void Find_WithAnInactiveProcedure_ThrowsValidation()
    {
        var procedure = Lasting(30);
        procedure.Deactivate();

        var ex = Assert.Throws<DomainException>(() => AvailabilityFinder.Find(
            NewMorningDentist(), procedure, [_chair1], Monday, LongBefore, new SchedulingContext(Ecuador, [], [])));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    // ---- Same rules as booking ----

    [Fact]
    public void Find_OffersExactlyWhatScheduleAccepts()
    {
        var dentist = NewDentist(OnMonday("08:00", "12:00"), OnMonday("14:00", "18:00"));
        var otherDentist = NewDentist(OnMonday("08:00", "18:00"));
        var procedure = Lasting(45);
        Chair[] chairs = [_chair1, _chair2];

        var cancelled = Booked(dentist, _chair1, MondayAt(16));
        cancelled.Cancel("The patient is travelling");

        var context = new SchedulingContext(
            Ecuador,
            [
                Block(null, MondayAt(8), MondayAt(8, 40)),
                Block(dentist.Id, MondayAt(17), MondayAt(17, 10)),
                Block(otherDentist.Id, MondayAt(8), MondayAt(18))
            ],
            [
                Booked(dentist, _chair1, MondayAt(10), minutes: 20),
                Booked(otherDentist, _chair1, MondayAt(11)),
                Booked(otherDentist, _chair2, MondayAt(14)),
                Booked(otherDentist, _chair1, MondayAt(14, 15), minutes: 60),
                cancelled
            ]);

        bool ScheduleAccepts(DateTimeOffset start, Chair chair)
        {
            try
            {
                Appointment.Schedule(_patient, dentist, chair, procedure, start, Guid.CreateVersion7(), context);
                return true;
            }
            catch (DomainException)
            {
                return false;
            }
        }

        // Every 15 minutes of the whole day, in both chairs. Both working blocks start on the hour.
        var accepted =
            (from step in Enumerable.Range(0, 24 * 4)
             let start = MondayAt(0).AddMinutes(15 * step)
             from chair in chairs
             where ScheduleAccepts(start, chair)
             select (start, chair.Id)).ToList();

        var offered =
            (from slot in AvailabilityFinder.Find(dentist, procedure, chairs, Monday, LongBefore, context)
             from chair in slot.FreeChairs
             select (slot.Range.Start, chair.Id)).ToList();

        Assert.NotEmpty(offered);
        Assert.Equal(accepted, offered);
    }
}
