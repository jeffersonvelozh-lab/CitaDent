using Domain.Clinical;
using Domain.Common;
using Xunit;

namespace Domain.Tests.Clinical;

public class ClinicalNoteTests
{
    private static readonly Guid PatientId = Guid.CreateVersion7();
    private static readonly Guid DentistId = Guid.CreateVersion7();
    private static readonly DateTimeOffset WrittenAt = new(2026, 12, 24, 15, 30, 0, TimeSpan.Zero);

    [Fact]
    public void Create_KeepsTheData()
    {
        var note = ClinicalNote.Create(PatientId, DentistId, "Caries en pieza 16. Se indica resina.", WrittenAt);

        Assert.NotEqual(Guid.Empty, note.Id);
        Assert.Equal(PatientId, note.PatientId);
        Assert.Equal(DentistId, note.DentistId);
        Assert.Equal("Caries en pieza 16. Se indica resina.", note.Text);
        Assert.Equal(WrittenAt, note.WrittenAt);
    }

    [Fact]
    public void Create_GivesEachNoteItsOwnId()
    {
        var first = ClinicalNote.Create(PatientId, DentistId, "Primera", WrittenAt);
        var second = ClinicalNote.Create(PatientId, DentistId, "Segunda", WrittenAt);

        Assert.NotEqual(first.Id, second.Id);
    }

    [Fact]
    public void Create_TrimsTheText()
    {
        var note = ClinicalNote.Create(PatientId, DentistId, "  Control en 6 meses.  ", WrittenAt);

        Assert.Equal("Control en 6 meses.", note.Text);
    }

    [Fact]
    public void Create_StoresTheMomentInUtc()
    {
        var inEcuador = new DateTimeOffset(2026, 12, 24, 10, 30, 0, TimeSpan.FromHours(-5));

        var note = ClinicalNote.Create(PatientId, DentistId, "Nota", inEcuador);

        Assert.Equal(TimeSpan.Zero, note.WrittenAt.Offset);
        Assert.Equal(WrittenAt, note.WrittenAt);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Create_Throws_Validation_WhenTheTextIsBlank(string? text)
    {
        var ex = Assert.Throws<DomainException>(() => ClinicalNote.Create(PatientId, DentistId, text!, WrittenAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void Create_Throws_Validation_WhenTheTextIsTooLong()
    {
        var tooLong = new string('a', ClinicalNote.TextMaxLength + 1);

        var ex = Assert.Throws<DomainException>(() => ClinicalNote.Create(PatientId, DentistId, tooLong, WrittenAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void Create_AcceptsATextWithTheMaximumLength()
    {
        var longest = new string('a', ClinicalNote.TextMaxLength);

        var note = ClinicalNote.Create(PatientId, DentistId, longest, WrittenAt);

        Assert.Equal(longest, note.Text);
    }

    [Fact]
    public void Create_Throws_Validation_WhenThePatientIdIsEmpty()
    {
        var ex = Assert.Throws<DomainException>(() => ClinicalNote.Create(Guid.Empty, DentistId, "Nota", WrittenAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }

    [Fact]
    public void Create_Throws_Validation_WhenTheDentistIdIsEmpty()
    {
        var ex = Assert.Throws<DomainException>(() => ClinicalNote.Create(PatientId, Guid.Empty, "Nota", WrittenAt));

        Assert.Equal(DomainException.ValidationCode, ex.Code);
    }
}
