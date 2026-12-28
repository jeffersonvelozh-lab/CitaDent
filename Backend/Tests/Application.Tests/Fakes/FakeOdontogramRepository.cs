using Application.Clinical;
using Domain.Clinical;

namespace Application.Tests.Fakes;

/// <summary>In-memory odontogram entries.</summary>
internal sealed class FakeOdontogramRepository : IOdontogramRepository
{
    private readonly List<OdontogramEntry> _entries = [];

    public IReadOnlyList<OdontogramEntry> All => _entries;

    public Task<IReadOnlyList<OdontogramEntry>> ListByPatientIdAsync(
        Guid patientId,
        CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<OdontogramEntry>>(_entries
            .Where(e => e.PatientId == patientId)
            .OrderBy(e => e.RecordedAt)
            .ThenBy(e => e.Id)
            .ToList());

    public void Add(OdontogramEntry entry) => _entries.Add(entry);
}
