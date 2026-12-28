using Domain.Clinical;

namespace Application.Clinical;

public interface IMedicalHistoryRepository
{
    /// <summary>
    /// The patient's medical history, or null when none was recorded yet. Changes to the returned entity are
    /// saved by IUnitOfWork.
    /// </summary>
    Task<MedicalHistory?> GetByPatientIdAsync(Guid patientId, CancellationToken cancellationToken = default);

    /// <summary>
    /// Marks the history to be inserted on the next IUnitOfWork.SaveChangesAsync. The database accepts only one
    /// per patient.
    /// </summary>
    void Add(MedicalHistory history);
}
