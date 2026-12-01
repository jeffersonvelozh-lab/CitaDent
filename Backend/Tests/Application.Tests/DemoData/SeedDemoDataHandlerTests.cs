using Application.DemoData;
using Application.Tests.Fakes;
using Domain.Common;
using Domain.Patients;
using Domain.Procedures;
using Domain.Scheduling;
using Domain.Users;

namespace Application.Tests.DemoData;

/// <summary>The demo data, with in-memory doubles. All data is fictitious.</summary>
public class SeedDemoDataHandlerTests
{
    private const string Password = "Clave-Demo-2026";
    private const string ReceptionEmail = "recepcion.demo@citadent.test";

    private readonly FakeUserRepository _users = new();
    private readonly FakeDentistRepository _dentists = new();
    private readonly FakeChairRepository _chairs = new();
    private readonly FakeProcedureRepository _procedures = new();
    private readonly FakePatientRepository _patients = new();
    private readonly FakeUnitOfWork _unitOfWork = new();

    private DateTimeOffset _now = new(2026, 12, 1, 12, 0, 0, TimeSpan.Zero);

    private int ClinicRecords =>
        _dentists.All.Count + _chairs.All.Count + _procedures.All.Count + _patients.All.Count;

    private Task<SeedDemoDataResult> SeedAsync(string password = Password)
    {
        var handler = new SeedDemoDataHandler(
            _users, _dentists, _chairs, _procedures, _patients, new FakePasswordHasher(),
            TestClinic.ClockAt(_now), _unitOfWork);

        return handler.HandleAsync(new SeedDemoDataCommand(password));
    }

    private static User NewUser(string email, UserRole role) =>
        User.Create(email, "Usuario de Prueba", "hash", role);

    // Puts one record in the store, as if it had been saved before the test.
    private void AddExisting(string kind, bool active)
    {
        switch (kind)
        {
            case "dentist":
                var dentist = _dentists.Seed(Dentist.Create(Guid.CreateVersion7(), "Carla", "Mora", "LIC-001"));
                if (!active)
                {
                    dentist.Deactivate();
                }

                break;

            case "chair":
                var chair = _chairs.Seed(Chair.Create("Sillón de prueba"));
                if (!active)
                {
                    chair.Deactivate();
                }

                break;

            case "procedure":
                var procedure = _procedures.Seed(Procedure.Create("Procedimiento de prueba", null, 30, 25m));
                if (!active)
                {
                    procedure.Deactivate();
                }

                break;

            case "patient":
                var patient = _patients.Seed(Patient.Create(
                    DocumentType.Passport, "PRUEBA01", "Ana", "Pérez", new DateOnly(1990, 5, 20),
                    new DateOnly(2026, 12, 1)));
                if (!active)
                {
                    patient.Deactivate();
                }

                break;

            default:
                throw new ArgumentOutOfRangeException(nameof(kind));
        }
    }

    private static void AssertUnique(int expectedCount, IEnumerable<string> values) =>
        Assert.Equal(expectedCount, values.Distinct(StringComparer.OrdinalIgnoreCase).Count());

    [Fact]
    public async Task Seed_OnAnEmptyDatabase_CreatesEverythingActive_AndSavesOnce()
    {
        var result = await SeedAsync();

        Assert.Equal(SeedDemoDataResult.Created, result);
        Assert.Equal(3, _dentists.All.Count);
        Assert.Equal(2, _chairs.All.Count);
        Assert.Equal(8, _procedures.All.Count);
        Assert.Equal(12, _patients.All.Count);
        Assert.Equal(4, _users.All.Count);
        Assert.All(_dentists.All, d => Assert.True(d.IsActive));
        Assert.All(_chairs.All, c => Assert.True(c.IsActive));
        Assert.All(_procedures.All, p => Assert.True(p.IsActive));
        Assert.All(_patients.All, p => Assert.True(p.IsActive));
        Assert.All(_users.All, u => Assert.True(u.IsActive));
        Assert.Equal(1, _unitOfWork.SaveCount);
    }

