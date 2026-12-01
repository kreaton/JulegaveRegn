// Little synthesized sounds (bells for gifts, a bonk for roofs) and the looping background music.
window.gameSounds = (() => {
    let ctx = null, master = null, muted = false;
    const MUSIC_URL = "audio/holiday-hearth.mp3", MUSIC_VOLUME = .35;
    let musicBuffer = null, musicLoading = null, musicSource = null, musicGain = null, musicWanted = false;

    function audio() {
        if (muted) return null;
        if (!ctx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return null;
            ctx = new Ctx();
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -14;
            comp.ratio.value = 6;
            master = ctx.createGain();
            master.gain.value = .8;
            master.connect(comp).connect(ctx.destination);
        }
        if (ctx.state === "suspended") ctx.resume();
        return ctx;
    }

    // iOS only lets audio start inside a user gesture, so this is called on every tap.
    function unlock() {
        const c = audio();
        if (!c) return;
        const s = c.createBufferSource();
        s.buffer = c.createBuffer(1, 1, 22050);
        s.connect(c.destination);
        s.start(0);
        loadMusic(); // fetch it early, so it is ready when a game starts
    }

    // ---------- background music
    // Decoded once and played from a looping buffer: unlike <audio loop>, that loops an mp3 without a gap.

    function loadMusic() {
        const c = audio();
        if (!c) return Promise.resolve(null);
        if (!musicLoading) {
            musicLoading = fetch(MUSIC_URL)
                .then(r => { if (!r.ok) throw new Error(`${MUSIC_URL}: ${r.status}`); return r.arrayBuffer(); })
                .then(bytes => new Promise((ok, fail) => c.decodeAudioData(bytes, ok, fail)))
                .then(buffer => (musicBuffer = buffer))
                .catch(err => { console.warn("Music could not load", err); musicLoading = null; return null; });
        }
        return musicLoading;
    }

    async function musicStart() {
        musicWanted = true;
        if (muted) return;
        const c = audio();
        if (!c) return;
        await loadMusic();
        if (!musicWanted || muted || !musicBuffer || musicSource) return;
        musicGain = c.createGain();
        musicGain.gain.setValueAtTime(0, c.currentTime);
        musicGain.gain.linearRampToValueAtTime(MUSIC_VOLUME, c.currentTime + 1.2);
        musicGain.connect(c.destination); // not through the effects' compressor, so effects don't make it pump
        musicSource = c.createBufferSource();
        musicSource.buffer = musicBuffer;
        musicSource.loop = true;
        musicSource.connect(musicGain);
        musicSource.start();
    }

    // Fades the music out. keepWanted: it comes back when the sound is switched on again (muting).
    function musicStop(fade = .8, keepWanted = false) {
        if (!keepWanted) musicWanted = false;
        if (!musicSource || !ctx) return;
        const t = ctx.currentTime, source = musicSource, gain = musicGain;
        musicSource = null;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(gain.gain.value, t);
        gain.gain.linearRampToValueAtTime(0, t + fade);
        source.stop(t + fade + .05);
    }

    // Quiet while the page is in the background (the game pauses then too).
    document.addEventListener("visibilitychange", () => {
        if (!ctx || muted) return;
        if (document.hidden) ctx.suspend(); else ctx.resume();
    });

    function tone(freq, start, dur, { type = "sine", gain = .3, slide = null, attack = .005 } = {}) {
        const c = audio();
        if (!c) return;
        const t = c.currentTime + start;
        const o = c.createOscillator(), g = c.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(gain, t + attack);
        g.gain.exponentialRampToValueAtTime(.0001, t + dur);
        o.connect(g).connect(master);
        o.start(t);
        o.stop(t + dur + .05);
    }

    // A bell: a pure tone plus a quieter, slightly sharp overtone.
    function bell(freq, start, gain = .22) {
        tone(freq, start, 1.1, { gain });
        tone(freq * 2.76, start, .5, { gain: gain * .35 });
    }

    function noise(start, dur, { gain = .2, from = 2000, to = 400, q = 1 } = {}) {
        const c = audio();
        if (!c) return;
        const t = c.currentTime + start;
        const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = buf;
        f.type = "bandpass"; f.Q.value = q;
        f.frequency.setValueAtTime(from, t);
        f.frequency.exponentialRampToValueAtTime(to, t + dur);
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(.0001, t + dur);
        s.connect(f).connect(g).connect(master);
        s.start(t);
    }

    const scale = [1047, 1175, 1319, 1397, 1568, 1760, 1976, 2093, 2349, 2637];

    return {
        unlock,
        musicStart,
        musicStop,
        setMuted(m) {
            muted = m;
            if (m) { musicStop(.15, true); if (ctx) setTimeout(() => muted && ctx.suspend(), 200); }
            else if (musicWanted) musicStart();
        },
        drop() { noise(0, .35, { gain: .25, from: 1800, to: 500, q: 2 }); },
        // Each gift rings one note higher, so the tenth sounds like the top of the scale.
        delivered(n) {
            const f = scale[Math.max(0, Math.min(scale.length - 1, n - 1))];
            bell(f, 0);
            bell(f * 1.5, .09, .14);
            for (let i = 0; i < 4; i++) tone(3000 + Math.random() * 2000, .05 + i * .05, .08, { gain: .05, type: "triangle" });
        },
        bonk() { tone(190, 0, .22, { type: "triangle", gain: .4, slide: 80 }); noise(0, .12, { gain: .15, from: 600, to: 200 }); },
        plop() { noise(0, .25, { gain: .2, from: 700, to: 150, q: .7 }); },
        hurry() { tone(1400, 0, .06, { type: "square", gain: .08 }); },
        pop() { noise(0, .3, { gain: .12, from: 3000, to: 600, q: .5 }); },
        won() {
            [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => bell(f, i * .13, .2));
        },
        lost() {
            [659, 587, 523, 392].forEach((f, i) => tone(f, i * .22, .4, { type: "triangle", gain: .2 }));
        },
        jingle() {
            for (let i = 0; i < 8; i++) { tone(2600 + (i % 2) * 400, i * .07, .15, { type: "triangle", gain: .07 }); }
        },
    };
})();
