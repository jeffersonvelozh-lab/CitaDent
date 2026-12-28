using Application.Common;
using Domain.Clinical;

namespace Application.Clinical;

/// <summary>The clinical notes. They are only added: a correction is a new note.</summary>
public interface IClinicalNoteRepository
{
    /// <summary>
    /// A page of the patient's notes, newest first (then by id, so pages do not overlap). They are not tracked.
    /// </summary>
    Task<PagedResult<ClinicalNote>> ListByPatientIdAsync(
        Guid patientId,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);

    /// <summary>Marks the note to be inserted on the next IUnitOfWork.SaveChangesAsync.</summary>
    void Add(ClinicalNote note);
}
