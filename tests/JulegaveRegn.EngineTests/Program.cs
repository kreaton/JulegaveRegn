using JulegaveRegn.Engine;

int failures = 0;
void Check(bool cond, string what) { if (!cond) { failures++; Console.WriteLine("FAIL: " + what); } }

const double Dt = 1 / 60.0;

// Runs the game until the last dropped gift has come down; returns how it ended.
GiftPhase RunUntilDown(JulegaveRegnGame g)
{
    var gift = g.Gifts[^1];
    for (int i = 0; i < 60 * 20; i++)
    {
        g.Tick(Dt);
        if (gift.Phase != GiftPhase.Falling) return gift.Phase;
    }
    throw new Exception("gift never came down");
}

// Waits until the guide says a drop now would hit (or miss), then drops.
void DropWhen(JulegaveRegnGame g, bool hit)
{
    for (int i = 0; i < 60 * 60; i++)
    {
        if (g.CanDrop && g.PredictLanding().Hit == hit) { Check(g.TryDrop(), "drop accepted"); return; }
        g.Tick(Dt);
    }
    throw new Exception("never got a chance to drop");
}

// ---------- 1. the guide is honest: aimed drops go in, others don't ----------
foreach (var level in Level.All)
{
    for (int seed = 0; seed < 15; seed++)
    {
        var g = new JulegaveRegnGame(level, seed);
        DropWhen(g, hit: true);
        // The window's light stays on while the gift is on its way, even on levels where lights change.
        Check(RunUntilDown(g) == GiftPhase.Delivered, $"{level.Name} seed {seed}: aimed gift delivered");

        // (Only where lights stay put: elsewhere a light may come on just in time.)
        if (level.LightSwapSeconds is not null) continue;
        var g2 = new JulegaveRegnGame(level, seed + 100);
        DropWhen(g2, hit: false);
        Check(RunUntilDown(g2) != GiftPhase.Delivered, $"{level.Name} seed {seed}: unaimed gift not delivered");
    }
}

// ---------- 2. ten deliveries win; the clock running out loses ----------
{
    var g = new JulegaveRegnGame(Level.All[0], 7);
    for (int n = 0; n < g.GiftsNeeded && g.Phase == GamePhase.Playing; n++)
    {
        DropWhen(g, hit: true);
        RunUntilDown(g);
    }
    Check(g.Phase == GamePhase.Won, "enough gifts win");
    Check(g.Delivered == Level.All[0].Gifts, "delivered counts to the level's number of gifts");
    Check(g.Stars is >= 1 and <= 3, "a win has stars");
    Check(!g.CanDrop, "no drops after the win");
}
{
    var g = new JulegaveRegnGame(Level.All[4], 3);
    bool lostEvent = false;
    for (int i = 0; i < 60 * 400 && g.Phase == GamePhase.Playing; i++) { g.Tick(Dt); lostEvent |= g.Events.Any(e => e.Kind == EventKind.Lost); }
    Check(g.Phase == GamePhase.Lost && lostEvent, "dawn ends the game");
    Check(g.Stars == 0, "no stars for a loss");
}

// ---------- 3. drops: reload time, taps far from the sleigh, max in the air ----------
{
    var g = new JulegaveRegnGame(Level.All[2], 1);
    while (!g.CanDrop) g.Tick(Dt);
    Check(!g.TryDrop(g.SleighX + 600, g.SleighY), "a tap far from the sleigh does not drop");
    Check(g.TryDrop(g.SleighX, g.SleighY), "a tap on the sleigh drops");
    Check(!g.TryDrop(), "no second gift before the reload");
    for (int i = 0; i < 40; i++) g.Tick(Dt);
    Check(g.TryDrop() && g.Gifts.Count == 2, "a gift again after the reload");
}

