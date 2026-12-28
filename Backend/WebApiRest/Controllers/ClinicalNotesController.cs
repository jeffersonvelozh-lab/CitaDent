using Application.Clinical;
using Application.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebApiRest.Contracts.Clinical;
using WebApiRest.Security;

namespace WebApiRest.Controllers;

/// <summary>
/// The clinical notes of a patient. Dentists read and write them, an admin only reads them, and reception has no
/// access (RN-15). Notes are never edited or deleted, so there is no PUT or DELETE. Errors (VALIDATION, NOT-FOUND,
/// RN-15) are answered by the central error handling.
/// </summary>
[ApiController]
[Route("api/patients/{patientId:guid}/clinical-notes")]
public sealed class ClinicalNotesController : ControllerBase
{
    /// <summary>
    /// The notes of every dentist, newest first, a page at a time. A page past the end returns no items and the total.
    /// </summary>
    // No role policy on purpose: the use case applies RN-15, so the 403 carries that code.
    [HttpGet]
    [ProducesResponseType<PagedResult<ClinicalNoteDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<PagedResult<ClinicalNoteDto>> List(
        Guid patientId,
        [FromServices] ListClinicalNotesHandler handler,
        CancellationToken cancellationToken,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = Paging.DefaultPageSize) =>
        handler.HandleAsync(
            new ListClinicalNotesQuery(patientId, User.GetUserRole(), page, pageSize), cancellationToken);

    /// <summary>
    /// Adds a note, signed by the dentist who is signed in. With an appointment, it must be a completed one of this
    /// patient, assigned to that dentist.
    /// </summary>
    [HttpPost]
    [Authorize(Policy = AuthorizationPolicies.DentistOnly)]
    [ProducesResponseType<ClinicalNoteDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Add(
        Guid patientId,
        ClinicalNoteRequest request,
        [FromServices] AddClinicalNoteHandler handler,
        CancellationToken cancellationToken)
    {
        var created = await handler.HandleAsync(
            new AddClinicalNoteCommand(patientId, request.Text ?? string.Empty, User.GetUserId(), request.AppointmentId),
            cancellationToken);

        // A note has no address of its own: it is read with the patient's notes.
        return CreatedAtAction(nameof(List), new { patientId }, created);
    }
}
