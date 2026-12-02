namespace JulegaveRegn.Engine;

// What the page's drawing code (wwwroot/js/game.js) gets from the engine. Serialised to JSON with
// camelCase names; enums go as numbers.

public sealed record WindowView(int Id, double X0, double X1, bool Lit, double Glow, int Points);

public sealed record HouseView(double X, double Width, double WallTop, double Peak, int Color, double? ChimneyX, WindowView[] Windows);

public sealed record GiftView(int Id, double X, double Y, double Spin, int Phase, double PhaseAge, double Age, int Color, bool Chute);

public sealed record EventView(int Kind, double X, double Y, int Points);

public sealed record FrameView(
    double Time,
    double SleighX,
    double SleighY,
    int Dir,
    bool Ready,
    double Cooldown,
    double Progress,
    double TimeLeft,
    int Delivered,
    int Needed,
    int Score,
    int Phase,
    bool Demo,
    Landing? Guide,
    GiftView[] Gifts,
    WindowView[] Windows,
    EventView[] Events);

public static class Views
{
    public static WindowView Of(RoofWindow w) => new(w.Id, w.X0, w.X1, w.Lit, w.Glow, w.Points);

    public static HouseView[] Town(JulegaveRegnGame game) =>
        game.Houses.Select(h => new HouseView(h.X, h.Width, h.WallTop, h.Peak, h.Color, h.ChimneyX, h.Windows.Select(Of).ToArray())).ToArray();

    public static FrameView Frame(JulegaveRegnGame game, bool demo) => new(
        game.Time,
        game.SleighX,
        game.SleighY,
        game.Direction,
        game.CanDrop && !demo,
        game.Cooldown,
        demo ? 0 : game.Progress,
        game.TimeLeft,
        game.Delivered,
        game.GiftsNeeded,
        game.Score,
        (int)game.Phase,
        demo,
        game.Level.ShowGuide && game.CanDrop && !demo ? game.PredictLanding() : null,
        game.Gifts.Select(g => new GiftView(g.Id, g.X, g.Y, g.Spin, (int)g.Phase, g.PhaseAge, g.Age, g.Color, g.ParachuteOpen)).ToArray(),
        game.Windows.Select(Of).ToArray(),
        game.Events.Select(e => new EventView((int)e.Kind, e.X, e.Y, e.Points)).ToArray());
}
