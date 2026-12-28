using Application.Common;
using Application.Dentists;
using Application.Patients;
using Domain.Clinical;

namespace Application.Clinical;

/// <summary>The odontogram of a patient, active or not; empty when nothing was recorded.</summary>
public sealed class GetOdontogramHandler(
    IPatientRepository patients,
    IOdontogramRepository odontograms,
    IDentistRepository dentists) : IQueryHandler<GetOdontogramQuery, OdontogramDto>
{
    public async Task<OdontogramDto> HandleAsync(GetOdontogramQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);

        var patient = await patients.GetByIdAsync(query.PatientId, cancellationToken)
            ?? throw PatientErrors.NotFound(query.PatientId);

        var odontogram = Odontogram.From(
            patient.Id, await odontograms.ListByPatientIdAsync(patient.Id, cancellationToken));

        // Inactive ones too: they may have written part of the history. A clinic has only a few dentists.
        var dentistsById = (await dentists.ListAsync(includeInactive: true, cancellationToken)).ToDictionary(d => d.Id);

        return new OdontogramDto(
            patient.Id,
            odontogram.Current.OrderBy(entry => entry.Tooth.Value).ThenBy(entry => entry.Surface).Select(ToDto).ToList(),
            odontogram.History.Select(ToDto).ToList());

        OdontogramEntryDto ToDto(OdontogramEntry entry) =>
            OdontogramEntryDto.From(entry, dentistsById[entry.DentistId]);
    }
}
