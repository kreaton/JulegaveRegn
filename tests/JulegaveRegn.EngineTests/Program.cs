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
        var lit = g.Windows.Where(w => w.Lit).Select(w => w.Id).ToHashSet();
        var phase = RunUntilDown(g);
        // On the harder levels a light can go out while the gift falls; that is a fair miss.
        if (level.LitWindows is null) Check(phase == GiftPhase.Delivered, $"{level.Name} seed {seed}: aimed gift delivered");
        else Check(phase is GiftPhase.Delivered or GiftPhase.Bounced, $"{level.Name} seed {seed}: aimed gift lands on a roof");

        // (Only where lights stay put: elsewhere a light may come on just in time.)
        if (level.LitWindows is not null) continue;
        var g2 = new JulegaveRegnGame(level, seed + 100);
        DropWhen(g2, hit: false);
        Check(RunUntilDown(g2) != GiftPhase.Delivered, $"{level.Name} seed {seed}: unaimed gift not delivered");
    }
}

// ---------- 2. ten deliveries win; the clock running out loses ----------
{
    var g = new JulegaveRegnGame(Level.All[0], 7);
    for (int n = 0; n < JulegaveRegnGame.GiftsNeeded && g.Phase == GamePhase.Playing; n++)
    {
        DropWhen(g, hit: true);
        RunUntilDown(g);
    }
    Check(g.Phase == GamePhase.Won, "ten gifts win");
    Check(g.Delivered == 10, "delivered counts to ten");
    Check(g.Stars is >= 1 and <= 3, "a win has stars");
    Check(!g.CanDrop, "no drops after the win");
}
{
    var g = new JulegaveRegnGame(Level.All[2], 3);
    bool lostEvent = false;
    for (int i = 0; i < 60 * 120 && g.Phase == GamePhase.Playing; i++) { g.Tick(Dt); lostEvent |= g.Events.Any(e => e.Kind == EventKind.Lost); }
    Check(g.Phase == GamePhase.Lost && lostEvent, "dawn ends the game");
    Check(g.Stars == 0, "no stars for a loss");
}

// ---------- 3. drops: reload time, taps far from the sleigh, max in the air ----------
{
    var g = new JulegaveRegnGame(Level.All[1], 1);
    while (!g.CanDrop) g.Tick(Dt);
    Check(!g.TryDrop(g.SleighX + 600, g.SleighY), "a tap far from the sleigh does not drop");
    Check(g.TryDrop(g.SleighX, g.SleighY), "a tap on the sleigh drops");
    Check(!g.TryDrop(), "no second gift before the reload");
    for (int i = 0; i < 40; i++) g.Tick(Dt);
    Check(g.TryDrop() && g.Gifts.Count == 2, "a gift again after the reload");
}

// ---------- 4. the town: windows sit on the roofs, lights are kept ----------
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
                Check(w.X1 < h.Mid || w.X0 > h.Mid, "window on one slope only");
                Check(h.ChimneyX is not { } c || Math.Abs(c - w.Center) > (w.X1 - w.X0) / 2 + House.ChimneyWidth / 2, "chimney clear of the window");
            }
        for (int i = 0; i < 60 * 30; i++) g.Tick(Dt);
        int lit = g.Windows.Count(w => w.Lit);
        Check(level.LitWindows is not { } want || lit == Math.Min(want, g.Windows.Count() - 1), $"{level.Name} keeps its lit windows ({lit})");
    }
}

Console.WriteLine(failures == 0 ? "All engine tests passed." : $"{failures} failure(s).");
return failures == 0 ? 0 : 1;
