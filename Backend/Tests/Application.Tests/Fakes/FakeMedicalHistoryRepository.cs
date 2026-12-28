using Application.Clinical;
using Domain.Clinical;

namespace Application.Tests.Fakes;

/// <summary>In-memory medical histories.</summary>
internal sealed class FakeMedicalHistoryRepository : IMedicalHistoryRepository
{
    private readonly List<MedicalHistory> _histories = [];

    public IReadOnlyList<MedicalHistory> All => _histories;

    /// <summary>Puts a history in the store, as if it had been saved before the test.</summary>
    public MedicalHistory Seed(MedicalHistory history)
    {
        _histories.Add(history);
        return history;
    }

    public Task<MedicalHistory?> GetByPatientIdAsync(Guid patientId, CancellationToken cancellationToken = default) =>
        Task.FromResult(_histories.SingleOrDefault(h => h.PatientId == patientId));

    public void Add(MedicalHistory history) => _histories.Add(history);
}
