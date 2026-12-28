using Application.Clinical;
using Domain.Clinical;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence.Repositories;

public sealed class MedicalHistoryRepository(CitaDentDbContext context) : IMedicalHistoryRepository
{
    // Tracked, so the use case can change it and save through the unit of work.
    public Task<MedicalHistory?> GetByPatientIdAsync(Guid patientId, CancellationToken cancellationToken = default) =>
        context.MedicalHistories.SingleOrDefaultAsync(h => h.PatientId == patientId, cancellationToken);

    public void Add(MedicalHistory history) => context.MedicalHistories.Add(history);
}