    [Fact]
    public async Task Seed_CreatesOneReceptionAccount_OnePerDentist_AndNoAdmin()
    {
        await SeedAsync();

        Assert.Equal(ReceptionEmail, Assert.Single(_users.All, u => u.Role == UserRole.Reception).Email);
        Assert.DoesNotContain(_users.All, u => u.Role == UserRole.Admin);

        // Each dentist signs in with their own account, which has their name.
        Assert.Equal(3, _dentists.All.Select(d => d.UserId).Distinct().Count());
        Assert.All(_dentists.All, dentist =>
        {
            var user = Assert.Single(_users.All, u => u.Id == dentist.UserId);
            Assert.Equal(UserRole.Dentist, user.Role);
            Assert.Equal($"{dentist.FirstName} {dentist.LastName}", user.FullName);
            Assert.NotNull(dentist.Specialty);
        });
    }

    [Fact]
    public async Task Seed_StoresTheHashOfThePasswordInEveryAccount()
    {
        await SeedAsync();

        Assert.Equal(4, _users.All.Count);
        Assert.All(_users.All, u => Assert.Equal(FakePasswordHasher.HashOf(Password), u.PasswordHash));
    }

    [Fact]
    public async Task Seed_OnWednesdaysThreeDentistsWorkAtTheSameTime_WithTwoChairs()
    {
        await SeedAsync();

        // Wednesday, December 2, 2026, 10:00 to 11:00 at the clinic: a third booking has no free chair (RN-03).
        var start = new DateTimeOffset(2026, 12, 2, 10, 0, 0, TimeSpan.FromHours(-5));
        var slot = new TimeRange(start, start.AddHours(1));
        Assert.Equal(3, _dentists.All.Count(d => d.WorksDuring(slot, TestClinic.Ecuador)));
        Assert.Equal(2, _chairs.All.Count);
    }

    [Fact]
    public async Task Seed_EveryProcedureFitsInTheScheduleOfEveryDentist()
    {
        await SeedAsync();

        Assert.Equal(8, _procedures.All.Count);
        Assert.Equal(20, _procedures.All.Min(p => p.DurationMinutes));
        Assert.Equal(90, _procedures.All.Max(p => p.DurationMinutes));
        Assert.Equal(3, _dentists.All.Count);
        Assert.All(_dentists.All, dentist =>
            Assert.Contains(dentist.WeeklySchedule, h => h.End - h.Start >= TimeSpan.FromMinutes(90)));
    }

    [Fact]
    public async Task Seed_CreatesPatientsWithCedulaAndWithPassport()
    {
        await SeedAsync();

        Assert.Equal(10, _patients.All.Count(p => p.DocumentType == DocumentType.Cedula));
        Assert.Equal(2, _patients.All.Count(p => p.DocumentType == DocumentType.Passport));
    }

    [Theory]
    [InlineData(2026)]
    [InlineData(2028)] // Today is February 29.
    [InlineData(2050)]
    public async Task Seed_TheTwoMinorsAreMinorsWheneverItRuns_RN12(int year)
    {
        // March 1, 04:00 in UTC is still the last day of February at the clinic.
        _now = new DateTimeOffset(year, 3, 1, 4, 0, 0, TimeSpan.Zero);
        var today = new DateOnly(year, 3, 1).AddDays(-1);

        await SeedAsync();

        var minors = _patients.All.Where(p => p.IsMinor(today)).ToList();
        Assert.Equal([8, 15], minors.Select(p => p.AgeOn(today)).Order());
        Assert.All(minors, p =>
        {
            Assert.Equal(DocumentType.Cedula, p.DocumentType);
            Assert.NotNull(p.GuardianName);
            Assert.NotNull(p.GuardianPhone);
        });
    }

