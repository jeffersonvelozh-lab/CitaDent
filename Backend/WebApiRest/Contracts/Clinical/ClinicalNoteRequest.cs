namespace WebApiRest.Contracts.Clinical;

/// <summary>
/// Body of POST /api/patients/{id}/clinical-notes. The dentist and the date are not accepted: they come from the
/// token and the clock.
/// </summary>
public sealed record ClinicalNoteRequest(string? Text);
