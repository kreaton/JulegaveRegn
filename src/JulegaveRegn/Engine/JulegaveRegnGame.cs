namespace JulegaveRegn.Engine;

public enum GamePhase { Playing, Won, Lost }

/// <summary>Where a gift dropped right now would come down, and whether it would go in.</summary>
public sealed record Landing(double X, double Y, bool Hit);

/// <summary>
/// The rules of JulegaveRegn. The world is 1600 × 900 "pixels", y grows downwards. Santa's sleigh flies
/// back and forth above a row of houses; a gift dropped from it floats down on a parachute and must
/// go in through a lit roof window. Enough gifts (Level.Gifts) before dawn wins.
/// </summary>
public sealed class JulegaveRegnGame
{
    public const double Width = 1600;
    public const double Height = 900;
    public const double GroundY = 830;

    /// <summary>Low enough that the sleigh clears the gift counter and clock at the top.</summary>
    public const double SleighBaseY = 232;
    public const double SleighBob = 18;
    /// <summary>The sleigh turns round off screen, far enough out that the reindeer in front are gone too.</summary>
    public const double SleighMinX = -540;
    public const double SleighMaxX = Width + 540;
    /// <summary>Off screen the sleigh hurries, so a slow sleigh is not away for long.</summary>
    private const double OffScreenSpeed = 900;
    /// <summary>How far the sleigh's tail reaches behind its centre.</summary>
    private const double TrainBack = 110;
    /// <summary>How far from the sleigh a tap still counts as a tap on the gift.</summary>
    public const double TapRadius = 150;

    public const double ParachuteDelay = 0.32;
    public const double GiftHalf = 18;
    public const double ReloadSeconds = 0.6;
    public const int MaxInAir = 3;

    /// <summary>Points: the two outermost windows, the middle house's windows, all others, and a miss.</summary>
    public const int EdgePoints = 20, MiddlePoints = 5, NormalPoints = 10, MissPoints = -5;

    private const double TossFactor = 0.45;   // the share of the sleigh's speed a gift keeps
    private const double TossUp = -70;
    private const double Gravity = 760;
    private const double FallSpeed = 165;     // under the parachute
    private const double Drag = 2.4;          // how quickly the parachute stops the sideways drift

    private readonly Random _random;
    private readonly List<GameEvent> _events = [];
    private int _nextGiftId;
    private double _lightTimer;
    private int _lastHurry;

    public JulegaveRegnGame(Level level, int? seed = null)
    {
        Level = level;
        _random = seed is { } s ? new Random(s) : new Random();
        Houses = BuildTown(level, _random);
        SetPoints(Houses);
        TimeLeft = level.Seconds;
        SleighX = SleighMinX + 80;
        _lightTimer = level.LightSwapSeconds ?? 0;
        _lastHurry = int.MaxValue;
        SetUpLights();
    }

    public Level Level { get; }
    public IReadOnlyList<House> Houses { get; }
    public IEnumerable<RoofWindow> Windows => Houses.SelectMany(h => h.Windows);
    public List<Gift> Gifts { get; } = [];
    public IReadOnlyList<GameEvent> Events => _events;

    public GamePhase Phase { get; private set; } = GamePhase.Playing;
    public double Time { get; private set; }
    public double TimeLeft { get; private set; }
    public int Delivered { get; private set; }
    public int GiftsNeeded => Level.Gifts;
    /// <summary>The points so far. A miss takes 5 off, but the score never goes below 0.</summary>
    public int Score { get; private set; }
    public double Cooldown { get; private set; }

    public double SleighX { get; private set; }
    public int Direction { get; private set; } = 1;
    public double SleighY => SleighBaseY + SleighBob * Math.Sin(Time * 1.4);

    /// <summary>0 at midnight, 1 at dawn.</summary>
    public double Progress => 1 - TimeLeft / Level.Seconds;

    /// <summary>The gift waiting in the sleigh, ready to be dropped.</summary>
    public double ReadyGiftX => SleighX - Direction * 34;
    public double ReadyGiftY => SleighY - 34;

    public bool CanDrop =>
        Phase == GamePhase.Playing
        && Cooldown <= 0
        && Gifts.Count(g => g.Phase == GiftPhase.Falling) < MaxInAir
        && ReadyGiftX is > 0 and < Width;

