using Application.Clinical;
using Application.Common;
using Domain.Clinical;

namespace Application.Tests.Fakes;

/// <summary>In-memory clinical notes.</summary>
internal sealed class FakeClinicalNoteRepository : IClinicalNoteRepository
{
    private readonly List<ClinicalNote> _notes = [];

    public IReadOnlyList<ClinicalNote> All => _notes;

    public Task<PagedResult<ClinicalNote>> ListByPatientIdAsync(
        Guid patientId,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        var matches = _notes
            .Where(n => n.PatientId == patientId)
            .OrderByDescending(n => n.WrittenAt)
            .ThenByDescending(n => n.Id)
            .ToList();
        var items = matches.Skip((page - 1) * pageSize).Take(pageSize).ToList();

        return Task.FromResult(new PagedResult<ClinicalNote>(items, page, pageSize, matches.Count));
    }

    public void Add(ClinicalNote note) => _notes.Add(note);
}
