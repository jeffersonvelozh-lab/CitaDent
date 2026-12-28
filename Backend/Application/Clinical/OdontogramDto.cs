namespace Application.Clinical;

/// <summary>
/// A patient's odontogram: <paramref name="Current"/> has the entry in force of each surface and whole tooth,
/// ordered by tooth with the whole tooth first; <paramref name="History"/>, every entry, oldest first.
/// What was never recorded is absent from both.
/// </summary>
public sealed record OdontogramDto(
    Guid PatientId,
    IReadOnlyList<OdontogramEntryDto> Current,
    IReadOnlyList<OdontogramEntryDto> History);