// ---------- 4. custom settings: the slowest and fastest sleighs, many gifts, saved and loaded ----------
{
    var slow = Level.All[0].AsCustom() with { Speed = 1, Windows = WindowSize.Large, Gifts = 25, Seconds = 300, Lights = LightChange.Fast };
    var back = Level.Deserialize(slow.Serialize());
    Check(back is not null && back.Speed == 1 && back.Gifts == 25 && back.Seconds == 300 && back.Lights == LightChange.Fast && back.Windows == WindowSize.Large, "custom settings survive saving");
    Check(Level.Deserialize("99,1,99,9999,1,1,1") is { Speed: Level.MaxSpeed, Gifts: Level.MaxGifts, Seconds: Level.MaxSeconds }, "saved settings are clamped");
    Check(Level.Deserialize("rubbish") is null && Level.Deserialize(null) is null, "bad saved settings are ignored");
    foreach (var lv in new[] { slow, slow with { Speed = 10, Windows = WindowSize.Small } })
        for (int seed = 0; seed < 10; seed++)
        {
            var g = new JulegaveRegnGame(lv, seed);
            DropWhen(g, hit: true);
            Check(RunUntilDown(g) == GiftPhase.Delivered, $"speed {lv.Speed} seed {seed}: aimed gift delivered");
        }
    // A slow sleigh does not dawdle off screen: it is back over the town within a few seconds.
    var s1 = new JulegaveRegnGame(slow, 1);
    double seenAt = -1;
    for (int i = 0; i < 60 * 10 && seenAt < 0; i++) { s1.Tick(Dt); if (s1.SleighX > 0) seenAt = s1.Time; }
    Check(seenAt is > 0 and < 3, $"the slow sleigh comes on screen quickly ({seenAt:0.0} s)");
}

// ---------- 5. points: 20 for the outermost windows, 5 on the middle house, 10 elsewhere, -5 a miss ----------
for (int seed = 0; seed < 20; seed++)
{
    var g = new JulegaveRegnGame(Level.All[seed % 5], seed);
    var ordered = g.Windows.OrderBy(w => w.X0).ToList();
    Check(ordered[0].Points == 20 && ordered[^1].Points == 20, "outermost windows give 20");
    Check(g.Houses[2].Windows.All(w => w.Points == 5), "the middle house's windows give 5");
    Check(ordered.Skip(1).SkipLast(1).Where(w => !g.Houses[2].Windows.Contains(w)).All(w => w.Points == 10), "other windows give 10");
}
{
    var g = new JulegaveRegnGame(Level.All[1], 4);
    DropWhen(g, hit: false);
    RunUntilDown(g);
    Check(g.Score == 0, "a miss never takes the score below 0");
    DropWhen(g, hit: true);
    var gift = g.Gifts[^1];
    RunUntilDown(g);
    int got = g.Windows.First(w => w.Id == gift.WindowId).Points;
    Check(g.Score == got && got is 5 or 10 or 20, $"a hit adds the window's points ({got})");
    DropWhen(g, hit: false);
    RunUntilDown(g);
    for (int i = 0; i < 120; i++) g.Tick(Dt); // let a bounced gift land too: only one -5 per gift
    Check(g.Score == Math.Max(0, got - 5), $"a miss takes 5 off, once ({g.Score})");
}

// ---------- 6. the town: windows sit on the roofs, lights are kept ----------
foreach (var level in Level.All)
{
    for (int seed = 0; seed < 30; seed++)
    {
        var g = new JulegaveRegnGame(level, seed);
        Check(g.Houses.Count == 5, "five houses");
        foreach (var h in g.Houses)
            foreach (var w in h.Windows)
            {
                Check(w.X0 > h.X && w.X1 < h.X + h.Width, "window within the roof");
                Check(Math.Abs(w.X1 - w.X0 - level.WindowWidth) < 1e-6, "window as wide as the level says");
                Check(w.X1 < h.Mid || w.X0 > h.Mid, "window on one slope only");
                Check(h.ChimneyX is not { } c || Math.Abs(c - w.Center) > (w.X1 - w.X0) / 2 + House.ChimneyWidth / 2, "chimney clear of the window");
            }
        for (int i = 0; i < 60 * 30; i++) g.Tick(Dt);
        int lit = g.Windows.Count(w => w.Lit);
        Check(level.LightSwapSeconds is null ? lit == g.Windows.Count() : lit == g.LitTarget, $"{level.Name} keeps its lit windows ({lit})");
    }
}

Console.WriteLine(failures == 0 ? "All engine tests passed." : $"{failures} failure(s).");
return failures == 0 ? 0 : 1;
