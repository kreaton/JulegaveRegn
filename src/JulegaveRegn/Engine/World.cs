namespace JulegaveRegn.Engine;

/// <summary>A roof window. A gift that falls through it while the light is on is delivered.</summary>
public sealed class RoofWindow
{
    public required int Id { get; init; }
    /// <summary>Points for a gift through this window (set once the whole town is built).</summary>
    public int Points { get; set; }
    public required double X0 { get; init; }
    public required double X1 { get; init; }
    public bool Lit { get; set; } = true;

    /// <summary>Counts down after a delivery; the window glows while it is above zero.</summary>
    public double Glow { get; set; }

    public double Center => (X0 + X1) / 2;
    public bool Contains(double x) => x >= X0 && x <= X1;
}

/// <summary>A house with a pitched roof. Y grows downwards, as on the screen.</summary>
public sealed class House
{
    public const double Overhang = 14;

    public required double X { get; init; }
    public required double Width { get; init; }
    /// <summary>Top of the walls (where the roof starts).</summary>
    public required double WallTop { get; init; }
    /// <summary>The roof's ridge.</summary>
    public required double Peak { get; init; }
    /// <summary>Wall colour, an index into the page's palette.</summary>
    public required int Color { get; init; }
    public required List<RoofWindow> Windows { get; init; }
    /// <summary>Centre of the chimney, if the house has one (it sits on the right slope).</summary>
    public double? ChimneyX { get; init; }

    public const double ChimneyWidth = 30;
    public const double ChimneyHeight = 46;

    public double Mid => X + Width / 2;
    public double RoofLeft => X - Overhang;
    public double RoofRight => X + Width + Overhang;

    /// <summary>The height of the roof (or the top of the chimney) at x, or null if x is not over this house.</summary>
    public double? SurfaceY(double x)
    {
        if (x < RoofLeft || x > RoofRight) return null;
        if (ChimneyX is { } c && Math.Abs(x - c) <= ChimneyWidth / 2)
            return RoofY(c) - ChimneyHeight;
        return RoofY(x);
    }

    public double RoofY(double x)
    {
        double eave = WallTop + 8;
        double t = 1 - Math.Abs(x - Mid) / (Width / 2 + Overhang);
        return eave - (eave - Peak) * Math.Clamp(t, 0, 1);
    }

    public bool OnChimney(double x) => ChimneyX is { } c && Math.Abs(x - c) <= ChimneyWidth / 2;
}

public enum GiftPhase { Falling, Delivered, Bounced, Landed }

public sealed class Gift
{
    public required int Id { get; init; }
    public required int Color { get; init; }
    public double X { get; set; }
    public double Y { get; set; }
    public double Vx { get; set; }
    public double Vy { get; set; }
    public double Spin { get; set; }
    public double Age { get; set; }
    public GiftPhase Phase { get; set; }
    /// <summary>Time since the phase began.</summary>
    public double PhaseAge { get; set; }
    public int? WindowId { get; set; }

    public bool ParachuteOpen => Phase == GiftPhase.Falling && Age >= JulegaveRegnGame.ParachuteDelay;
}

public enum EventKind { Drop, Delivered, Bonk, Plop, Hurry, Won, Lost }

/// <summary>Something that happened during a tick, for sounds and sparkles. Points: what it did to the score.</summary>
public sealed record GameEvent(EventKind Kind, double X, double Y, int Points = 0);
