using Domain.Common;

namespace Domain.Clinical;

/// <summary>
/// A tooth in FDI notation (RN-13): the first digit is the quadrant and the second the position from the
/// midline. Permanent teeth use quadrants 1 to 4 with 8 positions; primary teeth, 5 to 8 with 5 positions.
/// </summary>
public sealed record ToothNumber
{
    private const int LastPermanentQuadrant = 4;
    private const int LastQuadrant = 8;
    private const int PermanentPositions = 8;
    private const int PrimaryPositions = 5;

    public int Value { get; }

    public bool IsPrimary => Value / 10 > LastPermanentQuadrant;

    private ToothNumber(int value)
    {
        Value = value;
    }

    public static ToothNumber From(int value)
    {
        var quadrant = value / 10;
        var position = value % 10;
        var positions = quadrant <= LastPermanentQuadrant ? PermanentPositions : PrimaryPositions;

        if (quadrant < 1 || quadrant > LastQuadrant || position < 1 || position > positions)
        {
            throw new DomainException("RN-13", $"{value} is not a valid FDI tooth number.");
        }

        return new ToothNumber(value);
    }
}
