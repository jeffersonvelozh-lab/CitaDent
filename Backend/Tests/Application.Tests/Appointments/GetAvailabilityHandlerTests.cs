using Application.Appointments;
using Application.Tests.Fakes;
using Domain.Appointments;
using Domain.Common;
using Domain.Patients;
using Domain.Procedures;
using Domain.Scheduling;

namespace Application.Tests.Appointments;

/// <summary>
/// The free times of a dentist, with in-memory doubles. The rules themselves are tested in the domain.
/// All data is fictitious.
/// </summary>
public class GetAvailabilityHandlerTests
{
    private static readonly TimeSpan Ecuador = TimeSpan.FromHours(-5);
    private static readonly DateOnly Monday = new(2026, 12, 7);

    private readonly FakeDentistRepository _dentists = new();
    private readonly FakeProcedureRepository _procedures = new();
    private readonly FakeChairRepository _chairs = new();
    private readonly FakeScheduleBlockRepository _blocks = new();
    private readonly FakeAppointmentRepository _appointments = new();

    private readonly Dentist _dentist;
    private readonly Procedure _procedure;
    private readonly Chair _chair1;
    private readonly Chair _chair2;

    // Tuesday, December 1, 2026, 07:00 at the clinic.
    private DateTimeOffset _now = new(2026, 12, 1, 7, 0, 0, Ecuador);

    public GetAvailabilityHandlerTests()
    {
        _dentist = _dentists.Seed(NewDentist(new TimeOnly(8, 0), new TimeOnly(9, 0)));
        _procedure = _procedures.Seed(Procedure.Create("Limpieza", null, 30, 25m));
        _chair2 = _chairs.Seed(Chair.Create("Sillón 2"));
        _chair1 = _chairs.Seed(Chair.Create("Sillón 1"));
    }

    private static DateTimeOffset MondayAt(int hour, int minute = 0) => new(2026, 12, 7, hour, minute, 0, Ecuador);

    private static Dentist NewDentist(TimeOnly start, TimeOnly end)
    {
        var dentist = Dentist.Create(Guid.CreateVersion7(), "Carla", "Mora", "LIC-001");
        dentist.SetWeeklySchedule([new WorkingHours(DayOfWeek.Monday, start, end)]);
        return dentist;
    }

    private Task<IReadOnlyList<AvailableSlotDto>> GetAsync(
        DateOnly? day = null,
        Guid? dentistId = null,
        Guid? procedureId = null)
    {
        var clock = TestClinic.ClockAt(_now.ToUniversalTime());
        var handler = new GetAvailabilityHandler(
            _dentists, _procedures, _chairs, new SchedulingContextLoader(_blocks, _appointments, clock), clock);

        return handler.HandleAsync(
            new GetAvailabilityQuery(dentistId ?? _dentist.Id, procedureId ?? _procedure.Id, day ?? Monday));
    }