    /// <summary>1–3 stars for a win, by how much of the night was left.</summary>
    public int Stars => Phase != GamePhase.Won ? 0
        : TimeLeft >= Level.Seconds * 0.35 ? 3
        : TimeLeft >= Level.Seconds * 0.15 ? 2
        : 1;

    /// <summary>
    /// Drops a gift if one is ready. With a tap position, only a tap on (or near) the sleigh counts;
    /// without one (the keyboard) it always does.
    /// </summary>
    public bool TryDrop(double? tapX = null, double? tapY = null)
    {
        if (!CanDrop) return false;
        if (tapX is { } x && tapY is { } y)
        {
            double dx = x - SleighX, dy = y - (SleighY - 10);
            if (dx * dx + dy * dy > TapRadius * TapRadius) return false;
        }

        var gift = new Gift
        {
            Id = _nextGiftId++,
            Color = _random.Next(6),
            X = ReadyGiftX,
            Y = ReadyGiftY,
            Vx = Direction * Level.SleighSpeed * TossFactor,
            Vy = TossUp,
        };
        Gifts.Add(gift);
        Cooldown = ReloadSeconds;
        _events.Add(new(EventKind.Drop, gift.X, gift.Y));
        return true;
    }

    /// <summary>Moves the world on by dt seconds. Events holds what happened during this tick.</summary>
    public void Tick(double dt)
    {
        _events.Clear();
        dt = Math.Clamp(dt, 0, 0.05);
        Time += dt;
        Cooldown = Math.Max(0, Cooldown - dt);

        MoveSleigh(dt);

        if (Phase == GamePhase.Playing)
        {
            TimeLeft = Math.Max(0, TimeLeft - dt);
            int whole = (int)Math.Ceiling(TimeLeft);
            if (whole <= 10 && whole < _lastHurry && TimeLeft > 0)
            {
                _lastHurry = whole;
                _events.Add(new(EventKind.Hurry, 0, 0));
            }
        }
        UpdateLights(dt, Phase == GamePhase.Playing);

        foreach (var gift in Gifts) MoveGift(gift, dt);
        Gifts.RemoveAll(g =>
            (g.Phase == GiftPhase.Delivered && g.PhaseAge > 0.9) ||
            (g.Phase == GiftPhase.Landed && g.PhaseAge > 1.6));

        if (Phase == GamePhase.Playing && TimeLeft <= 0)
        {
            Phase = GamePhase.Lost;
            _events.Add(new(EventKind.Lost, 0, 0));
        }
    }

    /// <summary>Where a gift dropped now would land, for the dotted guide line.</summary>
    public Landing PredictLanding()
    {
        double x = ReadyGiftX, y = ReadyGiftY;
        double vx = Direction * Level.SleighSpeed * TossFactor, vy = TossUp;
        const double step = 1 / 60.0;
        for (double age = 0; age < 20; age += step)
        {
            StepFalling(ref x, ref y, ref vx, ref vy, age, step);
            if (FindContact(x, y) is { } contact)
            {
                bool hit = contact.House is { } h && !h.OnChimney(x) && h.Windows.Any(w => w.Lit && w.Contains(x));
                return new Landing(x, contact.SurfaceY, hit);
            }
        }
        return new Landing(x, GroundY, false);
    }

    // ---------------------------------------------------------------- sleigh

    private void MoveSleigh(double dt)
    {
        // Until the sleigh itself is over the town (the reindeer may be), it swoops at full speed,
        // so a slow sleigh doesn't keep the player waiting at the turns.
        bool over = SleighX > -TrainBack && SleighX < Width + TrainBack;
        SleighX += Direction * (over ? Level.SleighSpeed : Math.Max(Level.SleighSpeed, OffScreenSpeed)) * dt;
        if (SleighX > SleighMaxX) { SleighX = SleighMaxX; Direction = -1; }
        else if (SleighX < SleighMinX) { SleighX = SleighMinX; Direction = 1; }
    }

    // ---------------------------------------------------------------- gifts

    private static void StepFalling(ref double x, ref double y, ref double vx, ref double vy, double age, double dt)
    {
        if (age < ParachuteDelay)
        {
            vy += Gravity * dt;
        }
        else
        {
            vx *= Math.Exp(-Drag * dt);
            vy += (FallSpeed - vy) * (1 - Math.Exp(-4 * dt));
        }
        x += vx * dt;
        y += vy * dt;
    }

    private readonly record struct Contact(House? House, double SurfaceY);

