// ============================================================================
// KSIĘGA II — JAŚ I MAŁGOSIA (Grzech: Nieumiarkowanie / Głód)
// Mapa: Bagna Melasy, Las Wybielonych Kości, Ruiny Pieca i Katedra z Piernika
// ============================================================================
(function (global) {
  function createBook2Module(deps) {
    const {
      ctx,
      VIEW_W,
      VIEW_H,
      PERSP_Y_SCALE,
      DIR_ROW,
      AVATAR_SPECS,
      vectorToDirRow,
      createRng,
      player,
      camera,
      globalState,
      itemIcons,
      snapCamera,
      resetPlayerTrail,
      activateFollower,
      updateFollower,
      drawAvatar,
      drawPlayerWorld,
      drawGroundShadow,
      drawPixelHalo,
      drawSpeechBubble,
      drawInteractPrompt,
      rect,
      openModal,
      closeModal,
      openSceneCutscene,
      playOrbTrophySound,
      playVoiceGreeting,
      setBgmTrack,
      enterLibrary,
      updateHud,
      setActiveBubble,
      getActiveBubble,
      getTypeState,
      isModalOpen,
      isCutsceneOpen,
      getAnimTime
    } = deps;

    const B2_W = 4480;
    const B2_H = 2816;

    // Organiczny graf Bagien Melasy i Lasu Wybielonych Kości
    const B2_NODES = {
      start:     { x: 460,  y: 440  },
      clearing1: { x: 1180, y: 600  },
      clearing2: { x: 3560, y: 580  },
      clearing3: { x: 1100, y: 2240 },
      cage:      { x: 2420, y: 780  },
      furnace:   { x: 2040, y: 2140 },
      center:    { x: 2240, y: 1410 },
      cathedral: { x: 3920, y: 2300 },
      nA:        { x: 1220, y: 1200 },
      nB:        { x: 1840, y: 920  },
      nC:        { x: 3060, y: 1080 },
      nD:        { x: 1580, y: 1680 },
      nE:        { x: 2920, y: 1740 },
      nF:        { x: 3560, y: 1460 },
      nG:        { x: 2980, y: 2280 }
    };

    const B2_EDGES = [
      ["start", "clearing1", 0.14],
      ["start", "nA", -0.16],
      ["clearing1", "nB", 0.12],
      ["nB", "cage", -0.12],
      ["cage", "clearing2", 0.14],
      ["clearing2", "nC", -0.15],
      ["nC", "nF", 0.12],
      ["nA", "center", 0.1],
      ["nB", "center", -0.12],
      ["nC", "center", 0.14],
      ["center", "nD", -0.12],
      ["center", "nE", 0.12],
      ["nA", "nD", -0.14],
      ["nD", "clearing3", 0.15],
      ["clearing3", "furnace", -0.12],
      ["nD", "furnace", 0.14],
      ["furnace", "nG", -0.1],
      ["nE", "nG", 0.14],
      ["nE", "nF", -0.12],
      ["nF", "cathedral", 0.16],
      ["nG", "cathedral", -0.12]
    ];

    const B2_GLADES = [
      { id: "start",     x: 460,  y: 440,  rx: 250, ry: 200, kind: "start",     zone: "Próg Bagien Melasy" },
      { id: "clearing1", x: 1180, y: 600,  rx: 240, ry: 185, kind: "clearing",  zone: "Polana Okruchów I" },
      { id: "clearing2", x: 3560, y: 580,  rx: 245, ry: 190, kind: "clearing",  zone: "Polana Okruchów II" },
      { id: "clearing3", x: 1100, y: 2240, rx: 245, ry: 190, kind: "clearing",  zone: "Polana Okruchów III" },
      { id: "cage",      x: 2420, y: 780,  rx: 250, ry: 195, kind: "cage",      zone: "Polana Zardzewiałej Klatki" },
      { id: "furnace",   x: 2040, y: 2140, rx: 260, ry: 200, kind: "furnace",   zone: "Ruiny Starego Pieca" },
      { id: "center",    x: 2240, y: 1410, rx: 270, ry: 215, kind: "center",    zone: "Rozdroże Lukru" },
      { id: "cathedral", x: 3920, y: 2300, rx: 350, ry: 270, kind: "cathedral", zone: "Katedra z Piernika" }
    ];

    const B2_CATHEDRAL = { x: 3960, y: 2180, rx: 142, ry: 82 };
    const B2_OLD_FURNACE = { x: 2040, y: 2060 };
    const B2_CAGE_POS = { x: 2450, y: 720 };

    // Rozlewiska ciemnej, lepkiej melasy (spowalniają krok poza ścieżkami z kości)
    const B2_MOLASSES_POOLS = [
      { x: 840,  y: 860,  rx: 135, ry: 88 },
      { x: 1520, y: 1040, rx: 145, ry: 95 },
      { x: 1920, y: 1320, rx: 120, ry: 82 },
      { x: 2640, y: 1380, rx: 145, ry: 92 },
      { x: 1620, y: 1960, rx: 140, ry: 90 },
      { x: 2540, y: 1960, rx: 155, ry: 98 },
      { x: 3260, y: 1640, rx: 145, ry: 92 },
      { x: 3440, y: 2040, rx: 130, ry: 85 }
    ];

    function buildTrails() {
      const trails = [];
      for (const [kA, kB, bend] of B2_EDGES) {
        const a = B2_NODES[kA];
        const b = B2_NODES[kB];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const cx = (a.x + b.x) / 2 + nx * len * bend;
        const cy = (a.y + b.y) / 2 + ny * len * bend;
        const pts = [];
        const steps = Math.max(12, Math.round(len / 44));
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const u = 1 - t;
          pts.push({
            x: u * u * a.x + 2 * u * t * cx + t * t * b.x,
            y: u * u * a.y + 2 * u * t * cy + t * t * b.y
          });
        }
        trails.push({ a: kA, b: kB, pts });
      }
      return trails;
    }

    const b2Trails = buildTrails();

    const b2Graph = {};
    for (const k of Object.keys(B2_NODES)) b2Graph[k] = [];
    for (const tr of b2Trails) {
      b2Graph[tr.a].push({ to: tr.b, pts: tr.pts });
      b2Graph[tr.b].push({ to: tr.a, pts: [...tr.pts].reverse() });
    }

    function distToSeg(px, py, ax, ay, bx, by) {
      const vx = bx - ax;
      const vy = by - ay;
      const l2 = vx * vx + vy * vy;
      if (l2 === 0) return Math.hypot(px - ax, py - ay);
      const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2));
      return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
    }

    function isOnBoneTrailOrGlade(x, y, pad = 0) {
      for (const g of B2_GLADES) {
        if (Math.hypot((x - g.x) / (g.rx + pad), (y - g.y) / (g.ry + pad)) <= 1.0) return true;
      }
      for (const tr of b2Trails) {
        for (let i = 0; i < tr.pts.length - 1; i++) {
          if (distToSeg(x, y, tr.pts[i].x, tr.pts[i].y, tr.pts[i + 1].x, tr.pts[i + 1].y) <= 58 + pad) {
            return true;
          }
        }
      }
      return false;
    }

    function isInMolasses(x, y) {
      for (const p of B2_MOLASSES_POOLS) {
        if (Math.hypot((x - p.x) / p.rx, (y - p.y) / p.ry) <= 1.0) return true;
      }
      return false;
    }

    // Generowanie drzew z wybielonych kości + przeszkód kolizyjnych
    function buildBoneTrees() {
      const rng = createRng(0xb00c2026);
      const trees = [];
      const minSpacing = 124;
      for (let attempt = 0; attempt < 2400; attempt++) {
        const x = 90 + rng() * (B2_W - 180);
        const y = 90 + rng() * (B2_H - 180);
        if (isOnBoneTrailOrGlade(x, y, 42)) continue;
        if (isInMolasses(x, y)) continue;
        let ok = true;
        for (const t of trees) {
          if (Math.hypot(x - t.x, y - t.y) < minSpacing) {
            ok = false;
            break;
          }
        }
        if (ok) {
          trees.push({
            x: Math.round(x),
            y: Math.round(y),
            variant: Math.floor(rng() * 3),
            scale: 0.9 + rng() * 0.35,
            r: 28
          });
        }
      }
      return trees;
    }

    const b2Trees = buildBoneTrees();

    // Pre-render tła Bagien Melasy i Lasu Wybielonych Kości (skala 1/2 -> 2240x1408 dla szybkości i ostrości pixel-art)
    function buildBook2Backdrop() {
      const sw = B2_W / 2;
      const sh = B2_H / 2;
      const c = document.createElement("canvas");
      c.width = sw;
      c.height = sh;
      const g = c.getContext("2d");
      g.imageSmoothingEnabled = false;
      const rng = createRng(0x521e1a5a);

      // Głębokie, mroczne podłoże bagienne
      g.fillStyle = "#120d14";
      g.fillRect(0, 0, sw, sh);

      // Plamy wilgotnego torfu i popiołu
      for (let i = 0; i < 650; i++) {
        const px = Math.floor(rng() * sw);
        const py = Math.floor(rng() * sh);
        const rw = 24 + Math.floor(rng() * 68);
        const rh = 14 + Math.floor(rng() * 38);
        g.fillStyle = i % 3 === 0 ? "#18111b" : i % 3 === 1 ? "#1b1416" : "#0e0a11";
        g.fillRect(px, py, rw, rh);
      }

      // Ścieżki wysypane białym popiołem i okruchami kości
      g.lineCap = "round";
      g.lineJoin = "round";
      for (const tr of b2Trails) {
        g.strokeStyle = "#2b2229";
        g.lineWidth = 66;
        g.beginPath();
        tr.pts.forEach((p, idx) => (idx === 0 ? g.moveTo(p.x / 2, p.y / 2) : g.lineTo(p.x / 2, p.y / 2)));
        g.stroke();

        g.strokeStyle = "#453a3d";
        g.lineWidth = 46;
        g.stroke();

        g.strokeStyle = "#615452";
        g.lineWidth = 22;
        g.stroke();
      }

      // Polany
      for (const gl of B2_GLADES) {
        g.fillStyle = gl.kind === "cathedral" ? "#3b2318" : gl.kind === "furnace" ? "#26232b" : "#382f33";
        g.beginPath();
        g.ellipse(gl.x / 2, gl.y / 2, gl.rx / 2, gl.ry / 2, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = gl.kind === "cathedral" ? "#54321e" : "#4f4446";
        g.beginPath();
        g.ellipse(gl.x / 2, gl.y / 2, gl.rx * 0.38, gl.ry * 0.38, 0, 0, Math.PI * 2);
        g.fill();
      }

      // Drobne białe okruchy kości rozsypane wzdłuż ścieżek
      for (const tr of b2Trails) {
        for (const p of tr.pts) {
          for (let k = 0; k < 3; k++) {
            const ox = (rng() - 0.5) * 34;
            const oy = (rng() - 0.5) * 34;
            g.fillStyle = k === 0 ? "#d9cfc0" : "#9c9184";
            g.fillRect(Math.round(p.x / 2 + ox), Math.round(p.y / 2 + oy), 3, 2);
          }
        }
      }

      // Kałuże ciemnej, lepkiej melasy
      for (const m of B2_MOLASSES_POOLS) {
        g.fillStyle = "#1c0806";
        g.beginPath();
        g.ellipse(m.x / 2, m.y / 2, m.rx / 2, m.ry / 2, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#2e100a";
        g.beginPath();
        g.ellipse(m.x / 2, m.y / 2, m.rx * 0.42, m.ry * 0.42, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#542214";
        g.fillRect(Math.round(m.x / 2 - m.rx * 0.18), Math.round(m.y / 2 - m.ry * 0.14), 16, 4);
      }

      return c;
    }

    const b2Backdrop = buildBook2Backdrop();

    // Pre-render Katedry z Piernika (na mapie)
    function buildCathedralSprite() {
      const c = document.createElement("canvas");
      c.width = 340;
      c.height = 290;
      const g = c.getContext("2d");
      g.imageSmoothingEnabled = false;
      const px = (x, y, w, h, col) => {
        g.fillStyle = col;
        g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      };

      // Cień i piernikowy fundament
      px(24, 246, 292, 34, "rgba(0, 0, 0, 0.5)");
      px(36, 130, 268, 132, "#4a2610");
      px(44, 136, 252, 122, "#78421d");
      // Wieżyczki z piernika po bokach
      px(34, 62, 54, 198, "#572d12");
      px(40, 68, 42, 188, "#703c19");
      px(252, 62, 54, 198, "#572d12");
      px(258, 68, 42, 188, "#703c19");
      // Szpiczaste czubki wież z lukrem
      for (let r = 0; r < 8; r++) {
        px(36 + r * 3, 60 - r * 5, 50 - r * 6, 6, r % 2 === 0 ? "#3d1e0c" : "#5e3114");
        px(254 + r * 3, 60 - r * 5, 50 - r * 6, 6, r % 2 === 0 ? "#3d1e0c" : "#5e3114");
      }
      // Główny stromy dach Katedry
      for (let r = 0; r < 14; r++) {
        const hw = 114 - r * 7;
        px(170 - hw, 128 - r * 6, hw * 2, 7, r % 2 === 0 ? "#47230e" : "#613316");
      }
      // Grube sople białego lukru i krwistego karmelu!
      px(36, 128, 268, 9, "#f0e6d2");
      for (let ix = 44; ix < 292; ix += 18) {
        const dh = 10 + ((ix * 13) % 18);
        px(ix, 136, 7, dh, ix % 36 === 0 ? "#a81a32" : "#dfd3bb");
      }
      // Wielki żarzący się piec-brama w centrum
      px(122, 166, 96, 96, "#17131c");
      px(130, 174, 80, 86, "#ff5c26");
      px(140, 184, 60, 74, "#ffb84d");
      px(154, 198, 32, 56, "#fff0a6");
      // Kraty pieca i Żółty Znak na szczycie
      for (let kx = 142; kx <= 194; kx += 16) px(kx, 174, 4, 84, "#24202b");
      px(167, 82, 6, 26, "#f2c85b");
      px(154, 92, 32, 4, "#f2c85b");
      // Okna witrażowe z cukierków
      px(68, 162, 32, 44, "#24131c");
      px(72, 166, 24, 36, "#c93048");
      px(240, 162, 32, 44, "#24131c");
      px(244, 166, 24, 36, "#e09f3e");

      return c;
    }

    const b2CathedralCanvas = buildCathedralSprite();

    // =========================================================================
    // STAN KSIĘGI II (resetowany przy każdym wejściu do Księgi II)
    // =========================================================================
    let b2State = null;

    function createWanderNpc({ avatarKey, nodeKey, dirRow, invite, speed, pauseMin, pauseMax, allowedNodes }) {
      const start = B2_NODES[nodeKey];
      return {
        avatarKey,
        active: true,
        x: start.x,
        y: start.y,
        facing: 1,
        dirRow,
        moving: false,
        animElapsed: 0,
        animFrame: AVATAR_SPECS[avatarKey].idleFrame ?? 0,
        invite,
        speed,
        pauseMin,
        pauseMax,
        allowedNodes,
        curNode: nodeKey,
        prevNode: null,
        routePts: null,
        routeIdx: 0,
        nextNode: null,
        pauseTimer: 0.7 + Math.random() * 1.4
      };
    }

    function updateWanderNpc(npc, dt, radiusPause = 155) {
      if (!npc.active) return;
      const dPlayer = Math.hypot(player.x - npc.x, player.y - npc.y);
      if (dPlayer < radiusPause) {
        npc.moving = false;
        npc.animFrame = AVATAR_SPECS[npc.avatarKey].idleFrame ?? 0;
        npc.dirRow = vectorToDirRow(player.x - npc.x, player.y - npc.y, npc.dirRow);
        return;
      }

      if (!npc.routePts) {
        npc.moving = false;
        npc.animFrame = AVATAR_SPECS[npc.avatarKey].idleFrame ?? 0;
        npc.pauseTimer -= dt;
        if (npc.pauseTimer <= 0) {
          const edges = (b2Graph[npc.curNode] || []).filter((e) => !npc.allowedNodes || npc.allowedNodes.has(e.to));
          if (edges.length > 0) {
            const nonBack = edges.filter((e) => e.to !== npc.prevNode);
            const pool = nonBack.length > 0 ? nonBack : edges;
            const pick = pool[Math.floor(Math.random() * pool.length)];
            npc.routePts = pick.pts;
            npc.routeIdx = 1;
            npc.nextNode = pick.to;
          } else {
            npc.pauseTimer = 1.5;
          }
        }
        return;
      }

      const tgt = npc.routePts[npc.routeIdx];
      const dx = tgt.x - npc.x;
      const dy = tgt.y - npc.y;
      const dist = Math.hypot(dx, dy);
      const step = npc.speed * dt;
      if (dist <= step) {
        npc.x = tgt.x;
        npc.y = tgt.y;
        npc.routeIdx++;
        if (npc.routeIdx >= npc.routePts.length) {
          npc.prevNode = npc.curNode;
          npc.curNode = npc.nextNode;
          npc.routePts = null;
          npc.pauseTimer = npc.pauseMin + Math.random() * (npc.pauseMax - npc.pauseMin);
        }
      } else {
        const vx = dx / dist;
        const vy = dy / dist;
        const pScale = 1 / Math.hypot(vx, vy / PERSP_Y_SCALE);
        npc.x += vx * step * pScale;
        npc.y += vy * step * pScale;
        npc.dirRow = vectorToDirRow(vx, vy, npc.dirRow);
      }

      npc.moving = true;
      const spec = AVATAR_SPECS[npc.avatarKey];
      npc.animElapsed += dt;
      if (npc.animElapsed >= 1 / spec.fps) {
        npc.animElapsed -= 1 / spec.fps;
        npc.animFrame = (npc.animFrame + 1) % spec.frames;
      }
    }

    function enterBook2() {
      setActiveBubble(null);
      getTypeState().lastInviteNpc = null;
      // Architektura BGM przygotowana pod przyszły soundtrack Księgi II (na razie łagodne wyciszenie Biblioteki)
      setBgmTrack("gingerbread", 2.4);

      const drwalAllowed = new Set(["clearing1", "nA", "nB", "nD", "clearing3", "center"]);
      const malgosiaAllowed = new Set(["center", "nB", "nC", "nD", "nE", "nF", "nG"]);

      // 4 Okruchy Kości na ścieżkach
      const crumbTrailIndices = [0, 5, 11, 14];
      const crumbs = crumbTrailIndices.map((idx) => {
        const pts = b2Trails[idx].pts;
        const mid = pts[Math.floor(pts.length / 2)];
        return { x: Math.round(mid.x), y: Math.round(mid.y), taken: false };
      });

      // 4 Pierniki Pokusy w pobliżu rozlewisk melasy i ścieżek
      const sweets = [
        { x: 980,  y: 940,  taken: false },
        { x: 1960, y: 1180, taken: false },
        { x: 2780, y: 1560, taken: false },
        { x: 3320, y: 1860, taken: false }
      ];

      // Kruki Okruchów na 3 Polanach Okruchów
      const clearingGlades = B2_GLADES.filter((g) => g.kind === "clearing");
      const crows = clearingGlades.map((g, idx) => ({
        id: `c${idx + 1}`,
        cx: g.x,
        cy: g.y,
        rx: g.rx - 44,
        ry: g.ry - 44,
        x: g.x + (idx === 1 ? -24 : 20),
        y: g.y + 8,
        dirRow: DIR_ROW.down_left,
        moving: false,
        animElapsed: 0,
        animFrame: 0,
        wanderX: null,
        wanderY: null,
        wanderPause: 0.7 + Math.random() * 1.5,
        caught: false
      }));

      b2State = {
        crumbCount: 0,
        sweetsBag: 0,
        sweetsEaten: 0,
        sugarRushTimer: 0,
        inMolasses: false,
        hasCrow: false,
        hasAxe: false,
        hasOvenKey: false,
        knowsFatherTruth: false,
        knowsWitchTruth: false,
        wolfWarned: false,
        jasCalmed: false,
        jasTalked: false,
        malgosiaTalked: false,
        malgosiaFollowing: false,
        twinsMerged: false,
        drwal: createWanderNpc({
          avatarKey: "drwal",
          nodeKey: "nA",
          dirRow: DIR_ROW.down_right,
          invite: "Widziałeś gdzieś dwoje dzieci? Zostały po nich tylko białe ślady...",
          speed: 98,
          pauseMin: 1.1,
          pauseMax: 2.3,
          allowedNodes: drwalAllowed
        }),
        malgosia: createWanderNpc({
          avatarKey: "malgosia",
          nodeKey: "center",
          dirRow: DIR_ROW.down,
          invite: "Cicho... pachnie tu ciepłym piernikiem. Zostań ze mną na chwilę.",
          speed: 92,
          pauseMin: 1.2,
          pauseMax: 2.5,
          allowedNodes: malgosiaAllowed
        }),
        jas: { x: B2_CAGE_POS.x, y: B2_CAGE_POS.y + 62, active: true },
        witch: { x: B2_OLD_FURNACE.x, y: B2_OLD_FURNACE.y + 64, active: true },
        followers: {
          wolf: { active: false, x: 0, y: 0, facing: -1, dirRow: DIR_ROW.left, moving: false, animElapsed: 0, animFrame: 0 },
          malgosia: { active: false, x: 0, y: 0, facing: 1, dirRow: DIR_ROW.right, moving: false, animElapsed: 0, animFrame: 1 }
        },
        crumbs,
        sweets,
        crows
      };

      const start = B2_NODES.start;
      player.x = start.x;
      player.y = start.y;
      player.dirRow = DIR_ROW.down_right;
      player.moving = false;
      player.animElapsed = 0;
      player.animFrame = AVATAR_SPECS.player.idleFrame;
      resetPlayerTrail(player.x, player.y, -1, 0, globalState.permanentWolf ? 82 : 0);

      if (globalState.permanentWolf) {
        activateFollower(b2State.followers.wolf, player.x - 82, player.y + 4, 1, "wolf");
      }

      snapCamera(B2_W, B2_H);
      updateHud();
    }

    // =========================================================================
    // ZAKOŃCZENIE KSIĘGI II (Zapis per-księga Kuli + Pamiątki + Animacja Among Us)
    // =========================================================================
    function finishBook2({
      route,
      endingKey,
      orbColor,
      orbLabel,
      title,
      summary,
      corruptionAdd = 0,
      insightAdd = 0,
      souvenirs = [],
      cutscene = null
    }) {
      globalState.completedHanselGretel = true;
      globalState.lastBookCompleted = "hansel";
      globalState.lastEndingType = route;
      globalState.lastEndingKey = endingKey;
      globalState.lastBook2EndingType = route;
      globalState.lastBook2EndingKey = endingKey;
      globalState.lastBook2SweetsEaten = b2State ? b2State.sweetsEaten : 0;

      if (corruptionAdd > 0) globalState.corruption += corruptionAdd;
      if (insightAdd > 0) globalState.insight += insightAdd;

      // Per-księga zapis Kuli (zastępuje poprzednią kulę z tej samej księgi, ale zachowuje kule z innych ksiąg!)
      const existingIdx = globalState.orbs.findIndex((o) => o.bookId === "hansel");
      const newOrb = { bookId: "hansel", color: orbColor, name: orbLabel };
      if (existingIdx >= 0) globalState.orbs[existingIdx] = newOrb;
      else globalState.orbs.push(newOrb);

      for (const s of souvenirs) {
        if (!globalState.souvenirs.some((x) => x.name === s.name)) {
          globalState.souvenirs.push(s);
        }
      }

      const orbCls = orbColor === "gold" ? "orb-gold" : orbColor === "crimson" ? "orb-crimson" : "orb-blue";
      let extraNote = "";
      if (souvenirs.length > 0) {
        extraNote += `\n\n[PAMIĄTKI] Zdobyto: ${souvenirs.map((s) => s.name).join(", ")} (możesz je złożyć przy Biurku Poświęcenia).`;
      }

      const showEndingModal = () => {
        playOrbTrophySound(orbColor);
        openModal({
          title,
          orb: { cls: orbCls, label: orbLabel },
          body: summary + extraNote,
          dismissable: false,
          choices: [
            {
              label: "Wróć do Biblioteki z drugą Kulą",
              onClick: () => {
                closeModal();
                enterLibrary();
              }
            }
          ]
        });
      };

      if (cutscene) {
        closeModal();
        openSceneCutscene({
          sceneId: cutscene.sceneId,
          badge: cutscene.badge || "ZAKOŃCZENIE KSIĘGI II",
          title: cutscene.title || title,
          caption: cutscene.caption || summary,
          tone: cutscene.tone || (orbColor === "gold" ? "gold" : orbColor === "blue" ? "blue" : "crimson"),
          onContinue: showEndingModal
        });
      } else {
        showEndingModal();
      }
    }

    // =========================================================================
    // WIELOETAPOWE, TAJEMNICZE KONWERSACJE KSIĘGI II
    // =========================================================================
    function talkToDrwal() {
      const s = b2State;
      const crippledLine = globalState.isCrippled
        ? " Spogląda krótko na twoją utykającą nogę. „Widzę, że poprzednia księga też nie puściła cię za darmo.”"
        : "";

      const choices = [];
      if (!s.knowsFatherTruth) {
        choices.push({
          label: "Przyjrzyj się zaschniętej krwi i żółtej rycie na trzonku jego siekiery",
          style: "truth",
          onClick: () => {
            s.knowsFatherTruth = true;
            globalState.insight++;
            updateHud();
            openModal({
              title: "Drwal — Kłamstwo Ojca",
              rightPortrait: "drwal",
              rightName: "Drwal",
              body:
                "Palce Drwala zaciskają się na drewnie, jakby chciał zasłonić wypalony Żółty Znak. Jego wzrok ucieka w czarną melasę pod butami.\n\n" +
                "„Myślisz, że zabłądziły? Zostawiłem je tu sam, bo głód w chacie wyżerał nam oczy. A potem spotkałem w mgle człowieka w pożółkłym płaszczu — obiecał, że moje dzieci już nigdy nie będą głodne. Nie wiedziałem, jaką ceną karmi się ich nowy dom...”",
              choices: [{ label: "Wróć do decyzji (Wgląd +1)", onClick: talkToDrwal }]
            });
          }
        });
      }

      if (!s.hasAxe) {
        choices.push({
          label: "Weź od niego ciężką Siekierę Drwala",
          onClick: () => {
            s.hasAxe = true;
            s.drwal.done = true;
            s.drwal.invite = "Siekiera jest już u ciebie... Jeśli nic z nich nie zostało, utnij ten głód.";
            updateHud();
            openModal({
              title: "Drwal — Ciężar Żelaza",
              rightPortrait: "drwal",
              rightName: "Drwal",
              body:
                "Trzonek jest lepki od żywicy i starej krwi. Drwal ociera twarz rękawem.\n\n" +
                "„Weź ją. Jeśli w Katedrze z Piernika nie zostało już nic z moich dzieci — utnij ten głód jednym ciosem, zanim urosną jeszcze wyżej.”",
              choices: [{ label: "Zabierz Siekierę i idź dalej", onClick: closeModal }]
            });
          }
        });
      }

      choices.push({
        label: "Zaproponuj Pakt Siekiery — wyrąbcie Katedrę z Piernika razem (Droga Upadku)",
        style: "crimson",
        onClick: () =>
          openModal({
            title: "Drwal — Pakt Siekiery",
            rightPortrait: "drwal",
            rightName: "Drwal",
            body:
              "Oczy Ojca matowieją. Unosi zakrwawioną siekierę, gotów rzucić się prosto w ciemny lukier Katedry.\n\n" +
              "„Skoro to ja je tu przyprowadziłem, ja też je wyrąbię. Nie pytaj o sumienie, Wędrowcze — w tym bagnie przetrwa tylko ten, kto pierwszy podniesie ostrze.”",
            choices: [
              {
                label: "Ruszaj z nim na rzeź w Katedrze z Piernika",
                style: "crimson",
                onClick: () =>
                  finishBook2({
                    route: "evil",
                    endingKey: "pakt_drwala",
                    orbColor: "crimson",
                    orbLabel: "Karmazynowa Kula (Pieczęć Chciwego Ojca)",
                    title: "Droga II — Pakt Siekiery",
                    summary:
                      "Razem z Drwalem wdarliście się w piernikowe nawy. Ciężkie ostrze rozcięło zrośnięte ciała, zanim katedra zdążyła zamknąć przed wami wrota.\n\n" +
                      "Gdy lukier zmieszał się z krwią, Ojciec upuścił siekierę i zamilkł na zawsze. Głód zamilkł, lecz w twojej duszy pozostała ciężka, lepka Skaza.",
                    corruptionAdd: 3,
                    souvenirs: [{ name: "Znak Drwala", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }],
                    cutscene: {
                      sceneId: "ending_jas_karmazyn_pakt_drwala",
                      badge: "ZAKOŃCZENIE — UPADEK",
                      title: "Pakt Siekiery — Rozbity Lukier",
                      caption:
                        "Siekiera Drwala opada z głuchym hukiem na zrośnięty kształt w Katedrze z Piernika. Ojciec dokończył to, co zaczął w noc porzucenia.",
                      tone: "crimson"
                    }
                  })
              },
              { label: "Wycofaj się — nie tą drogą", onClick: talkToDrwal }
            ]
          })
      });

      choices.push({ label: "Odejdź bez słowa", onClick: closeModal });

      openModal({
        title: "Drwal (Ojciec)",
        rightPortrait: "drwal",
        rightName: "Drwal",
        body:
          `Zgarbiony mężczyzna w ciężkiej kapocie wyłania się spomiędzy drzew z białych kości. Na jego ramieniu połyskuje stara, zakrwawiona siekiera.${crippledLine}\n\n` +
          "„Nie jedz niczego, co znajdziesz w tym lesie, obcy. Cukier trzyma tu dłużej niż łańcuch. Szukam mojego Jasia i Małgosi... choć boję się, że z tego, co weszło do pieca, wróciło coś zupełnie innego.”",
        choices
      });
    }

    function talkToWitch() {
      const s = b2State;
      const choices = [];

      if (!s.knowsWitchTruth) {
        choices.push({
          label: "„Wszyscy mówią, że to ty chciałaś ich upiec. Co wydarzyło się naprawdę?”",
          style: "truth",
          onClick: () => {
            s.knowsWitchTruth = true;
            s.hasOvenKey = true;
            s.witch.done = true;
            s.witch.invite = "Klucz jest już w twojej dłoni. Zgaś piec w Katedrze, zanim pożrą kolejnego aktora.";
            globalState.insight++;
            updateHud();
            closeModal();
            openSceneCutscene({
              sceneId: "objawienie_czarownicy",
              badge: "KONSEKWENCJA — PRAWDA Z POPIOŁU",
              title: "Spowiedź Spalonej",
              caption:
                "Zjawa otwiera żelazne drzwiczki starego pieca. Zamiast ognia bucha chłodny błękitny popiół, odsłaniając wypalony na cegle Żółty Znak i ciężki żelazny Klucz do Pieca.",
              tone: "blue",
              onContinue: () => {
                openModal({
                  title: "Duch Czarownicy — Klucz do Pieca",
                  rightPortrait: "czarownica",
                  rightName: "Duch Czarownicy",
                  body:
                    "„Piekłam dla nich chleb, gdy ojciec zostawił je na mrozie. Ale ich głód nie należał już do dzieci — ktoś w żółtych szatach podsycał go szeptem zza kartki. Wepchnęli mnie w żar i zjedli mój popiół.\n\n" +
                    "Weź ten Klucz. Tylko nim zgasisz wielki piec w Katedrze z Piernika i rozdzielisz ich ciała, nim pożrą kolejnego aktora.”",
                  choices: [{ label: "Schowaj Klucz do Pieca (Wgląd +1)", onClick: closeModal }]
                });
              }
            });
          }
        });
      }

      choices.push({ label: "Zostaw zgliszcza w ciszy", onClick: closeModal });

      openModal({
        title: "Duch Spalonej Czarownicy",
        rightPortrait: "czarownica",
        rightName: "Duch Czarownicy",
        body:
          "Nad ruinami pękniętego pieca unosi się cicha sylwetka z popiołu i błękitnego żaru. Z jej dłoni sypią się ciepłe iskry.\n\n" +
          (s.knowsWitchTruth
            ? "„Masz już Klucz do Pieca, Wędrowcze. Idź do Katedry z Piernika i zgaś ich głód prawdą, zanim zrosną się na wieki.”"
            : "„Kolejny pielgrzym zwabiony zapachem cukru... Zanim wejdziesz do Katedry z Piernika, spójrz w popiół. Każda baśń kłamie o tym, kto naprawdę rozpalił piec.”"),
        choices
      });
    }

    function talkToMalgosia() {
      const s = b2State;
      s.malgosiaTalked = true;
      const devourerNote = globalState.kapturekDevourer
        ? " Jej nos drga lekko. „Pachniesz siostrą w wilczej skórze... Lubię tych, którzy nie boją się głodu.”"
        : "";
      const wolfNote =
        globalState.permanentWolf && !s.wolfWarned
          ? "\n\nNagle twój oswojony Wilk wysuwa się przed ciebie z niskim, gardłowym warkotem. Jego sierść staje dęba — bestia wyczuwa pod zapachem wanilii i karmelu ciężką woń spalonego ludzkiego mięsa."
          : "";

      const choices = [];
      if (globalState.permanentWolf && !s.wolfWarned) {
        choices.push({
          label: "Wsłuchaj się w ostrzeżenie swojego Wilka i przyjrzyj się plamom na jej fartuchu",
          style: "truth",
          onClick: () => {
            s.wolfWarned = true;
            globalState.insight++;
            updateHud();
            openModal({
              title: "Małgosia — Zapach Pod Lukrem",
              rightPortrait: "malgosia",
              rightName: "Małgosia",
              body:
                "Gdy twój Wilk szczerzy kły, uśmiech dziewczynki gaśnie na ułamek sekundy. Zza fałdy fartucha pobłyskuje krótki nóż cukierniczy — a ciemne plamy wcale nie są tylko karmelem.\n\n" +
                "„Brzydki pies... Nie lubi słodkiego. Nie szkodzi — w Katedrze z Piernika jest dość miejsca i dość ciepła dla was obojga.”",
              choices: [{ label: "Wróć do rozmowy (Wgląd +1)", onClick: talkToMalgosia }]
            });
          }
        });
      }

      if (!s.malgosiaFollowing) {
        choices.push({
          label: "„Zaprowadź mnie do Katedry z Piernika — zobaczmy twojego brata.”",
          onClick: () => {
            s.malgosiaFollowing = true;
            s.malgosia.active = false;
            activateFollower(s.followers.malgosia, s.malgosia.x, s.malgosia.y, 1, "malgosia");
            updateHud();
            closeModal();
          }
        });
      }

      choices.push({ label: "„Zaczekaj na ścieżce — zbadam jeszcze bagna.”", onClick: closeModal });

      openModal({
        title: "Małgosia",
        rightPortrait: "malgosia",
        rightName: "Małgosia",
        body:
          `Pośród wybielonych pni stoi drobna dziewczynka w fartuszku poplamionym gęstym karmelem. W jej głosie brzmi słodka, zbyt idealna melodia.${devourerNote}${wolfNote}\n\n` +
          "„Zgubiłeś się w melasie, prawda? Jaś czeka przy klatce, a dalej stoi nasza Katedra z Piernika. Chodź ze mną — jesteśmy tacy głodni, a ty pachniesz jeszcze ciepłym życiem...”",
        choices
      });
    }

    function talkToJas() {
      const s = b2State;
      s.jasTalked = true;
      const choices = [];

      if (s.hasCrow && !s.jasCalmed) {
        choices.push({
          label: "Złóż głodnemu Jasiowi w ofierze schwytanego Kruka Okruchów",
          style: "crimson",
          onClick: () => {
            s.hasCrow = false;
            s.jasCalmed = true;
            s.jas.done = true;
            s.jas.invite = "Głód znowu wraca... Idź do Katedry z Piernika, Wędrowcze. Tam wszystko się skończy.";
            globalState.corruption += 1;
            updateHud();
            closeModal();
            openSceneCutscene({
              sceneId: "ofiarowanie_kruka",
              badge: "KONSEKWENCJA — OFIARA GŁODU",
              title: "Czarne Pióra w Melasie",
              caption:
                "Wypuszczasz Kruka przed zardzewiałą klatką. Zanim ptak zdąży wzbić się w powietrze, głód Jasia zamyka się na nim błyskawicznie — w górę wzbija się chmura czarnych piór i białych okruchów.",
              tone: "crimson",
              onContinue: () => {
                openModal({
                  title: "Jaś — Chwila Trzeźwości",
                  rightPortrait: "jas",
                  rightName: "Jaś",
                  body:
                    "Chłopiec ociera ciemną smugę z policzka. Przez jedną, krótką chwilę w jego oczach znika obłęd.\n\n" +
                    "„Na chwilę... przestało palić w brzuchu. Słuchaj mnie uważnie, zanim wrócę do siostry w Katedrze: nie patrz na lukier. Nasz głód żyje w palenisku pod ołtarzem. Jeśli zamkniesz drzwiczki albo zgasisz żar — puści nas...”",
                  choices: [{ label: "Zapamiętaj jego słowa i odejdź", onClick: closeModal }]
                });
              }
            });
          }
        });
      }

      if (s.sweetsBag > 0 && !s.jasCalmed) {
        choices.push({
          label: "Podaj mu przez pręty zachowany Piernik Pokusy",
          onClick: () => {
            s.sweetsBag--;
            s.jasCalmed = true;
            s.jas.done = true;
            s.jas.invite = "Słodkie nigdy nie wystarcza na długo... Spotkamy się w Katedrze z Piernika.";
            updateHud();
            openModal({
              title: "Jaś — Słodki Spokój",
              rightPortrait: "jas",
              rightName: "Jaś",
              body:
                "Jaś pochłania piernik jednym łapczywym ruchem, nie gryząc go nawet. Jego drżenie słabnie na kilka uderzeń serca.\n\n" +
                "„Słodkie... ale to nigdy nie wystarcza na długo. Spotkamy się w Katedrze z Piernika. Jeśli masz klucz od starej... użyj go, zanim Małgosia sklei nas znowu w jedno ciało.”",
              choices: [{ label: "Odejdź od klatki", onClick: closeModal }]
            });
          }
        });
      }

      choices.push({ label: "Cofnij się od klatki", onClick: closeModal });

      openModal({
        title: "Jaś — Zardzewiała Klatka",
        rightPortrait: "jas",
        rightName: "Jaś",
        body:
          "Obok otwartej, zardzewiałej klatki kuca wychudzony chłopiec. Przesypuje między palcami garść białych zębów zamiast kamyków.\n\n" +
          (s.jasCalmed
            ? "„Głód znowu wraca... Idź do Katedry z Piernika, Wędrowcze. Tam wszystko się skończy.”"
            : "„Rzucałem okruchy, ale czarny kruk wszystko wydziobał. Zostały tylko zęby... Tak strasznie boli mnie brzuch. Masz coś ciepłego? Cokolwiek żywego albo słodkiego?”"),
        choices
      });
    }

    function openCathedralDecisionModal() {
      const s = b2State;
      const choices = [];

      // DROGA III — BŁĘKITNA KULA PRAWDY
      if (s.hasOvenKey && s.knowsWitchTruth) {
        const fullTruth = s.knowsFatherTruth && (globalState.permanentWolf || s.jasCalmed);
        choices.push({
          label: fullTruth
            ? "Przekręć Klucz do Pieca, wezwij Wilka i roztrzaskaj Żółty Znak nad Katedrą (Pełna Prawda)"
            : "Użyj Klucza do Pieca i prawdy Czarownicy, by zgasić żar i rozdzielić Bliźnięta",
          style: "truth",
          onClick: () =>
            finishBook2({
              route: "truth",
              endingKey: fullTruth ? "pelna_prawda_jas" : "zgaszony_piec",
              orbColor: "blue",
              orbLabel: fullTruth ? "Błękitna Kula (Pieczęć Przesytu i Prawdy)" : "Błękitna Kula (Pieczęć Prawdy)",
              title: fullTruth ? "Droga III — Pełne Przebicie Przesytu" : "Droga III — Zgaszony Piec",
              summary: fullTruth
                ? "Zamek pieca ustępuje z czystym, chłodnym dźwiękiem. Błękitna fala popiołu gasi wrzący karmel, twój Wilk odcina drogę ucieczki, a wielki Żółty Znak nad piernikowym dachem rozpryskuje się na świetliste odłamki.\n\n" +
                  "Zrośnięte ciała rozpadają się z powrotem na dwoje drżących, wyczerpanych dzieci. Głód ustąpił — a zasłona Głupca pękła po raz drugi."
                : "Klucz Spalonej Czarownicy gasi żar pod ołtarzem Katedry. Wrzący karmel stygnie w sekundę, rozdzielając Bliźnięta z Piernika.\n\n" +
                  "Wśród błękitnych iskier rozbitego Żółtego Znaku rodzeństwo upada na kolana, po raz pierwszy od lat czując ciszę zamiast głodu.",
              insightAdd: fullTruth ? 2 : 1,
              souvenirs: fullTruth
                ? [
                    { name: "Popiół Czarownicy", modLabel: "+35 do prędkości ruchu", speedAdd: 35 },
                    { name: "Znak Drwala", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }
                  ]
                : [
                    { name: "Popiół Czarownicy", modLabel: "+35 do prędkości ruchu", speedAdd: 35 },
                    { name: "Złoty Okruch", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }
                  ],
              cutscene: {
                sceneId: "ending_jas_blekit_prawda",
                badge: "ZAKOŃCZENIE — PRAWDA",
                title: "Zgaszony Piec — Rozbity Znak",
                caption:
                  "Chłodny błękitny płomień prawdy rozdziela zrośnięte rodzeństwo i roztrzaskuje Żółty Znak unoszący się nad Katedrą z Piernika.",
                tone: "blue"
              }
            })
        });
      }

      // DROGA I — ZŁOTA KULA (Wepchnięcie do pieca!)
      if (s.hasAxe || s.jasCalmed || s.wolfWarned) {
        choices.push({
          label: "Wykorzystaj chwilę wahania i wepchnij Zrośnięte Bliźnięta do rozgrzanego pieca",
          onClick: () =>
            finishBook2({
              route: "original",
              endingKey: "popiol_w_piecu",
              orbColor: "gold",
              orbLabel: "Złota Kula (Pieczęć Popiołu)",
              title: "Droga I — Popiół w Piecu",
              summary:
                "Ciężkie żelazne drzwiczki zatrzaskują się z hukiem, zamykając zrośnięty krzyk w środku rozgrzanego paleniska. Katedra z Piernika kruszy się w gorący, słodki pył.\n\n" +
                "Klasyczna legenda domknęła się ogniem — dokładnie tak, jak życzył sobie jej wydawca. Na progu została tylko garść złotych okruchów i biały ząb.",
              souvenirs: [
                { name: "Złoty Okruch", modLabel: "+30 do prędkości ruchu", speedAdd: 30 },
                { name: "Biały Ząb Jasia", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }
              ],
              cutscene: {
                sceneId: "ending_jas_zlota_piec",
                badge: "ZAKOŃCZENIE — LEGENDA",
                title: "Popiół w Piecu",
                caption:
                  "Żelazne drzwiczki pieca zamykają się z głuchym trzaskiem w snopie złotych iskier. Baśń odzyskuje swoją klasyczną, okrutną pieczęć.",
                tone: "gold"
              }
            })
        });
      }

      // DROGA II — KARMAZYNOWA KULA (Uczta Głodu — szczególnie mocna po zjedzeniu >= 2 Pierników Pokusy!)
      choices.push({
        label:
          s.sweetsEaten >= 2
            ? "Podąż za smakiem Pierników Pokusy — usiądź z Bliźniętami do Korony Głodu (Grzech)"
            : "Odstąp od pieca i pozwól Zrośniętym Bliźniętom dokończyć swoją ucztę",
        style: "crimson",
        onClick: () =>
          finishBook2({
            route: "evil",
            endingKey: "korona_glodu",
            orbColor: "crimson",
            orbLabel: "Karmazynowa Kula (Pieczęć Nieumiarkowania)",
            title: "Droga II — Korona Głodu",
            summary:
              (s.sweetsEaten >= 2
                ? "Słodki żar zjedzonych pierników rozlewa się po twoich żyłach. Nie stawiasz oporu — pozwalasz, by wrzący karmel Katedry ukoronował wasz wspólny, nienasycony głód.\n\n"
                : "Cofałeś się o krok za późno. Zrośnięte Bliźnięta z Piernika unoszą zakrwawioną halabardę-widelec, przejmując całą księgę we władanie wiecznej uczty.\n\n") +
              "Z głębi karmelu wyjmujesz ciężką Karmazynową Kulę, ciepłą jak świeży wypiek.",
            corruptionAdd: 2,
            souvenirs: [{ name: "Widelec Bliźniąt", modLabel: "+45 do prędkości ruchu (+1 Skaza)", speedAdd: 45, corruptionAdd: 1 }],
            cutscene: {
              sceneId: "ending_jas_karmazyn_uczta",
              badge: "ZAKOŃCZENIE — NIEUMIARKOWANIE",
              title: "Korona Głodu",
              caption:
                "Wrzący karmel zalewa nawę Katedry z Piernika, a Zrośnięte Bliźnięta unoszą wielki widelec w triumfie wiecznego głodu.",
              tone: "crimson"
            }
          })
      });

      // Zapasowa Złota Kula (jeśli gracz nie ma Siekiery ani Klucza)
      if (!s.hasAxe && !s.jasCalmed && !s.wolfWarned) {
        choices.push({
          label: "Zatrzaśnij wrota Katedry z zewnątrz i zamknij księgę na kruchym progu",
          onClick: () =>
            finishBook2({
              route: "original",
              endingKey: "zamkniecie_klatki",
              orbColor: "gold",
              orbLabel: "Złota Kula (Pieczęć Legendy)",
              title: "Droga I — Ciche Zamknięcie Klatki",
              summary:
                "Zanim zrośnięty kształt zdąży sięgnąć cię widelcem, zatrzaskujesz ciężkie drzwi Katedry z Piernika. Za murem wciąż rozlega się płacz głodu — ale okładka księgi przyjmuje Złotą Pieczęć.",
              souvenirs: [{ name: "Złoty Okruch", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }],
              cutscene: {
                sceneId: "ending_jas_zlota_piec",
                badge: "ZAKOŃCZENIE — LEGENDA",
                title: "Zamknięta Uczta",
                caption:
                  "Ciężkie drzwi Katedry odcinają żar pieca od lasu kości. Historia została domknięta — choć głód pod lukrem wciąż oddycha.",
                tone: "gold"
              }
            })
        });
      }

      openModal({
        title: "Katedra z Piernika — Zrośnięte Bliźnięta",
        rightPortrait: "bliznieta",
        rightName: "Bliźnięta z Piernika",
        body:
          "W blasku otwartego pieca przed tobą kołysze się groteskowy, zrośnięty plecami kształt Jasia i Małgosi, sklejony grubym szwem lukru i ciemnego karmelu. W prawej dłoni drży wielka halabarda-widelec.\n\n" +
          "„Nie odchodź, gościu... Jedno ciało, dwa brzuchy, a wciąż tak pusto. Zgasimy piec — albo upieczemy dla siebie jeszcze jedno zakończenie!”",
        choices
      });
    }

    function talkToCathedralFinal() {
      const s = b2State;
      if (!s.malgosiaTalked && !s.jasTalked && !s.knowsWitchTruth) {
        openModal({
          title: "Katedra z Piernika — Zamknięte Wrota",
          rightPortrait: "bliznieta",
          rightName: "Głos zza Lukru",
          body:
            "Monumentalna brama z ciemnego piernika ocieka gorącą melasą. Zza drzwi słychać podwójny, nierówny oddech i skrobanie metalu o kamień.\n\n" +
            "„Za wcześnie, wędrowcze... Najpierw spotkaj naszą siostrę na rozdrożu, zajrzyj do klatki albo zapytaj popiół w ruinach pieca. Uczta nie zacznie się bez gości.”",
          choices: [{ label: "Wróć w Bagna Melasy", onClick: closeModal }]
        });
        return;
      }

      if (!s.twinsMerged) {
        s.twinsMerged = true;
        s.followers.malgosia.active = false;
        closeModal();
        openSceneCutscene({
          sceneId: "zrosniecie_blizniat",
          badge: "KULMINACJA — GRZECH GŁODU",
          title: "Jedno Ciało, Wieczny Głód",
          caption:
            "Na progu Katedry z Piernika Jaś i Małgosia stają plecami do siebie nad wrzącą kałużą karmelu. Z mokrym trzaskiem lukier spaja ich w jedno groteskowe ciało — narodziny Zrośniętych Bliźniąt z Piernika.",
          tone: "crimson",
          onContinue: openCathedralDecisionModal
        });
        return;
      }

      openCathedralDecisionModal();
    }

    function openSweetTemptationModal(sweetObj) {
      const s = b2State;
      const wolfWarn = globalState.permanentWolf
        ? "\n\nTwój Wilk cofa się i warczy głucho na ten kawałek ciasta — pod słodką polewą czuć mdłą woń spalonego mięsa."
        : "";
      openModal({
        title: "Piernik Pokusy",
        theme: "book",
        body:
          `Ciepły, lśniący piernik leży na ciemnym mchu, parując cynamonem i karmelem. Sam jego zapach ściska żołądek i kusi, by odgryźć choć jeden kęs.${wolfWarn}\n\n` +
          `Zjedzone dotąd pierniki: ${s.sweetsEaten} (zjedzenie daje 8s Euforii Cukru i odporność na melasę, ale +1 Skazy).`,
        choices: [
          {
            label: "Zjedz Piernik na miejscu (8s Euforii Cukru +55 px/s, odporność na melasę, +1 Skaza)",
            style: "crimson",
            icon: itemIcons.piernikPokusy,
            onClick: () => {
              sweetObj.taken = true;
              s.sweetsEaten++;
              s.sugarRushTimer = 8.0;
              globalState.corruption += 1;
              updateHud();
              closeModal();
              setActiveBubble({
                x: player.x,
                y: player.y - 76,
                text: "Słodki żar rozlewa się po ciele! Melasa przestaje cię trzymać, ale w gardle zostaje posmak popiołu (+1 Skaza).",
                speaker: "Ty"
              });
            }
          },
          {
            label: "Schowaj Piernik do sakwy (bez Skazy — przyda się w rozmowach)",
            icon: itemIcons.piernikPokusy,
            onClick: () => {
              sweetObj.taken = true;
              s.sweetsBag++;
              updateHud();
              closeModal();
              setActiveBubble({
                x: player.x,
                y: player.y - 76,
                text: "Owijasz ciepły Piernik Pokusy w szmatkę i chowasz do sakwy.",
                speaker: "Ekwipunek"
              });
            }
          },
          { label: "Zostaw słodycz na ziemi", onClick: closeModal }
        ]
      });
    }

    // =========================================================================
    // INTERAKCJE, FIZYKA, AKTUALIZACJA I RENDER KSIĘGI II
    // =========================================================================
    function findNearestInteractable() {
      const s = b2State;
      if (!s) return null;
      let best = null;
      let bestDist = 118;

      for (const cr of s.crumbs) {
        if (cr.taken) continue;
        const d = Math.hypot(player.x - cr.x, player.y - cr.y);
        if (d < bestDist) {
          bestDist = d;
          best = { type: "crumb", target: cr, x: cr.x, y: cr.y - 22 };
        }
      }

      for (const sw of s.sweets) {
        if (sw.taken) continue;
        const d = Math.hypot(player.x - sw.x, player.y - sw.y);
        if (d < bestDist) {
          bestDist = d;
          best = { type: "sweet", target: sw, x: sw.x, y: sw.y - 24 };
        }
      }

      for (const crow of s.crows) {
        if (crow.caught) continue;
        const d = Math.hypot(player.x - crow.x, player.y - crow.y);
        if (d < 122 && d < bestDist) {
          bestDist = d;
          best = { type: "crow", target: crow, x: crow.x, y: crow.y - 44 };
        }
      }

      if (s.drwal.active && !s.drwal.done) {
        const d = Math.hypot(player.x - s.drwal.x, player.y - s.drwal.y);
        if (d < 126 && d < bestDist) {
          bestDist = d;
          best = { type: "drwal", x: s.drwal.x, y: s.drwal.y - 84 };
        }
      }

      if (s.malgosia.active && !s.malgosia.done) {
        const d = Math.hypot(player.x - s.malgosia.x, player.y - s.malgosia.y);
        if (d < 124 && d < bestDist) {
          bestDist = d;
          best = { type: "malgosia", x: s.malgosia.x, y: s.malgosia.y - 76 };
        }
      }

      if (s.jas.active && !s.jas.done) {
        const d = Math.hypot(player.x - s.jas.x, player.y - s.jas.y);
        if (d < 128 && d < bestDist) {
          bestDist = d;
          best = { type: "jas", x: s.jas.x, y: s.jas.y - 78 };
        }
      }

      if (s.witch.active && !s.witch.done) {
        const d = Math.hypot(player.x - s.witch.x, player.y - s.witch.y);
        if (d < 132 && d < bestDist) {
          bestDist = d;
          best = { type: "witch", x: s.witch.x, y: s.witch.y - 88 };
        }
      }

      const dCat = Math.hypot(player.x - B2_CATHEDRAL.x, player.y - (B2_CATHEDRAL.y + 88));
      if (dCat < 165 && dCat < bestDist + 40) {
        best = { type: "cathedral", x: B2_CATHEDRAL.x, y: B2_CATHEDRAL.y - 10 };
      }

      return best;
    }

    function triggerInteraction() {
      const near = findNearestInteractable();
      if (!near) {
        setActiveBubble(null);
        return;
      }
      const s = b2State;
      if (near.type === "crumb") {
        near.target.taken = true;
        s.crumbCount++;
        updateHud();
        setActiveBubble({
          x: player.x,
          y: player.y - 76,
          text: "Zbierasz białe Okruchy Kości. Złocistooki Kruk na polanach nie oprze się temu śladowi.",
          speaker: "Ekwipunek"
        });
      } else if (near.type === "sweet") {
        openSweetTemptationModal(near.target);
      } else if (near.type === "crow") {
        if (s.hasCrow) {
          setActiveBubble({
            x: near.target.x,
            y: near.target.y - 46,
            text: "W twoim płaszczu trzepocze już jeden czarny Kruk. Wystarczy jedno życie.",
            speaker: "Kruk Okruchów"
          });
        } else if (s.crumbCount <= 0) {
          setActiveBubble({
            x: near.target.x,
            y: near.target.y - 46,
            text: "Kruk zrywa się z głośnym krakaniem — bez Okruchów Kości nie pozwoli ci się zbliżyć.",
            speaker: "Kruk Okruchów"
          });
        } else {
          s.crumbCount--;
          s.hasCrow = true;
          near.target.caught = true;
          updateHud();
          setActiveBubble({
            x: player.x,
            y: player.y - 76,
            text: "Rzucasz Okruchy Kości i chwytasz Kruka. Jego złote oko patrzy na ciebie z niemym wyrzutem...",
            speaker: "Ekwipunek"
          });
        }
      } else if (near.type === "drwal") {
        talkToDrwal();
      } else if (near.type === "malgosia") {
        talkToMalgosia();
      } else if (near.type === "jas") {
        talkToJas();
      } else if (near.type === "witch") {
        talkToWitch();
      } else if (near.type === "cathedral") {
        talkToCathedralFinal();
      }
    }

    function movePlayer(dx, dy) {
      let nx = Math.max(85, Math.min(B2_W - 85, player.x + dx));
      let ny = Math.max(85, Math.min(B2_H - 85, player.y + dy));

      // Kolizje z drzewami kości
      for (const t of b2Trees) {
        const ddx = nx - t.x;
        const ddy = ny - t.y;
        const dist = Math.hypot(ddx, ddy);
        const minD = t.r + 16;
        if (dist < minD && dist > 0.001) {
          nx = t.x + (ddx / dist) * minD;
          ny = t.y + (ddy / dist) * minD;
        }
      }

      // Kolizja z bryłą Katedry z Piernika
      const cdx = nx - B2_CATHEDRAL.x;
      const cdy = ny - (B2_CATHEDRAL.y - 16);
      const cn = Math.hypot(cdx / B2_CATHEDRAL.rx, cdy / B2_CATHEDRAL.ry);
      if (cn < 1.0 && cn > 0.001) {
        nx = B2_CATHEDRAL.x + (cdx / cn);
        ny = B2_CATHEDRAL.y - 16 + (cdy / cn);
      }

      player.x = nx;
      player.y = ny;
    }

    function getSpeedModifier() {
      if (!b2State) return { add: 0, mult: 1 };
      const inMel = isInMolasses(player.x, player.y);
      b2State.inMolasses = inMel;
      if (b2State.sugarRushTimer > 0) {
        return { add: 55, mult: 1.0 };
      }
      return { add: 0, mult: inMel ? 0.55 : 1.0 };
    }

    function update(dt) {
      const s = b2State;
      if (!s) return;

      if (s.sugarRushTimer > 0) {
        s.sugarRushTimer = Math.max(0, s.sugarRushTimer - dt);
      }

      updateWanderNpc(s.drwal, dt);
      updateWanderNpc(s.malgosia, dt);

      // Kruki na polanach (kicają i uciekają przed graczem bez okruchów)
      for (const crow of s.crows) {
        if (crow.caught) continue;
        const dPl = Math.hypot(player.x - crow.x, player.y - crow.y);
        let moved = false;
        if (dPl < 155 && s.crumbCount === 0 && !s.hasCrow) {
          const ang = Math.atan2(crow.y - player.y, crow.x - player.x);
          const nx = crow.x + Math.cos(ang) * 165 * dt;
          const ny = crow.y + Math.sin(ang) * 165 * dt * PERSP_Y_SCALE;
          if (Math.hypot((nx - crow.cx) / crow.rx, (ny - crow.cy) / crow.ry) < 0.96) {
            crow.x = nx;
            crow.y = ny;
            crow.dirRow = vectorToDirRow(Math.cos(ang), Math.sin(ang), crow.dirRow);
            moved = true;
          }
        } else {
          crow.wanderPause -= dt;
          if (crow.wanderPause <= 0 && crow.wanderX === null) {
            const ang = Math.random() * Math.PI * 2;
            const rad = 0.25 + Math.random() * 0.65;
            crow.wanderX = crow.cx + Math.cos(ang) * crow.rx * rad;
            crow.wanderY = crow.cy + Math.sin(ang) * crow.ry * rad;
          }
          if (crow.wanderX !== null) {
            const dx = crow.wanderX - crow.x;
            const dy = crow.wanderY - crow.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 8) {
              crow.wanderX = null;
              crow.wanderY = null;
              crow.wanderPause = 0.9 + Math.random() * 1.8;
            } else {
              crow.x += (dx / dist) * 76 * dt;
              crow.y += (dy / dist) * 76 * dt * PERSP_Y_SCALE;
              crow.dirRow = vectorToDirRow(dx, dy, crow.dirRow);
              moved = true;
            }
          }
        }
        crow.moving = moved;
        if (moved) {
          crow.animElapsed += dt;
          if (crow.animElapsed >= 0.14) {
            crow.animElapsed = 0;
            crow.animFrame = (crow.animFrame + 1) % 4;
          }
        } else {
          crow.animFrame = 0;
        }
      }

      if (s.followers.wolf.active) updateFollower(s.followers.wolf, 84, dt, "wolf");
      if (s.followers.malgosia.active) updateFollower(s.followers.malgosia, s.followers.wolf.active ? 156 : 80, dt, "malgosia");
    }

    function renderFog(camX, camY) {
      const px = player.x - camX;
      const py = player.y - 24 - camY;
      const t = getAnimTime();

      ctx.save();
      // Bursztynowo-popielata mgła bagien przerzedzająca się wokół gracza
      const fog = ctx.createRadialGradient(px, py, 145, px, py, 640);
      fog.addColorStop(0.0, "rgba(18, 12, 16, 0.0)");
      fog.addColorStop(0.44, "rgba(24, 15, 20, 0.28)");
      fog.addColorStop(0.76, "rgba(16, 10, 15, 0.72)");
      fog.addColorStop(1.0, "rgba(10, 6, 11, 0.93)");
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);

      // Dryfujące smugi mgły i białego popiołu cukru
      for (let i = 0; i < 24; i++) {
        const wx = ((i * 257 + t * (12 + (i % 4) * 4)) % B2_W + B2_W) % B2_W;
        const wy = ((i * 193 + Math.sin(t * 0.6 + i) * 28) % B2_H + B2_H) % B2_H;
        const sx = Math.round(wx - camX);
        const sy = Math.round(wy - camY);
        if (sx < -60 || sx > VIEW_W + 60 || sy < -30 || sy > VIEW_H + 30) continue;
        const dP = Math.hypot(sx - px, sy - py);
        const clearFactor = Math.min(1, Math.max(0.15, (dP - 110) / 360));
        ctx.fillStyle = i % 3 === 0 ? `rgba(186, 154, 122, ${(0.07 * clearFactor).toFixed(3)})` : `rgba(148, 134, 142, ${(0.06 * clearFactor).toFixed(3)})`;
        ctx.fillRect(sx - 56, sy - 10, 112, 18);
      }
      ctx.restore();
    }

    function render() {
      const s = b2State;
      if (!s) return;
      const camX = Math.round(camera.x);
      const camY = Math.round(camera.y);
      const t = getAnimTime();

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(b2Backdrop, camX / 2, camY / 2, VIEW_W / 2, VIEW_H / 2, 0, 0, VIEW_W, VIEW_H);

      // Animowane bąble w kałużach melasy
      for (let i = 0; i < B2_MOLASSES_POOLS.length; i++) {
        const m = B2_MOLASSES_POOLS[i];
        const mx = m.x - camX;
        const my = m.y - camY;
        if (mx < -200 || mx > VIEW_W + 200 || my < -150 || my > VIEW_H + 150) continue;
        const phase = (t * 1.4 + i * 0.7) % 1;
        const br = Math.round(3 + phase * 9);
        ctx.strokeStyle = `rgba(135, 62, 34, ${(0.45 * (1 - phase)).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx + Math.sin(i * 3) * 24, my + Math.cos(i * 2) * 16, br, 0, Math.PI * 2);
        ctx.stroke();
      }

      const actors = [];

      // Zbierane Okruchy Kości
      for (const cr of s.crumbs) {
        if (cr.taken) continue;
        const sx = cr.x - camX;
        const sy = cr.y - camY;
        if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
        actors.push({
          sortY: cr.y,
          draw: () => {
            drawPixelHalo(ctx, sx, sy, 20, "rgba(235, 224, 202, 0.14)");
            rect(sx - 8, sy - 4, 16, 8, "#09070f");
            rect(sx - 6, sy - 3, 6, 5, "#efe8d8");
            rect(sx + 1, sy - 1, 5, 4, "#d4c9b4");
          }
        });
      }

      // Pierniki Pokusy (z ciepłą bursztynowo-czerwoną poświatą!)
      for (const sw of s.sweets) {
        if (sw.taken) continue;
        const sx = sw.x - camX;
        const sy = sw.y - camY;
        if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
        actors.push({
          sortY: sw.y,
          draw: () => {
            const pulse = 20 + Math.sin(t * 4 + sw.x) * 4;
            drawPixelHalo(ctx, sx, sy, pulse, "rgba(224, 92, 62, 0.22)");
            rect(sx - 8, sy - 10, 16, 18, "#09070f");
            rect(sx - 6, sy - 8, 12, 14, "#9c5e2c");
            rect(sx - 3, sy - 6, 2, 2, "#fff3dc");
            rect(sx + 1, sy - 6, 2, 2, "#fff3dc");
            rect(sx - 2, sy - 2, 4, 2, "#c9203b");
            rect(sx - 2, sy + 2, 4, 2, "#c9203b");
          }
        });
      }

      // Drzewa z wybielonych kości
      for (const tr of b2Trees) {
        const sx = tr.x - camX;
        const sy = tr.y - camY;
        if (sx < -120 || sx > VIEW_W + 120 || sy < -160 || sy > VIEW_H + 140) continue;
        actors.push({
          sortY: tr.y,
          draw: () => {
            const sc = tr.scale;
            drawGroundShadow(ctx, sx, sy + 4, 34 * sc, 10 * sc);
            // Wybielony pień jak kręgosłup i gałęzie-żebra
            const tw = Math.round(22 * sc);
            const th = Math.round(98 * sc);
            rect(sx - tw / 2 - 2, sy - th - 2, tw + 4, th + 6, "#09070f");
            rect(sx - tw / 2, sy - th, tw, th, "#7a736d");
            rect(sx - tw / 2 + 2, sy - th, Math.round(tw * 0.45), th, "#b5ada4");
            // Kościane żebra-gałęzie
            rect(sx - 36 * sc, sy - th * 0.72, 72 * sc, 8 * sc, "#9e968d");
            rect(sx - 28 * sc, sy - th * 0.48, 56 * sc, 7 * sc, "#8c847c");
            // Krople czarnej melasy spływające po pniu
            rect(sx - 2, sy - th * 0.55, 5, 22 * sc, "#2e100b");
          }
        });
      }

      // Zardzewiała Klatka przy Jasiu
      actors.push({
        sortY: B2_CAGE_POS.y,
        draw: () => {
          const cx = B2_CAGE_POS.x - camX;
          const cy = B2_CAGE_POS.y - camY;
          drawGroundShadow(ctx, cx, cy + 8, 52, 12);
          rect(cx - 46, cy - 86, 92, 92, "#14101a");
          rect(cx - 42, cy - 82, 84, 84, "#241e2e");
          for (let px = -34; px <= 34; px += 14) {
            rect(cx + px, cy - 82, 4, 84, "#686078");
          }
          rect(cx - 46, cy - 88, 92, 8, "#453d52");
        }
      });

      // Ruiny Starego Pieca przy Duchu Czarownicy
      actors.push({
        sortY: B2_OLD_FURNACE.y,
        draw: () => {
          const fx = B2_OLD_FURNACE.x - camX;
          const fy = B2_OLD_FURNACE.y - camY;
          drawGroundShadow(ctx, fx, fy + 8, 56, 14);
          drawPixelHalo(ctx, fx, fy - 24, 54, "rgba(102, 204, 255, 0.16)");
          rect(fx - 48, fy - 72, 96, 78, "#292530");
          rect(fx - 42, fy - 66, 84, 68, "#3e3847");
          rect(fx - 22, fy - 42, 44, 42, "#14101a");
          rect(fx - 16, fy - 34, 32, 32, "#2f5d7a");
          rect(fx - 8, fy - 24, 16, 18, "#80dcff");
        }
      });

      // Monumentalna Katedra z Piernika
      actors.push({
        sortY: B2_CATHEDRAL.y + 42,
        draw: () => {
          const kx = B2_CATHEDRAL.x - camX;
          const ky = B2_CATHEDRAL.y - camY;
          drawPixelHalo(ctx, kx, ky + 10, 140, "rgba(255, 134, 66, 0.14)");
          ctx.drawImage(b2CathedralCanvas, Math.round(kx - 170), Math.round(ky - 208));
        }
      });

      // Kruki Okruchów
      for (const crow of s.crows) {
        if (crow.caught) continue;
        actors.push({
          sortY: crow.y + 6,
          draw: () => {
            const rx = crow.x - camX;
            const ry = crow.y - camY;
            drawGroundShadow(ctx, rx, ry + 6, 18, 6);
            drawAvatar(ctx, "kruk", rx, ry + 6, 0.92, {
              dirRow: crow.dirRow,
              frameIdx: crow.moving ? crow.animFrame : 0,
              subtleBob: !crow.moving
            });
          }
        });
      }

      // Drwal (wędrujący)
      if (s.drwal.active) {
        actors.push({
          sortY: s.drwal.y + 8,
          draw: () => {
            const dx = s.drwal.x - camX;
            const dy = s.drwal.y - camY;
            drawGroundShadow(ctx, dx, dy + 8, 28, 8);
            drawAvatar(ctx, "drwal", dx, dy + 8, 1.12, {
              dirRow: s.drwal.dirRow,
              frameIdx: s.drwal.moving ? s.drwal.animFrame : 1,
              subtleBob: !s.drwal.moving
            });
          }
        });
      }

      // Małgosia (wędrująca lub podążająca)
      if (s.malgosia.active) {
        actors.push({
          sortY: s.malgosia.y + 8,
          draw: () => {
            const mx = s.malgosia.x - camX;
            const my = s.malgosia.y - camY;
            drawGroundShadow(ctx, mx, my + 8, 22, 7);
            drawAvatar(ctx, "malgosia", mx, my + 8, 1.1, {
              dirRow: s.malgosia.dirRow,
              frameIdx: s.malgosia.moving ? s.malgosia.animFrame : 1,
              subtleBob: !s.malgosia.moving
            });
          }
        });
      }

      // Jaś przy Klatce
      if (s.jas.active) {
        actors.push({
          sortY: s.jas.y + 8,
          draw: () => {
            const jx = s.jas.x - camX;
            const jy = s.jas.y - camY;
            drawGroundShadow(ctx, jx, jy + 8, 22, 7);
            drawAvatar(ctx, "jas", jx, jy + 8, 1.1, {
              dirRow: DIR_ROW.down,
              frameIdx: 1,
              subtleBob: true
            });
          }
        });
      }

      // Duch Spalonej Czarownicy przy Piecu
      if (s.witch.active) {
        actors.push({
          sortY: s.witch.y + 8,
          draw: () => {
            const wx = s.witch.x - camX;
            const wy = s.witch.y - camY;
            drawPixelHalo(ctx, wx, wy - 36, 36, "rgba(110, 212, 255, 0.18)");
            drawAvatar(ctx, "czarownica", wx, wy + 4, 1.15, { phase: 0.2 });
          }
        });
      }

      // Towarzysze (oswojony Wilk z Księgi I + Małgosia)
      if (s.followers.wolf.active) {
        const wf = s.followers.wolf;
        actors.push({
          sortY: wf.y + 8,
          draw: () => {
            const wx = wf.x - camX;
            const wy = wf.y - camY;
            drawGroundShadow(ctx, wx, wy + 8, 26, 8);
            drawAvatar(ctx, "wolf", wx, wy + 8, 1.04, {
              dirRow: wf.dirRow,
              frameIdx: wf.moving ? wf.animFrame : 0,
              subtleBob: !wf.moving
            });
          }
        });
      }
      if (s.followers.malgosia.active) {
        const mf = s.followers.malgosia;
        actors.push({
          sortY: mf.y + 8,
          draw: () => {
            const mx = mf.x - camX;
            const my = mf.y - camY;
            drawGroundShadow(ctx, mx, my + 8, 22, 7);
            drawAvatar(ctx, "malgosia", mx, my + 8, 1.1, {
              dirRow: mf.dirRow,
              frameIdx: mf.moving ? mf.animFrame : 1,
              subtleBob: !mf.moving
            });
          }
        });
      }

      // Gracz
      actors.push({
        sortY: player.y + 8,
        draw: () => {
          if (s.inMolasses && s.sugarRushTimer <= 0) {
            rect(player.x - camX - 18, player.y - camY + 6, 36, 8, "rgba(56, 18, 12, 0.72)");
          }
          drawPlayerWorld(ctx, player.x - camX, player.y + 8 - camY);
        }
      });

      actors.sort((a, b) => a.sortY - b.sortY);
      for (const a of actors) a.draw();

      // Mgła bagien melasy
      renderFog(camX, camY);

      // Dymki zachęty przy mijaniu NPC i podpowiedź [E]
      if (!isModalOpen() && !isCutsceneOpen()) {
        const invites = [
          s.drwal.active ? { x: s.drwal.x, y: s.drwal.y - 84, text: s.drwal.invite, name: "Drwal" } : null,
          s.malgosia.active ? { x: s.malgosia.x, y: s.malgosia.y - 76, text: s.malgosia.invite, name: "Małgosia" } : null
        ].filter(Boolean);

        let showedInvite = false;
        let shownInviteName = null;
        for (const inv of invites) {
          if (Math.hypot(player.x - inv.x, player.y - (inv.y + 70)) < 190) {
            drawSpeechBubble(inv.x - camX, inv.y - camY, inv.text, inv.name, 360);
            showedInvite = true;
            shownInviteName = inv.name;
            break;
          }
        }
        const ts = getTypeState();
        if (shownInviteName && shownInviteName !== ts.lastInviteNpc) {
          playVoiceGreeting(shownInviteName);
        }
        ts.lastInviteNpc = shownInviteName;

        const near = findNearestInteractable();
        if (near) drawInteractPrompt(near.x - camX, near.y - camY);

        const activeBubble = getActiveBubble();
        if (!showedInvite && activeBubble) {
          const revealChars = ts.bubbleRef === activeBubble ? ts.bubbleShown : 0;
          drawSpeechBubble(activeBubble.x - camX, activeBubble.y - camY, activeBubble.text, activeBubble.speaker, 430, { revealChars });
        }
      }
    }

    function getHudData() {
      const s = b2State;
      if (!s) return null;
      let zone = "Bagna Melasy i Las Kości";
      for (const g of B2_GLADES) {
        if (Math.hypot((player.x - g.x) / g.rx, (player.y - g.y) / g.ry) <= 1.06) {
          zone = g.zone;
          break;
        }
      }

      const invSlots = [];
      if (s.crumbCount > 0) invSlots.push({ icon: itemIcons.okruchKosci, label: "Okruchy Kości", count: s.crumbCount });
      if (s.sweetsBag > 0) invSlots.push({ icon: itemIcons.piernikPokusy, label: "Piernik Pokusy", count: s.sweetsBag });
      if (s.hasCrow) invSlots.push({ icon: AVATAR_SPECS.kruk.icon, label: "Kruk Okruchów" });
      if (s.hasAxe) invSlots.push({ icon: itemIcons.siekieraDrwala, label: "Siekiera Drwala" });
      if (s.hasOvenKey) invSlots.push({ icon: itemIcons.kluczDoPieca, label: "Klucz do Pieca" });

      const statusChips = [];
      if (globalState.permanentWolf) statusChips.push({ icon: AVATAR_SPECS.wolf.icon, text: "Towarzysz: Wilk", cls: "chip-good" });
      if (s.malgosiaFollowing) statusChips.push({ icon: AVATAR_SPECS.malgosia.icon, text: "Małgosia idzie za Tobą", cls: "chip-warn" });
      if (s.sugarRushTimer > 0) statusChips.push({ icon: itemIcons.piernikPokusy, text: `Euforia Cukru (${Math.ceil(s.sugarRushTimer)}s)`, cls: "chip-sin" });
      else if (s.inMolasses) statusChips.push({ icon: itemIcons.crippled, text: "Lepka Melasa (-45%)", cls: "chip-danger" });
      if (s.knowsWitchTruth) statusChips.push({ icon: itemIcons.kluczDoPieca, text: "Prawda o Piecu", cls: "chip-truth" });
      if (s.knowsFatherTruth) statusChips.push({ icon: itemIcons.insightEye, text: "Sekret Drwala", cls: "chip-truth" });
      if (globalState.isCrippled) statusChips.push({ icon: itemIcons.crippled, text: "Kulawy", cls: "chip-danger" });
      if (globalState.corruption > 0) statusChips.push({ icon: itemIcons.sinMark, text: `Skaza: ${globalState.corruption}`, cls: "chip-sin" });
      if (globalState.insight > 0) statusChips.push({ icon: itemIcons.insightEye, text: `Wgląd: ${globalState.insight}`, cls: "chip-truth" });

      return {
        location: `Księga II: Jaś i Małgosia — ${zone}`,
        invSlots,
        statusChips
      };
    }

    return {
      B2_W,
      B2_H,
      enterBook2,
      triggerInteraction,
      movePlayer,
      getSpeedModifier,
      update,
      render,
      getHudData
    };
  }

  global.Book2Hansel = { createBook2Module };
})(typeof window !== "undefined" ? window : globalThis);
