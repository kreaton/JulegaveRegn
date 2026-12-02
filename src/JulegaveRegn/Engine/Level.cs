using System.Globalization;

namespace JulegaveRegn.Engine;

public enum WindowSize { Small, Medium, Large }

/// <summary>How often a light goes out somewhere and another comes on.</summary>
public enum LightChange { Never, Slow, Medium, Fast }

/// <summary>One game's settings: a ready-made level, or the player's own ("Egne indstillinger").</summary>
/// <param name="Number">1–5 for the ready-made levels, 0 for the player's own settings.</param>
/// <param name="Speed">Sleigh speed on a 1–10 scale.</param>
/// <param name="Gifts">How many gifts must go in before dawn.</param>
/// <param name="Seconds">Time until dawn.</param>
/// <param name="ShowGuide">Whether a dotted line shows where a gift dropped now would land.</param>
/// <param name="GiftButton">Whether a fixed gift button drops gifts, besides tapping the sleigh.</param>
public sealed record Level(
    int Number,
    string Name,
    string Description,
    int Speed,
    WindowSize Windows,
    int Gifts,
    int Seconds,
    LightChange Lights,
    bool ShowGuide,
    bool GiftButton)
{
    public const int MinSpeed = 1, MaxSpeed = 10;
    public const int MinGifts = 3, MaxGifts = 25;
    public const int MinSeconds = 60, MaxSeconds = 300, SecondsStep = 30;

    public static readonly IReadOnlyList<Level> All =
    [
        new(1, "Lille", "Til de mindste: kanen flyver helt langsomt", 1, WindowSize.Large, 5, 180, LightChange.Never, true, true),
        new(2, "Let", "Langsom kane, store vinduer, prik der viser hvor gaven lander", 3, WindowSize.Large, 8, 150, LightChange.Never, true, true),
        new(3, "Mellem", "Kun vinduer med lys i tæller – lyset skifter langsomt", 5, WindowSize.Medium, 10, 120, LightChange.Slow, false, true),
        new(4, "Svær", "Hurtig kane, små vinduer", 7, WindowSize.Small, 12, 120, LightChange.Medium, false, true),
        new(5, "Ekspert", "Lynhurtig kane, og du skal ramme gaven i kanen", 9, WindowSize.Small, 15, 120, LightChange.Fast, false, false),
    ];

    /// <summary>World pixels per second.</summary>
    public double SleighSpeed => 70 + (Math.Clamp(Speed, MinSpeed, MaxSpeed) - 1) * 40;

    public double WindowWidth => Windows switch
    {
        WindowSize.Large => 96,
        WindowSize.Medium => 78,
        _ => 60,
    };

    /// <summary>Seconds between light changes; null when the lights stay on.</summary>
    public double? LightSwapSeconds => Lights switch
    {
        LightChange.Slow => 8,
        LightChange.Medium => 5,
        LightChange.Fast => 3,
        _ => null,
    };

    /// <summary>The player's own settings, starting from this level's.</summary>
    public Level AsCustom() => this with { Number = 0, Name = "Egne", Description = "Dine egne indstillinger" };

    public Level Clamped() => this with
    {
        Speed = Math.Clamp(Speed, MinSpeed, MaxSpeed),
        Gifts = Math.Clamp(Gifts, MinGifts, MaxGifts),
        Seconds = Math.Clamp(Seconds, MinSeconds, MaxSeconds),
    };

    /// <summary>A short text form for localStorage: "speed,windows,gifts,seconds,lights,guide,button".</summary>
    public string Serialize() => string.Join(',',
        Speed, (int)Windows, Gifts, Seconds, (int)Lights, ShowGuide ? 1 : 0, GiftButton ? 1 : 0);

    public static Level? Deserialize(string? text)
    {
        var parts = text?.Split(',');
        if (parts is not { Length: 7 }) return null;
        var n = new int[7];
        for (int i = 0; i < 7; i++)
            if (!int.TryParse(parts[i], NumberStyles.Integer, CultureInfo.InvariantCulture, out n[i])) return null;
        if (!Enum.IsDefined((WindowSize)n[1]) || !Enum.IsDefined((LightChange)n[4])) return null;
        return (All[1].AsCustom() with
        {
            Speed = n[0], Windows = (WindowSize)n[1], Gifts = n[2], Seconds = n[3],
            Lights = (LightChange)n[4], ShowGuide = n[5] == 1, GiftButton = n[6] == 1,
        }).Clamped();
    }
}
