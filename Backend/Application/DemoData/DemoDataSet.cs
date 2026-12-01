using Application.Dentists;
using Domain.Patients;
using Domain.Procedures;
using Domain.Scheduling;
using Domain.Users;

namespace Application.DemoData;

/// <summary>
/// The demo data itself. Every call creates new entities, so the domain rules apply to them. All of it is made up:
/// the emails use the reserved ".test" domain, the phones start with eight zeros and the cédulas are an artificial
/// sequence with a valid check digit (RN-10). Nobody can be reached with it.
/// </summary>
internal static class DemoDataSet
{
    public static User CreateReception(Func<string> hashPassword) => User.Create(
        "recepcion.demo@citadent.test", "Recepción Demo", hashPassword(), UserRole.Reception);

    /// <summary>
    /// Three dentists, each with the account they sign in with. On Wednesday mornings the three work at the same
    /// time, one more than the chairs, so the lack of a free chair can be seen (RN-03).
    /// </summary>
    public static IReadOnlyList<(User User, Dentist Dentist)> CreateDentists(Func<string> hashPassword) =>
    [
        CreateDentist(
            "valeria.demo@citadent.test", "Valeria", "Andrade", "DEMO-001", "Odontología general", hashPassword,
            [
                .. Block("08:00", "12:00", DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday,
                    DayOfWeek.Thursday, DayOfWeek.Friday),
                .. Block("14:00", "18:00", DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday,
                    DayOfWeek.Thursday, DayOfWeek.Friday)
            ]),
        CreateDentist(
            "andres.demo@citadent.test", "Andrés", "Cevallos", "DEMO-002", "Ortodoncia", hashPassword,
            [
                .. Block("09:00", "13:00", DayOfWeek.Monday, DayOfWeek.Wednesday, DayOfWeek.Friday),
                .. Block("14:00", "17:00", DayOfWeek.Monday, DayOfWeek.Wednesday, DayOfWeek.Friday)
            ]),
        CreateDentist(
            "lucia.demo@citadent.test", "Lucía", "Paredes", "DEMO-003", "Endodoncia", hashPassword,
            [
                .. Block("08:00", "13:00", DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday),
                .. Block("09:00", "12:00", DayOfWeek.Saturday)
            ])
    ];

    public static IReadOnlyList<Chair> CreateChairs() => [Chair.Create("Sillón 1"), Chair.Create("Sillón 2")];

    public static IReadOnlyList<Procedure> CreateProcedures() =>
    [
        Procedure.Create("Valoración inicial", "Revisión general y plan sugerido.", 20, 15m),
        Procedure.Create("Control de ortodoncia", "Ajuste y revisión de brackets.", 30, 25m),
        Procedure.Create("Limpieza dental", "Profilaxis y pulido.", 30, 30m),
        Procedure.Create("Restauración con resina", "Una pieza dental.", 45, 35m),
        Procedure.Create("Extracción simple", "Una pieza dental, con anestesia local.", 45, 40m),
        Procedure.Create("Blanqueamiento dental", "Una sesión en el consultorio.", 60, 120m),
        Procedure.Create("Preparación de corona", "Tallado y toma de impresión.", 75, 180m),
        Procedure.Create("Endodoncia", "Tratamiento de conducto de una pieza.", 90, 150m)
    ];

    /// <param name="today">
    /// The current date at the clinic. The minors' birth dates are counted back from it, so they are minors
    /// whenever the data is created (RN-12).
    /// </param>
    public static IReadOnlyList<Patient> CreatePatients(DateOnly today)
    {
        Patient Adult(DocumentType type, string document, string firstName, string lastName, DateOnly birthDate,
            string phone, string? email = null) =>
            Patient.Create(type, document, firstName, lastName, birthDate, today, phone, email);

        Patient Minor(string document, string firstName, string lastName, int age, string guardianName,
            string guardianPhone) =>
            Patient.Create(
                DocumentType.Cedula, document, firstName, lastName, today.AddYears(-age), today,
                guardianName: guardianName, guardianPhone: guardianPhone);

        return
        [
            Adult(DocumentType.Cedula, "2459999013", "María", "Salazar", new DateOnly(1988, 3, 14),
                "0000000001", "maria.salazar@citadent.test"),
            Adult(DocumentType.Cedula, "2459999021", "Jorge", "Benítez", new DateOnly(1975, 7, 2), "0000000002"),
            Adult(DocumentType.Cedula, "2459999039", "Daniela", "Quiroz", new DateOnly(1996, 11, 23),
                "0000000003", "daniela.quiroz@citadent.test"),
            Adult(DocumentType.Cedula, "2459999047", "Esteban", "Luna", new DateOnly(1969, 1, 30), "0000000004"),
            Adult(DocumentType.Cedula, "2459999054", "Gabriela", "Núñez", new DateOnly(1992, 9, 8),
                "0000000005", "gabriela.nunez@citadent.test"),
            Adult(DocumentType.Cedula, "2459999062", "Ricardo", "Molina", new DateOnly(1983, 5, 17), "0000000006"),
            Adult(DocumentType.Cedula, "2459999070", "Patricia", "Espinoza", new DateOnly(1958, 12, 5), "0000000007"),
            Adult(DocumentType.Cedula, "2459999088", "Sebastián", "Rojas", new DateOnly(2001, 4, 26),
                "0000000008", "sebastian.rojas@citadent.test"),
            Adult(DocumentType.Passport, "DEMO00001", "Emma", "Wilson", new DateOnly(1990, 6, 11),
                "0000000009", "emma.wilson@citadent.test"),
            Adult(DocumentType.Passport, "DEMO00002", "Lucas", "Ferreira", new DateOnly(1986, 10, 19), "0000000010"),
            Minor("2459999096", "Martina", "Salazar", 8, "María Salazar", "0000000001"),
            Minor("2459999104", "Nicolás", "Benítez", 15, "Jorge Benítez", "0000000002")
        ];
    }

    private static (User User, Dentist Dentist) CreateDentist(
        string email,
        string firstName,
        string lastName,
        string licenseNumber,
        string specialty,
        Func<string> hashPassword,
        IReadOnlyList<WorkingHours> schedule)
    {
        var user = User.Create(email, DentistUserName.From(firstName, lastName), hashPassword(), UserRole.Dentist);
        var dentist = Dentist.Create(user.Id, firstName, lastName, licenseNumber, specialty);
        dentist.SetWeeklySchedule(schedule);

        return (user, dentist);
    }

    // The same block on several days. Each one is a new object, because EF Core tracks them separately.
    private static IEnumerable<WorkingHours> Block(string start, string end, params DayOfWeek[] days) =>
        days.Select(day => new WorkingHours(day, TimeOnly.ParseExact(start, "HH:mm"), TimeOnly.ParseExact(end, "HH:mm")));
}
