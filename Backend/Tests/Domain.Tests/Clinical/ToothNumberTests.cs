using Domain.Clinical;
using Domain.Common;
using Xunit;

namespace Domain.Tests.Clinical;

public class ToothNumberTests
{
    // The full FDI chart: 32 permanent teeth and 20 primary ones.
    private static readonly int[] FdiChart =
    [
        11, 12, 13, 14, 15, 16, 17, 18,
        21, 22, 23, 24, 25, 26, 27, 28,
        31, 32, 33, 34, 35, 36, 37, 38,
        41, 42, 43, 44, 45, 46, 47, 48,
        51, 52, 53, 54, 55,
        61, 62, 63, 64, 65,
        71, 72, 73, 74, 75,
        81, 82, 83, 84, 85
    ];

    [Fact]
    public void From_AcceptsExactlyTheFdiChart()
    {
        var accepted = Enumerable.Range(-20, 320).Where(IsAccepted);

        Assert.Equal(FdiChart, accepted);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-11)]
    [InlineData(10)]
    [InlineData(19)]
    [InlineData(20)]
    [InlineData(49)]
    [InlineData(50)]
    [InlineData(56)]
    [InlineData(86)]
    [InlineData(91)]
    [InlineData(111)]
    public void From_Throws_RN13_WhenTheNumberIsNotInTheFdiChart(int value)
    {
        var ex = Assert.Throws<DomainException>(() => ToothNumber.From(value));

        Assert.Equal("RN-13", ex.Code);
    }

    [Theory]
    [InlineData(11, false)]
    [InlineData(48, false)]
    [InlineData(51, true)]
    [InlineData(85, true)]
    public void IsPrimary_TellsPrimaryTeethFromPermanentOnes(int value, bool expected)
    {
        Assert.Equal(expected, ToothNumber.From(value).IsPrimary);
    }

    [Fact]
    public void TwoTeethWithTheSameNumber_AreEqual()
    {
        Assert.Equal(ToothNumber.From(16), ToothNumber.From(16));
        Assert.NotEqual(ToothNumber.From(16), ToothNumber.From(26));
    }

    private static bool IsAccepted(int value)
    {
        try
        {
            return ToothNumber.From(value).Value == value;
        }
        catch (DomainException)
        {
            return false;
        }
    }
}
