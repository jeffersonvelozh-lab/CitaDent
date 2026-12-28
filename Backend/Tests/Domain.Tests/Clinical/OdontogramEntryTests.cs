using Domain.Clinical;
using Domain.Common;
using Xunit;

namespace Domain.Tests.Clinical;

public class OdontogramEntryTests
{
    private static readonly Guid PatientId = Guid.CreateVersion7();
    private static readonly Guid DentistId = Guid.CreateVersion7();
    private static readonly ToothNumber Tooth = ToothNumber.From(16);
    private static readonly DateTimeOffset RecordedAt = new(2026, 12, 28, 15, 30, 0, TimeSpan.Zero);

    [Fact]
    public void Create_KeepsTheData()
    {
        var entry = Create(ToothSurface.Occlusal, ToothCondition.Caries);

        Assert.NotEqual(Guid.Empty, entry.Id);
        Assert.Equal(PatientId, entry.PatientId);
        Assert.Equal(DentistId, entry.DentistId);
        Assert.Equal(Tooth, entry.Tooth);
        Assert.Equal(ToothSurface.Occlusal, entry.Surface);
        Assert.Equal(ToothCondition.Caries, entry.Condition);
        Assert.Equal(RecordedAt, entry.RecordedAt);
    }

    [Fact]
    public void Create_StoresTheMomentInUtc()
    {
        var inEcuador = new DateTimeOffset(2026, 12, 28, 10, 30, 0, TimeSpan.FromHours(-5));

        var entry = OdontogramEntry.Create(
            PatientId, DentistId, Tooth, ToothSurface.Mesial, ToothCondition.Caries, inEcuador);

        Assert.Equal(TimeSpan.Zero, entry.RecordedAt.Offset);
        Assert.Equal(RecordedAt, entry.RecordedAt);
    }

    [Theory]
    [InlineData(ToothCondition.Healthy)]
    [InlineData(ToothCondition.Caries)]
    [InlineData(ToothCondition.Restoration)]
    [InlineData(ToothCondition.Sealant)]
    [InlineData(ToothCondition.Fracture)]
    public void SurfaceConditions_NeedASurface(ToothCondition condition)
    {
        Assert.Equal(condition, Create(ToothSurface.Distal, condition).Condition);

        var ex = Assert.Throws<DomainException>(() => Create(null, condition));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Theory]
    [InlineData(ToothCondition.Present)]
    [InlineData(ToothCondition.Missing)]
    [InlineData(ToothCondition.Crown)]
    [InlineData(ToothCondition.ExtractionIndicated)]
    public void WholeToothConditions_DoNotAcceptASurface(ToothCondition condition)
    {
        var entry = Create(null, condition);

        Assert.Null(entry.Surface);
        Assert.Equal(condition, entry.Condition);

        var ex = Assert.Throws<DomainException>(() => Create(ToothSurface.Distal, condition));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    public void Create_Throws_RN13_WhenTheSurfaceIsUnknown(byte surface)
    {
        var ex = Assert.Throws<DomainException>(() => Create((ToothSurface)surface, ToothCondition.Caries));

        Assert.Equal("RN-13", ex.Code);
    }

    [Theory]
    [InlineData(0, true)]
    [InlineData(0, false)]
    [InlineData(10, true)]
    [InlineData(10, false)]
    public void Create_Throws_Validation_WhenTheConditionIsUnknown(byte condition, bool onSurface)
    {
        ToothSurface? surface = onSurface ? ToothSurface.Mesial : null;

        var ex = Assert.Throws<DomainException>(() => Create(surface, (ToothCondition)condition));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void Create_Throws_Validation_WhenThePatientIdIsEmpty()
    {
        var ex = Assert.Throws<DomainException>(() => OdontogramEntry.Create(
            Guid.Empty, DentistId, Tooth, ToothSurface.Mesial, ToothCondition.Caries, RecordedAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void Create_Throws_Validation_WhenTheDentistIdIsEmpty()
    {
        var ex = Assert.Throws<DomainException>(() => OdontogramEntry.Create(
            PatientId, Guid.Empty, Tooth, ToothSurface.Mesial, ToothCondition.Caries, RecordedAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    private static OdontogramEntry Create(ToothSurface? surface, ToothCondition condition) =>
        OdontogramEntry.Create(PatientId, DentistId, Tooth, surface, condition, RecordedAt);
}