    [Fact]
    public async Task Seed_DoesNotRepeatUniqueValues()
    {
        await SeedAsync();

        AssertUnique(12, _patients.All.Select(p => $"{p.DocumentType}-{p.DocumentNumber}"));
        AssertUnique(4, _users.All.Select(u => u.Email));
        AssertUnique(3, _dentists.All.Select(d => d.LicenseNumber));
        AssertUnique(2, _chairs.All.Select(c => c.Name));
        AssertUnique(8, _procedures.All.Select(p => p.Name));
    }

    [Fact]
    public async Task Seed_UsesContactDataThatReachesNobody()
    {
        await SeedAsync();

        var emails = _users.All.Select(u => u.Email)
            .Concat(_patients.All.Select(p => p.Email).OfType<string>())
            .ToList();
        var phones = _patients.All
            .SelectMany(p => new[] { p.Phone, p.GuardianPhone })
            .OfType<string>()
            .ToList();

        // ".test" is a reserved domain, and the phones are clearly made up.
        Assert.NotEmpty(emails);
        Assert.All(emails, email => Assert.EndsWith("@citadent.test", email));
        Assert.NotEmpty(phones);
        Assert.All(phones, phone => Assert.StartsWith("00000000", phone));
    }

    [Fact]
    public async Task Seed_WithOnlyTheInitialAdmin_CreatesTheData()
    {
        var admin = _users.Seed(NewUser("admin@citadent.test", UserRole.Admin));

        var result = await SeedAsync();

        Assert.Equal(SeedDemoDataResult.Created, result);
        Assert.Equal(5, _users.All.Count);
        Assert.Contains(admin, _users.All);
    }

    [Fact]
    public async Task Seed_Twice_DoesNotRepeatAnything()
    {
        await SeedAsync();

        var result = await SeedAsync();

        Assert.Equal(SeedDemoDataResult.DataAlreadyExists, result);
        Assert.Equal(25, ClinicRecords);
        Assert.Equal(4, _users.All.Count);
        Assert.Equal(1, _unitOfWork.SaveCount);
    }

    [Theory]
    [InlineData("dentist", true)]
    [InlineData("dentist", false)]
    [InlineData("chair", true)]
    [InlineData("chair", false)]
    [InlineData("procedure", true)]
    [InlineData("procedure", false)]
    [InlineData("patient", true)]
    [InlineData("patient", false)]
    public async Task Seed_WhenThereIsClinicData_ChangesNothing(string kind, bool active)
    {
        AddExisting(kind, active);

        var result = await SeedAsync();

        Assert.Equal(SeedDemoDataResult.DataAlreadyExists, result);
        Assert.Equal(1, ClinicRecords);
        Assert.Empty(_users.All);
        Assert.Equal(0, _unitOfWork.SaveCount);
    }

    [Theory]
    [InlineData(ReceptionEmail)]
    [InlineData("valeria.demo@citadent.test")]
    [InlineData("andres.demo@citadent.test")]
    [InlineData("lucia.demo@citadent.test")]
    public async Task Seed_WhenAnotherUserHasADemoEmail_ChangesNothing(string email)
    {
        _users.Seed(NewUser(email, UserRole.Admin));

        var result = await SeedAsync();

        Assert.Equal(SeedDemoDataResult.EmailAlreadyInUse, result);
        Assert.Single(_users.All);
        Assert.Equal(0, ClinicRecords);
        Assert.Equal(0, _unitOfWork.SaveCount);
    }

    [Theory]
    [InlineData("", false)]
    [InlineData("once-chars!", false)] // 11 characters, one short of the minimum.
    [InlineData("once-chars!", true)] // Also when there is nothing to create.
    public async Task Seed_WithAShortPassword_ThrowsValidation(string password, bool withData)
    {
        if (withData)
        {
            AddExisting("chair", active: true);
        }

        var ex = await Assert.ThrowsAsync<DomainException>(() => SeedAsync(password));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
        Assert.Equal(withData ? 1 : 0, ClinicRecords);
        Assert.Empty(_users.All);
        Assert.Equal(0, _unitOfWork.SaveCount);
    }
}
