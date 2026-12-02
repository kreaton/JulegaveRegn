// Drawing for JulegaveRegn. The rules live in C# (Engine/JulegaveRegnGame.cs); every animation frame this
// file asks .NET to move the world on (Frame) and then paints the result on the canvas. Everything
// is drawn with canvas paths – no image files. The world is 1600 × 900, y grows downwards.
window.julegaveRegn = (() => {
    const W = 1600, H = 900, GROUND = 830, OVERHANG = 14;
    const WALLS = ["#c8473d", "#e9b949", "#f1ebdd", "#6d92b8", "#a8734f", "#7da86d"];
    const WALL_DARK = ["#9e342c", "#c39431", "#d3cab5", "#527596", "#85583a", "#5f8a51"];
    const GIFTS = [["#e63946", "#ffd166"], ["#2a9d8f", "#fefae0"], ["#4361ee", "#ffd166"],
                   ["#ffb703", "#d62828"], ["#9b5de5", "#f1fa8c"], ["#06a77d", "#e63946"]];
    const BULBS = ["#ff4d4d", "#ffd23f", "#3bceac", "#4d9de0", "#ee6ff8"];
    const FONT = '"Fredoka", "Nunito", "Trebuchet MS", system-ui, sans-serif';

    let canvas, ctx, dotnet, houses = [], frame = null, last = 0;
    let hover = false, tapRipples = [], particles = [], floaters = [], smoke = [];
    let shake = 0, hurryPulse = 0, celebrate = 0, smokeTimer = 0, scorePulse = 0, scoreDown = false;
    const stats = { invoke: 0, draw: 0 }; // average milliseconds per frame, for checking speed
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ------------------------------------------------------------ background, made once

    const rand = (a, b) => a + Math.random() * (b - a);
    const stars = Array.from({ length: 140 }, () => ({ x: rand(0, W), y: rand(0, 560), r: rand(.6, 2.2), t: rand(0, 6) }));
    const flakes = Array.from({ length: 160 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(1, 3.6), s: rand(.6, 1.4), t: rand(0, 6) }));
    const farTown = (() => {
        const list = [];
        for (let x = -20; x < W + 20;) {
            const w = rand(40, 90), h = rand(30, 80), church = Math.random() < .07;
            list.push({ x, w, h: church ? h + 70 : h, church, lit: Array.from({ length: 3 }, () => Math.random() < .5) });
            x += w + rand(4, 30);
        }
        return list;
    })();
    const trees = Array.from({ length: 22 }, (_, i) => ({ x: (i + rand(.1, .9)) * W / 22, s: rand(.6, 1.1) }));

    // ------------------------------------------------------------ set-up

    function init(el, ref) {
        canvas = el;
        ctx = canvas.getContext("2d");
        dotnet = ref;
        new ResizeObserver(resize).observe(canvas);
        resize();
        canvas.addEventListener("pointerdown", onPointerDown);
        canvas.addEventListener("pointermove", onPointerMove);
        window.addEventListener("keydown", onKey);
        requestAnimationFrame(loop);
    }

    function setTown(list) { houses = list; particles = []; floaters = []; smoke = []; celebrate = 0; }

    function resize() {
        const r = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.round(r.width * dpr));
        canvas.height = Math.max(1, Math.round(r.height * dpr));
    }

    function toWorld(e) {
        const r = canvas.getBoundingClientRect();
        return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
    }

    function onPointerDown(e) {
        const p = toWorld(e);
        window.gameSounds?.unlock();
        const dropped = dotnet.invokeMethod("Tap", p.x, p.y);
        if (!dropped && frame && !frame.demo && frame.phase === 0)
            tapRipples.push({ x: p.x, y: p.y, age: 0 });
    }

    function onPointerMove(e) {
        if (!frame) return;
        const p = toWorld(e);
        const dx = p.x - frame.sleighX, dy = p.y - (frame.sleighY - 10);
        hover = frame.ready && dx * dx + dy * dy < 150 * 150;
        canvas.style.cursor = hover ? "pointer" : "default";
    }

    function onKey(e) {
        if (e.code !== "Space" || e.repeat) return;
        if (document.activeElement && document.activeElement.closest("button, a, input, select")) return;
        e.preventDefault();
        dotnet.invokeMethod("TapKey");
    }

    // ------------------------------------------------------------ the loop

    function loop(t) {
        const dt = last ? Math.min((t - last) / 1000, 0.05) : 0;
        last = t;
        const t0 = performance.now();
        try {
            frame = dotnet.invokeMethod("Frame", dt);
        } catch (err) {
            console.error(err);
        }
        const t1 = performance.now();
        if (frame) {
            // The fixed gift button (when shown) wiggles while a gift is ready.
            const button = document.querySelector(".drop-btn");
            if (button) button.classList.toggle("ready", !!frame.ready);
            for (const ev of frame.events) onEvent(ev);
            update(dt);
            draw();
        }
        stats.invoke = stats.invoke * .9 + (t1 - t0) * .1;
        stats.draw = stats.draw * .9 + (performance.now() - t1) * .1;
        requestAnimationFrame(loop);
    }

    // Kind: 0 Drop, 1 Delivered, 2 Bonk, 3 Plop, 4 Hurry, 5 Won, 6 Lost
    function onEvent(ev) {
        // The demo behind the start screen sparkles, but quietly.
        const s = frame.demo ? null : window.gameSounds;
        if (frame.demo && (ev.kind === 4 || ev.kind === 5)) return;
        switch (ev.kind) {
            case 0: s?.drop(); break;
            case 1:
                s?.delivered(frame.delivered);
                for (let i = 0; i < 26; i++) {
                    const a = rand(0, Math.PI * 2), v = rand(80, 300);
                    particles.push({ kind: "star", x: ev.x, y: ev.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: rand(.7, 1.2), age: 0, r: rand(5, 11), c: Math.random() < .6 ? "#ffe066" : "#fff" });
                }
                floaters.push({ text: `+${ev.points}`, x: ev.x, y: ev.y - 30, age: 0, big: ev.points >= 20 });
                scorePulse = 1; scoreDown = false;
                break;
            case 2:
                s?.bonk();
                shake = .25;
                floaters.push({ text: ev.points ? `Bonk! ${ev.points}` : "Bonk!", x: ev.x, y: ev.y - 30, age: 0, small: true, minus: ev.points < 0 });
                if (ev.points < 0) { scorePulse = 1; scoreDown = true; }
                for (let i = 0; i < 10; i++)
                    particles.push({ kind: "snow", x: ev.x, y: ev.y, vx: rand(-120, 120), vy: rand(-200, -60), life: rand(.5, .9), age: 0, r: rand(3, 7) });
                break;
            case 3:
                s?.plop();
                if (ev.points < 0) {
                    floaters.push({ text: `${ev.points}`, x: ev.x, y: ev.y - 40, age: 0, small: true, minus: true });
                    scorePulse = 1; scoreDown = true;
                }
                for (let i = 0; i < 12; i++)
                    particles.push({ kind: "snow", x: ev.x + rand(-14, 14), y: ev.y - 4, vx: rand(-90, 90), vy: rand(-160, -40), life: rand(.5, .9), age: 0, r: rand(3, 7) });
                break;
            case 4: s?.hurry(); hurryPulse = 1; break;
            case 5: s?.musicStop(1.2); s?.won(); celebrate = 4.5; break;
            case 6: s?.musicStop(1.5); s?.lost(); break;
        }
    }

    function update(dt) {
        shake = Math.max(0, shake - dt);
        hurryPulse = Math.max(0, hurryPulse - dt * 1.6);
        scorePulse = Math.max(0, scorePulse - dt * 2.5);
        for (const f of flakes) {
            f.t += dt;
            f.y += f.s * 38 * dt;
            f.x += (Math.sin(f.t * .8) * 14 - 10) * f.s * dt;
            if (f.y > H + 5) { f.y = -5; f.x = rand(0, W); }
            if (f.x < -5) f.x = W + 5;
        }
        for (const p of particles) {
            p.age += dt;
            p.vy += (p.kind === "confetti" ? 160 : 520) * dt;
            if (p.kind === "confetti") { p.vx *= Math.exp(-1.2 * dt); p.vy = Math.min(p.vy, 140); p.spin += dt * p.spinV; }
            p.x += p.vx * dt; p.y += p.vy * dt;
        }
        particles = particles.filter(p => p.age < p.life);
        for (const f of floaters) f.age += dt;
        floaters = floaters.filter(f => f.age < 1.1);
        for (const r of tapRipples) r.age += dt;
        tapRipples = tapRipples.filter(r => r.age < .45);

        // Chimney smoke
        smokeTimer -= dt;
        if (smokeTimer <= 0) {
            smokeTimer = .22;
            for (const h of houses)
                if (h.chimneyX != null)
                    smoke.push({ x: h.chimneyX + rand(-4, 4), y: roofY(h, h.chimneyX) - 50, age: 0, life: rand(2.4, 3.4), r: rand(6, 10) });
        }
        for (const s of smoke) { s.age += dt; s.y -= 28 * dt; s.x += (14 + Math.sin(s.age * 2) * 10) * dt; s.r += 7 * dt; }
        smoke = smoke.filter(s => s.age < s.life);

        // Celebration: confetti and bursts for a few seconds after the tenth gift.
        if (celebrate > 0) {
            celebrate -= dt;
            if (Math.random() < dt * 3.2) burst(rand(200, W - 200), rand(120, 420));
            if (Math.random() < dt * 30)
                particles.push({ kind: "confetti", x: rand(0, W), y: -10, vx: rand(-40, 40), vy: rand(40, 120), life: 6, age: 0, r: rand(6, 11), c: BULBS[(Math.random() * BULBS.length) | 0], spin: rand(0, 6), spinV: rand(-8, 8) });
        }
    }

    function burst(x, y) {
        const c = BULBS[(Math.random() * BULBS.length) | 0];
        for (let i = 0; i < 40; i++) {
            const a = i / 40 * Math.PI * 2, v = rand(180, 260);
            particles.push({ kind: "spark", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(1, 1.4), age: 0, r: 3.2, c });
        }
        window.gameSounds?.pop();
    }

    // ------------------------------------------------------------ drawing

    function draw() {
        const s = canvas.width / W;
        ctx.setTransform(s, 0, 0, s, 0, 0);
        if (shake > 0 && !reduced) ctx.translate(Math.sin(frame.time * 90) * shake * 10, 0);
        const p = frame.progress;

        drawSky(p);
        drawFarTown(p);
        drawSleigh();
        for (const h of houses) drawHouse(h, p);
        drawGround(p);
        drawSmoke();
        if (frame.guide) drawGuide(frame.guide);
        for (const g of frame.gifts) drawFallingGift(g);
        drawParticles();
        drawFloaters();
        drawRipples();
        drawSnowfall();
        if (!frame.demo) drawHud();
        if (frame.phase === 2) drawSunrise();
    }

    const mix = (a, b, t) => {
        const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
        const ch = sh => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
        return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
    };

    function drawSky(p) {
        const d = Math.pow(p, 1.7); // dawn comes late in the night
        const g = ctx.createLinearGradient(0, 0, 0, GROUND);
        g.addColorStop(0, mix("#070b26", "#3d5a9e", d));
        g.addColorStop(.55, mix("#16205a", "#8a7fb8", d));
        g.addColorStop(1, mix("#2d3c80", "#ffb37a", d));
        ctx.fillStyle = g;
        ctx.fillRect(-20, 0, W + 40, H);

        // Stars fade as the sky grows light.
        const sa = Math.max(0, 1 - d * 1.4);
        if (sa > 0) {
            ctx.fillStyle = "#fff";
            for (const st of stars) {
                ctx.globalAlpha = sa * (.55 + .45 * Math.sin(frame.time * 2 + st.t));
                ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
            }
            ctx.globalAlpha = 1;
        }

        // The moon goes down as the night goes on.
        const mx = 1300 - p * 260, my = 120 + p * 330;
        const mg = ctx.createRadialGradient(mx, my, 20, mx, my, 140);
        mg.addColorStop(0, `rgba(255,250,220,${.35 * (1 - d)})`);
        mg.addColorStop(1, "rgba(255,250,220,0)");
        ctx.fillStyle = mg;
        ctx.fillRect(mx - 140, my - 140, 280, 280);
        ctx.fillStyle = mix("#fff6d5", "#f4efe4", d);
        ctx.beginPath(); ctx.arc(mx, my, 42, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(200,190,160,.35)";
        for (const [cx, cy, r] of [[-12, -8, 9], [10, 12, 7], [14, -14, 5]]) { ctx.beginPath(); ctx.arc(mx + cx, my + cy, r, 0, Math.PI * 2); ctx.fill(); }

        // Towards the end the sun starts to peep over the hills.
        if (p > .78) {
            const t = (p - .78) / .22;
            const sx = 260, sy = 720 - t * 90;
            const sg = ctx.createRadialGradient(sx, sy, 10, sx, sy, 260);
            sg.addColorStop(0, `rgba(255,214,120,${.7 * t})`);
            sg.addColorStop(1, "rgba(255,180,100,0)");
            ctx.fillStyle = sg;
            ctx.fillRect(sx - 260, sy - 260, 520, 520);
            ctx.fillStyle = "#ffd56b";
            ctx.beginPath(); ctx.arc(sx, sy, 48, 0, Math.PI * 2); ctx.fill();
        }
    }

    function drawFarTown(p) {
        const d = Math.pow(p, 1.7);
        // Two layers of snowy hills
        ctx.fillStyle = mix("#3a4a8c", "#b7b2d6", d);
        ctx.beginPath(); ctx.moveTo(0, 720);
        for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 640 - 40 * Math.sin(x / 260) - 20 * Math.sin(x / 90 + 1));
        ctx.lineTo(W, 720); ctx.fill();

        ctx.fillStyle = mix("#24306a", "#8f86b3", d);
        for (const b of farTown) {
            const base = 712;
            ctx.beginPath();
            ctx.moveTo(b.x, base); ctx.lineTo(b.x, base - b.h);
            if (b.church) { ctx.lineTo(b.x + b.w / 2, base - b.h - 50); }
            else ctx.lineTo(b.x + b.w / 2, base - b.h - 22);
            ctx.lineTo(b.x + b.w, base - b.h); ctx.lineTo(b.x + b.w, base); ctx.fill();
        }
        ctx.fillStyle = `rgba(255,214,120,${.85 * (1 - d)})`;
        for (const b of farTown)
            b.lit.forEach((on, i) => { if (on) ctx.fillRect(b.x + 8 + i * (b.w - 20) / 3, 712 - b.h + 14, 6, 8); });

        ctx.fillStyle = mix("#dfe7ff", "#fff2ea", d);
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 712 + 8 * Math.sin(x / 130));
        ctx.lineTo(W, H); ctx.fill();
    }

    // ---------- the sleigh, Santa, the helper and the reindeer

    function drawSleigh() {
        const { sleighX: x, sleighY: y, dir, time } = frame;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(dir, 1);
        ctx.rotate(Math.cos(time * 1.4) * .04);

        // Reins
        ctx.strokeStyle = "#e9c46a"; ctx.lineWidth = 2;
        const deer = [[150, 6], [235, -4], [320, 6], [405, -4]];
        for (const [dx, dy] of deer) {
            ctx.beginPath(); ctx.moveTo(62, -24);
            ctx.quadraticCurveTo((62 + dx) / 2, dy + 18 + Math.sin(time * 9) * 3, dx + 18, dy - 4 + gallopY(time, dx));
            ctx.stroke();
        }
        deer.slice().reverse().forEach(([dx, dy], i) => drawReindeer(dx, dy + gallopY(time, dx), time * 11 + dx / 40, i === 0));

        // Sack and the waiting gift behind the helper
        ctx.fillStyle = "#8d6a43";
        ctx.beginPath(); ctx.ellipse(-62, -34, 30, 30, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#6f5232";
        ctx.beginPath(); ctx.ellipse(-62, -60, 16, 6, 0, 0, Math.PI * 2); ctx.fill();

        // Helper (the player): a nisse with a pointy red hat
        drawNisse(-28, -30, time);

        // Santa at the front, holding the reins
        drawSanta(32, -32, time);

        // Sleigh body
        const body = ctx.createLinearGradient(0, -40, 0, 26);
        body.addColorStop(0, "#e63946"); body.addColorStop(1, "#9d0208");
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.moveTo(-92, -40);
        ctx.quadraticCurveTo(-100, 14, -60, 22);
        ctx.lineTo(48, 22);
        ctx.quadraticCurveTo(92, 18, 86, -26);
        ctx.quadraticCurveTo(70, -10, 52, -12);
        ctx.lineTo(-62, -12);
        ctx.quadraticCurveTo(-78, -20, -92, -40);
        ctx.fill();
        ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(-84, -2); ctx.quadraticCurveTo(-10, 10, 70, -2); ctx.stroke();
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(-20, 6, 7, 0, Math.PI * 2); ctx.stroke();

        // Runners
        ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 5; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(-86, 38); ctx.lineTo(70, 38); ctx.quadraticCurveTo(104, 38, 100, 14); ctx.quadraticCurveTo(98, 4, 90, 8); ctx.stroke();
        ctx.lineWidth = 4;
        for (const sx of [-50, 30]) { ctx.beginPath(); ctx.moveTo(sx, 22); ctx.lineTo(sx, 38); ctx.stroke(); }
        ctx.lineCap = "butt";

        // The gift ready to drop – it bounces gently and glows so it is easy to spot.
        if (!frame.demo) {
            const grow = frame.ready ? 1 : Math.max(0, 1 - frame.cooldown / .6);
            if (frame.ready) {
                const pulse = .5 + .5 * Math.sin(time * 6);
                ctx.fillStyle = `rgba(255,236,150,${.25 + .25 * pulse})`;
                ctx.beginPath(); ctx.arc(-34, -34, 34 + 6 * pulse + (hover ? 6 : 0), 0, Math.PI * 2); ctx.fill();
            }
            if (grow > 0) {
                ctx.save();
                ctx.translate(-34, -34 - (frame.ready ? Math.abs(Math.sin(time * 5)) * 5 : 0));
                ctx.scale(grow * dir, grow); // keep the bow the right way round
                drawGiftBox(0, 0, 1, 7);
                ctx.restore();
            }
        }
        ctx.restore();
    }

    const gallopY = (time, dx) => Math.sin(time * 11 + dx / 40) * 4;

    function drawReindeer(x, y, phase, lead) {
        ctx.save();
        ctx.translate(x, y);
        // Legs: front and back pairs swing in opposite directions.
        ctx.strokeStyle = "#5c3a1e"; ctx.lineWidth = 5; ctx.lineCap = "round";
        const legs = [[-20, 0], [-12, Math.PI], [16, Math.PI * .5], [24, Math.PI * 1.5]];
        for (const [lx, off] of legs) {
            const a = Math.sin(phase + off) * .7;
            ctx.beginPath(); ctx.moveTo(lx, 6); ctx.lineTo(lx + Math.sin(a) * 24, 6 + Math.cos(a) * 24); ctx.stroke();
        }
        ctx.lineCap = "butt";
        // Tail, body, neck, head
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-34, -6, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#9a6232";
        ctx.beginPath(); ctx.ellipse(0, 0, 36, 15, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#c79a6b";
        ctx.beginPath(); ctx.ellipse(2, 7, 26, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#9a6232";
        ctx.beginPath(); ctx.moveTo(22, -8); ctx.lineTo(36, -30); ctx.lineTo(46, -24); ctx.lineTo(34, 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(46, -32, 13, 9, .3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(57, -27, 8, 6, .3, 0, Math.PI * 2); ctx.fill();
        // Harness with a bell
        ctx.fillStyle = "#c1121f"; ctx.fillRect(28, -16, 12, 5);
        ctx.fillStyle = "#ffd166"; ctx.beginPath(); ctx.arc(34, -8, 3.5, 0, Math.PI * 2); ctx.fill();
        // Ear, eye, antlers
        ctx.fillStyle = "#7a4a22"; ctx.beginPath(); ctx.ellipse(38, -40, 7, 3, -.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#1d1d2b"; ctx.beginPath(); ctx.arc(49, -35, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#d9b98c"; ctx.lineWidth = 3; ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(42, -40); ctx.lineTo(36, -62); ctx.moveTo(38, -54); ctx.lineTo(28, -60); ctx.moveTo(37, -60); ctx.lineTo(44, -70);
        ctx.moveTo(47, -40); ctx.lineTo(50, -60); ctx.moveTo(49, -54); ctx.lineTo(58, -60);
        ctx.stroke(); ctx.lineCap = "butt";
        // Nose – the leader's glows red.
        if (lead) {
            const g = ctx.createRadialGradient(64, -26, 1, 64, -26, 22);
            g.addColorStop(0, `rgba(255,60,60,${.55 + .25 * Math.sin(frame.time * 5)})`); g.addColorStop(1, "rgba(255,60,60,0)");
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(64, -26, 22, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = lead ? "#ff2e2e" : "#3a2414";
        ctx.beginPath(); ctx.arc(64, -26, lead ? 5.5 : 4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    function drawSanta(x, y, time) {
        ctx.save(); ctx.translate(x, y);
        ctx.fillStyle = "#d62828"; ctx.beginPath(); ctx.ellipse(0, 2, 26, 24, 0, 0, Math.PI * 2); ctx.fill();
        // Arm forward with the reins
        ctx.strokeStyle = "#d62828"; ctx.lineWidth = 10; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(10, -4); ctx.lineTo(30, 8 + Math.sin(time * 9) * 2); ctx.stroke(); ctx.lineCap = "butt";
        ctx.fillStyle = "#2b2b2b"; ctx.beginPath(); ctx.arc(32, 9, 5.5, 0, Math.PI * 2); ctx.fill();
        // Face and beard
        ctx.fillStyle = "#f6c9a8"; ctx.beginPath(); ctx.arc(4, -30, 15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.moveTo(-12, -30); ctx.quadraticCurveTo(-10, 0, 6, 4); ctx.quadraticCurveTo(22, 0, 20, -28); ctx.quadraticCurveTo(6, -18, -12, -30); ctx.fill();
        ctx.fillStyle = "#1d1d2b"; ctx.beginPath(); ctx.arc(11, -34, 2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f4978e"; ctx.beginPath(); ctx.arc(15, -28, 3.5, 0, Math.PI * 2); ctx.fill();
        // Hat flopping backwards
        ctx.fillStyle = "#d62828";
        ctx.beginPath(); ctx.moveTo(-14, -40); ctx.quadraticCurveTo(0, -66, 18, -42); ctx.quadraticCurveTo(-10, -56, -26, -36 + Math.sin(time * 4) * 2); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-26, -36 + Math.sin(time * 4) * 2, 5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(3, -42, 17, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    function drawNisse(x, y, time) {
        ctx.save(); ctx.translate(x, y);
        ctx.fillStyle = "#3a7d44"; ctx.beginPath(); ctx.ellipse(0, 4, 16, 17, 0, 0, Math.PI * 2); ctx.fill();
        // Waving arm
        const wave = Math.sin(time * 7) * .5;
        ctx.strokeStyle = "#3a7d44"; ctx.lineWidth = 7; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(-8 - Math.cos(1.9 + wave) * 18, -2 - Math.sin(1.9 + wave) * 18); ctx.stroke(); ctx.lineCap = "butt";
        ctx.fillStyle = "#f6c9a8"; ctx.beginPath(); ctx.arc(-8 - Math.cos(1.9 + wave) * 20, -2 - Math.sin(1.9 + wave) * 20, 4, 0, Math.PI * 2); ctx.fill();
        // Head
        ctx.beginPath(); ctx.arc(2, -20, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f4978e"; ctx.beginPath(); ctx.arc(9, -16, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#1d1d2b"; ctx.beginPath(); ctx.arc(7, -22, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#1d1d2b"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(5, -16, 4, .2, Math.PI - .4); ctx.stroke();
        // Pointy hat that swings
        ctx.fillStyle = "#e63946";
        const tip = Math.sin(time * 3) * 4;
        ctx.beginPath(); ctx.moveTo(-11, -24); ctx.quadraticCurveTo(-6, -48, -20 + tip, -52); ctx.quadraticCurveTo(4, -44, 14, -26); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-20 + tip, -52, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(-12, -28, 27, 5);
        ctx.restore();
    }

    // ---------- gifts

    function drawGiftBox(x, y, scale, color) {
        const [box, ribbon] = GIFTS[color % GIFTS.length];
        const s = 18 * scale;
        ctx.save(); ctx.translate(x, y);
        ctx.fillStyle = box;
        roundRect(-s, -s, 2 * s, 2 * s, 4 * scale); ctx.fill();
        ctx.fillStyle = "rgba(0,0,0,.15)"; ctx.fillRect(-s, s * .45, 2 * s, s * .55);
        ctx.fillStyle = ribbon;
        ctx.fillRect(-s * .18, -s, s * .36, 2 * s);
        ctx.fillRect(-s, -s * .18, 2 * s, s * .36);
        // Bow
        ctx.beginPath(); ctx.ellipse(-s * .38, -s - 3 * scale, s * .4, s * .26, -.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(s * .38, -s - 3 * scale, s * .4, s * .26, .5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(0, -s - 2 * scale, s * .16, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    function drawFallingGift(g) {
        let alpha = 1, scale = 1;
        if (g.phase === 1) { scale = Math.max(0, 1 - g.phaseAge / .8); }               // delivered: shrinks into the window
        if (g.phase === 3) { alpha = Math.max(0, 1 - Math.max(0, g.phaseAge - .9) / .7); } // landed: fades in the snow
        if (scale <= 0 || alpha <= 0) return;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(g.x, g.y);
        ctx.rotate(g.spin * Math.PI / 180);

        if (g.chute) {
            const open = Math.min(1, (g.age - .32) / .25);
            const cw = 48 * open + 10, ch = 30 * open + 8, top = -18 - 62;
            ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(-14, -16); ctx.lineTo(-cw, top);
            ctx.moveTo(14, -16); ctx.lineTo(cw, top);
            ctx.moveTo(0, -18); ctx.lineTo(0, top - 4);
            ctx.stroke();
            // Striped canopy
            const stripes = 6;
            for (let i = 0; i < stripes; i++) {
                const a0 = Math.PI + i / stripes * Math.PI, a1 = Math.PI + (i + 1) / stripes * Math.PI;
                ctx.fillStyle = i % 2 ? "#fff" : "#e63946";
                ctx.beginPath(); ctx.moveTo(0, top);
                ctx.ellipse(0, top, cw, ch, 0, a0, a1);
                ctx.closePath(); ctx.fill();
            }
            ctx.fillStyle = "rgba(0,0,0,.12)";
            ctx.beginPath(); ctx.ellipse(0, top, cw, 6, 0, 0, Math.PI); ctx.fill();
        }
        drawGiftBox(0, 0, scale, g.color);
        ctx.restore();
    }

    function drawGuide(gd) {
        const gx = frame.sleighX - frame.dir * 34, gy = frame.sleighY - 20;
        ctx.save();
        ctx.setLineDash([6, 12]);
        ctx.lineDashOffset = -frame.time * 30;
        ctx.strokeStyle = gd.hit ? "rgba(140,255,160,.75)" : "rgba(255,255,255,.4)";
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gd.x, gd.y - 6); ctx.stroke();
        ctx.setLineDash([]);
        const pulse = 1 + .15 * Math.sin(frame.time * 8);
        ctx.fillStyle = gd.hit ? "rgba(100,255,130,.9)" : "rgba(255,255,255,.6)";
        ctx.beginPath(); ctx.ellipse(gd.x, gd.y - 4, 14 * pulse, 6 * pulse, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    // ---------- houses

    const roofY = (h, x) => {
        const eave = h.wallTop + 8;
        const t = Math.max(0, Math.min(1, 1 - Math.abs(x - (h.x + h.width / 2)) / (h.width / 2 + OVERHANG)));
        return eave - (eave - h.peak) * t;
    };

    function drawHouse(h, p) {
        const mid = h.x + h.width / 2, left = h.x - OVERHANG, right = h.x + h.width + OVERHANG, eave = h.wallTop + 8;
        const night = 1 - Math.pow(p, 2) * .6;

        // Chimney (behind the roof)
        if (h.chimneyX != null) {
            const cy = roofY(h, h.chimneyX);
            ctx.fillStyle = "#8e3b2e";
            ctx.fillRect(h.chimneyX - 15, cy - 46, 30, 60);
            ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = 1;
            for (let r = 0; r < 4; r++) { ctx.beginPath(); ctx.moveTo(h.chimneyX - 15, cy - 36 + r * 12); ctx.lineTo(h.chimneyX + 15, cy - 36 + r * 12); ctx.stroke(); }
            ctx.fillStyle = "#6b2a20"; ctx.fillRect(h.chimneyX - 19, cy - 50, 38, 8);
            ctx.fillStyle = "#fff"; roundRect(h.chimneyX - 20, cy - 56, 40, 8, 4); ctx.fill();
        }

        // Walls
        const wall = ctx.createLinearGradient(h.x, 0, h.x + h.width, 0);
        wall.addColorStop(0, WALLS[h.color]); wall.addColorStop(1, WALL_DARK[h.color]);
        ctx.fillStyle = wall;
        ctx.fillRect(h.x, h.wallTop, h.width, GROUND - h.wallTop);
        // Gable triangle (same colour as the walls)
        ctx.beginPath(); ctx.moveTo(h.x, eave); ctx.lineTo(mid, h.peak + 6); ctx.lineTo(h.x + h.width, eave); ctx.fill();

        // Door with a wreath
        const dw = 40, dx = mid - dw / 2 + (h.color % 2 ? -h.width * .18 : h.width * .18);
        ctx.fillStyle = "#5a3825"; roundRect(dx, GROUND - 74, dw, 74, 6); ctx.fill();
        ctx.strokeStyle = "#2d6a4f"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(dx + dw / 2, GROUND - 50, 9, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "#e63946"; ctx.beginPath(); ctx.arc(dx + dw / 2, GROUND - 41, 3, 0, Math.PI * 2); ctx.fill();

        // Wall windows with warm light
        const wallWins = [mid - h.width * .3, mid + h.width * .3].filter(c => Math.abs(c - (dx + dw / 2)) > 50);
        wallWins.push(dx + dw / 2 + (dx + dw / 2 < mid ? h.width * .36 : -h.width * .36));
        for (const c of wallWins.slice(0, 2)) {
            const wy = h.wallTop + 22;
            ctx.fillStyle = `rgba(255,${200 + 20 * Math.sin(frame.time + c)},110,${.9 * night + .1})`;
            ctx.fillRect(c - 20, wy, 40, 44);
            ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.strokeRect(c - 20, wy, 40, 44);
            ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(c, wy); ctx.lineTo(c, wy + 44); ctx.moveTo(c - 20, wy + 22); ctx.lineTo(c + 20, wy + 22); ctx.stroke();
        }

        // Roof
        ctx.fillStyle = "#4a2f2a";
        ctx.beginPath(); ctx.moveTo(left, eave); ctx.lineTo(mid, h.peak); ctx.lineTo(right, eave); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,.22)"; ctx.lineWidth = 2;
        for (let k = 1; k < 5; k++) {
            const yy = h.peak + (eave - h.peak) * k / 5, half = (right - left) / 2 * k / 5;
            ctx.beginPath(); ctx.moveTo(mid - half, yy); ctx.lineTo(mid + half, yy); ctx.stroke();
        }
        ctx.fillStyle = "#3a231f"; ctx.fillRect(left, eave, right - left, 6);

        // Roof windows – the targets
        for (const w of h.windows) {
            const live = frame.windows.find(v => v.id === w.id) || w;
            drawRoofWindow(h, live);
        }

        // Snow along the roof top, with a few drips
        ctx.fillStyle = "#fbfdff";
        ctx.beginPath();
        ctx.moveTo(left - 2, eave - 2); ctx.lineTo(mid, h.peak - 9); ctx.lineTo(right + 2, eave - 2);
        ctx.lineTo(right - 6, eave + 1);
        const steps = 10;
        for (let i = steps; i >= 0; i--) {
            const xx = left + (right - left) * i / steps;
            const drip = i % 3 === 1 ? 7 : 2;
            ctx.lineTo(xx, roofY(h, xx) - 3 + drip);
        }
        ctx.closePath(); ctx.fill();

        // Christmas lights under the eaves
        for (let i = 0; i <= 12; i++) {
            const lx = left + 6 + (right - left - 12) * i / 12;
            const on = (Math.floor(frame.time * 2.5) + i) % 3 !== 0;
            ctx.fillStyle = BULBS[(i + h.color) % BULBS.length];
            ctx.globalAlpha = on ? 1 : .35;
            ctx.beginPath(); ctx.arc(lx, eave + 11 + (i % 2) * 2, 3.6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    // A window set into the roof: the top follows the roof line, the bottom is level.
    function drawRoofWindow(h, w) {
        const y0 = roofY(h, w.x0) + 8, y1 = roofY(h, w.x1) + 8;
        const bottom = Math.max(y0, y1) + 22;
        const cx = (w.x0 + w.x1) / 2, cy = (Math.min(y0, y1) + bottom) / 2;
        const lowX = y0 > y1 ? w.x0 : w.x1, inward = y0 > y1 ? 1 : -1;

        if (w.lit) {
            const r = 80 + w.glow * 120;
            const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, r);
            g.addColorStop(0, `rgba(255,220,120,${.45 + w.glow * .55})`);
            g.addColorStop(1, "rgba(255,220,120,0)");
            ctx.fillStyle = g;
            ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
        }
        ctx.beginPath();
        ctx.moveTo(w.x0, y0); ctx.lineTo(w.x1, y1); ctx.lineTo(w.x1, bottom); ctx.lineTo(w.x0, bottom); ctx.closePath();
        if (w.lit) {
            const glass = ctx.createLinearGradient(0, Math.min(y0, y1), 0, bottom);
            glass.addColorStop(0, w.glow > 0 ? "#fffbe6" : "#ffe08a");
            glass.addColorStop(1, w.glow > 0 ? "#ffe9a8" : "#ffb347");
            ctx.fillStyle = glass;
        } else {
            ctx.fillStyle = "#1c2447";
        }
        ctx.fill();
        ctx.strokeStyle = "#f3efe6"; ctx.lineWidth = 5; ctx.lineJoin = "round"; ctx.stroke();
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (const f of [1 / 3, 2 / 3]) {
            const bx = w.x0 + (w.x1 - w.x0) * f;
            ctx.moveTo(bx, y0 + (y1 - y0) * f); ctx.lineTo(bx, bottom);
        }
        ctx.stroke();
        // The window's points, on a round badge in the middle: gold 20, white 10, pale blue 5.
        if (w.points) {
            const by = (Math.min(y0, y1) + bottom) / 2 + 1;
            ctx.globalAlpha = w.lit ? 1 : .5;
            ctx.fillStyle = w.points >= 20 ? "#ffd166" : w.points >= 10 ? "#ffffff" : "#cfe3ff";
            ctx.strokeStyle = w.points >= 20 ? "#c77d00" : "#5a4a3a"; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.arc(cx, by, 14.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = "#3a2410";
            ctx.font = `700 ${w.points >= 10 ? 15 : 17}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(String(w.points), cx, by + 1);
            ctx.globalAlpha = 1;
        }
        if (w.lit) {
            // A little Christmas tree inside
            const tx = lowX + inward * 11;
            ctx.fillStyle = "#2d6a4f";
            ctx.beginPath(); ctx.moveTo(tx - 7, bottom - 3); ctx.lineTo(tx, bottom - 18); ctx.lineTo(tx + 7, bottom - 3); ctx.fill();
            ctx.fillStyle = "#ffd166"; ctx.beginPath(); ctx.arc(tx, bottom - 19, 2, 0, Math.PI * 2); ctx.fill();
        } else {
            ctx.fillStyle = "rgba(255,255,255,.55)";
            ctx.font = `700 15px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText("z", lowX + inward * 9, bottom - 9 + Math.sin(frame.time * 2) * 2);
        }
    }

    function drawGround(p) {
        const g = ctx.createLinearGradient(0, GROUND - 10, 0, H);
        g.addColorStop(0, "#f7faff"); g.addColorStop(1, mix("#c3cdf0", "#f3d9cf", Math.pow(p, 1.7)));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, GROUND);
        for (let x = 0; x <= W; x += 50) ctx.lineTo(x, GROUND - 6 + 5 * Math.sin(x / 70));
        ctx.lineTo(W, H); ctx.fill();
        // Little fir trees between the houses (only where there is no house)
        for (const t of trees) {
            if (houses.some(h => t.x > h.x - 30 && t.x < h.x + h.width + 30)) continue;
            const s = t.s, base = GROUND + 6;
            ctx.fillStyle = "#24543c";
            for (let k = 0; k < 3; k++) {
                const w = (34 - k * 8) * s, y = base - k * 22 * s;
                ctx.beginPath(); ctx.moveTo(t.x - w, y); ctx.lineTo(t.x, y - 40 * s); ctx.lineTo(t.x + w, y); ctx.fill();
            }
            ctx.fillStyle = "#fff";
            ctx.beginPath(); ctx.arc(t.x, base - 70 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
        }
    }

    function drawSmoke() {
        for (const s of smoke) {
            ctx.fillStyle = `rgba(220,225,240,${.35 * (1 - s.age / s.life)})`;
            ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        }
    }

    function drawParticles() {
        for (const pa of particles) {
            const a = Math.max(0, 1 - pa.age / pa.life);
            ctx.globalAlpha = a;
            if (pa.kind === "star") { ctx.fillStyle = pa.c; star(pa.x, pa.y, pa.r * (.6 + .4 * a)); }
            else if (pa.kind === "snow") { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(pa.x, pa.y, pa.r, 0, Math.PI * 2); ctx.fill(); }
            else if (pa.kind === "spark") { ctx.fillStyle = pa.c; ctx.beginPath(); ctx.arc(pa.x, pa.y, pa.r, 0, Math.PI * 2); ctx.fill(); }
            else if (pa.kind === "confetti") {
                ctx.save(); ctx.translate(pa.x, pa.y); ctx.rotate(pa.spin);
                ctx.fillStyle = pa.c; ctx.fillRect(-pa.r / 2, -pa.r / 4, pa.r, pa.r / 2); ctx.restore();
            }
        }
        ctx.globalAlpha = 1;
    }

    function star(x, y, r) {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r;
            ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        ctx.closePath(); ctx.fill();
    }

    function drawFloaters() {
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        for (const f of floaters) {
            const t = f.age / 1.1;
            ctx.globalAlpha = 1 - t * t;
            ctx.font = `700 ${f.small ? 30 : f.big ? 58 : 46}px ${FONT}`;
            ctx.lineWidth = 6; ctx.strokeStyle = "rgba(20,20,50,.6)";
            const y = f.y - t * 60;
            ctx.strokeText(f.text, f.x, y);
            ctx.fillStyle = f.minus ? "#ff8a8a" : f.small ? "#fff" : "#ffe066";
            ctx.fillText(f.text, f.x, y);
        }
        ctx.globalAlpha = 1;
    }

    function drawRipples() {
        for (const r of tapRipples) {
            const t = r.age / .45;
            ctx.strokeStyle = `rgba(255,255,255,${.6 * (1 - t)})`; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(r.x, r.y, 10 + 30 * t, 0, Math.PI * 2); ctx.stroke();
        }
    }

    function drawSnowfall() {
        ctx.fillStyle = "rgba(255,255,255,.85)";
        for (const f of flakes) { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill(); }
    }

    // ---------- HUD: gifts delivered (left) and the night clock (right)

    function drawHud() {
        // Gift counter: one box per gift, smaller when there are many (up to 25)
        const step = Math.min(44, 840 / frame.needed), size = Math.min(1, step / 44);
        ctx.fillStyle = "rgba(10,14,40,.55)";
        roundRect(20, 18, frame.needed * step + 26 + (44 - step) / 2, 66, 33); ctx.fill();
        for (let i = 0; i < frame.needed; i++) {
            const x = 50 + i * step - (44 - step) / 4, y = 54;
            if (i < frame.delivered) drawGiftBox(x, y, .72 * size, i);
            else { const h = 13 * size; ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 2.5; roundRect(x - h, y - h, 2 * h, 2 * h, 4 * size); ctx.stroke(); }
        }

        // Score: a star and the points, which jump when they change (red when a miss took some off)
        const sx = W - 610, sw = 172;
        ctx.fillStyle = "rgba(10,14,40,.55)";
        roundRect(sx, 18, sw, 66, 33); ctx.fill();
        ctx.fillStyle = "#ffd166"; star(sx + 36, 51, 17);
        ctx.save();
        ctx.translate(sx + 62, 52);
        ctx.scale(1 + scorePulse * .35, 1 + scorePulse * .35);
        ctx.font = `700 32px ${FONT}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillStyle = scorePulse > 0 && scoreDown ? "#ff8a8a" : "#fff";
        ctx.fillText(String(frame.score), 0, 0);
        ctx.restore();

        // Night clock: from 1 o'clock to dawn at 7
        const minutes = 60 + frame.progress * 360;
        const hh = Math.floor(minutes / 60), mm = Math.floor(minutes % 60);
        const bx = W - 420, by = 18, bw = 400;
        ctx.fillStyle = hurryPulse > 0 ? `rgba(${120 + 100 * hurryPulse},20,40,.7)` : "rgba(10,14,40,.55)";
        roundRect(bx, by, bw, 66, 33); ctx.fill();
        ctx.font = `700 30px ${FONT}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillStyle = "#fff";
        ctx.fillText(`kl. ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`, bx + 22, by + 34);
        const tx = bx + 192, tw = bw - 232, ty = by + 34;
        ctx.fillStyle = "rgba(255,255,255,.18)"; roundRect(tx, ty - 8, tw, 16, 8); ctx.fill();
        const bar = ctx.createLinearGradient(tx, 0, tx + tw, 0);
        bar.addColorStop(0, "#4d6bd8"); bar.addColorStop(.7, "#b48ae0"); bar.addColorStop(1, "#ffb347");
        ctx.fillStyle = bar; roundRect(tx, ty - 8, Math.max(16, tw * frame.progress), 16, 8); ctx.fill();
        // Moon at the start, sun at the end
        ctx.fillStyle = "#fff6d5"; ctx.beginPath(); ctx.arc(tx - 2, ty, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffd56b"; ctx.beginPath(); ctx.arc(tx + tw + 16, ty, 11, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#ffd56b"; ctx.lineWidth = 2.5;
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4;
            ctx.beginPath(); ctx.moveTo(tx + tw + 16 + Math.cos(a) * 14, ty + Math.sin(a) * 14); ctx.lineTo(tx + tw + 16 + Math.cos(a) * 19, ty + Math.sin(a) * 19); ctx.stroke();
        }
    }

    function drawSunrise() {
        ctx.fillStyle = "rgba(255,190,120,.18)";
        ctx.fillRect(0, 0, W, H);
    }

    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    return { init, setTown, stats, get frame() { return frame; } };
})();
