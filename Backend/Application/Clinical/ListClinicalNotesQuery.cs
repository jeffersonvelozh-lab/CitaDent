using Application.Common;
using Domain.Users;

namespace Application.Clinical;

/// <summary>A page of a patient's notes. <paramref name="ActorRole"/> is the role of the signed-in user (RN-15).</summary>
public sealed record ListClinicalNotesQuery(
    Guid PatientId,
    UserRole ActorRole,
    int Page = 1,
    int PageSize = Paging.DefaultPageSize);
