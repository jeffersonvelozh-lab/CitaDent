using Domain.Clinical;

namespace Application.Clinical;

/// <summary>
/// One change of the odontogram. <paramref name="Tooth"/> is the FDI number, a null <paramref name="Surface"/> means
/// the whole tooth, and <paramref name="ActorUserId"/> is the signed-in user, whose dentist becomes the author.
/// </summary>
public sealed record RecordOdontogramEntryCommand(
    Guid PatientId,
    int Tooth,
    ToothSurface? Surface,
    ToothCondition Condition,
    Guid ActorUserId);
