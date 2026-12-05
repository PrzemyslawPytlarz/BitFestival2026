// ============================================================================
// KINOWY SILNIK ANIMACJI CZYNNOŚCI I ZAKOŃCZEŃ (MOTYW AMONG US — KILL / ACTION)
// Współdzielony między grą (gra/game.js) oraz interaktywnym podglądem.
// Każda z 12 czynności ma unikalną, wieloetapową choreografię pixel-art (640x360),
// dramatyczny cut-in z błyskiem oka, hitstop, screen-shake, cząsteczki i SFX.
// ============================================================================
(function (global) {
  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function easeOutCubic(p) {
    const x = 1 - clamp01(p);
    return 1 - x * x * x;
  }

  function easeInCubic(p) {
    const x = clamp01(p);
    return x * x * x;
  }

  function easeInOutQuad(p) {
    const x = clamp01(p);
    return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  }

  function easeOutBack(p) {
    const x = clamp01(p);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  function createCutsceneEngine({ drawAvatar, drawPixelHalo, drawGroundShadow, playCue, getContextInfo, DIR_ROW }) {
    const state = {
      active: false,
      sceneId: "",
      tone: "crimson",
      variant: "",
      t: 0,
      hitstop: 0,
      shake: 0,
      flash: 0,
      flashColor: "#ffffff",
      cuesFired: new Set(),
      particles: []
    };

    function spawnParticles({
      x,
      y,
      count = 24,
      colors = ["#b81d33", "#e63950", "#690c1a"],
      speedMin = 60,
      speedMax = 240,
      angleMin = -Math.PI,
      angleMax = Math.PI,
      sizeMin = 2,
      sizeMax = 5,
      gravity = 380,
      lifeMin = 0.45,
      lifeMax = 1.15,
      bounceY = 224
    }) {
      for (let i = 0; i < count; i++) {
        const ang = angleMin + Math.random() * (angleMax - angleMin);
        const spd = speedMin + Math.random() * (speedMax - speedMin);
        const life = lifeMin + Math.random() * (lifeMax - lifeMin);
        state.particles.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 14,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: sizeMin + Math.floor(Math.random() * (sizeMax - sizeMin + 1)),
          color: colors[i % colors.length],
          life,
          maxLife: life,
          gravity,
          bounceY
        });
      }
    }

    function fireCue(key, fn) {
      if (state.cuesFired.has(key)) return;
      state.cuesFired.add(key);
      fn();
    }

    function impact({ shake = 14, flash = 0.85, flashColor = "#ffffff", hitstop = 0.065, sfx = null }) {
      state.shake = Math.max(state.shake, shake);
      state.flash = Math.max(state.flash, flash);
      state.flashColor = flashColor;
      state.hitstop = Math.max(state.hitstop, hitstop);
      if (sfx && playCue) playCue(sfx);
    }

    function start(sceneId, tone = "crimson", variant = "") {
      state.active = true;
      state.sceneId = sceneId;
      state.tone = tone;
      state.variant = variant || "";
      state.t = 0;
      state.hitstop = 0;
      state.shake = 0;
      state.flash = 0.42;
      state.flashColor = tone === "blue" ? "#7cd6ff" : tone === "gold" ? "#ffe39c" : "#ff4560";
      state.cuesFired = new Set();
      state.particles = [];
      if (playCue) playCue("whoosh");
    }

    function stop() {
      state.active = false;
      state.particles = [];
    }

    function replay() {
      if (!state.sceneId) return;
      start(state.sceneId, state.tone, state.variant);
    }

    function update(dt) {
      if (!state.active) return;
      state.shake = Math.max(0, state.shake - dt * 38);
      state.flash = Math.max(0, state.flash - dt * 2.7);

      if (state.hitstop > 0) {
        state.hitstop = Math.max(0, state.hitstop - dt);
        return;
      }

      state.t += dt;

      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          state.particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.bounceY !== null && p.y >= p.bounceY) {
          p.y = p.bounceY;
          p.vx *= 0.42;
          p.vy = -Math.abs(p.vy) * 0.22;
        }
      }

      // Ambientowe iskry / popiół / płatki / kępki futerka
      if (state.t > 1.25 && Math.random() < dt * 12) {
        const isFire = state.sceneId === "ending_kapturek_karmazyn_rzez";
        const isFur = state.sceneId === "poswiecenie_patrika";
        const col = isFire
          ? Math.random() < 0.5 ? "#ff9b4a" : "#ff4558"
          : isFur
          ? Math.random() < 0.7 ? "#d9dde8" : "#aeb5c4"
          : state.tone === "blue"
          ? "#8be0ff"
          : state.tone === "gold"
          ? "#f7d983"
          : "#d93b52";
        state.particles.push({
          x: 48 + Math.random() * 544,
          y: isFire ? 222 : 48,
          vx: (Math.random() - 0.5) * 32,
          vy: isFire ? -45 - Math.random() * 55 : 14 + Math.random() * 24,
          size: Math.random() < 0.55 ? 2 : 3,
          color: col,
          life: 1.5,
          maxLife: 1.5,
          gravity: isFur ? 8 : 0,
          bounceY: null
        });
      }
    }

    // =========================================================================
    // WARSTWY TŁA I SZCZEGÓŁOWE REKWIZYTY PIXEL-ART
    // =========================================================================
    function drawAmongUsBackdrop(g, w, h, t, tone) {
      const px = (x, y, rw, rh, col) => {
        g.fillStyle = col;
        g.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh));
      };

      px(0, 0, w, h, "#050308");

      const pal =
        tone === "gold"
          ? { outer: "#24190c", mid: "#473015", core: "#825b24", line: "#ffd97d", glow: "rgba(245, 200, 96, 0.24)" }
          : tone === "blue"
          ? { outer: "#091929", mid: "#12324f", core: "#215c8a", line: "#8be2ff", glow: "rgba(92, 198, 255, 0.24)" }
          : { outer: "#21060e", mid: "#470b1a", core: "#82142d", line: "#ff5773", glow: "rgba(235, 52, 82, 0.26)" };

      const openP = easeOutCubic(t / 0.26);
      const bandCenterY = 142;
      const bandHalfH = Math.round(92 * openP);

      if (bandHalfH > 2) {
        px(0, bandCenterY - bandHalfH, w, bandHalfH * 2, pal.outer);
        const midH = Math.round(bandHalfH * 0.72);
        px(0, bandCenterY - midH, w, midH * 2, pal.mid);
        const coreH = Math.round(bandHalfH * 0.34);
        px(0, bandCenterY - coreH, w, coreH * 2, pal.core);

        drawPixelHalo(g, 320, bandCenterY, Math.round(145 * openP), pal.glow);

        // Pędzące poziome smugi prędkości (ikoniczny motyw Among Us)
        for (let i = 0; i < 26; i++) {
          const seed = i * 97 + 17;
          const speed = 280 + (i % 5) * 155;
          const dir = i % 2 === 0 ? 1 : -1;
          const len = 56 + (seed % 118);
          const ly = bandCenterY - bandHalfH + 6 + ((seed * 31) % Math.max(12, bandHalfH * 2 - 12));
          let lx = (seed * 23 + t * speed * dir) % (w + len + 90);
          if (lx < 0) lx += w + len + 90;
          lx -= len + 45;
          const lh = i % 5 === 0 ? 3 : 2;
          g.globalAlpha = i % 3 === 0 ? 0.42 : 0.2;
          px(lx, ly, len, lh, i % 6 === 0 ? "#ffffff" : pal.line);
        }
        g.globalAlpha = 1;

        px(0, bandCenterY - bandHalfH, w, 3, pal.line);
        px(0, bandCenterY + bandHalfH - 3, w, 3, pal.line);
      }

      // Podłoże lasu / polany
      px(0, 218, w, h - 218, "#09060f");
      px(0, 218, w, 3, "#1a1326");
      px(0, 218, w, 1, "rgba(255, 240, 220, 0.2)");
    }

    function drawForestSilhouettes(g, t, tone, speed = 18) {
      const treeCol = tone === "blue" ? "#08121f" : tone === "gold" ? "#140f17" : "#12060d";
      const fernCol = tone === "blue" ? "#0d1f30" : tone === "gold" ? "#1f1821" : "#1e0b14";
      const shift = (t * speed) % 88;
      g.save();
      g.globalAlpha = 0.62;
      for (let i = -1; i < 9; i++) {
        const tx = Math.round(i * 88 - shift + ((i * 29) % 24));
        const tw = 14 + (Math.abs(i) % 3) * 5;
        g.fillStyle = treeCol;
        g.fillRect(tx, 52, tw, 168);
        g.fillRect(tx - 16, 62 + (Math.abs(i) % 3) * 14, tw + 32, 18);
        g.fillRect(tx - 10, 86 + (Math.abs(i) % 2) * 16, tw + 20, 12);
      }
      // Paprocie i zarośla u dołu linii ziemi
      g.fillStyle = fernCol;
      for (let i = 0; i < 16; i++) {
        const fx = (i * 44 + 12) % 640;
        const fh = 10 + (i % 3) * 5;
        g.fillRect(fx, 218 - fh, 18, fh);
        g.fillRect(fx - 4, 218 - Math.round(fh * 0.6), 26, Math.round(fh * 0.6));
      }
      g.restore();
    }

    // Szczegółowa, animowalna Chatka Babci (drzwi otwierane/zamykane, światło w oknie, rozbicie szyby, ogień, oczy w oknie!)
    function drawDetailedCottage(g, cx, groundY, opts = {}) {
      const {
        scale = 1,
        doorOpen = 0, // 0..1
        windowMode = "warm", // "warm" | "flash" | "dark" | "broken" | "eyes"
        onFire = false,
        showGrandmaInDoor = false,
        showYellowSign = false,
        t = 0
      } = opts;

      g.save();
      g.translate(Math.round(cx), Math.round(groundY));
      g.scale(scale, scale);

      const px = (x, y, rw, rh, col) => {
        g.fillStyle = col;
        g.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh));
      };

      // Cień fundamentu i kamienne schodki
      px(-86, -4, 172, 8, "#08060e");
      px(-24, -6, 48, 8, "#454052");
      px(-20, -10, 40, 5, "#5c566b");

      // Komin po prawej + dym
      px(36, -148, 20, 48, "#362f42");
      px(34, -152, 24, 6, "#4d455c");
      for (let i = 0; i < 3; i++) {
        const sy = -160 - ((t * 22 + i * 16) % 40);
        const sx = 42 + Math.sin(t * 2.5 + i) * 6;
        g.globalAlpha = 0.32;
        px(sx, sy, 10 + i * 2, 8, onFire ? "#241921" : "#6c647d");
      }
      g.globalAlpha = 1;

      // Ściana główna (bale drewniane z cieniowaniem)
      px(-76, -98, 152, 92, "#2f2321");
      for (let by = -94; by < -8; by += 10) {
        px(-76, by, 152, 2, "#1c1314");
        px(-74, by + 2, 148, 2, "#3f302c");
      }
      // Belki narożne i szachulec
      px(-78, -98, 8, 92, "#1f1617");
      px(70, -98, 8, 92, "#1f1617");
      px(-78, -98, 156, 6, "#1f1617");

      // Spadzisty dach z gotyckimi dachówkami
      for (let row = 0; row < 10; row++) {
        const halfW = 92 - row * 8;
        const ry = -96 - row * 6;
        px(-halfW, ry, halfW * 2, 7, row % 2 === 0 ? "#241a2b" : "#2f2238");
        px(-halfW, ry + 5, halfW * 2, 2, "#140e1a");
      }
      px(-16, -156, 32, 6, "#3e2e4a");

      // Płomienie na dachu (jeśli chatka płonie w Pakcie Krwi)
      if (onFire) {
        for (let i = 0; i < 11; i++) {
          const fx = -74 + i * 14;
          const fh = 18 + Math.sin(t * 15 + i * 1.9) * 11 + (i % 3) * 6;
          px(fx, -110 - fh, 12, fh + 16, "#ff4d2e");
          px(fx + 2, -104 - fh * 0.72, 8, fh * 0.72 + 10, "#ffa63b");
          px(fx + 4, -98 - fh * 0.35, 4, fh * 0.35 + 6, "#fff0a6");
        }
      }

      // Drzwi wejściowe po środku-lewo (-22..22, -74..-10)
      px(-24, -76, 48, 68, "#160f12");
      // Wnętrze za drzwiami
      px(-20, -72, 40, 62, windowMode === "warm" ? "#2e1e14" : "#0a0710");
      if (showGrandmaInDoor && doorOpen > 0.15) {
        // Sylwetka Babci w okularach w progu
        px(-8, -56, 16, 44, "#4b4157");
        px(-7, -64, 14, 12, "#d8c3b0");
        px(-8, -68, 16, 6, "#d9dce6"); // siwe włosy
        px(-6, -59, 5, 3, "#a8dcf5"); // okulary
        px(1, -59, 5, 3, "#a8dcf5");
      }
      // Skrzydło drzwi (zwęża się wraz z otwarciem)
      const doorW = Math.max(6, Math.round(40 * (1 - doorOpen * 0.8)));
      px(-20, -72, doorW, 62, "#4a2f22");
      px(-18, -70, Math.max(2, doorW - 4), 58, "#5e3d2c");
      if (doorW > 14) {
        px(-20 + doorW - 8, -42, 4, 4, "#d9b052"); // klamka
        px(-16, -64, doorW - 10, 2, "#382218");
        px(-16, -24, doorW - 10, 2, "#382218");
      }

      // Subtelny Żółty Znak na futrynie drzwi
      if (showYellowSign) {
        px(-2, -90, 4, 12, "#f2c85b");
        px(-7, -86, 14, 2, "#f2c85b");
      }

      // Kołysząca się latarnia przy drzwiach
      const sway = Math.sin(t * 3.2) * 2;
      px(-38, -78, 12, 2, "#2a2433");
      px(-37 + sway, -76, 6, 9, "#1c1724");
      if (windowMode === "warm") {
        drawPixelHalo(g, -34 + sway, -71, 20, "rgba(255, 204, 102, 0.25)");
        px(-36 + sway, -74, 4, 5, "#ffe082");
      } else {
        px(-36 + sway, -74, 4, 5, "#2b2533");
      }

      // Okno po prawej (32..64, -68..-38)
      px(30, -70, 36, 34, "#171117");
      if (windowMode === "warm") {
        drawPixelHalo(g, 48, -53, 34, "rgba(255, 198, 96, 0.22)");
        px(33, -67, 30, 28, "#f0b95b");
        px(36, -64, 24, 22, "#ffe099");
      } else if (windowMode === "flash") {
        drawPixelHalo(g, 48, -53, 64, "rgba(255, 180, 90, 0.55)");
        px(30, -70, 36, 34, "#ffffff");
      } else {
        px(33, -67, 30, 28, "#09060e");
        if (windowMode === "broken") {
          // Poszarpane odłamki szkła w ramie
          px(33, -67, 8, 5, "#759eb5");
          px(55, -67, 8, 7, "#759eb5");
          px(33, -45, 10, 6, "#5c8096");
          px(53, -44, 10, 5, "#5c8096");
        } else if (windowMode === "eyes") {
          // Żarzące wilcze oczy Pożeraczki w ciemnym oknie!
          px(39, -56, 7, 4, "#ff2947");
          px(51, -56, 7, 4, "#ff2947");
          px(41, -55, 3, 2, "#ffd9e0");
          px(53, -55, 3, 2, "#ffd9e0");
        }
      }
      // Szprosy okna (jeśli nie wybite strzałem)
      if (windowMode !== "broken" && windowMode !== "flash") {
        px(47, -67, 2, 28, "#21171c");
        px(33, -54, 30, 2, "#21171c");
      }

      g.restore();
    }

    // Dramatyczny pas zbliżenia w stylu Among Us / anime przed uderzeniem (Cut-In Eyes Strip!)
    function drawCutInEyesStrip(g, p, { bg = "#1c040a", border = "#ff3b5c", eyeColor = "#ff2e4c", style = "wolf", label = "" }) {
      if (p <= 0 || p >= 1) return;
      const inOut = p < 0.2 ? easeOutCubic(p / 0.2) : p > 0.8 ? 1 - easeInCubic((p - 0.8) / 0.2) : 1;
      const h = Math.round(44 * inOut);
      if (h < 4) return;
      const cy = 80;
      g.save();
      g.fillStyle = bg;
      g.fillRect(0, cy - Math.round(h / 2), 640, h);
      g.fillStyle = border;
      g.fillRect(0, cy - Math.round(h / 2), 640, 2);
      g.fillRect(0, cy + Math.round(h / 2) - 2, 640, 2);

      // Pędzące białe linie wewnątrz pasa zbliżenia
      g.globalAlpha = 0.28 * inOut;
      g.fillStyle = "#ffffff";
      for (let i = 0; i < 8; i++) {
        const lx = ((i * 113 + p * 680) % 720) - 80;
        g.fillRect(Math.round(lx), cy - Math.round(h / 2) + 4 + (i % 4) * 9, 70, 2);
      }
      g.globalAlpha = inOut;

      // Wyraziste zbliżenie oczu napastnika!
      const ex = 320 + Math.round((p - 0.5) * 18);
      if (style === "wolf") {
        // Skośne, drapieżne ślepia Wilka z pionową źrenicą
        g.fillStyle = "#08040a";
        g.fillRect(ex - 72, cy - 12, 144, 24);
        g.fillStyle = eyeColor;
        g.fillRect(ex - 54, cy - 5, 34, 10);
        g.fillRect(ex + 20, cy - 5, 34, 10);
        g.fillStyle = "#fff3d6";
        g.fillRect(ex - 48, cy - 3, 22, 6);
        g.fillRect(ex + 26, cy - 3, 22, 6);
        g.fillStyle = "#14050a";
        g.fillRect(ex - 39, cy - 5, 4, 10);
        g.fillRect(ex + 35, cy - 5, 4, 10);
      } else if (style === "kapturek") {
        // Spokojne, hipnotyczne oczy Kapturka w cieniu czerwonego kaptura
        g.fillStyle = "#590e1c";
        g.fillRect(ex - 80, cy - 16, 160, 10);
        g.fillStyle = "#f2dfd3";
        g.fillRect(ex - 58, cy - 6, 116, 18);
        g.fillStyle = "#170b12";
        g.fillRect(ex - 42, cy - 4, 24, 12);
        g.fillRect(ex + 18, cy - 4, 24, 12);
        g.fillStyle = eyeColor;
        g.fillRect(ex - 36, cy - 2, 12, 8);
        g.fillRect(ex + 24, cy - 2, 12, 8);
        g.fillStyle = "#ffffff";
        g.fillRect(ex - 34, cy - 1, 4, 3);
        g.fillRect(ex + 26, cy - 1, 4, 3);
      } else if (style === "hunter") {
        // Zimny, wąski wzrok Myśliwego spod ronda kapelusza
        g.fillStyle = "#1c1518";
        g.fillRect(ex - 86, cy - 16, 172, 12);
        g.fillStyle = "#d9c2ae";
        g.fillRect(ex - 56, cy - 4, 112, 16);
        g.fillStyle = "#140f12";
        g.fillRect(ex - 42, cy, 26, 6);
        g.fillRect(ex + 16, cy, 26, 6);
        g.fillStyle = eyeColor;
        g.fillRect(ex - 30, cy + 1, 6, 4);
        g.fillRect(ex + 24, cy + 1, 6, 4);
      } else {
        // Błękitny błysk Prawdy (Gracz)
        g.fillStyle = "#081421";
        g.fillRect(ex - 72, cy - 12, 144, 24);
        g.fillStyle = "#7cd8ff";
        g.fillRect(ex - 44, cy - 4, 26, 8);
        g.fillRect(ex + 18, cy - 4, 26, 8);
        g.fillStyle = "#ffffff";
        g.fillRect(ex - 38, cy - 2, 14, 4);
        g.fillRect(ex + 24, cy - 2, 14, 4);
      }

      if (label) {
        g.font = 'bold 14px monospace';
        g.fillStyle = border;
        g.fillText(label, 22, cy + 5);
      }
      g.restore();
    }

    function drawEyeGlint(g, x, y, radius, color, p) {
      if (p <= 0 || p >= 1) return;
      const s = Math.sin(p * Math.PI);
      const len = Math.max(4, Math.round(radius * (0.4 + s * 1.15)));
      const thick = Math.max(2, Math.round(2 + s * 3));
      g.save();
      g.translate(Math.round(x), Math.round(y));
      g.rotate(p * 0.55);
      g.fillStyle = color;
      g.fillRect(-len, -Math.floor(thick / 2), len * 2, thick);
      g.fillRect(-Math.floor(thick / 2), -len, thick, len * 2);
      g.fillStyle = "#ffffff";
      g.fillRect(-Math.round(len * 0.62), -1, Math.round(len * 1.24), 2);
      g.fillRect(-1, -Math.round(len * 0.62), 2, Math.round(len * 1.24));
      g.restore();
    }

    function drawClawSlashSet(g, cx, cy, p, color = "#ff2e4c", flip = false) {
      if (p <= 0 || p >= 1) return;
      const drawP = clamp01(p * 2.5);
      const fadeP = p > 0.52 ? 1 - clamp01((p - 0.52) / 0.48) : 1;
      g.save();
      g.globalAlpha = fadeP;
      g.translate(Math.round(cx), Math.round(cy));
      if (flip) g.scale(-1, 1);

      const slashes = [
        { ox: -18, oy: -24, len: 128, w: 7 },
        { ox: 0, oy: 0, len: 148, w: 9 },
        { ox: 18, oy: 22, len: 122, w: 7 }
      ];
      for (const s of slashes) {
        g.save();
        g.translate(s.ox, s.oy);
        g.rotate(-0.62);
        const curLen = Math.round(s.len * drawP);
        const sx = -Math.round(s.len / 2);
        g.fillStyle = color;
        g.fillRect(sx, -Math.round(s.w / 2), curLen, s.w);
        g.fillStyle = "#fff5f7";
        g.fillRect(sx + 4, -Math.max(1, Math.round(s.w / 4)), Math.max(0, curLen - 8), Math.max(2, Math.round(s.w / 2)));
        g.restore();
      }
      g.restore();
    }

    function drawRifleProp(g, x, y, dir = 1, angleRad = 0, flashP = 0) {
      g.save();
      g.translate(Math.round(x), Math.round(y));
      g.scale(dir, 1);
      g.rotate(angleRad);
      // Kolba z drewnianym usłojeniem i żółtym znakiem
      g.fillStyle = "#5c3921";
      g.fillRect(-30, 0, 24, 9);
      g.fillStyle = "#7a4e2e";
      g.fillRect(-28, 1, 20, 3);
      g.fillStyle = "#3d2313";
      g.fillRect(-32, 2, 6, 11);
      g.fillStyle = "#e8c25a";
      g.fillRect(-20, 3, 2, 4);
      // Zamek, kurek i spust
      g.fillStyle = "#737a87";
      g.fillRect(-6, -2, 13, 8);
      g.fillStyle = "#a3acb8";
      g.fillRect(-4, -5, 4, 3);
      g.fillStyle = "#3c414a";
      g.fillRect(-3, 6, 6, 4);
      // Podwójna lufa
      g.fillStyle = "#484d59";
      g.fillRect(7, -3, 46, 7);
      g.fillStyle = "#9aa2b5";
      g.fillRect(7, -3, 46, 2);
      g.fillStyle = "#1c1f24";
      g.fillRect(51, -3, 3, 7);

      if (flashP > 0 && flashP < 1) {
        const fs = Math.sin(flashP * Math.PI);
        const mw = Math.round(32 + fs * 62);
        const mh = Math.round(16 + fs * 36);
        g.fillStyle = "#ff4e2b";
        g.fillRect(53, -Math.round(mh / 2), mw, mh);
        g.fillStyle = "#ffd369";
        g.fillRect(53, -Math.round(mh * 0.35), Math.round(mw * 0.72), Math.round(mh * 0.7));
        g.fillStyle = "#ffffff";
        g.fillRect(53, -Math.round(mh * 0.18), Math.round(mw * 0.45), Math.round(mh * 0.36));
      }
      g.restore();
    }

    function drawBulletTracer(g, x1, y1, x2, y2, p, color = "#ffe599") {
      if (p <= 0 || p >= 1) return;
      g.save();
      g.globalAlpha = 1 - p;
      g.strokeStyle = color;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x1 + (x2 - x1) * clamp01(p * 2.5), y1 + (y2 - y1) * clamp01(p * 2.5));
      g.stroke();
      g.strokeStyle = "#ffffff";
      g.lineWidth = 1;
      g.stroke();
      g.restore();
    }

    function drawWolfJawsChomp(g, cx, cy, p) {
      if (p <= 0 || p >= 1) return;
      const snap = p < 0.38 ? easeInCubic(p / 0.38) : 1;
      const alpha = p > 0.62 ? 1 - clamp01((p - 0.62) / 0.38) : 1;
      const gap = Math.round((1 - snap) * 64);
      g.save();
      g.globalAlpha = alpha;

      // Górna szczęka
      const topY = Math.round(cy - 18 - gap);
      g.fillStyle = "#16101c";
      g.fillRect(cx - 68, topY - 18, 136, 20);
      g.fillStyle = "#8a1428";
      g.fillRect(cx - 60, topY - 5, 120, 7);
      const fangXs = [-52, -34, -14, 14, 34, 52];
      fangXs.forEach((fx, idx) => {
        const fh = idx === 0 || idx === 5 ? 28 : 18;
        g.fillStyle = "#f2ebdc";
        g.fillRect(cx + fx - 5, topY, 10, fh);
        g.fillStyle = "#ffffff";
        g.fillRect(cx + fx - 2, topY + 2, 4, fh - 4);
        g.fillStyle = "#c41b35";
        g.fillRect(cx + fx - 3, topY + fh - 6, 6, 6);
      });

      // Dolna szczęka
      const botY = Math.round(cy + 18 + gap);
      g.fillStyle = "#16101c";
      g.fillRect(cx - 68, botY, 136, 20);
      g.fillStyle = "#8a1428";
      g.fillRect(cx - 60, botY - 2, 120, 7);
      fangXs.forEach((fx, idx) => {
        const fh = idx === 0 || idx === 5 ? 24 : 15;
        g.fillStyle = "#f2ebdc";
        g.fillRect(cx + fx - 5, botY - fh, 10, fh);
        g.fillStyle = "#ffffff";
        g.fillRect(cx + fx - 2, botY - fh + 2, 4, fh - 4);
      });

      g.restore();
    }

    function drawKnifeProp(g, x, y, angleRad = 0) {
      g.save();
      g.translate(Math.round(x), Math.round(y));
      g.rotate(angleRad);
      g.fillStyle = "#3d2318";
      g.fillRect(-16, -3, 16, 6);
      g.fillStyle = "#c9a155";
      g.fillRect(0, -5, 3, 10);
      g.fillStyle = "#d5dce8";
      g.fillRect(3, -4, 28, 9);
      g.fillStyle = "#ffffff";
      g.fillRect(4, -4, 26, 2);
      g.fillStyle = "#bf1b34";
      g.fillRect(15, -1, 16, 6);
      g.restore();
    }

    // Rozłożona wilcza skóra podnoszona oburącz i narzucana na ramiona Kapturka!
    function drawWolfPeltOverlay(g, cx, headY, dropP, eyesP = 0, raisedMode = false) {
      const p = easeOutCubic(dropP);
      const dy = raisedMode ? Math.round(-68 + p * 68) : Math.round((1 - p) * -76);
      const y = Math.round(headY + dy);
      const x = Math.round(cx);
      const spread = raisedMode ? Math.round((1 - p) * 26) : 0;

      g.save();
      g.globalAlpha = clamp01(dropP * 3.0 + 0.15);

      // Uszy wilcze nad kapturem
      g.fillStyle = "#353240";
      g.fillRect(x - 25, y - 24, 12, 18);
      g.fillRect(x + 13, y - 24, 12, 18);
      g.fillStyle = "#5c576e";
      g.fillRect(x - 22, y - 20, 6, 12);
      g.fillRect(x + 16, y - 20, 6, 12);

      // Łeb wilka jako kaptur z zębami na krawędzi
      g.fillStyle = "#2d2a36";
      g.fillRect(x - 34 - Math.round(spread * 0.4), y - 8, 68 + Math.round(spread * 0.8), 26);
      g.fillStyle = "#4d485c";
      g.fillRect(x - 28, y - 13, 56, 15);
      g.fillStyle = "#6e6882";
      g.fillRect(x - 19, y - 10, 38, 5);
      // Drobne białe kły na brzegu wilczej paszczy nad czołem Kapturka
      g.fillStyle = "#ece4d5";
      g.fillRect(x - 18, y + 14, 4, 5);
      g.fillRect(x + 14, y + 14, 4, 5);

      // Peleryna z futra z łapami rozkładająca się na ramiona
      g.fillStyle = "#3c384a";
      g.fillRect(x - 38 - spread, y + 12, 20, 50);
      g.fillRect(x + 18 + spread, y + 12, 20, 50);
      g.fillStyle = "#59546b";
      g.fillRect(x - 34 - spread, y + 15, 12, 42);
      g.fillRect(x + 22 + spread, y + 15, 12, 42);
      // Pazury na końcach wiszących łap futra
      g.fillStyle = "#ded6c5";
      g.fillRect(x - 35 - spread, y + 60, 4, 5);
      g.fillRect(x - 28 - spread, y + 60, 4, 5);
      g.fillRect(x + 24 + spread, y + 60, 4, 5);
      g.fillRect(x + 31 + spread, y + 60, 4, 5);

      // Świeże strużki krwi na futrze i białym fartuszku
      g.fillStyle = "#b81d34";
      g.fillRect(x - 22 - Math.round(spread * 0.5), y + 26, 6, 14);
      g.fillRect(x + 16 + Math.round(spread * 0.5), y + 32, 6, 15);
      g.fillRect(x - 8, y + 52, 8, 7);

      // Żarzące szkarłatne oczy Pożeraczki!
      if (eyesP > 0) {
        g.globalAlpha = clamp01(eyesP);
        g.fillStyle = "#ff2947";
        g.fillRect(x - 14, y + 5, 8, 4);
        g.fillRect(x + 6, y + 5, 8, 4);
        g.fillStyle = "#ffe0e6";
        g.fillRect(x - 11, y + 6, 3, 2);
        g.fillRect(x + 8, y + 6, 3, 2);
      }
      g.restore();
    }

    function drawBasketProp(g, x, y, angleRad = 0) {
      g.save();
      g.translate(Math.round(x), Math.round(y));
      g.rotate(angleRad);
      g.fillStyle = "#5c3b20";
      g.fillRect(-14, -6, 28, 16);
      g.fillStyle = "#946539";
      g.fillRect(-12, -4, 24, 12);
      g.fillStyle = "#704926";
      g.fillRect(-12, 0, 24, 2);
      g.fillStyle = "#c92b40";
      g.fillRect(-11, -9, 22, 6);
      g.strokeStyle = "#7d5430";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, -6, 11, Math.PI, 0);
      g.stroke();
      g.restore();
    }

    function drawSpilledBasketLoot(g, x, y, p) {
      const s = easeOutCubic(p);
      // Bochenek chleba
      g.fillStyle = "#9c6b3b";
      g.fillRect(Math.round(x - 28 * s), Math.round(y - 6), 16, 8);
      g.fillStyle = "#c9965d";
      g.fillRect(Math.round(x - 26 * s), Math.round(y - 8), 12, 4);
      // Rozbita butelka ciemnego wina + plama wina
      g.fillStyle = "#4d1226";
      g.fillRect(Math.round(x + 10 * s), Math.round(y - 2), 26, 6);
      g.fillStyle = "#2b4a33";
      g.fillRect(Math.round(x + 14 * s), Math.round(y - 7), 12, 6);
      g.fillStyle = "#436e4d";
      g.fillRect(Math.round(x + 24 * s), Math.round(y - 6), 5, 3);
      // Wypadnięty krótki nóż rzeźnicki z koszyka!
      drawKnifeProp(g, x + 2 * s, y - 4, 0.18);
    }

    function drawBloodPool(g, cx, cy, rx, ry, p) {
      if (p <= 0) return;
      const s = easeOutCubic(p);
      const w = Math.round(rx * 2 * s);
      const h = Math.round(ry * 2 * s);
      g.fillStyle = "#450a16";
      g.fillRect(Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
      g.fillStyle = "#7d1326";
      g.fillRect(Math.round(cx - w * 0.36), Math.round(cy - h * 0.34), Math.round(w * 0.72), Math.round(h * 0.68));
      g.fillStyle = "#b51d38";
      g.fillRect(Math.round(cx - w * 0.2), Math.round(cy - h * 0.2), Math.round(w * 0.4), Math.round(h * 0.34));
    }

    function drawYellowSignSymbol(g, cx, cy, scale = 1, alpha = 0.85, crackP = 0) {
      g.save();
      g.globalAlpha = clamp01(alpha);
      g.translate(Math.round(cx), Math.round(cy));
      g.scale(scale, scale);
      g.fillStyle = "#f2c85b";
      g.fillRect(-3, -34, 6, 68);
      g.fillRect(-26, -14, 52, 6);
      g.fillRect(-18, 12, 36, 5);
      g.fillRect(-26, -24, 5, 16);
      g.fillRect(21, -24, 5, 16);
      g.fillStyle = "#fff1b8";
      g.fillRect(-1, -32, 2, 64);

      if (crackP > 0) {
        g.strokeStyle = "#8ce4ff";
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(-24 * crackP, -28 * crackP);
        g.lineTo(0, 0);
        g.lineTo(26 * crackP, 28 * crackP);
        g.moveTo(22 * crackP, -24 * crackP);
        g.lineTo(-20 * crackP, 22 * crackP);
        g.stroke();
      }
      g.restore();
    }

    function drawBloodyKeyProp(g, x, y, angleRad = 0, scale = 1) {
      g.save();
      g.translate(Math.round(x), Math.round(y));
      g.scale(scale, scale);
      g.rotate(angleRad);
      g.fillStyle = "#d9b052";
      g.fillRect(-13, -6, 12, 12);
      g.fillStyle = "#16111c";
      g.fillRect(-10, -3, 6, 6);
      g.fillStyle = "#f2cf72";
      g.fillRect(-1, -2, 19, 4);
      g.fillRect(10, 2, 3, 6);
      g.fillRect(15, 2, 3, 5);
      // Ciemna krew na ząbkach klucza
      g.fillStyle = "#c91e38";
      g.fillRect(4, -2, 13, 6);
      g.restore();
    }

    function drawBrokenGlassesProp(g, x, y, angleRad = 0) {
      g.save();
      g.translate(Math.round(x), Math.round(y));
      g.rotate(angleRad);
      g.fillStyle = "#d6c49a";
      g.fillRect(-14, -4, 11, 8);
      g.fillRect(3, -4, 11, 8);
      g.fillRect(-3, -1, 6, 2);
      g.fillStyle = "#8ec5e6";
      g.fillRect(-12, -2, 7, 4);
      g.fillRect(5, -2, 7, 4);
      g.fillStyle = "#0b0912";
      g.fillRect(-9, -2, 2, 4);
      g.fillStyle = "#c91e38";
      g.fillRect(7, 0, 5, 4);
      g.restore();
    }

    function drawTargetReticle(g, x, y, t) {
      const r = 18 + Math.sin(t * 28) * 3;
      g.save();
      g.strokeStyle = "#ff455e";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(Math.round(x), Math.round(y), r, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = "#ff455e";
      g.fillRect(Math.round(x - r - 6), Math.round(y - 1), 10, 2);
      g.fillRect(Math.round(x + r - 4), Math.round(y - 1), 10, 2);
      g.fillRect(Math.round(x - 1), Math.round(y - r - 6), 2, 10);
      g.fillRect(Math.round(x - 1), Math.round(y + r - 4), 2, 10);
      g.restore();
    }

    function drawWolfFangProp(g, x, y, angleRad = 0) {
      g.save();
      g.translate(Math.round(x), Math.round(y));
      g.rotate(angleRad);
      g.fillStyle = "#f2ebdc";
      g.fillRect(-3, -9, 6, 14);
      g.fillStyle = "#ffffff";
      g.fillRect(-1, -7, 3, 10);
      g.fillStyle = "#c41e38";
      g.fillRect(-3, -9, 6, 5);
      g.restore();
    }

    // --- Pomocniki dla Księgi II (Las Kości, Katedra z Piernika, Piec, Siekiera, Widelec) ---
    function drawBoneForestSilhouettes(g, t, tone) {
      const boneCol = tone === "blue" ? "#1e2e40" : tone === "gold" ? "#332a24" : "#2e2428";
      const melCol = "#1a0a0d";
      g.save();
      g.globalAlpha = 0.72;
      for (let i = 0; i < 9; i++) {
        const bx = (i * 82 + 18) % 640;
        const bw = 10 + (i % 3) * 4;
        g.fillStyle = boneCol;
        g.fillRect(bx, 56, bw, 162);
        // Żebra / gałęzie z kości
        g.fillRect(bx - 16, 84 + (i % 3) * 16, bw + 32, 5);
        g.fillRect(bx - 12, 114 + (i % 2) * 14, bw + 24, 4);
      }
      // Kałuże melasy przy gruncie
      g.fillStyle = melCol;
      g.fillRect(0, 212, 640, 12);
      g.restore();
    }

    function drawGingerbreadCathedral(g, cx, groundY, opts = {}) {
      const { scale = 1, furnaceOpen = 0, furnaceMode = "fire", showYellowSign = false, t = 0 } = opts;
      g.save();
      g.translate(Math.round(cx), Math.round(groundY));
      g.scale(scale, scale);
      const px = (x, y, rw, rh, col) => {
        g.fillStyle = col;
        g.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh));
      };

      // Podstawy i ściany z ciemnego piernika
      px(-104, -108, 208, 106, "#5e3315");
      px(-98, -104, 196, 100, "#7d461f");
      // Wieżyczki boczne
      px(-106, -150, 34, 148, "#4a260f");
      px(-102, -146, 26, 142, "#6b3b18");
      px(72, -150, 34, 148, "#4a260f");
      px(76, -146, 26, 142, "#6b3b18");

      // Spadzisty dach z piernika i grubej warstwy ociekającego lukru!
      for (let r = 0; r < 11; r++) {
        const hw = 102 - r * 8;
        const ry = -108 - r * 5;
        px(-hw, ry, hw * 2, 6, r % 2 === 0 ? "#4a2610" : "#633517");
      }
      // Lukrowy gzyms i sople karmelu
      px(-106, -108, 212, 7, "#f0e6d2");
      for (let ix = -96; ix <= 88; ix += 16) {
        const dripH = 8 + ((Math.abs(ix) * 7) % 14);
        px(ix, -101, 6, dripH, ix % 32 === 0 ? "#a81a32" : "#e3d6bc");
      }

      // Wielki żelazny piec / brama pośrodku Katedry
      px(-34, -84, 68, 82, "#1c1821");
      if (furnaceMode === "fire") {
        drawPixelHalo(g, 0, -44, 52, "rgba(255, 138, 48, 0.34)");
        px(-26, -76, 52, 72, "#ff5c26");
        px(-20, -68, 40, 62, "#ffb84d");
        const flick = Math.round(Math.sin(t * 16) * 5);
        px(-12, -56 + flick, 24, 48 - flick, "#fff1a8");
      } else if (furnaceMode === "blue") {
        drawPixelHalo(g, 0, -44, 54, "rgba(92, 200, 250, 0.34)");
        px(-26, -76, 52, 72, "#245b82");
        px(-18, -66, 36, 56, "#7cd8ff");
      } else {
        px(-26, -76, 52, 72, "#0d0912");
      }

      // Żelazne drzwiczki pieca (uchylone lub zatrzaśnięte!)
      const dw = Math.max(8, Math.round(52 * (1 - furnaceOpen * 0.82)));
      px(-26, -76, dw, 72, "#353945");
      px(-24, -74, Math.max(4, dw - 4), 68, "#4b5163");
      if (dw > 18) {
        px(-26 + dw - 9, -44, 5, 10, "#d9b052");
        px(-20, -60, dw - 14, 3, "#252833");
        px(-20, -24, dw - 14, 3, "#252833");
      }

      if (showYellowSign) {
        px(-2, -132, 4, 18, "#f2c85b");
        px(-10, -125, 20, 3, "#f2c85b");
      }
      g.restore();
    }

    function drawAxeProp(g, x, y, angleRad = 0) {
      g.save();
      g.translate(Math.round(x), Math.round(y));
      g.rotate(angleRad);
      g.fillStyle = "#6e4422";
      g.fillRect(-3, -36, 6, 48);
      g.fillStyle = "#9da6b8";
      g.fillRect(3, -34, 18, 16);
      g.fillStyle = "#e0e7f5";
      g.fillRect(5, -33, 10, 4);
      g.fillStyle = "#b51832";
      g.fillRect(14, -34, 7, 16);
      g.restore();
    }

    function drawHalberdForkProp(g, x, y, angleRad = 0) {
      g.save();
      g.translate(Math.round(x), Math.round(y));
      g.rotate(angleRad);
      g.fillStyle = "#6b7487";
      g.fillRect(-3, -44, 6, 64);
      g.fillStyle = "#cfd8ea";
      g.fillRect(-13, -48, 26, 7);
      g.fillRect(-13, -68, 5, 22);
      g.fillRect(-2, -72, 5, 26);
      g.fillRect(8, -68, 5, 22);
      g.fillStyle = "#b81a34";
      g.fillRect(-13, -68, 5, 9);
      g.fillRect(-2, -72, 5, 11);
      g.fillRect(8, -68, 5, 9);
      g.restore();
    }

    // =========================================================================
    // GŁÓWNA FUNKCJA RENDERUJĄCA WSZYSTKIE 12 SZCZEGÓŁOWYCH ANIMACJI
    // =========================================================================
    function render(canvas) {
      if (!state.active || !canvas) return;
      const g = canvas.getContext("2d");
      const w = canvas.width;
      const h = canvas.height;
      g.imageSmoothingEnabled = false;

      const t = state.t;
      const id = state.sceneId;
      const tone = state.tone;
      const variant = state.variant;
      const GROUND_Y = 222;
      const ctxInfo = getContextInfo ? getContextInfo() : { permanentWolf: true, devourer: false };

      const sx = state.shake > 0.2 ? Math.round((Math.random() - 0.5) * 2 * state.shake) : 0;
      const sy = state.shake > 0.2 ? Math.round((Math.random() - 0.5) * 2 * state.shake) : 0;

      g.save();
      g.translate(sx, sy);

      // 1. Kinowe tło Among Us
      drawAmongUsBackdrop(g, w, h, t, tone);

      // 2. Scena dedykowana każdej czynności
      if (id === "wilk_rozszarpuje_kapturka") {
        // === 1. WILK ROZSZARPUJE CZERWONEGO KAPTURKA (PODWÓJNE CIĘCIE + ROZSYPANY KOSZYK) ===
        drawForestSilhouettes(g, t, "crimson", t < 1.0 ? 22 : 6);
        const enterP = easeOutCubic(t / 0.42);
        const slash1T = 1.02;
        const slash2T = 1.32;
        const hit1 = t >= slash1T;
        const hit2 = t >= slash2T;

        if (t >= 0.48) fireCue("glint", () => playCue && playCue("glint"));
        if (hit1) {
          fireCue("slash1", () => {
            impact({ shake: 15, flash: 0.78, flashColor: "#ff2e4c", hitstop: 0.065, sfx: "slash" });
            spawnParticles({
              x: 235,
              y: 162,
              count: 34,
              colors: ["#a8132b", "#e62e4b", "#590915", "#ff667d"],
              speedMin: 80,
              speedMax: 270,
              gravity: 400
            });
          });
        }
        if (hit2) {
          fireCue("slash2", () => {
            impact({ shake: 19, flash: 0.94, flashColor: "#ffffff", hitstop: 0.085, sfx: "slash" });
            spawnParticles({
              x: 235,
              y: 165,
              count: 42,
              colors: ["#b82438", "#e63950", "#7d1424", "#ff758c"],
              speedMin: 90,
              speedMax: 300,
              sizeMin: 3,
              sizeMax: 6,
              gravity: 390
            });
          });
        }

        if (hit1) {
          drawBloodPool(g, 245, GROUND_Y - 2, hit2 ? 128 : 74, 12, (t - slash1T) / 0.55);
        }

        // Kapturek po lewej -> przy pierwszym cięciu odrzucona, przy drugim rozdarty płaszcz + wysypany koszyk!
        const kX = -40 + enterP * 265;
        if (!hit2) {
          const knock = hit1 ? easeOutCubic((t - slash1T) / 0.25) * 28 : 0;
          drawGroundShadow(g, kX - knock, GROUND_Y, 40, 8);
          g.save();
          g.translate(Math.round(kX - knock), GROUND_Y);
          if (hit1) g.rotate(-0.22);
          drawAvatar(g, "kapturek", 0, 0, 2.35, { dirRow: DIR_ROW.right, frameIdx: 1 });
          g.restore();
          drawBasketProp(g, kX + 34 - knock * 0.5, GROUND_Y - 38 - (hit1 ? 18 : 0), hit1 ? -0.6 : 0.06);
        } else {
          const afterT = t - slash2T;
          // Postrzępiony szkarłatny płaszcz i kaptur na mchu
          g.fillStyle = "#7a1222";
          g.fillRect(198, GROUND_Y - 14, 58, 14);
          g.fillStyle = "#c92a40";
          g.fillRect(208, GROUND_Y - 22, 38, 13);
          g.fillStyle = "#e64359";
          g.fillRect(216, GROUND_Y - 24, 20, 6);
          // Koszyk lecący łukiem w lewo i wysypujący chleb, wino i nóż!
          const bP = clamp01(afterT / 0.52);
          const bx = 240 - bP * 126;
          const by = GROUND_Y - 40 - Math.sin(bP * Math.PI) * 74 + bP * 32;
          drawBasketProp(g, bx, by, -bP * 2.6);
          if (afterT > 0.3) {
            drawSpilledBasketLoot(g, 152, GROUND_Y - 2, (afterT - 0.3) / 0.45);
          }
        }

        // Wilk z prawej -> dwa błyskawiczne skoki w poprzek ekranu -> poza z kapiącą krwią!
        let wolfX = 690 - enterP * 240;
        let wolfY = GROUND_Y;
        let wolfDir = DIR_ROW.left;
        let wolfFrame = 0;
        if (t >= 0.48 && t < 0.92) {
          const crouch = Math.sin(((t - 0.48) / 0.44) * Math.PI);
          wolfX += crouch * 20;
          wolfY += crouch * 5;
        } else if (t >= 0.92 && t < 1.24) {
          const j1 = clamp01((t - 0.92) / 0.32);
          wolfX = 450 - j1 * 320;
          wolfY = GROUND_Y - Math.sin(j1 * Math.PI) * 56;
          wolfFrame = 2;
        } else if (t >= 1.24 && t < 1.62) {
          const j2 = clamp01((t - 1.24) / 0.38);
          wolfX = 130 + j2 * 270;
          wolfY = GROUND_Y - Math.sin(j2 * Math.PI) * 52;
          wolfDir = DIR_ROW.right;
          wolfFrame = 2;
        } else if (t >= 1.62) {
          wolfX = 400;
          wolfDir = DIR_ROW.left;
          wolfFrame = Math.floor(t * 2.2) % 2;
          // Kapiące krople krwi z pyska Wilka
          const dropY = GROUND_Y - 68 + ((t * 90) % 64);
          g.fillStyle = "#c91c36";
          g.fillRect(Math.round(wolfX - 44), Math.round(dropY), 4, 6);
        }

        drawGroundShadow(g, wolfX, GROUND_Y, 56, 9);
        drawAvatar(g, "wolf", wolfX, wolfY, 2.32, { dirRow: wolfDir, frameIdx: wolfFrame });

        // Zbliżenie oczu Wilka (Among Us Cut-In)
        if (t >= 0.48 && t < 0.94) {
          drawCutInEyesStrip(g, (t - 0.48) / 0.46, {
            bg: "#1f040b",
            border: "#ff3b5c",
            eyeColor: "#ff2e4c",
            style: "wolf",
            label: "GŁÓD BESTII"
          });
          drawEyeGlint(g, wolfX - 44, wolfY - 92, 34, "#ff3b5c", (t - 0.48) / 0.46);
        }

        if (t >= slash1T && t < slash1T + 0.5) {
          drawClawSlashSet(g, 232, 154, (t - slash1T) / 0.5, "#ff2947", false);
        }
        if (t >= slash2T && t < slash2T + 0.58) {
          drawClawSlashSet(g, 240, 154, (t - slash2T) / 0.58, "#ff1c3d", true);
        }
      } else if (id === "kapturek_futro_wilka") {
        // === 2. KAPTUREK ZABIJA WILKA STRZELBĄ, SKÓRUJE GO NOŻEM I ZAKŁADA WILCZE FUTRO ===
        drawForestSilhouettes(g, t, "crimson", 8);
        const enterP = easeOutCubic(t / 0.4);
        const shotT = 0.96;
        const skinT = 1.48;
        const drapeT = 2.22;
        const shotFired = t >= shotT;
        const skinning = t >= skinT && t < drapeT;
        const draping = t >= drapeT;

        if (t >= 0.44) fireCue("cock", () => playCue && playCue("cock"));
        if (t >= 0.56) fireCue("glint", () => playCue && playCue("glint"));
        if (shotFired) {
          fireCue("shot", () => {
            impact({ shake: 18, flash: 0.92, flashColor: "#fff2cc", hitstop: 0.08, sfx: "gunshot" });
            spawnParticles({
              x: 425,
              y: 162,
              count: 40,
              colors: ["#b51932", "#e63550", "#5e0c1a"],
              speedMin: 70,
              speedMax: 260,
              angleMin: -1.3,
              angleMax: 0.9,
              gravity: 390
            });
            spawnParticles({
              x: 268,
              y: 152,
              count: 18,
              colors: ["#cfd4de", "#8c94a3", "#ffd97d"],
              speedMin: 40,
              speedMax: 160,
              angleMin: -0.7,
              angleMax: 0.7,
              gravity: -30,
              bounceY: null
            });
          });
        }
        if (t >= skinT) {
          fireCue("skin1", () => {
            impact({ shake: 8, flash: 0.42, flashColor: "#c91c36", hitstop: 0.04, sfx: "slash" });
            spawnParticles({
              x: 365,
              y: 196,
              count: 18,
              colors: ["#555166", "#7a7491", "#c91c36"],
              speedMin: 40,
              speedMax: 150,
              gravity: 280
            });
          });
        }
        if (t >= skinT + 0.36) {
          fireCue("skin2", () => {
            impact({ shake: 9, flash: 0.45, flashColor: "#c91c36", hitstop: 0.04, sfx: "slash" });
            spawnParticles({
              x: 365,
              y: 192,
              count: 22,
              colors: ["#4a4659", "#69647d", "#b51832"],
              speedMin: 50,
              speedMax: 170,
              gravity: 260
            });
          });
        }
        if (draping) {
          fireCue("drape", () => {
            if (playCue) playCue("fur_drape");
            state.shake = 10;
            state.flash = 0.52;
            state.flashColor = "#a8142d";
          });
        }
        if (t >= drapeT + 0.78) {
          fireCue("eyesAwake", () => {
            if (playCue) playCue("glint");
            spawnParticles({
              x: 320,
              y: 118,
              count: 24,
              colors: ["#ff3858", "#b81d34", "#5c576e"],
              speedMin: 40,
              speedMax: 150,
              gravity: 120
            });
          });
        }

        if (!skinning && !draping) {
          // AKT I: Kapturek strzela do szarżującego Wilka
          const recoil = shotFired ? Math.max(0, 1 - (t - shotT) / 0.24) * 18 : 0;
          const kX = -40 + enterP * 238 - recoil;
          drawGroundShadow(g, kX, GROUND_Y, 40, 8);
          drawAvatar(g, "kapturek", kX, GROUND_Y, 2.35, { dirRow: DIR_ROW.right, frameIdx: 1 });
          drawRifleProp(g, kX + 26, GROUND_Y - 68, 1, shotFired ? -recoil * 0.015 : 0, shotFired ? (t - shotT) / 0.22 : 0);

          if (shotFired && t < shotT + 0.16) {
            drawBulletTracer(g, kX + 78, GROUND_Y - 68, 430, GROUND_Y - 62, (t - shotT) / 0.16);
          }

          let wX = 685 - enterP * 235;
          if (t >= 0.52 && !shotFired) wX -= easeInCubic((t - 0.52) / 0.44) * 48;
          if (!shotFired) {
            drawGroundShadow(g, wX, GROUND_Y, 54, 9);
            drawAvatar(g, "wolf", wX, GROUND_Y, 2.25, { dirRow: DIR_ROW.left, frameIdx: Math.floor(t * 10) % 4 });
          } else {
            const fallP = easeOutCubic((t - shotT) / 0.42);
            drawBloodPool(g, wX + 22, GROUND_Y - 2, 98, 11, fallP);
            g.save();
            g.translate(Math.round(wX + fallP * 28), Math.round(GROUND_Y - 12 + fallP * 10));
            g.rotate(fallP * 1.48);
            drawAvatar(g, "wolf", 0, 0, 2.15, { dirRow: DIR_ROW.left, frameIdx: 0 });
            g.restore();
          }

          if (t >= 0.52 && t < 0.94) {
            drawCutInEyesStrip(g, (t - 0.52) / 0.42, {
              bg: "#21050d",
              border: "#ff4d6a",
              eyeColor: "#ff2e4c",
              style: "kapturek",
              label: "CHŁÓD OBSESJI"
            });
            drawEyeGlint(g, kX + 8, GROUND_Y - 104, 28, "#ff4d6a", (t - 0.52) / 0.42);
          }
        } else if (skinning) {
          // AKT II: Kapturek klęka nad powalonym Wilkiem i rozcina skórę nożem rzeźnickim!
          const sT = t - skinT;
          drawBloodPool(g, 355, GROUND_Y - 2, 120, 12, 1);
          // Powalony Wilk
          g.save();
          g.translate(390, GROUND_Y - 6);
          g.rotate(1.48);
          drawAvatar(g, "wolf", 0, 0, 2.15, { dirRow: DIR_ROW.left, frameIdx: 0 });
          g.restore();
          // Odrzucona, dymiąca strzelba po lewej
          drawRifleProp(g, 165, GROUND_Y - 6, 1, -0.1, 0);
          // Przyklękający Kapturek z poruszającym się nożem
          const slashSwing = Math.sin(sT * 18) * 0.7;
          drawGroundShadow(g, 288, GROUND_Y, 44, 8);
          g.save();
          g.translate(288, GROUND_Y + 14);
          g.rotate(0.14);
          drawAvatar(g, "kapturek", 0, 0, 2.4, { dirRow: DIR_ROW.right, frameIdx: 1 });
          g.restore();
          drawKnifeProp(g, 336, GROUND_Y - 38, slashSwing);

          if (sT < 0.34) drawClawSlashSet(g, 362, 182, sT / 0.34, "#ff3b5c", false);
          if (sT >= 0.36 && sT < 0.7) drawClawSlashSet(g, 366, 178, (sT - 0.36) / 0.34, "#ff2442", true);
        } else {
          // AKT III: Kapturek unosi oburącz wilczą skórę nad głowę i zarzuca ją na siebie!
          const dT = t - drapeT;
          const dropP = clamp01(dT / 0.75);
          const eyesP = clamp01((dT - 0.72) / 0.35);

          drawBloodPool(g, 320, GROUND_Y - 2, 140, 14, 1);
          drawPixelHalo(g, 320, 144, 128, "rgba(196, 24, 52, 0.28)");
          drawGroundShadow(g, 320, GROUND_Y, 58, 10);
          if (dropP >= 0.85) {
            drawAvatar(g, "kapturekWolf", 320, GROUND_Y, 2.68, { dirRow: DIR_ROW.down, frameIdx: 1 });
          } else {
            drawAvatar(g, "kapturek", 320, GROUND_Y, 2.68, { dirRow: DIR_ROW.down, frameIdx: 1 });
            drawWolfPeltOverlay(g, 320, 92, dropP, eyesP, true);
          }

          if (dT >= 0.78 && dT < 1.38) {
            drawEyeGlint(g, 310, 97, 28, "#ff2947", (dT - 0.78) / 0.6);
            drawEyeGlint(g, 330, 97, 28, "#ff2947", (dT - 0.78) / 0.6);
          }
        }
      } else if (id === "poswiecenie_patrika") {
        // === 3. OFIARA Z ZAJĄCA PATRIKA DLA WILKA ===
        drawForestSilhouettes(g, t, "crimson", 6);
        const enterP = easeOutCubic(t / 0.42);
        const biteT = 1.15;
        const bitten = t >= biteT;

        if (t >= 0.56) fireCue("glint", () => playCue && playCue("glint"));
        if (bitten) {
          fireCue("bite", () => {
            impact({ shake: 17, flash: 0.88, flashColor: "#ff3352", hitstop: 0.08, sfx: "bite" });
            spawnParticles({
              x: 320,
              y: 184,
              count: 34,
              colors: ["#dfe3ed", "#b8bfd0", "#ffffff"],
              speedMin: 40,
              speedMax: 195,
              sizeMin: 3,
              sizeMax: 6,
              gravity: 95
            });
            spawnParticles({
              x: 320,
              y: 190,
              count: 26,
              colors: ["#a8142b", "#d92b46", "#660a18"],
              speedMin: 60,
              speedMax: 215,
              gravity: 390
            });
          });
        }

        // Gracz po lewej (lekko pochylony przy wypuszczaniu Zająca)
        const pX = -40 + enterP * 222;
        const crouchP = t < 0.55 ? Math.sin(clamp01(t / 0.55) * Math.PI) : 0;
        drawGroundShadow(g, pX, GROUND_Y, 44, 8);
        drawAvatar(g, "playerProlog", pX, GROUND_Y + Math.round(crouchP * 6), 2.15, { phase: 0 });

        if (bitten) {
          drawBloodPool(g, 324, GROUND_Y - 2, 78, 10, (t - biteT) / 0.5);
        }

        // Zając Patrik robi dwa nerwowe podskoki na środek i drży
        if (!bitten) {
          const hopP = clamp01((t - 0.2) / 0.45);
          const hopY = hopP < 1 ? Math.abs(Math.sin(hopP * Math.PI * 2)) * 18 : 0;
          const shiver = t > 0.65 ? Math.sin(t * 52) * 3 : 0;
          const rx = pX + 46 + hopP * 92 + shiver;
          drawGroundShadow(g, rx, GROUND_Y, 24, 6);
          drawAvatar(g, "patrik", rx, GROUND_Y - hopY, 1.38, { dirRow: t > 0.7 ? DIR_ROW.left : DIR_ROW.right, frameIdx: hopP < 1 ? Math.floor(t * 12) % 4 : 0 });
        }

        // Wilk po prawej -> po pożarciu podchodzi spokojnie do Gracza i kładzie łeb u jego dłoni!
        let wX = 685 - enterP * 215;
        let wY = GROUND_Y;
        if (t >= 0.88 && !bitten) {
          const rush = easeInCubic((t - 0.88) / 0.27);
          wX -= rush * 104;
          wY -= Math.sin(rush * Math.PI) * 26;
        } else if (bitten) {
          const calmP = easeOutCubic((t - biteT - 0.15) / 0.9);
          wX = 366 - calmP * 98;
        }
        drawGroundShadow(g, wX, GROUND_Y, 54, 9);
        drawAvatar(g, "wolf", wX, wY, 2.25, {
          dirRow: DIR_ROW.left,
          frameIdx: bitten && t > biteT + 0.15 && t < biteT + 1.05 ? Math.floor(t * 7) % 4 : 0
        });

        if (t >= 0.56 && t < 1.04) {
          drawCutInEyesStrip(g, (t - 0.56) / 0.48, {
            bg: "#21050c",
            border: "#ff4764",
            eyeColor: "#ff2e4c",
            style: "wolf",
            label: "OFIARA KRWI"
          });
          drawEyeGlint(g, wX - 44, wY - 92, 30, "#ff3b5c", (t - 0.56) / 0.48);
        }

        if (t >= biteT - 0.14 && t < biteT + 0.65) {
          drawWolfJawsChomp(g, 320, 174, (t - (biteT - 0.14)) / 0.79);
        }

        // Po uspokojeniu — ciepły bursztynowy błysk lojalności w oczach Wilka
        if (t >= biteT + 0.95) {
          drawPixelHalo(g, wX - 43, GROUND_Y - 90, 14, "rgba(255, 209, 102, 0.32)");
          g.fillStyle = "#ffd166";
          g.fillRect(Math.round(wX - 46), Math.round(GROUND_Y - 92), 6, 4);
        }
      } else if (id === "zastraszenie_wilka") {
        // === 4. WYCELOWANIE STRZELBĄ I STRZAŁ OSTRZEGAWCZY PRZED ŁAPAMI WILKA ===
        drawForestSilhouettes(g, t, "crimson", 10);
        const enterP = easeOutCubic(t / 0.38);
        const snapT = 1.02;
        const snapped = t >= snapT;

        if (t >= 0.46) fireCue("cock", () => playCue && playCue("cock"));
        if (snapped) {
          fireCue("warn", () => {
            impact({ shake: 14, flash: 0.78, flashColor: "#ffe49e", hitstop: 0.06, sfx: "gunshot" });
            spawnParticles({
              x: 382,
              y: GROUND_Y - 4,
              count: 30,
              colors: ["#594333", "#8c7258", "#ffd97d", "#c7cbd6"],
              speedMin: 80,
              speedMax: 240,
              angleMin: -2.6,
              angleMax: -0.5,
              gravity: 430
            });
          });
        }

        const recoil = snapped ? Math.max(0, 1 - (t - snapT) / 0.24) * 16 : 0;
        const pX = -40 + enterP * 238 - recoil;
        drawGroundShadow(g, pX, GROUND_Y, 44, 8);
        drawAvatar(g, "playerProlog", pX, GROUND_Y, 2.2, { phase: 0 });
        drawRifleProp(g, pX + 34, GROUND_Y - 76, 1, snapped ? 0.14 - recoil * 0.015 : 0.16, snapped ? (t - snapT) / 0.2 : 0);

        if (snapped && t < snapT + 0.16) {
          drawBulletTracer(g, pX + 86, GROUND_Y - 68, 382, GROUND_Y - 4, (t - snapT) / 0.16);
        }
        // Dym unoszący się z lufy po strzale
        if (snapped) {
          for (let i = 0; i < 4; i++) {
            const sm = ((t - snapT) * 28 + i * 14) % 48;
            g.save();
            g.globalAlpha = Math.max(0, 0.35 - sm / 140);
            g.fillStyle = "#c9cedb";
            g.fillRect(Math.round(pX + 86 + Math.sin(t * 4 + i) * 5), Math.round(GROUND_Y - 72 - sm), 8, 8);
            g.restore();
          }
        }

        // Wilk odskakuje wysoko w tył po strzale pod łapy, potem kuli łeb z tłumioną wściekłością
        const backP = snapped ? easeOutCubic((t - snapT) / 0.45) : 0;
        const jumpH = snapped && t < snapT + 0.34 ? Math.sin(((t - snapT) / 0.34) * Math.PI) * 38 : 0;
        const wX = 685 - enterP * 245 + backP * 68;
        drawGroundShadow(g, wX, GROUND_Y, 54, 9);
        drawAvatar(g, "wolf", wX, GROUND_Y - jumpH, 2.25, { dirRow: DIR_ROW.left, frameIdx: snapped ? 2 : 0 });

        if (t >= 0.48 && t < 1.0) {
          drawTargetReticle(g, wX - 28, GROUND_Y - 82, t);
          drawEyeGlint(g, pX + 78, GROUND_Y - 74, 26, "#ffe082", (t - 0.48) / 0.52);
        }
      } else if (id === "zdemaskowanie_mysliwego") {
        // === 5. ZDEMASKOWANIE ZAKRWAWIONEGO KLUCZA I POWALENIE MYŚLIWEGO ===
        drawForestSilhouettes(g, t, "blue", 10);
        const enterP = easeOutCubic(t / 0.4);
        const keyLandT = 0.82;
        const hitT = 1.18;
        const hit = t >= hitT;

        if (t >= 0.48) fireCue("glint", () => playCue && playCue("glint"));
        if (t >= keyLandT) {
          fireCue("keyRing", () => {
            if (playCue) playCue("seal");
            spawnParticles({
              x: 320,
              y: GROUND_Y - 4,
              count: 16,
              colors: ["#8be4ff", "#f2cf72", "#c91e38"],
              speedMin: 40,
              speedMax: 130,
              gravity: 220
            });
          });
        }
        if (hit) {
          fireCue("hit", () => {
            impact({ shake: 17, flash: 0.9, flashColor: "#8be4ff", hitstop: 0.08, sfx: "slash" });
            if (playCue) playCue("shatter");
            spawnParticles({
              x: 440,
              y: 150,
              count: 42,
              colors: ["#7ad8ff", "#d4f4ff", "#f2c85b", "#c9243f"],
              speedMin: 80,
              speedMax: 270,
              gravity: 300
            });
          });
        }

        // Pękający Żółty Znak za Myśliwym
        drawYellowSignSymbol(g, 442, 114, 1.05, hit ? Math.max(0, 0.85 - (t - hitT) * 1.6) : 0.78, hit ? 1 : clamp01((t - 0.5) / 0.65));

        // Gracz po lewej rzucający zakrwawiony klucz
        const pX = -40 + enterP * 208;
        drawGroundShadow(g, pX, GROUND_Y, 44, 8);
        drawAvatar(g, "playerProlog", pX, GROUND_Y, 2.15, { phase: 0 });

        // Wirujący zakrwawiony klucz lądujący dokładnie na środku z falą błękitnego światła!
        if (t >= 0.34) {
          const kp = clamp01((t - 0.34) / (keyLandT - 0.34));
          const kx = pX + 28 + kp * (320 - (pX + 28));
          const ky = GROUND_Y - 76 - Math.sin(kp * Math.PI) * 56 + kp * 70;
          drawBloodyKeyProp(g, kx, ky, kp < 1 ? kp * 9 : 0.25, 1.25);
          if (t >= keyLandT && t < keyLandT + 0.65) {
            const rp = (t - keyLandT) / 0.65;
            g.save();
            g.strokeStyle = "#8be4ff";
            g.lineWidth = Math.max(1, Math.round(4 * (1 - rp)));
            g.globalAlpha = 1 - rp;
            g.beginPath();
            g.arc(320, GROUND_Y - 6, 12 + rp * 120, 0, Math.PI * 2);
            g.stroke();
            g.restore();
          }
        }

        // Błyskawiczny zryw Wilka/cienia powalającego Myśliwego!
        if (t >= 0.96 && t < 1.55) {
          const rushP = clamp01((t - 0.96) / 0.45);
          const ax = 170 + rushP * 265;
          const ay = GROUND_Y - Math.sin(rushP * Math.PI) * 44;
          drawAvatar(g, ctxInfo.devourer ? "kapturekWolf" : "wolf", ax, ay, 2.1, { dirRow: DIR_ROW.right, frameIdx: 2 });
        }

        // Myśliwy po prawej -> traci broń i pada na plecy!
        const hX = 685 - enterP * 235;
        if (!hit) {
          const recoilBack = t >= keyLandT ? easeOutCubic((t - keyLandT) / 0.3) * 18 : 0;
          drawGroundShadow(g, hX + recoilBack, GROUND_Y, 46, 8);
          drawAvatar(g, "hunter", hX + recoilBack, GROUND_Y, 2.2, { dirRow: DIR_ROW.left, frameIdx: 1 });
          drawRifleProp(g, hX - 24 + recoilBack, GROUND_Y - 70, -1, 0.2, 0);
        } else {
          const fallP = easeOutCubic((t - hitT) / 0.45);
          drawBloodPool(g, hX + 20, GROUND_Y - 2, 86, 10, fallP);
          g.save();
          g.translate(Math.round(hX + fallP * 28), Math.round(GROUND_Y - 10 + fallP * 8));
          g.rotate(fallP * 1.52);
          drawAvatar(g, "hunter", 0, 0, 2.1, { dirRow: DIR_ROW.left, frameIdx: 1 });
          g.restore();
          // Wirująca strzelba lądująca przed nim
          const rp = clamp01((t - hitT) / 0.5);
          drawRifleProp(g, hX - 55 - rp * 42, GROUND_Y - 62 - Math.sin(rp * Math.PI) * 48 + rp * 54, -1, -rp * 3.1, 0);
        }

        if (t >= 0.48 && t < 0.96) {
          drawCutInEyesStrip(g, (t - 0.48) / 0.48, {
            bg: "#071826",
            border: "#7cd8ff",
            eyeColor: "#9ee8ff",
            style: "player",
            label: "ZDEMASKOWANIE"
          });
        }
        if (t >= hitT - 0.03 && t < hitT + 0.6) {
          drawClawSlashSet(g, 435, 148, (t - (hitT - 0.03)) / 0.63, "#5ecbff", true);
        }
      } else if (id === "ending_kapturek_karmazyn_rzez") {
        // === 6. PAKT KRWI — RZEŹ W LESIE I ZDRADZIECKI STRZAŁ W KOLANO (KULAWY) ===
        drawForestSilhouettes(g, t, "crimson", 4);
        drawDetailedCottage(g, 320, GROUND_Y, { scale: 0.92, onFire: true, windowMode: "dark", t });
        const enterP = easeOutCubic(t / 0.38);
        const shotT = 1.24;
        const shot = t >= shotT;

        if (t >= 0.64) fireCue("cock", () => playCue && playCue("cock"));
        if (t >= 0.78) fireCue("glint", () => playCue && playCue("glint"));
        if (shot) {
          fireCue("betray", () => {
            impact({ shake: 20, flash: 0.95, flashColor: "#ff5c47", hitstop: 0.09, sfx: "gunshot" });
            spawnParticles({
              x: 242,
              y: 196,
              count: 48,
              colors: ["#b8142c", "#eb2f4b", "#ff8d47", "#610816"],
              speedMin: 75,
              speedMax: 290,
              gravity: 400
            });
          });
        }

        // Gracz po lewej -> uścisk paktu -> po strzale pada na kolano w kałuży krwi!
        const pX = -40 + enterP * 282;
        if (shot) {
          drawBloodPool(g, pX + 4, GROUND_Y - 2, 78, 11, (t - shotT) / 0.5);
        }
        drawGroundShadow(g, pX, GROUND_Y, 44, 8);
        if (!shot) {
          drawAvatar(g, "playerProlog", pX, GROUND_Y, 2.2, { phase: 0 });
          // Zarys uścisku dłoni przed cofnięciem Myśliwego
          if (t >= 0.35 && t < 0.62) {
            g.fillStyle = "#d9c3b0";
            g.fillRect(284, GROUND_Y - 76, 18, 8);
            g.fillStyle = "#b81d34";
            g.fillRect(288, GROUND_Y - 74, 10, 4);
          }
        } else {
          const kneelP = easeOutCubic((t - shotT) / 0.36);
          g.save();
          g.translate(Math.round(pX), Math.round(GROUND_Y + kneelP * 22));
          g.rotate(-kneelP * 0.32);
          drawAvatar(g, "playerProlog", 0, 0, 2.15, { phase: 0 });
          g.restore();
          // Pulsujące szkarłatne piętno Kulawego przy zranionym kolanie
          if (t > shotT + 0.35) {
            const pulse = 0.6 + 0.4 * Math.sin(t * 8);
            g.save();
            g.globalAlpha = pulse;
            g.strokeStyle = "#ff3b5c";
            g.lineWidth = 2;
            g.beginPath();
            g.arc(pX + 6, GROUND_Y - 22, 16, 0, Math.PI * 2);
            g.stroke();
            g.restore();
          }
        }

        // Myśliwy cofa się w dym, celuje w dół w kolano Gracza, strzela i znika w ogniu!
        const stepBack = t >= 0.58 ? easeOutCubic((t - 0.58) / 0.36) * 74 : 0;
        const fadeOut = shot && t > shotT + 0.5 ? 1 - clamp01((t - shotT - 0.5) / 0.95) : 1;
        const hX = 685 - enterP * 345 + stepBack;
        g.save();
        g.globalAlpha = fadeOut;
        drawGroundShadow(g, hX, GROUND_Y, 44, 8);
        drawAvatar(g, "hunter", hX, GROUND_Y, 2.2, { dirRow: DIR_ROW.left, frameIdx: 1 });
        if (t >= 0.64) {
          drawRifleProp(g, hX - 24, GROUND_Y - 72, -1, -0.32, shot ? (t - shotT) / 0.24 : 0);
        }
        g.restore();

        if (shot && t < shotT + 0.16) {
          drawBulletTracer(g, hX - 72, GROUND_Y - 54, pX + 6, GROUND_Y - 24, (t - shotT) / 0.16, "#ff7852");
        }
        if (t >= 0.76 && t < 1.2) {
          drawCutInEyesStrip(g, (t - 0.76) / 0.44, {
            bg: "#210709",
            border: "#ff5c47",
            eyeColor: "#ff4757",
            style: "hunter",
            label: "ZDRADA PAKTU"
          });
          drawEyeGlint(g, hX - 8, GROUND_Y - 118, 28, "#ff4d5a", (t - 0.76) / 0.44);
        }
      } else if (id === "ending_kapturek_karmazyn_pozeraczka") {
        // === 7. KORONACJA POŻERACZKI — WEJŚCIE DO CHATKI BABCI, ROZBITE OKULARY, OCZY W OKNIE ===
        drawForestSilhouettes(g, t, "crimson", 5);
        const enterP = easeOutCubic(t / 0.42);
        const slashT = 1.2;
        const slamT = 1.54;
        const slashed = t >= slashT;
        const slammed = t >= slamT;

        if (t >= 0.56) fireCue("glint", () => playCue && playCue("glint"));
        if (slashed) {
          fireCue("slash", () => {
            impact({ shake: 16, flash: 0.86, flashColor: "#ff2947", hitstop: 0.075, sfx: "slash" });
            spawnParticles({
              x: 392,
              y: 168,
              count: 34,
              colors: ["#a8132b", "#e62e4b", "#590915"],
              speedMin: 60,
              speedMax: 245,
              gravity: 390
            });
          });
        }
        if (slammed) {
          fireCue("slam", () => {
            impact({ shake: 13, flash: 0.48, flashColor: "#24040a", hitstop: 0.045, sfx: "door_slam" });
            if (playCue) playCue("shatter");
          });
        }

        const doorOpen = !slammed ? 0.75 : Math.max(0, 0.75 - (t - slamT) * 5);
        const winMode = !slammed ? "warm" : t < slamT + 0.35 ? "dark" : "eyes";
        drawDetailedCottage(g, 420, GROUND_Y, {
          scale: 1.05,
          doorOpen,
          windowMode: winMode,
          showGrandmaInDoor: !slashed,
          showYellowSign: true,
          t
        });

        // Przerażony Myśliwy ucieka w lewo!
        const fleeP = clamp01((t - 0.25) / 0.72);
        const hX = 160 - fleeP * 215;
        if (hX > -55) {
          drawAvatar(g, "hunter", hX, GROUND_Y, 2.0, { dirRow: DIR_ROW.left, frameIdx: Math.floor(t * 10) % 4 });
        }

        // Pożeraczka w wilczym futrze z zakrwawionym nożem wchodzi po schodkach
        if (!slammed) {
          const walkP = clamp01((t - 0.22) / 0.98);
          const kX = 135 + enterP * 90 + walkP * 155;
          drawGroundShadow(g, kX, GROUND_Y, 48, 9);
          drawAvatar(g, "kapturekWolf", kX, GROUND_Y, 2.3, { dirRow: DIR_ROW.right, frameIdx: Math.floor(t * 6) % 4 });
          drawKnifeProp(g, kX + 36, GROUND_Y - 58, slashed ? 0.7 : -0.45);
          if (t >= 0.56 && t < 1.1) {
            drawCutInEyesStrip(g, (t - 0.56) / 0.54, {
              bg: "#21050d",
              border: "#ff3352",
              eyeColor: "#ff2442",
              style: "kapturek",
              label: "POŻERACZKA"
            });
          }
        } else {
          // Rozbite okulary Babci wylatują na schodki w plamę krwi
          const gp = clamp01((t - slamT) / 0.42);
          drawBloodPool(g, 412, GROUND_Y - 2, 74, 9, gp);
          drawBrokenGlassesProp(g, 418 - gp * 38, GROUND_Y - 30 - Math.sin(gp * Math.PI) * 28 + gp * 24, -gp * 2.1);
        }

        if (t >= slashT && t < slashT + 0.55) {
          drawClawSlashSet(g, 408, 158, (t - slashT) / 0.55, "#ff2442", false);
        }
      } else if (id === "ending_kapturek_karmazyn_wolnosc_wilka") {
        // === 8. WOLNOŚĆ BESTII — WYSTRZAŁ W CHATCE, ROZBITE OKNO I WILK POD KSIĘŻYCEM ===
        drawForestSilhouettes(g, t, "crimson", 16);
        // Wielki krwawy księżyc po lewej
        drawPixelHalo(g, 132, 106, 56, "rgba(224, 48, 72, 0.25)");
        drawPixelHalo(g, 132, 106, 34, "#e0465a");

        const shotT = 1.22;
        const shot = t >= shotT;
        if (t >= 0.58) fireCue("glint", () => playCue && playCue("glint"));
        if (shot) {
          fireCue("insideShot", () => {
            impact({ shake: 16, flash: 0.82, flashColor: "#ff7242", hitstop: 0.07, sfx: "gunshot" });
            if (playCue) playCue("shatter");
            spawnParticles({
              x: 472,
              y: 164,
              count: 34,
              colors: ["#ffba52", "#9bd4f0", "#ffffff", "#d94356"],
              speedMin: 70,
              speedMax: 240,
              gravity: 340
            });
          });
        }

        const doorOpen = t < 0.92 ? Math.sin(clamp01(t / 0.92) * Math.PI) * 0.85 : 0;
        const winMode = !shot ? "warm" : t < shotT + 0.2 ? "flash" : "broken";
        drawDetailedCottage(g, 424, GROUND_Y, {
          scale: 1.04,
          doorOpen,
          windowMode: winMode,
          showGrandmaInDoor: t < 0.72,
          t
        });

        if (shot && t > shotT + 0.22) {
          drawBrokenGlassesProp(g, 424, GROUND_Y - 5, 0.35);
        }

        // Myśliwy wchodzi do chatki
        if (t < 0.95) {
          const walkIn = clamp01(t / 0.9);
          const hX = 290 + walkIn * 125;
          g.save();
          g.globalAlpha = 1 - clamp01((walkIn - 0.72) / 0.28);
          drawAvatar(g, "hunter", hX, GROUND_Y, 2.05, { dirRow: DIR_ROW.right, frameIdx: Math.floor(t * 7) % 4 });
          g.restore();
        }

        // Gracz po lewej otwiera ręką drogę Wilkowi
        drawAvatar(g, "playerProlog", 224, GROUND_Y, 2.05, { phase: 0 });

        // Uwolniony Wilk zrywa się do galopu w stronę krwawego księżyca!
        const runP = clamp01((t - 0.32) / 1.45);
        const wX = 258 - runP * 172;
        const hopY = runP < 1 ? Math.abs(Math.sin(t * 12)) * 14 : 0;
        drawGroundShadow(g, wX, GROUND_Y, 50, 8);
        drawAvatar(g, "wolf", wX, GROUND_Y - hopY, 2.15, { dirRow: DIR_ROW.left, frameIdx: Math.floor(t * 11) % 4 });
        if (t >= 0.58 && t < 1.08) {
          drawEyeGlint(g, wX - 40, GROUND_Y - 84 - hopY, 26, "#ffdb78", (t - 0.58) / 0.5);
        }
      } else if (id === "ending_kapturek_pakt_z_wilkiem") {
        // === 9. PRZYSIĘGA WILKA — ATAK WILKA NA MYŚLIWEGO I CHYBIONY STRZAŁ W NIEBO ===
        drawForestSilhouettes(g, t, "blue", 12);
        const enterP = easeOutCubic(t / 0.4);
        const strikeT = 1.12;
        const struck = t >= strikeT;

        if (t >= 0.5) fireCue("glint", () => playCue && playCue("glint"));
        if (struck) {
          fireCue("wolfStrike", () => {
            impact({ shake: 19, flash: 0.9, flashColor: "#7cd6ff", hitstop: 0.08, sfx: "slash" });
            if (playCue) playCue("gunshot");
            spawnParticles({
              x: 432,
              y: 158,
              count: 44,
              colors: ["#b51832", "#e63550", "#82ddff", "#ffe28a"],
              speedMin: 80,
              speedMax: 280,
              gravity: 390
            });
          });
        }

        const pX = -40 + enterP * 195;
        drawGroundShadow(g, pX, GROUND_Y, 42, 8);
        drawAvatar(g, "playerProlog", pX, GROUND_Y, 2.1, { phase: 0 });

        // Porzucona czerwona wstążka i koszyk po Kapturku
        g.fillStyle = "#b82438";
        g.fillRect(216, GROUND_Y - 8, 28, 6);
        g.fillStyle = "#e64359";
        g.fillRect(226, GROUND_Y - 11, 14, 5);
        drawBasketProp(g, 262, GROUND_Y - 8, -0.55);

        let wX = 165 + enterP * 105;
        let wY = GROUND_Y;
        if (t >= 0.88 && t < 1.32) {
          const jP = clamp01((t - 0.88) / 0.44);
          wX = 270 + jP * 195;
          wY = GROUND_Y - Math.sin(jP * Math.PI) * 64;
        } else if (t >= 1.32) {
          const backP = easeOutCubic((t - 1.32) / 0.55);
          wX = 465 - backP * 215;
        }

        const hX = 685 - enterP * 245;
        if (!struck) {
          drawGroundShadow(g, hX, GROUND_Y, 44, 8);
          drawAvatar(g, "hunter", hX, GROUND_Y, 2.18, { dirRow: DIR_ROW.left, frameIdx: 1 });
          drawRifleProp(g, hX - 24, GROUND_Y - 72, -1, 0, 0);
        } else {
          const fallP = easeOutCubic((t - strikeT) / 0.45);
          drawBloodPool(g, hX + 12, GROUND_Y - 2, 92, 10, fallP);
          if (t < strikeT + 0.24) {
            drawRifleProp(g, hX - 18, GROUND_Y - 86, -1, 1.35, (t - strikeT) / 0.24);
            drawBulletTracer(g, hX - 12, GROUND_Y - 125, hX - 2, 36, (t - strikeT) / 0.24);
          }
          g.save();
          g.translate(Math.round(hX + fallP * 28), Math.round(GROUND_Y - 12 + fallP * 10));
          g.rotate(fallP * 1.52);
          drawAvatar(g, "hunter", 0, 0, 2.1, { dirRow: DIR_ROW.left, frameIdx: 1 });
          g.restore();
        }

        drawGroundShadow(g, wX, GROUND_Y, 54, 9);
        const wolfDir = t >= 1.32 && t < 1.85 ? DIR_ROW.left : DIR_ROW.right;
        drawAvatar(g, "wolf", wX, wY, 2.25, { dirRow: wolfDir, frameIdx: t >= 0.88 && t < 1.85 ? Math.floor(t * 10) % 4 : 0 });

        if (t >= 0.5 && t < 0.92) {
          drawCutInEyesStrip(g, (t - 0.5) / 0.42, {
            bg: "#081726",
            border: "#7cd8ff",
            eyeColor: "#9ee8ff",
            style: "wolf",
            label: "PRZYSIĘGA WILKA"
          });
        }
        if (t >= strikeT - 0.03 && t < strikeT + 0.6) {
          drawClawSlashSet(g, 430, 152, (t - (strikeT - 0.03)) / 0.63, "#5ecbff", true);
        }
      } else if (id === "ending_kapturek_blekit_prawda") {
        // === 12. BŁĘKITNA PRAWDA — ZERWANIE NICI MARIONETKI I ROZTRZASKANIE ŻÓŁTEGO ZNAKU ===
        drawForestSilhouettes(g, t, "blue", 5);
        const enterP = easeOutCubic(t / 0.42);
        const shatterT = 1.18;
        const shattered = t >= shatterT;

        if (t >= 0.52) fireCue("glint", () => playCue && playCue("glint"));
        if (shattered) {
          fireCue("shatter", () => {
            impact({ shake: 18, flash: 0.96, flashColor: "#c2f0ff", hitstop: 0.085, sfx: "shatter" });
            spawnParticles({
              x: 320,
              y: 108,
              count: 58,
              colors: ["#f5cf64", "#fff0a8", "#7cd8ff", "#ffffff"],
              speedMin: 80,
              speedMax: 300,
              sizeMin: 3,
              sizeMax: 6,
              gravity: 165,
              bounceY: 224
            });
          });
        }

        drawDetailedCottage(g, 320, GROUND_Y, { scale: 0.96, doorOpen: 0.45, windowMode: "warm", showYellowSign: !shattered, t });

        const pX = -30 + enterP * 222;
        const gX = 670 - enterP * 234;
        drawAvatar(g, "playerProlog", pX, GROUND_Y, 2.02, { phase: 0 });
        drawAvatar(g, "grandma", gX, GROUND_Y, 1.96, { flipX: true, phase: 0.25 });
        if (ctxInfo.permanentWolf) {
          drawAvatar(g, "wolf", pX + 86, GROUND_Y, 1.78, { dirRow: DIR_ROW.right, frameIdx: 0 });
        }

        // Złote nici marionetki spływające z Żółtego Znaku do postaci -> rwą się w chwili Prawdy!
        if (!shattered) {
          const strain = clamp01((t - 0.5) / 0.65);
          g.save();
          g.strokeStyle = strain > 0.5 ? "#9ee8ff" : "rgba(242, 200, 91, 0.55)";
          g.lineWidth = 1.5;
          const targets = [pX, gX, 320];
          targets.forEach((tx, idx) => {
            g.beginPath();
            g.moveTo(320, 108);
            const midJitter = strain * Math.sin(t * 45 + idx * 2) * 8;
            g.lineTo(tx + midJitter, GROUND_Y - 82);
            g.stroke();
          });
          g.restore();

          const vib = t > 0.5 ? (Math.random() - 0.5) * 7 * strain : 0;
          drawPixelHalo(g, 320, 108, Math.round(62 + strain * 58), "rgba(110, 212, 255, 0.28)");
          drawYellowSignSymbol(g, 320 + vib, 108 + vib, 1.38, 0.96, strain);
          if (t >= 0.52) {
            drawEyeGlint(g, 320, 108, 48, "#9ee8ff", (t - 0.52) / 0.66);
          }
        } else {
          // Podwójny błękitny pierścień rozdartej zasłony
          const ringP = clamp01((t - shatterT) / 0.8);
          g.save();
          g.strokeStyle = "#9ee8ff";
          g.lineWidth = Math.max(1, Math.round(6 * (1 - ringP)));
          g.globalAlpha = 1 - ringP;
          g.beginPath();
          g.arc(320, 108, 20 + ringP * 235, 0, Math.PI * 2);
          g.stroke();
          g.restore();
        }
      } else if (id === "ofiarowanie_kruka") {
        // === KSIĘGA II: OFIARA Z KRUKA OKRUCHÓW DLA JASIA PRZY KLATCE ===
        drawBoneForestSilhouettes(g, t, "crimson");
        const enterP = easeOutCubic(t / 0.42);
        const biteT = 1.12;
        const bitten = t >= biteT;

        if (t >= 0.54) fireCue("glint", () => playCue && playCue("glint"));
        if (bitten) {
          fireCue("crowBite", () => {
            impact({ shake: 16, flash: 0.84, flashColor: "#ff3855", hitstop: 0.075, sfx: "bite" });
            spawnParticles({
              x: 324,
              y: 174,
              count: 38,
              colors: ["#181a26", "#384366", "#f5efe0", "#b81a34"],
              speedMin: 55,
              speedMax: 240,
              sizeMin: 3,
              sizeMax: 6,
              gravity: 130
            });
          });
        }

        // Zardzewiała klatka w tle po prawej
        g.fillStyle = "#26212c";
        g.fillRect(430, 96, 98, 124);
        g.fillStyle = "#110d17";
        g.fillRect(438, 104, 82, 114);
        for (let rx = 446; rx <= 512; rx += 16) {
          g.fillStyle = "#595066";
          g.fillRect(rx, 98, 4, 120);
        }

        const pX = -40 + enterP * 218;
        drawGroundShadow(g, pX, GROUND_Y, 44, 8);
        drawAvatar(g, "playerProlog", pX, GROUND_Y, 2.15, { phase: 0 });

        if (!bitten) {
          const hop = Math.abs(Math.sin(t * 10)) * 12;
          drawGroundShadow(g, 320, GROUND_Y, 24, 6);
          drawAvatar(g, "kruk", 320, GROUND_Y - hop, 1.55, { dirRow: DIR_ROW.right, frameIdx: Math.floor(t * 10) % 4 });
          } else {
          drawBloodPool(g, 326, GROUND_Y - 2, 74, 9, (t - biteT) / 0.5);
        }

        let jX = 680 - enterP * 226;
        if (t >= 0.88 && !bitten) jX -= easeInCubic((t - 0.88) / 0.24) * 112;
        else if (bitten) jX = 342 + easeOutCubic((t - biteT) / 0.7) * 54;
        drawGroundShadow(g, jX, GROUND_Y, 38, 8);
        drawAvatar(g, "jas", jX, GROUND_Y, 2.35, { dirRow: DIR_ROW.left, frameIdx: 1 });

        if (t >= 0.54 && t < 1.04) {
          drawCutInEyesStrip(g, (t - 0.54) / 0.5, {
            bg: "#210710",
            border: "#ff5c72",
            eyeColor: "#f0d88c",
            style: "kapturek",
            label: "GŁÓD JASIA"
          });
        }
        if (t >= biteT - 0.12 && t < biteT + 0.58) {
          drawClawSlashSet(g, 326, 170, (t - (biteT - 0.12)) / 0.7, "#ff2e4c", false);
        }
      } else if (id === "zrosniecie_blizniat") {
        // === KSIĘGA II: ZROŚNIĘCIE JASIA I MAŁGOSI W BLIŹNIĘTA Z PIERNIKA ===
        drawBoneForestSilhouettes(g, t, "crimson");
        const mergeT = 1.18;
        const merged = t >= mergeT;

        if (t >= 0.52) fireCue("glint", () => playCue && playCue("glint"));
        if (merged) {
          fireCue("merge", () => {
            impact({ shake: 19, flash: 0.92, flashColor: "#ff3b5c", hitstop: 0.085, sfx: "fur_drape" });
            if (playCue) playCue("slash");
            spawnParticles({
              x: 320,
              y: 162,
              count: 48,
              colors: ["#592112", "#8f5324", "#efe6d5", "#c91c36"],
              speedMin: 70,
              speedMax: 270,
              sizeMin: 3,
              sizeMax: 7,
              gravity: 320
            });
          });
        }

        drawBloodPool(g, 320, GROUND_Y - 2, merged ? 150 : 88, 13, clamp01(t / 1.2));

        if (!merged) {
          const pullP = easeInOutQuad(clamp01(t / mergeT));
          const mX = 160 + pullP * 135;
          const jX = 480 - pullP * 135;
          // Wrzący karmel podnoszący się między rodzeństwem
          const boilH = Math.round(pullP * 76);
          g.fillStyle = "#4f1a0e";
          g.fillRect(284, GROUND_Y - boilH, 72, boilH);
          g.fillStyle = "#b81a34";
          g.fillRect(306, GROUND_Y - Math.round(boilH * 0.8), 28, Math.round(boilH * 0.8));

          drawAvatar(g, "malgosia", mX, GROUND_Y, 2.35, { dirRow: DIR_ROW.right, frameIdx: Math.floor(t * 7) % 4 });
          drawAvatar(g, "jas", jX, GROUND_Y, 2.35, { dirRow: DIR_ROW.left, frameIdx: Math.floor(t * 7) % 4 });

          if (t >= 0.52) {
            drawCutInEyesStrip(g, (t - 0.52) / 0.64, {
              bg: "#26080f",
              border: "#ff4764",
              eyeColor: "#ff2e4c",
              style: "kapturek",
              label: "JEDEN GŁÓD"
            });
          }
        } else {
          const dT = t - mergeT;
          const riseScale = 2.0 + easeOutBack(clamp01(dT / 0.5)) * 0.45;
          drawPixelHalo(g, 320, 148, 126, "rgba(196, 26, 52, 0.28)");
          drawGroundShadow(g, 320, GROUND_Y, 68, 11);
          drawAvatar(g, "bliznieta", 320, GROUND_Y, riseScale, { phase: 0 });
          if (dT >= 0.35 && dT < 1.0) {
            drawEyeGlint(g, 296, 114, 24, "#ff2947", (dT - 0.35) / 0.65);
            drawEyeGlint(g, 344, 114, 24, "#ff2947", (dT - 0.35) / 0.65);
          }
        }
      } else if (id === "objawienie_czarownicy") {
        // === KSIĘGA II: DUCH CZAROWNICY OTWIERA STARY PIEC I WRĘCZA KLUCZ ===
        drawBoneForestSilhouettes(g, t, "blue");
        const enterP = easeOutCubic(t / 0.42);
        const revealT = 1.05;
        const revealed = t >= revealT;

        if (t >= 0.52) fireCue("glint", () => playCue && playCue("glint"));
        if (revealed) {
          fireCue("witchReveal", () => {
            impact({ shake: 12, flash: 0.78, flashColor: "#9ee8ff", hitstop: 0.06, sfx: "seal" });
            spawnParticles({
              x: 360,
              y: 158,
              count: 34,
              colors: ["#7cd8ff", "#ff8c42", "#f2c85b", "#cfd8eb"],
              speedMin: 45,
              speedMax: 195,
              gravity: -35,
              bounceY: null
            });
          });
        }

        drawGingerbreadCathedral(g, 412, GROUND_Y, {
          scale: 0.88,
          furnaceOpen: revealed ? clamp01((t - revealT) / 0.45) : 0,
          furnaceMode: revealed ? "blue" : "fire",
          showYellowSign: true,
          t
        });

        drawAvatar(g, "playerProlog", -30 + enterP * 208, GROUND_Y, 2.08, { phase: 0 });
        const floatY = Math.sin(t * 4) * 6;
        drawPixelHalo(g, 292, 152 + floatY, 44, "rgba(110, 212, 255, 0.22)");
        drawAvatar(g, "czarownica", 292, GROUND_Y - 10 + floatY, 2.15, { phase: 0 });

        if (revealed) {
          const kp = clamp01((t - revealT) / 0.65);
          drawYellowSignSymbol(g, 412, 166, 0.72, 0.85, kp);
          drawBloodyKeyProp(g, 380 - kp * 135, 160 - Math.sin(kp * Math.PI) * 34, kp * 4, 1.3);
        }
      } else if (id === "ending_jas_karmazyn_pakt_drwala") {
        // === KSIĘGA II: PAKT SIEKIERY — RZEŹ DRWALA W KATEDRZE ===
        drawBoneForestSilhouettes(g, t, "crimson");
        drawGingerbreadCathedral(g, 395, GROUND_Y, { scale: 0.96, furnaceOpen: 0.4, furnaceMode: "fire", t });
        const enterP = easeOutCubic(t / 0.4);
        const chopT = 1.12;
        const chopped = t >= chopT;

        if (t >= 0.5) fireCue("glint", () => playCue && playCue("glint"));
        if (chopped) {
          fireCue("chop", () => {
            impact({ shake: 20, flash: 0.94, flashColor: "#ff334f", hitstop: 0.085, sfx: "slash" });
            spawnParticles({
              x: 375,
              y: 162,
              count: 46,
              colors: ["#b8142c", "#e6324d", "#8f5324", "#efe6d5"],
              speedMin: 80,
              speedMax: 290,
              gravity: 400
            });
          });
        }

        const dX = -40 + enterP * 265 + (chopped ? easeOutCubic((t - chopT) / 0.3) * 45 : 0);
        drawGroundShadow(g, dX, GROUND_Y, 48, 9);
        drawAvatar(g, "drwal", dX, GROUND_Y, 2.2, { dirRow: DIR_ROW.right, frameIdx: 1 });
        const axeAngle = t < 0.5 ? -0.4 : !chopped ? -1.25 : 1.1;
        drawAxeProp(g, dX + 34, GROUND_Y - 68, axeAngle);

        if (!chopped) {
          drawAvatar(g, "bliznieta", 408, GROUND_Y, 2.0, { phase: 0 });
        } else {
          const fallP = easeOutCubic((t - chopT) / 0.45);
          drawBloodPool(g, 408, GROUND_Y - 2, 118, 12, fallP);
          g.save();
          g.translate(Math.round(408 + fallP * 26), Math.round(GROUND_Y - 14 + fallP * 10));
          g.rotate(fallP * 1.48);
          drawAvatar(g, "bliznieta", 0, 0, 1.95, { phase: 0 });
          g.restore();
        }

        if (t >= 0.5 && t < 1.06) {
          drawCutInEyesStrip(g, (t - 0.5) / 0.56, {
            bg: "#21060b",
            border: "#ff475c",
            eyeColor: "#ff3b52",
            style: "hunter",
            label: "PAKT SIEKIERY"
          });
        }
        if (t >= chopT && t < chopT + 0.58) {
          drawClawSlashSet(g, 396, 152, (t - chopT) / 0.58, "#ff2442", false);
        }
      } else if (id === "ending_jas_karmazyn_uczta") {
        // === KSIĘGA II: KORONA GŁODU — UCZTA ZROŚNIĘTYCH BLIŹNIĄT ===
        drawBoneForestSilhouettes(g, t, "crimson");
        drawGingerbreadCathedral(g, 320, GROUND_Y, { scale: 1.02, furnaceOpen: 0.7, furnaceMode: "fire", t });
        const strikeT = 1.15;
        const struck = t >= strikeT;

        if (t >= 0.52) fireCue("glint", () => playCue && playCue("glint"));
        if (struck) {
          fireCue("feastStrike", () => {
            impact({ shake: 19, flash: 0.9, flashColor: "#ff2e4c", hitstop: 0.085, sfx: "slash" });
            if (playCue) playCue("bite");
            spawnParticles({
              x: 320,
              y: 162,
              count: 50,
              colors: ["#592112", "#b81a34", "#ff4764", "#efe6d5"],
              speedMin: 75,
              speedMax: 290,
              gravity: 340
            });
          });
        }

        const riseP = easeOutCubic(t / 0.55);
        drawBloodPool(g, 320, GROUND_Y - 2, struck ? 190 : 95, 14, clamp01(t / 1.1));
        drawPixelHalo(g, 320, 145, 130, "rgba(214, 34, 62, 0.28)");
        drawAvatar(g, "bliznieta", 320, GROUND_Y, 2.0 + riseP * 0.55, { phase: 0 });
        drawHalberdForkProp(g, 398, GROUND_Y - 62, struck ? 0.55 : -0.35);

        if (t >= 0.52 && t < 1.1) {
          drawCutInEyesStrip(g, (t - 0.52) / 0.58, {
            bg: "#24040c",
            border: "#ff3352",
            eyeColor: "#ff2442",
            style: "kapturek",
            label: "KORONA GŁODU"
          });
        }
        if (t >= strikeT && t < strikeT + 0.62) {
          drawClawSlashSet(g, 320, 148, (t - strikeT) / 0.62, "#ff2442", false);
        }
      } else if (id === "ending_jas_zlota_piec") {
        // === KSIĘGA II: ZŁOTA LEGENDA — WEPCHNIĘCIE DO ROZGRZANEGO PIECA ===
        drawBoneForestSilhouettes(g, t, "gold");
        const enterP = easeOutCubic(t / 0.42);
        const slamT = 1.18;
        const slammed = t >= slamT;

        if (t >= 0.54) fireCue("glint", () => playCue && playCue("glint"));
        if (slammed) {
          fireCue("ovenSlam", () => {
            impact({ shake: 17, flash: 0.88, flashColor: "#ffe08a", hitstop: 0.08, sfx: "door_slam" });
            if (playCue) playCue("seal");
            spawnParticles({
              x: 410,
              y: 172,
              count: 42,
              colors: ["#ff8c38", "#ffd966", "#fff4c2", "#d94356"],
              speedMin: 60,
              speedMax: 240,
              gravity: 210
            });
          });
        }

        const doorOpen = !slammed ? 0.92 : Math.max(0, 0.92 - (t - slamT) * 6);
        drawGingerbreadCathedral(g, 410, GROUND_Y, {
          scale: 1.05,
          furnaceOpen: doorOpen,
          furnaceMode: "fire",
          t
        });

        // Gracz wpycha Bliźnięta w otwartą paszczę pieca!
        const pushP = clamp01((t - 0.65) / 0.52);
        const pX = -30 + enterP * 255 + pushP * 54;
        drawGroundShadow(g, pX, GROUND_Y, 44, 8);
        drawAvatar(g, "playerProlog", pX, GROUND_Y, 2.1, { phase: 0 });

        if (!slammed) {
          const bX = 330 + pushP * 85;
          drawAvatar(g, "bliznieta", bX, GROUND_Y, 2.0 - pushP * 0.4, { phase: 0 });
        } else {
          // Złota fala domknięcia legendy + biały Ząb Jasia na ziemi
          const rp = clamp01((t - slamT) / 0.85);
          g.save();
          g.strokeStyle = "#ffe08a";
          g.lineWidth = Math.max(1, Math.round(5 * (1 - rp)));
          g.globalAlpha = 1 - rp;
          g.beginPath();
          g.arc(410, 175, 18 + rp * 190, 0, Math.PI * 2);
          g.stroke();
          g.restore();
          drawWolfFangProp(g, 336, GROUND_Y - 6, 0.6);
        }
      } else if (id === "ending_jas_blekit_prawda") {
        // === KSIĘGA II: BŁĘKITNA PRAWDA — ZGASZENIE PIECA, ROZDZIELENIE BLIŹNIĄT I ROZBICIE ZNAKU ===
        drawBoneForestSilhouettes(g, t, "blue");
        const enterP = easeOutCubic(t / 0.42);
        const shatterT = 1.18;
        const shattered = t >= shatterT;

        if (t >= 0.52) fireCue("glint", () => playCue && playCue("glint"));
        if (shattered) {
          fireCue("book2Shatter", () => {
            impact({ shake: 18, flash: 0.96, flashColor: "#c2f0ff", hitstop: 0.085, sfx: "shatter" });
            spawnParticles({
              x: 320,
              y: 104,
              count: 58,
              colors: ["#f5cf64", "#fff0a8", "#7cd8ff", "#ffffff"],
              speedMin: 80,
              speedMax: 300,
              sizeMin: 3,
              sizeMax: 6,
              gravity: 165,
              bounceY: 224
            });
          });
        }

        drawGingerbreadCathedral(g, 320, GROUND_Y, {
          scale: 0.96,
          furnaceOpen: 0.5,
          furnaceMode: shattered ? "blue" : "fire",
          showYellowSign: !shattered,
          t
        });

        const pX = -30 + enterP * 195;
        drawAvatar(g, "playerProlog", pX, GROUND_Y, 2.0, { phase: 0 });
        if (ctxInfo.permanentWolf) {
          drawAvatar(g, "wolf", pX + 76, GROUND_Y, 1.75, { dirRow: DIR_ROW.right, frameIdx: 0 });
        }

        if (!shattered) {
          drawAvatar(g, "bliznieta", 442, GROUND_Y, 1.95, { phase: 0 });
          const strain = clamp01((t - 0.5) / 0.65);
          const vib = t > 0.5 ? (Math.random() - 0.5) * 7 * strain : 0;
          drawPixelHalo(g, 320, 104, Math.round(62 + strain * 56), "rgba(110, 212, 255, 0.28)");
          drawYellowSignSymbol(g, 320 + vib, 104 + vib, 1.38, 0.96, strain);
          drawBloodyKeyProp(g, pX + 40, GROUND_Y - 78, -0.3, 1.25);
        } else {
          // Bliźnięta rozdzielają się na Jasia i Małgosię w błękitnym blasku!
          const sepP = easeOutCubic((t - shatterT) / 0.6);
          drawAvatar(g, "malgosia", 422 - sepP * 36, GROUND_Y, 2.0, { dirRow: DIR_ROW.down, frameIdx: 1 });
          drawAvatar(g, "jas", 464 + sepP * 42, GROUND_Y, 2.0, { dirRow: DIR_ROW.down, frameIdx: 1 });
          const ringP = clamp01((t - shatterT) / 0.8);
          g.save();
          g.strokeStyle = "#9ee8ff";
          g.lineWidth = Math.max(1, Math.round(6 * (1 - ringP)));
          g.globalAlpha = 1 - ringP;
          g.beginPath();
          g.arc(320, 104, 20 + ringP * 235, 0, Math.PI * 2);
          g.stroke();
          g.restore();
        }
      } else {
        // === 10 & 11. ZŁOTA LEGENDA (wariant "strzal" — strzał w Wilka / wariant "koszyk" — złota pieczęć) ===
        const isShotVariant = variant === "strzal";
        drawForestSilhouettes(g, t, "gold", 6);
        const enterP = easeOutCubic(t / 0.42);
        const climaxT = 1.12;
        const climax = t >= climaxT;

        if (isShotVariant) {
          if (t >= 0.48) fireCue("cock", () => playCue && playCue("cock"));
          if (climax) {
            fireCue("goldShot", () => {
              impact({ shake: 17, flash: 0.9, flashColor: "#ffe8a3", hitstop: 0.08, sfx: "gunshot" });
              spawnParticles({
                x: 420,
                y: 162,
                count: 38,
                colors: ["#b51932", "#f5cf64", "#d93b50", "#fff2c2"],
                speedMin: 60,
                speedMax: 255,
                gravity: 360
              });
            });
          }

          const doorOpen = climax ? Math.max(0, 0.6 - (t - climaxT) * 0.9) : 0.6;
          drawDetailedCottage(g, 320, GROUND_Y, { scale: 0.96, doorOpen, windowMode: "warm", showGrandmaInDoor: !climax, t });

          const recoil = climax ? Math.max(0, 1 - (t - climaxT) / 0.25) * 16 : 0;
          const fadeHunter = climax && t > climaxT + 0.85 ? 1 - clamp01((t - climaxT - 0.85) / 0.9) : 1;
          const hX = -40 + enterP * 234 - recoil;
          g.save();
          g.globalAlpha = fadeHunter;
          drawGroundShadow(g, hX, GROUND_Y, 44, 8);
          drawAvatar(g, "hunter", hX, GROUND_Y, 2.15, { dirRow: DIR_ROW.right, frameIdx: 1 });
          drawRifleProp(g, hX + 26, GROUND_Y - 72, 1, 0, climax ? (t - climaxT) / 0.22 : 0);
          g.restore();

          if (climax && t < climaxT + 0.16) {
            drawBulletTracer(g, hX + 78, GROUND_Y - 72, 428, GROUND_Y - 62, (t - climaxT) / 0.16);
          }

          const wX = 685 - enterP * 242;
          if (!climax) {
            drawGroundShadow(g, wX, GROUND_Y, 54, 9);
            drawAvatar(g, "wolf", wX, GROUND_Y, 2.22, { dirRow: DIR_ROW.left, frameIdx: Math.floor(t * 9) % 4 });
          } else {
            const fallP = easeOutCubic((t - climaxT) / 0.45);
            drawBloodPool(g, wX + 18, GROUND_Y - 2, 92, 10, fallP);
            g.save();
            g.translate(Math.round(wX + fallP * 24), Math.round(GROUND_Y - 12 + fallP * 10));
            g.rotate(fallP * 1.48);
            drawAvatar(g, "wolf", 0, 0, 2.1, { dirRow: DIR_ROW.left, frameIdx: 0 });
            g.restore();
            // Upuszczony Kieł Wilka
            drawWolfFangProp(g, wX - 36, GROUND_Y - 6, 0.55);
          }

          if (t >= 0.52 && t < 1.06) {
            drawCutInEyesStrip(g, (t - 0.52) / 0.54, {
              bg: "#211608",
              border: "#ffd97d",
              eyeColor: "#ffdb78",
              style: "hunter",
              label: "STRZAŁ LEGENDY"
            });
          }
        } else {
          // Złote domknięcie koszykiem u progu Babci
          if (t >= 0.54) fireCue("glint", () => playCue && playCue("glint"));
          if (climax) {
            fireCue("goldSeal", () => {
              impact({ shake: 9, flash: 0.72, flashColor: "#ffe8a3", hitstop: 0.05, sfx: "seal" });
              spawnParticles({
                x: 320,
                y: 170,
                count: 36,
                colors: ["#ffd97d", "#fff2bf", "#d9a23b"],
                speedMin: 45,
                speedMax: 195,
                gravity: 100
              });
            });
          }

          const doorOpen = climax ? Math.max(0, 0.7 - (t - climaxT) * 1.4) : 0.7;
          drawDetailedCottage(g, 320, GROUND_Y, { scale: 1.02, doorOpen, windowMode: "warm", showGrandmaInDoor: true, t });
          drawAvatar(g, "grandma", -30 + enterP * 268, GROUND_Y, 1.95, { phase: 0.2 });
          drawAvatar(g, "kapturek", 670 - enterP * 266, GROUND_Y, 2.0, { dirRow: DIR_ROW.down_left, frameIdx: 1 });

          const dropP = easeOutBack(clamp01((t - 0.32) / 0.65));
          drawBasketProp(g, 320, 114 + dropP * 96, 0);

          if (climax) {
            const ringP = clamp01((t - climaxT) / 0.85);
            g.save();
            g.strokeStyle = "#ffe08a";
            g.lineWidth = Math.max(1, Math.round(5 * (1 - ringP)));
            g.globalAlpha = 1 - ringP;
            g.beginPath();
            g.arc(320, 182, 16 + ringP * 195, 0, Math.PI * 2);
            g.stroke();
            g.restore();

            // Złowrogie czerwone ślepia czające się w cieniu sosen po lewej
            if (t > climaxT + 0.42) {
              const blink = clamp01((t - climaxT - 0.42) / 0.35);
              g.save();
              g.globalAlpha = blink;
              g.fillStyle = "#ff3b5c";
              g.fillRect(62, 152, 6, 3);
              g.fillRect(74, 152, 6, 3);
              g.restore();
            }
          }
        }
      }

      // 3. Cząsteczki pixel-artowe
      for (const p of state.particles) {
        g.globalAlpha = clamp01(p.life / Math.max(0.01, p.maxLife * 0.45));
        g.fillStyle = p.color;
        g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      g.globalAlpha = 1;

      g.restore();

      // 4. Błysk uderzenia (Among Us impact flash)
      if (state.flash > 0.01) {
        g.save();
        g.globalAlpha = clamp01(state.flash);
        g.fillStyle = state.flashColor;
        g.fillRect(0, 0, w, h);
        g.restore();
      }
    }

    return {
      state,
      start,
      stop,
      replay,
      update,
      render
    };
  }

  global.CutsceneAnimations = { createCutsceneEngine };
})(typeof window !== "undefined" ? window : globalThis);
