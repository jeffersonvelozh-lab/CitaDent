namespace Application.Clinical;

/// <summary>A new note. <paramref name="ActorUserId"/> is the signed-in user, whose dentist becomes the author.</summary>
public sealed record AddClinicalNoteCommand(Guid PatientId, string Text, Guid ActorUserId);
