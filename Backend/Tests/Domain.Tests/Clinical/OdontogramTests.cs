using Domain.Clinical;
using Domain.Common;
using Xunit;

namespace Domain.Tests.Clinical;

public class OdontogramTests
{
    private static readonly Guid PatientId = Guid.CreateVersion7();
    private static readonly Guid DentistId = Guid.CreateVersion7();
    private static readonly ToothNumber Tooth16 = ToothNumber.From(16);
    private static readonly ToothNumber Tooth26 = ToothNumber.From(26);
    private static readonly DateTimeOffset FirstVisit = new(2026, 12, 1, 15, 0, 0, TimeSpan.Zero);

    [Fact]
    public void WithoutEntries_IsEmpty()
    {
        var odontogram = Odontogram.From(PatientId, []);

        Assert.Equal(PatientId, odontogram.PatientId);
        Assert.Empty(odontogram.Current);
        Assert.Empty(odontogram.History);
        Assert.Null(odontogram.ConditionOf(Tooth16, ToothSurface.Occlusal));
        Assert.Null(odontogram.ConditionOf(Tooth16));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void TheLatestEntryWins_AndThePreviousOneStaysInTheHistory(bool newestFirst)
    {
        // RN-14
        var caries = Entry(Tooth16, ToothSurface.Occlusal, ToothCondition.Caries, day: 0);
        var restoration = Entry(Tooth16, ToothSurface.Occlusal, ToothCondition.Restoration, day: 7);
        OdontogramEntry[] entries = newestFirst ? [restoration, caries] : [caries, restoration];

        var odontogram = Odontogram.From(PatientId, entries);

        Assert.Equal(ToothCondition.Restoration, odontogram.ConditionOf(Tooth16, ToothSurface.Occlusal));
        Assert.Equal([restoration], odontogram.Current);
        Assert.Equal([caries, restoration], odontogram.History);
        Assert.Equal(ToothCondition.Caries, caries.Condition);
    }

    [Fact]
    public void EntriesOfTheSameMoment_GiveTheSameResultInAnyOrder()
    {
        var one = Entry(Tooth16, ToothSurface.Occlusal, ToothCondition.Caries, day: 0);
        var other = Entry(Tooth16, ToothSurface.Occlusal, ToothCondition.Sealant, day: 0);

        var direct = Odontogram.From(PatientId, [one, other]);
        var reversed = Odontogram.From(PatientId, [other, one]);

        Assert.Equal(direct.Current, reversed.Current);
        Assert.Equal(direct.History, reversed.History);
    }

    [Fact]
    public void SurfacesTeethAndTheWholeTooth_AreIndependent()
    {
        var odontogram = Odontogram.From(PatientId,
        [
            Entry(Tooth16, ToothSurface.Occlusal, ToothCondition.Caries, day: 0),
            Entry(Tooth16, ToothSurface.Mesial, ToothCondition.Sealant, day: 1),
            Entry(Tooth26, ToothSurface.Occlusal, ToothCondition.Fracture, day: 2),
            Entry(Tooth16, null, ToothCondition.Crown, day: 3)
        ]);

        Assert.Equal(4, odontogram.Current.Count);
        Assert.Equal(ToothCondition.Caries, odontogram.ConditionOf(Tooth16, ToothSurface.Occlusal));
        Assert.Equal(ToothCondition.Sealant, odontogram.ConditionOf(Tooth16, ToothSurface.Mesial));
        Assert.Equal(ToothCondition.Fracture, odontogram.ConditionOf(Tooth26, ToothSurface.Occlusal));
        Assert.Equal(ToothCondition.Crown, odontogram.ConditionOf(Tooth16));
        Assert.Null(odontogram.ConditionOf(Tooth16, ToothSurface.Distal));
        Assert.Null(odontogram.ConditionOf(Tooth26));
    }

    [Fact]
    public void From_Throws_Validation_WhenAnEntryBelongsToAnotherPatient()
    {
        var foreign = OdontogramEntry.Create(
            Guid.CreateVersion7(), DentistId, Tooth16, null, ToothCondition.Missing, FirstVisit);

        var ex = Assert.Throws<DomainException>(() => Odontogram.From(PatientId, [foreign]));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void From_Throws_Validation_WhenThePatientIdIsEmpty()
    {
        var ex = Assert.Throws<DomainException>(() => Odontogram.From(Guid.Empty, []));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    private static OdontogramEntry Entry(ToothNumber tooth, ToothSurface? surface, ToothCondition condition, int day) =>
        OdontogramEntry.Create(PatientId, DentistId, tooth, surface, condition, FirstVisit.AddDays(day));
}
