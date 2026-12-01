using Application.Chairs;
using Application.Common;
using Application.Dentists;
using Application.Procedures;
using Domain.Appointments;

namespace Application.Appointments;

/// <summary>
/// The free times of a dentist for a procedure on one clinic day, ordered by start, each with its free chairs
/// ordered by name. Starts in the past are left out (starting right now is allowed, as in RN-06), so a past day
/// is empty, like one the dentist does not work. An unknown or inactive dentist or procedure is VALIDATION, as
/// when booking: an empty list would look like a full agenda. It reserves nothing.
/// </summary>
public sealed class GetAvailabilityHandler(
    IDentistRepository dentists,
    IProcedureRepository procedures,
    IChairRepository chairs,
    SchedulingContextLoader contextLoader,
    ClinicClock clock) : IQueryHandler<GetAvailabilityQuery, IReadOnlyList<AvailableSlotDto>>
{
    public async Task<IReadOnlyList<AvailableSlotDto>> HandleAsync(
        GetAvailabilityQuery query,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);

        var day = clock.DayRange(query.Day);

        var dentist = await dentists.GetByIdAsync(query.DentistId, cancellationToken)
            ?? throw AppointmentErrors.UnknownReference("dentist", query.DentistId);
        var procedure = await procedures.GetByIdAsync(query.ProcedureId, cancellationToken)
            ?? throw AppointmentErrors.UnknownReference("procedure", query.ProcedureId);

        var activeChairs = await chairs.ListAsync(includeInactive: false, cancellationToken);
        var context = await contextLoader.LoadForRangeAsync(dentist.Id, day, cancellationToken);

        return AvailabilityFinder.Find(dentist, procedure, activeChairs, query.Day, clock.Now, context)
            .Select(AvailableSlotDto.From)
            .ToList();
    }
}
