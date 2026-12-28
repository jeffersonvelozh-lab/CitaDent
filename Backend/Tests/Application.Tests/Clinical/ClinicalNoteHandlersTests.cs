using Application.Clinical;
using Application.Common;
using Application.Tests.Fakes;
using Domain.Appointments;
using Domain.Clinical;
using Domain.Common;
using Domain.Patients;
using Domain.Procedures;
using Domain.Scheduling;
using Domain.Users;

namespace Application.Tests.Clinical;

/// <summary>List and add clinical notes, with in-memory doubles. All data is fictitious.</summary>
public class ClinicalNoteHandlersTests
{
    private static readonly DateTimeOffset UtcNow = new(2026, 12, 28, 15, 0, 0, TimeSpan.Zero);

    private readonly FakePatientRepository _patients = new();
    private readonly FakeDentistRepository _dentists = new();
    private readonly FakeClinicalNoteRepository _notes = new();
    private readonly FakeAppointmentRepository _appointments = new();
    private readonly FakeUnitOfWork _unitOfWork = new();
    private readonly Patient _patient;
    private readonly Dentist _dentist;
    private readonly Dentist _colleague;

    public ClinicalNoteHandlersTests()
    {
        _patient = _patients.Seed(Patient.Create(
            DocumentType.Cedula, "0923456784", "Lucía", "Andrade", new DateOnly(1990, 3, 15), new DateOnly(2026, 11, 1)));
        _dentist = _dentists.Seed(Dentist.Create(Guid.CreateVersion7(), "Carla", "Mora", "LIC-1"));
        _colleague = _dentists.Seed(Dentist.Create(Guid.CreateVersion7(), "Andrés", "Vega", "LIC-2"));
    }

    private Task<PagedResult<ClinicalNoteDto>> ListAsync(
        UserRole role = UserRole.Dentist,
        Guid? patientId = null,
        int page = 1,
        int pageSize = 20) =>
        new ListClinicalNotesHandler(_patients, _notes, _dentists, _appointments)
            .HandleAsync(new ListClinicalNotesQuery(patientId ?? _patient.Id, role, page, pageSize));

    private Task<ClinicalNoteDto> AddAsync(
        string text,
        int minutesLater = 0,
        Guid? patientId = null,
        Guid? userId = null,
        Guid? appointmentId = null) =>
        new AddClinicalNoteHandler(
                _patients, _dentists, _notes, _appointments, TestClinic.ClockAt(UtcNow.AddMinutes(minutesLater)), _unitOfWork)
            .HandleAsync(new AddClinicalNoteCommand(
                patientId ?? _patient.Id, text, userId ?? _dentist.UserId, appointmentId));

    private async Task AssertNotAddedAsync(string code, Func<Task> add)
    {
        var ex = await Assert.ThrowsAsync<DomainException>(add);

        Assert.Equal(code, ex.Code);
        Assert.Empty(_notes.All);
        Assert.Equal(0, _unitOfWork.SaveCount);
    }

    // List

    [Theory]
    [InlineData(UserRole.Dentist)]
    [InlineData(UserRole.Admin)]
    public async Task List_AsDentistOrAdmin_ReturnsTheNotesOfEveryDentistNewestFirst(UserRole role)
    {
        var first = await AddAsync("Caries en la pieza 16.");
        var second = await AddAsync("Control sin novedades.", minutesLater: 30, userId: _colleague.UserId);

        var result = await ListAsync(role);

        Assert.Equal([second, first], result.Items);
        Assert.Equal(["Andrés Vega", "Carla Mora"], result.Items.Select(n => n.DentistName));
        Assert.Equal(2, result.TotalCount);
    }

    [Theory]
    [InlineData(UserRole.Reception)]
    [InlineData((UserRole)0)]
    public async Task List_AsAnyOtherRole_ThrowsRn15(UserRole role)
    {
        await AddAsync("Caries en la pieza 16.");

        var ex = await Assert.ThrowsAsync<DomainException>(() => ListAsync(role));

        Assert.Equal("RN-15", ex.Code);
    }

    [Fact]
    public async Task List_AsReception_DoesNotTellWhetherThePatientExists()
    {
        var ex = await Assert.ThrowsAsync<DomainException>(
            () => ListAsync(UserRole.Reception, Guid.CreateVersion7()));

        Assert.Equal("RN-15", ex.Code);
    }

    [Fact]
    public async Task List_ReturnsTheRequestedPageWithTheTotal()
    {
        await AddAsync("Primera");
        await AddAsync("Segunda", minutesLater: 1);
        await AddAsync("Tercera", minutesLater: 2);

        var result = await ListAsync(page: 2, pageSize: 2);

        Assert.Equal(["Primera"], result.Items.Select(n => n.Text));
        Assert.Equal(3, result.TotalCount);
        Assert.Equal(2, result.TotalPages);
    }

