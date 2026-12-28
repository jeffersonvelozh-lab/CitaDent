using Application.Clinical;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebApiRest.Contracts.Clinical;
using WebApiRest.Security;

namespace WebApiRest.Controllers;

/// <summary>
/// The medical history of a patient. Dentists read and write it, an admin only reads it, and reception has no
/// access. Errors (VALIDATION, NOT-FOUND) are answered by the central error handling.
/// </summary>
[ApiController]
[Route("api/patients/{patientId:guid}/medical-history")]
public sealed class MedicalHistoryController : ControllerBase
{
    /// <summary>The history of the patient; every field is null when nothing was recorded yet.</summary>
    [HttpGet]
    [Authorize(Policy = AuthorizationPolicies.ClinicalAccess)]
    [ProducesResponseType<MedicalHistoryDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<MedicalHistoryDto> Get(
        Guid patientId,
        [FromServices] GetMedicalHistoryHandler handler,
        CancellationToken cancellationToken) =>
        handler.HandleAsync(new GetMedicalHistoryQuery(patientId), cancellationToken);

    /// <summary>Records the full history: creates it the first time and replaces it afterwards.</summary>
    [HttpPut]
    [Authorize(Policy = AuthorizationPolicies.DentistOnly)]
    [ProducesResponseType<MedicalHistoryDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<MedicalHistoryDto> Save(
        Guid patientId,
        MedicalHistoryRequest request,
        [FromServices] SaveMedicalHistoryHandler handler,
        CancellationToken cancellationToken) =>
        handler.HandleAsync(
            new SaveMedicalHistoryCommand(
                patientId,
                request.BloodType,
                request.Allergies,
                request.MedicalConditions,
                request.CurrentMedications,
                request.Observations),
            cancellationToken);
}
