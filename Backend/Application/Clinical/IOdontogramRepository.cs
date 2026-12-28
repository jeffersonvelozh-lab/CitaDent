using Domain.Clinical;

namespace Application.Clinical;

/// <summary>The odontogram entries. They are only added, never changed or removed (RN-14).</summary>
public interface IOdontogramRepository
{
    /// <summary>All the entries of the patient, oldest first. They are not tracked.</summary>
    Task<IReadOnlyList<OdontogramEntry>> ListByPatientIdAsync(
        Guid patientId,
        CancellationToken cancellationToken = default);

    /// <summary>Marks the entry to be inserted on the next IUnitOfWork.SaveChangesAsync.</summary>
    void Add(OdontogramEntry entry);
}
