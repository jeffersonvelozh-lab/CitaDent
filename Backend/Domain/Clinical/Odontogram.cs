using Domain.Common;

namespace Domain.Clinical;

/// <summary>
/// A patient's odontogram, worked out from its entries: the latest entry of each surface, and of each whole
/// tooth, is the current one, and the previous ones stay in the history (RN-14). It is not stored.
/// Surfaces and the whole tooth are independent: a crown does not erase what was recorded on the surfaces.
/// </summary>
public sealed class Odontogram
{
    private readonly Dictionary<(ToothNumber Tooth, ToothSurface? Surface), OdontogramEntry> _current = [];

    public Guid PatientId { get; }

    /// <summary>Every entry, oldest first.</summary>
    public IReadOnlyList<OdontogramEntry> History { get; }

    /// <summary>The entries in force, one per surface or whole tooth. What was never recorded is absent.</summary>
    public IReadOnlyCollection<OdontogramEntry> Current => _current.Values;

    private Odontogram(Guid patientId, IReadOnlyList<OdontogramEntry> history)
    {
        PatientId = patientId;
        History = history;

        foreach (var entry in history)
        {
            _current[(entry.Tooth, entry.Surface)] = entry;
        }
    }

    /// <param name="entries">All the entries of the patient, in any order.</param>
    public static Odontogram From(Guid patientId, IEnumerable<OdontogramEntry> entries)
    {
        ArgumentNullException.ThrowIfNull(entries);

        if (patientId == Guid.Empty)
        {
            throw new DomainException(Guard.ValidationCode, "The patient id is not valid.");
        }

        // The id only breaks ties, so entries of the same moment always give the same result.
        var history = entries.OrderBy(entry => entry.RecordedAt).ThenBy(entry => entry.Id).ToList();

        if (history.Any(entry => entry.PatientId != patientId))
        {
            throw new DomainException(Guard.ValidationCode, "An odontogram entry belongs to another patient.");
        }

        return new Odontogram(patientId, history);
    }

    /// <summary>The current condition of a surface, or of the whole tooth without one; null if never recorded.</summary>
    public ToothCondition? ConditionOf(ToothNumber tooth, ToothSurface? surface = null) =>
        _current.TryGetValue((tooth, surface), out var entry) ? entry.Condition : null;
}
