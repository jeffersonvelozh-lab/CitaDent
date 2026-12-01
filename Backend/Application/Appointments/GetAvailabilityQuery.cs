namespace Application.Appointments;

/// <summary>
/// When <paramref name="ProcedureId"/> can be booked with the dentist on <paramref name="Day"/>, a day at the clinic.
/// </summary>
public sealed record GetAvailabilityQuery(Guid DentistId, Guid ProcedureId, DateOnly Day);