    /// <summary>What a gift at (x, y) is touching: a roof, the ground, or nothing yet.</summary>
    private Contact? FindContact(double x, double y)
    {
        double bottom = y + GiftHalf;
        foreach (var house in Houses)
            if (house.SurfaceY(x) is { } surface && bottom >= surface)
                return new Contact(house, surface);
        return bottom >= GroundY ? new Contact(null, GroundY) : null;
    }

    private void MoveGift(Gift gift, double dt)
    {
        gift.Age += dt;
        gift.PhaseAge += dt;
        switch (gift.Phase)
        {
            case GiftPhase.Falling:
            {
                double x = gift.X, y = gift.Y, vx = gift.Vx, vy = gift.Vy;
                StepFalling(ref x, ref y, ref vx, ref vy, gift.Age - dt, dt);
                (gift.X, gift.Y, gift.Vx, gift.Vy) = (x, y, vx, vy);
                gift.Spin = Math.Sin(gift.Age * 3.1) * 9;   // swinging under the parachute
                if (FindContact(gift.X, gift.Y) is { } contact) Touch(gift, contact);
                break;
            }
            case GiftPhase.Bounced:
                gift.Vy += Gravity * dt;
                gift.X += gift.Vx * dt;
                gift.Y += gift.Vy * dt;
                gift.Spin += gift.Vx * dt * 2.2;
                if (gift.Y + GiftHalf >= GroundY)
                {
                    gift.Y = GroundY - GiftHalf;
                    SetPhase(gift, GiftPhase.Landed);
                    _events.Add(new(EventKind.Plop, gift.X, GroundY));
                }
                break;
            case GiftPhase.Delivered:
                // Sinks in through the window.
                gift.Y += 40 * dt;
                break;
        }
    }

    private void Touch(Gift gift, Contact contact)
    {
        gift.Y = contact.SurfaceY - GiftHalf;
        if (contact.House is not { } house)
        {
            SetPhase(gift, GiftPhase.Landed);
            _events.Add(new(EventKind.Plop, gift.X, GroundY, Miss()));
            return;
        }

        var window = house.OnChimney(gift.X) ? null : house.Windows.FirstOrDefault(w => w.Contains(gift.X));
        if (window is { Lit: true })
        {
            SetPhase(gift, GiftPhase.Delivered);
            gift.WindowId = window.Id;
            gift.Spin = 0;
            window.Glow = 1;
            if (Phase == GamePhase.Playing)
            {
                Delivered++;
                Score += window.Points;
                _events.Add(new(EventKind.Delivered, window.Center, contact.SurfaceY, window.Points));
                if (Delivered >= GiftsNeeded)
                {
                    Phase = GamePhase.Won;
                    _events.Add(new(EventKind.Won, 0, 0));
                }
            }
            return;
        }

        // Off the roof it goes: away from the ridge, with a little hop.
        SetPhase(gift, GiftPhase.Bounced);
        double side = house.OnChimney(gift.X) ? (_random.Next(2) == 0 ? -1 : 1) : Math.Sign(gift.X - house.Mid);
        if (side == 0) side = 1;
        gift.Vx = side * (150 + _random.NextDouble() * 60);
        gift.Vy = -220;
        _events.Add(new(EventKind.Bonk, gift.X, contact.SurfaceY, Miss()));
    }

    /// <summary>Takes the points off for a missed gift (while the game is on) and says how many went.</summary>
    private int Miss()
    {
        if (Phase != GamePhase.Playing) return 0;
        int before = Score;
        Score = Math.Max(0, Score + MissPoints);
        return Score - before;
    }

    /// <summary>The leftmost and rightmost windows are hardest to reach: 20. The middle house is easy: 5. The rest: 10.</summary>
    private static void SetPoints(IReadOnlyList<House> houses)
    {
        var middle = houses[houses.Count / 2];
        foreach (var h in houses)
            foreach (var w in h.Windows)
                w.Points = h == middle ? MiddlePoints : NormalPoints;
        var all = houses.SelectMany(h => h.Windows).OrderBy(w => w.X0).ToList();
        all[0].Points = EdgePoints;
        all[^1].Points = EdgePoints;
    }

    private static void SetPhase(Gift gift, GiftPhase phase)
    {
        gift.Phase = phase;
        gift.PhaseAge = 0;
    }

    // ---------------------------------------------------------------- lights