    private async Task AssertValidationAsync(Func<Task> action)
    {
        var ex = await Assert.ThrowsAsync<DomainException>(action);
        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public async Task Get_ReturnsTheSlotsInUtc_WithTheFreeChairsByName()
    {
        var slots = await GetAsync();

        Assert.Equal([MondayAt(8), MondayAt(8, 15), MondayAt(8, 30)], slots.Select(s => s.StartsAt));
        Assert.Equal(MondayAt(8, 30), slots[0].EndsAt);
        Assert.Equal(TimeSpan.Zero, slots[0].StartsAt.Offset);
        Assert.Equal(
            [new AvailableChairDto(_chair1.Id, "Sillón 1"), new AvailableChairDto(_chair2.Id, "Sillón 2")],
            slots[0].FreeChairs);
    }

    [Fact]
    public async Task Get_LoadsTheWholeClinicDay()
    {
        await GetAsync();

        // From December 7, 00:00 to December 8, 00:00 at the clinic (UTC-5).
        var day = new TimeRange(
            new DateTimeOffset(2026, 12, 7, 5, 0, 0, TimeSpan.Zero),
            new DateTimeOffset(2026, 12, 8, 5, 0, 0, TimeSpan.Zero));
        Assert.Equal(day, _appointments.LastRangeQuery);
        Assert.Equal(day, _blocks.LastListedRange);
    }

    [Fact]
    public async Task Get_AppliesTheBlocksAndTheAppointmentsOfOtherDentists()
    {
        _blocks.Seed(ScheduleBlock.Create(null, new TimeRange(MondayAt(8, 45), MondayAt(9)), "Reunión"));
        _appointments.Overlapping.Add(Appointment.Schedule(
            Patient.Create(
                DocumentType.Cedula, "1710034065", "Ana", "Pérez", new DateOnly(1990, 5, 20), new DateOnly(2026, 11, 18)),
            NewDentist(new TimeOnly(8, 0), new TimeOnly(9, 0)),
            _chair1,
            _procedure,
            MondayAt(8),
            Guid.CreateVersion7(),
            new SchedulingContext(TestClinic.Ecuador, [], [])));

        var slots = await GetAsync();

        Assert.Equal([MondayAt(8), MondayAt(8, 15)], slots.Select(s => s.StartsAt));
        Assert.All(slots, slot => Assert.Equal(_chair2.Id, Assert.Single(slot.FreeChairs).Id));
    }

    [Fact]
    public async Task Get_LeavesOutInactiveChairs()
    {
        _chair1.Deactivate();

        var slots = await GetAsync();

        Assert.Equal(3, slots.Count);
        Assert.All(slots, slot => Assert.Equal(_chair2.Id, Assert.Single(slot.FreeChairs).Id));
    }

    [Fact]
    public async Task Get_Today_LeavesOutTheStartsThatAlreadyPassed()
    {
        _now = MondayAt(8, 15);

        var slots = await GetAsync();

        // Starting right now is allowed, as when booking (RN-06).
        Assert.Equal([MondayAt(8, 15), MondayAt(8, 30)], slots.Select(s => s.StartsAt));
    }

    [Fact]
    public async Task Get_LateAtNight_UsesTheClinicDay_NotTheUtcOne()
    {
        // 23:10 on Monday at the clinic is already Tuesday in UTC.
        _now = MondayAt(23, 10);
        var lateDentist = _dentists.Seed(NewDentist(new TimeOnly(22, 0), new TimeOnly(23, 59)));

        var slots = await GetAsync(dentistId: lateDentist.Id);

        Assert.Equal(MondayAt(23, 15), Assert.Single(slots).StartsAt);
    }

    [Fact]
    public async Task Get_OfAPastDay_IsEmpty()
    {
        _now = MondayAt(7).AddDays(1);

        Assert.Empty(await GetAsync());
    }

    [Fact]
    public async Task Get_OfADayTheDentistDoesNotWork_IsEmpty()
    {
        Assert.Empty(await GetAsync(Monday.AddDays(1)));
    }

    [Fact]
    public async Task Get_WithAnUnknownDentistOrProcedure_ThrowsValidation()
    {
        await AssertValidationAsync(() => GetAsync(dentistId: Guid.CreateVersion7()));
        await AssertValidationAsync(() => GetAsync(procedureId: Guid.CreateVersion7()));

        Assert.Null(_appointments.LastRangeQuery);
    }

    [Fact]
    public async Task Get_WithAnInactiveDentist_ThrowsValidation()
    {
        _dentist.Deactivate();

        await AssertValidationAsync(() => GetAsync());
    }

    [Fact]
    public async Task Get_WithAnInactiveProcedure_ThrowsValidation()
    {
        _procedure.Deactivate();

        await AssertValidationAsync(() => GetAsync());
    }

    [Fact]
    public async Task Get_AtTheEndOfTheCalendar_ThrowsValidation()
    {
        await AssertValidationAsync(() => GetAsync(DateOnly.MaxValue));
    }
}
