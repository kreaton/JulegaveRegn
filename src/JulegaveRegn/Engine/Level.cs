namespace JulegaveRegn.Engine;

/// <summary>One difficulty level.</summary>
/// <param name="SleighSpeed">How fast the sleigh crosses the sky, in world pixels per second.</param>
/// <param name="WindowWidth">Width of a roof window, in world pixels.</param>
/// <param name="Seconds">Time until dawn.</param>
/// <param name="ShowGuide">Whether a dotted line shows where a gift dropped now would land.</param>
/// <param name="LitWindows">How many windows are lit at a time; null means all of them, always.</param>
/// <param name="LightSwapSeconds">How often a light goes out somewhere and another comes on.</param>
public sealed record Level(
    int Number,
    string Name,
    string Description,
    double SleighSpeed,
    double WindowWidth,
    double Seconds,
    bool ShowGuide,
    int? LitWindows,
    double LightSwapSeconds)
{
    public static readonly IReadOnlyList<Level> All =
    [
        new(1, "Let", "Langsom kane, store vinduer og en prik der viser hvor gaven lander", 210, 86, 150, true, null, 0),
        new(2, "Mellem", "Hurtigere kane – kun vinduer med lys i tæller", 290, 72, 120, false, 5, 3.5),
        new(3, "Svær", "Lynhurtig kane, små vinduer, lyset skifter tit", 380, 58, 100, false, 4, 2.4),
    ];
}