    /// <summary>How many windows are lit at a time when the lights change: about half, at least three.</summary>
    public int LitTarget => Math.Max(3, (Windows.Count() + 1) / 2);

    private void SetUpLights()
    {
        if (Level.LightSwapSeconds is null) return;
        var windows = Windows.ToList();
        foreach (var w in windows) w.Lit = false;
        foreach (var w in windows.OrderBy(_ => _random.Next()).Take(LitTarget))
            w.Lit = true;
    }

    /// <summary>The windows that falling gifts are on their way to. Their lights stay on until the gift arrives.</summary>
    private HashSet<RoofWindow> Awaited()
    {
        var set = new HashSet<RoofWindow>();
        foreach (var g in Gifts)
        {
            if (g.Phase != GiftPhase.Falling) continue;
            double x = g.X, y = g.Y, vx = g.Vx, vy = g.Vy;
            const double step = 1 / 30.0;
            for (double age = g.Age; age < g.Age + 20; age += step)
            {
                StepFalling(ref x, ref y, ref vx, ref vy, age, step);
                if (FindContact(x, y) is not { } contact) continue;
                if (contact.House is { } h && !h.OnChimney(x) && h.Windows.FirstOrDefault(w => w.Contains(x)) is { } win)
                    set.Add(win);
                break;
            }
        }
        return set;
    }

    private void UpdateLights(double dt, bool playing)
    {
        foreach (var w in Windows)
        {
            if (w.Glow <= 0) continue;
            w.Glow = Math.Max(0, w.Glow - dt / 1.2);
            // This family has its gift now: on the harder levels the light goes out and another comes on.
            if (w.Glow == 0 && playing && Level.LightSwapSeconds is not null && !Awaited().Contains(w))
            {
                w.Lit = false;
                LightOneMore(except: w);
            }
        }

        if (!playing || Level.LightSwapSeconds is not { } every) return;
        _lightTimer -= dt;
        if (_lightTimer > 0) return;
        _lightTimer = every;

        // A light goes out somewhere (not where a gift was just delivered or is on its way to)
        // and comes on somewhere else.
        var awaited = Awaited();
        var lit = Windows.Where(w => w.Lit && w.Glow <= 0 && !awaited.Contains(w)).ToList();
        if (lit.Count == 0) return;
        var off = lit[_random.Next(lit.Count)];
        off.Lit = false;
        LightOneMore(except: off);
    }

    private void LightOneMore(RoofWindow except)
    {
        var dark = Windows.Where(w => !w.Lit && w != except).ToList();
        if (dark.Count > 0) dark[_random.Next(dark.Count)].Lit = true;
        else except.Lit = true;
    }

    // ---------------------------------------------------------------- town

    private static List<House> BuildTown(Level level, Random random)
    {
        const int count = 5;
        const double margin = 34;
        var widths = Enumerable.Range(0, count).Select(_ => 255 + random.NextDouble() * 35).ToArray();
        double gap = (Width - 2 * margin - widths.Sum()) / (count - 1);

        // Exactly one or two houses have a chimney instead of a second window.
        var chimneys = Enumerable.Range(0, count).OrderBy(_ => random.Next()).Take(1 + random.Next(2)).ToHashSet();

        var houses = new List<House>();
        double x = margin;
        int windowId = 0;
        for (int i = 0; i < count; i++)
        {
            double w = widths[i];
            double wallTop = GroundY - (125 + random.NextDouble() * 70);
            double peak = wallTop - (95 + random.NextDouble() * 35);
            double ww = level.WindowWidth;
            // Up the slope a little, clear of the eaves, but always short of the ridge.
            double room = Math.Max(0, Math.Min(12, w / 2 - 12 - ww - 18));
            double edge = 18 + random.NextDouble() * room;

            var windows = new List<RoofWindow> { new() { Id = windowId++, X0 = x + edge, X1 = x + edge + ww } };
            double? chimney = null;
            if (chimneys.Contains(i))
                chimney = x + w * 0.74;
            else
                windows.Add(new() { Id = windowId++, X0 = x + w - edge - ww, X1 = x + w - edge });

            houses.Add(new House
            {
                X = x,
                Width = w,
                WallTop = wallTop,
                Peak = peak,
                Color = (i * 2 + random.Next(2)) % 6,
                Windows = windows,
                ChimneyX = chimney,
            });
            x += w + gap;
        }
        return houses;
    }
}