    [Theory]
    [InlineData(0, 20)]
    [InlineData(1, 0)]
    [InlineData(1, 101)]
    public async Task List_WithAnInvalidPage_ThrowsValidation(int page, int pageSize)
    {
        var ex = await Assert.ThrowsAsync<DomainException>(() => ListAsync(page: page, pageSize: pageSize));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public async Task List_KeepsTheNameOfADentistWhoIsNowInactive()
    {
        await AddAsync("Control");
        _dentist.Deactivate();

        Assert.Equal("Carla Mora", Assert.Single((await ListAsync()).Items).DentistName);
    }

    [Fact]
    public async Task List_OfAnUnknownPatient_ThrowsNotFound()
    {
        var ex = await Assert.ThrowsAsync<DomainException>(() => ListAsync(patientId: Guid.CreateVersion7()));

        Assert.Equal(ApplicationErrorCodes.NotFound, ex.Code);
    }

    // Add

    [Fact]
    public async Task Add_SignsTheNoteWithTheDentistOfTheUserAndTheCurrentMoment()
    {
        var result = await AddAsync("  Caries en la pieza 16.  ");

        var saved = Assert.Single(_notes.All);
        Assert.Equal(_dentist.Id, saved.DentistId);
        Assert.Equal(UtcNow, saved.WrittenAt);
        Assert.Equal(
            new ClinicalNoteDto(
                saved.Id, _patient.Id, _dentist.Id, "Carla Mora", "Caries en la pieza 16.", UtcNow, null, null),
            result);
        Assert.Equal(1, _unitOfWork.SaveCount);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(ClinicalNote.TextMaxLength + 1)]
    public async Task Add_WithAnInvalidText_ThrowsValidationAndDoesNotSave(int length) =>
        await AssertNotAddedAsync(DomainException.ValidationCode, () => AddAsync(new string('a', length)));

    [Fact]
    public async Task Add_ByAUserWithoutADentistRecord_ThrowsValidationAndDoesNotSave() =>
        await AssertNotAddedAsync(
            DomainException.ValidationCode, () => AddAsync("Control", userId: Guid.CreateVersion7()));

    [Fact]
    public async Task Add_ForAnUnknownPatient_ThrowsNotFoundAndDoesNotSave() =>
        await AssertNotAddedAsync(
            ApplicationErrorCodes.NotFound, () => AddAsync("Control", patientId: Guid.CreateVersion7()));

    // About an appointment

    // Monday, December 7, 2026, 09:00 in Ecuador.
    private static readonly DateTimeOffset Visit = new(2026, 12, 7, 14, 0, 0, TimeSpan.Zero);

    /// <summary>An appointment of the patient with the dentist, completed unless told otherwise.</summary>
    private Appointment SeedAppointment(Patient? patient = null, bool completed = true)
    {
        _dentist.SetWeeklySchedule([new WorkingHours(DayOfWeek.Monday, new TimeOnly(8, 0), new TimeOnly(12, 0))]);
        var appointment = _appointments.Seed(Appointment.Schedule(
            patient ?? _patient,
            _dentist,
            Chair.Create("Sillón 1"),
            Procedure.Create("Limpieza", null, 30, 25m),
            Visit,
            Guid.CreateVersion7(),
            new SchedulingContext(TestClinic.Ecuador, [], [])));

        if (completed)
        {
            appointment.Complete();
        }

        return appointment;
    }

    [Fact]
    public async Task Add_AboutACompletedAppointment_KeepsItAndReturnsWhenItWas()
    {
        var appointment = SeedAppointment();

        var result = await AddAsync("Control", appointmentId: appointment.Id);

        Assert.Equal(appointment.Id, Assert.Single(_notes.All).AppointmentId);
        Assert.Equal(appointment.Id, result.AppointmentId);
        Assert.Equal(Visit, result.AppointmentStartsAt);
        Assert.Equal(1, _unitOfWork.SaveCount);
    }

    [Fact]
    public async Task Add_AboutAnAppointmentThatIsNotCompleted_ThrowsValidationAndDoesNotSave()
    {
        var appointment = SeedAppointment(completed: false);

        await AssertNotAddedAsync(
            DomainException.ValidationCode, () => AddAsync("Control", appointmentId: appointment.Id));
    }

    [Fact]
    public async Task Add_AboutTheAppointmentOfAColleague_ThrowsValidationAndDoesNotSave()
    {
        var appointment = SeedAppointment();

        await AssertNotAddedAsync(
            DomainException.ValidationCode,
            () => AddAsync("Control", userId: _colleague.UserId, appointmentId: appointment.Id));
    }

    [Fact]
    public async Task Add_AboutAnUnknownAppointment_ThrowsNotFoundAndDoesNotSave() =>
        await AssertNotAddedAsync(
            ApplicationErrorCodes.NotFound, () => AddAsync("Control", appointmentId: Guid.CreateVersion7()));

    [Fact]
    public async Task Add_AboutTheAppointmentOfAnotherPatient_ThrowsNotFoundAndDoesNotSave()
    {
        var other = _patients.Seed(Patient.Create(
            DocumentType.Cedula, "1710034065", "Ana", "Pérez", new DateOnly(1990, 5, 20), new DateOnly(2026, 11, 1)));
        var appointment = SeedAppointment(other);

        await AssertNotAddedAsync(
            ApplicationErrorCodes.NotFound, () => AddAsync("Control", appointmentId: appointment.Id));
    }

    [Fact]
    public async Task List_TellsTheAppointmentOfEachNote()
    {
        var appointment = SeedAppointment();
        await AddAsync("De la consulta", appointmentId: appointment.Id);
        await AddAsync("Corrección", minutesLater: 1, appointmentId: appointment.Id);
        await AddAsync("Suelta", minutesLater: 2);

        var result = await ListAsync();

        Assert.Equal([null, appointment.Id, appointment.Id], result.Items.Select(n => n.AppointmentId));
        Assert.Equal([null, Visit, Visit], result.Items.Select(n => n.AppointmentStartsAt));
    }
}
