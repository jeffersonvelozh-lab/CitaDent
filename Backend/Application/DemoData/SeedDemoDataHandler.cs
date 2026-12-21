using Application.Chairs;
using Application.Common;
using Application.Dentists;
using Application.Patients;
using Application.Procedures;
using Application.Security;
using Application.Users;

namespace Application.DemoData;

/// <summary>
/// Fills an empty clinic with fictitious data: dentists, chairs, procedures, patients and a reception account.
/// It is safe to run on every start: with any dentist, chair, procedure or patient (even inactive) it does nothing.
/// Users do not count, because the initial admin is created first. Everything is saved at once, so it is never
/// left half done; that is why it does not call the other use cases, which save one by one.
/// The caller decides where it may run (Development, or where the configuration asks for it).
/// </summary>
public sealed class SeedDemoDataHandler(
    IUserRepository users,
    IDentistRepository dentists,
    IChairRepository chairs,
    IProcedureRepository procedures,
    IPatientRepository patients,
    IPasswordHasher passwordHasher,
    ClinicClock clock,
    IUnitOfWork unitOfWork) : ICommandHandler<SeedDemoDataCommand, SeedDemoDataResult>
{
    public async Task<SeedDemoDataResult> HandleAsync(
        SeedDemoDataCommand command,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(command);

        // 1. Input. Checked before touching the database, so a weak password always stops the start.
        UserErrors.EnsurePasswordIsLongEnough(command.Password);

        // 2. Rules that need the database.
        if (await HasClinicDataAsync(cancellationToken))
        {
            return SeedDemoDataResult.DataAlreadyExists;
        }

        // 3. Domain. Each account gets its own hash, so each has its own salt.
        string HashPassword() => passwordHasher.Hash(command.Password);

        var reception = DemoDataSet.CreateReception(HashPassword);
        var newDentists = DemoDataSet.CreateDentists(HashPassword);
        var newUsers = newDentists.Select(d => d.User).Prepend(reception).ToList();

        foreach (var user in newUsers)
        {
            if (await users.EmailExistsAsync(user.Email, excludingId: null, cancellationToken))
            {
                return SeedDemoDataResult.EmailAlreadyInUse;
            }
        }

        // 4. Save once, at the end: everything or nothing.
        foreach (var user in newUsers)
        {
            users.Add(user);
        }

        foreach (var (_, dentist) in newDentists)
        {
            dentists.Add(dentist);
        }

        foreach (var chair in DemoDataSet.CreateChairs())
        {
            chairs.Add(chair);
        }

        foreach (var procedure in DemoDataSet.CreateProcedures())
        {
            procedures.Add(procedure);
        }

        foreach (var patient in DemoDataSet.CreatePatients(clock.Today))
        {
            patients.Add(patient);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return SeedDemoDataResult.Created;
    }

    private async Task<bool> HasClinicDataAsync(CancellationToken cancellationToken) =>
        (await dentists.ListAsync(includeInactive: true, cancellationToken)).Count > 0
        || (await chairs.ListAsync(includeInactive: true, cancellationToken)).Count > 0
        || (await procedures.ListAsync(includeInactive: true, cancellationToken)).Count > 0
        || (await patients.SearchAsync([], includeInactive: true, page: 1, pageSize: 1, cancellationToken))
            .TotalCount > 0;
}
