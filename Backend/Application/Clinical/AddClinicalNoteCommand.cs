namespace Application.Clinical;

/// <summary>
/// A new note. <paramref name="ActorUserId"/> is the signed-in user, whose dentist becomes the author.
/// <paramref name="AppointmentId"/> is the completed appointment it is about, or null.
/// </summary>
public sealed record AddClinicalNoteCommand(Guid PatientId, string Text, Guid ActorUserId, Guid? AppointmentId = null);
