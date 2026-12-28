using Application.Clinical;
using Application.Common;
using Domain.Clinical;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence.Repositories;

public sealed class ClinicalNoteRepository(CitaDentDbContext context) : IClinicalNoteRepository
{
    public async Task<PagedResult<ClinicalNote>> ListByPatientIdAsync(
        Guid patientId,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        var query = context.ClinicalNotes.AsNoTracking().Where(n => n.PatientId == patientId);

        var total = await query.CountAsync(cancellationToken);

        // long, so a huge page number cannot overflow; past the end there is nothing to read.
        var offset = (long)(page - 1) * pageSize;

        if (offset >= total)
        {
            return new PagedResult<ClinicalNote>([], page, pageSize, total);
        }

        var items = await query
            .OrderByDescending(n => n.WrittenAt)
            .ThenByDescending(n => n.Id)
            .Skip((int)offset)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return new PagedResult<ClinicalNote>(items, page, pageSize, total);
    }

    public void Add(ClinicalNote note) => context.ClinicalNotes.Add(note);
}
