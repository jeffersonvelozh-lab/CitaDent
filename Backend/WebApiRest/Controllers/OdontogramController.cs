using Application.Clinical;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebApiRest.Contracts.Clinical;
using WebApiRest.Security;

namespace WebApiRest.Controllers;

/// <summary>
/// The odontogram of a patient. Any signed-in role reads it; only dentists record changes. Entries are never
/// edited or deleted (RN-14), so there is no PUT or DELETE. Errors (VALIDATION, NOT-FOUND, RN-13) are answered by
/// the central error handling.
/// </summary>
[ApiController]
[Route("api/patients/{patientId:guid}/odontogram")]
public sealed class OdontogramController : ControllerBase
{
    /// <summary>The current state of each recorded surface and tooth, and every change, oldest first.</summary>
    [HttpGet]
    [ProducesResponseType<OdontogramDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<OdontogramDto> Get(
        Guid patientId,
        [FromServices] GetOdontogramHandler handler,
        CancellationToken cancellationToken) =>
        handler.HandleAsync(new GetOdontogramQuery(patientId), cancellationToken);

    /// <summary>
    /// Records a change, signed by the dentist who is signed in. Without a surface, the condition is of the whole
    /// tooth. A tooth outside the FDI chart gives RN-13 (422); a condition that does not fit the surface, 400.
    /// </summary>
    [HttpPost("entries")]
    [Authorize(Policy = AuthorizationPolicies.DentistOnly)]
    [ProducesResponseType<OdontogramEntryDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Record(
        Guid patientId,
        OdontogramEntryRequest request,
        [FromServices] RecordOdontogramEntryHandler handler,
        CancellationToken cancellationToken)
    {
        // Model validation already answered 400 when the tooth or the condition is missing.
        var created = await handler.HandleAsync(
            new RecordOdontogramEntryCommand(
                patientId,
                request.Tooth!.Value,
                request.Surface,
                request.Condition!.Value,
                User.GetUserId()),
            cancellationToken);

        // An entry has no address of its own: it is read with the odontogram.
        return CreatedAtAction(nameof(Get), new { patientId }, created);
    }
}
