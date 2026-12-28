using Application.Clinical;
using Domain.Clinical;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence.Repositories;

public sealed class OdontogramRepository(CitaDentDbContext context) : IOdontogramRepository
{
    public async Task<IReadOnlyList<OdontogramEntry>> ListByPatientIdAsync(
        Guid patientId,
        CancellationToken cancellationToken = default) =>
        await context.OdontogramEntries.AsNoTracking()
            .Where(e => e.PatientId == patientId)
            .OrderBy(e => e.RecordedAt)
            .ThenBy(e => e.Id)
            .ToListAsync(cancellationToken);

    public void Add(OdontogramEntry entry) => context.OdontogramEntries.Add(entry);
}
