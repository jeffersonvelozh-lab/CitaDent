using System.ComponentModel.DataAnnotations;
using Domain.Clinical;

namespace WebApiRest.Contracts.Clinical;

/// <summary>
/// Body of POST /api/patients/{id}/odontogram/entries. Tooth is the FDI number; without a Surface, the condition
/// is of the whole tooth. The dentist and the date are not accepted: they come from the token and the clock.
/// </summary>
public sealed record OdontogramEntryRequest(
    [Required] int? Tooth,
    [Required] ToothCondition? Condition,
    ToothSurface? Surface = null);
