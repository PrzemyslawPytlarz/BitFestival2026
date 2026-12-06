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
      drawItemWorld,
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

    const B2_CATHEDRAL = { x: 3960, y: 2180, rx: 154, ry: 88 };
    const B2_OLD_FURNACE = { x: 2040, y: 2060 };
    const B2_CAGE_POS = { x: 2450, y: 720 };
    const B2_CAGE_COLLIDER = { x: B2_CAGE_POS.x - 46, y: B2_CAGE_POS.y - 54, w: 92, h: 64 };
    const B2_FURNACE_COLLIDER = { x: B2_OLD_FURNACE.x - 52, y: B2_OLD_FURNACE.y - 50, w: 104, h: 62 };

    // Stałe pozycje Pierników Pokusy (wliczone w pole dostępności, żeby nigdy nie były za ścianą drzew!)
    const B2_SWEET_SPOTS = [
      { x: 980,  y: 940  },
      { x: 1960, y: 1180 },
      { x: 2780, y: 1560 },
      { x: 3320, y: 1860 }
    ];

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
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of pts) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
        trails.push({ a: kA, b: kB, pts, minX, maxX, minY, maxY });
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

    // Szybki deterministyczny szum 2D (tablica okresowa 256x256 jak w Księdze I)
    const B2_NOISE_N = 256;
    const b2NoiseLut = new Float32Array(B2_NOISE_N * B2_NOISE_N);
    (function initB2Noise() {
      const h2 = (ix, iy) => {
        let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + 0x2b00c2;
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
      };
      const smooth = (gx, gy, period) => {
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const fx = gx - x0;
        const fy = gy - y0;
        const ux = fx * fx * (3 - 2 * fx);
        const uy = fy * fy * (3 - 2 * fy);
        const x0p = ((x0 % period) + period) % period;
        const y0p = ((y0 % period) + period) % period;
        const x1p = (x0p + 1) % period;
        const y1p = (y0p + 1) % period;
        const a = h2(x0p, y0p);
        const b = h2(x1p, y0p);
        const c = h2(x0p, y1p);
        const d = h2(x1p, y1p);
        return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
      };
      for (let y = 0; y < B2_NOISE_N; y++) {
        for (let x = 0; x < B2_NOISE_N; x++) {
          const v =
            smooth((x / B2_NOISE_N) * 8, (y / B2_NOISE_N) * 8, 8) * 0.58 +
            smooth((x / B2_NOISE_N) * 16, (y / B2_NOISE_N) * 16, 16) * 0.28 +
            smooth((x / B2_NOISE_N) * 32, (y / B2_NOISE_N) * 32, 32) * 0.14;
          b2NoiseLut[y * B2_NOISE_N + x] = v;
        }
      }
    })();

    function b2Noise(x, y) {
      const ix = ((Math.floor(x * 0.25) & 255) + 256) & 255;
      const iy = ((Math.floor(y * 0.25) & 255) + 256) & 255;
      return b2NoiseLut[iy * B2_NOISE_N + ix];
    }

    // Pole odległości ze znakiem (<= 0 na ścieżkach z kości, polanach, kieszeniach pierników i rozlewiskach melasy)
    function b2SignedDist(x, y) {
      let best = Infinity;
      for (const g of B2_GLADES) {
        const dx = (x - g.x) / g.rx;
        const dy = (y - g.y) / g.ry;
        const ell = (Math.hypot(dx, dy) - 1.0) * Math.min(g.rx, g.ry);
        if (ell < best) best = ell;
      }
      for (const sw of B2_SWEET_SPOTS) {
        const d = Math.hypot(x - sw.x, y - sw.y) - 74;
        if (d < best) best = d;
      }
      for (const m of B2_MOLASSES_POOLS) {
        const dx = (x - m.x) / (m.rx + 18);
        const dy = (y - m.y) / (m.ry + 18);
        const ell = (Math.hypot(dx, dy) - 1.0) * Math.min(m.rx + 18, m.ry + 18);
        if (ell < best) best = ell;
      }
      for (const tr of b2Trails) {
        const pad = 64 + Math.max(0, Math.min(best, 220));
        if (x < tr.minX - pad || x > tr.maxX + pad || y < tr.minY - pad || y > tr.maxY + pad) continue;
        for (let i = 0; i < tr.pts.length - 1; i++) {
          const d = distToSeg(x, y, tr.pts[i].x, tr.pts[i].y, tr.pts[i + 1].x, tr.pts[i + 1].y) - 62;
          if (d < best) best = d;
        }
      }
      return best;
    }

    // Dystans tylko do ścieżek/polan (bez melasy — do malowania wyraźnych ścieżek z popiołu i kości)
    function b2TrailDist(x, y) {
      let best = Infinity;
      for (const g of B2_GLADES) {
        const dx = (x - g.x) / g.rx;
        const dy = (y - g.y) / g.ry;
        const ell = (Math.hypot(dx, dy) - 1.0) * Math.min(g.rx, g.ry);
        if (ell < best) best = ell;
      }
      for (const tr of b2Trails) {
        const pad = 64 + Math.max(0, Math.min(best, 200));
        if (x < tr.minX - pad || x > tr.maxX + pad || y < tr.minY - pad || y > tr.maxY + pad) continue;
        for (let i = 0; i < tr.pts.length - 1; i++) {
          const d = distToSeg(x, y, tr.pts[i].x, tr.pts[i].y, tr.pts[i + 1].x, tr.pts[i + 1].y) - 58;
          if (d < best) best = d;
        }
      }
      return best;
    }

    function b2MolassesDist(x, y) {
      let best = Infinity;
      for (const m of B2_MOLASSES_POOLS) {
        const dx = (x - m.x) / m.rx;
        const dy = (y - m.y) / m.ry;
        const ell = (Math.hypot(dx, dy) - 1.0) * Math.min(m.rx, m.ry);
        if (ell < best) best = ell;
      }
      return best;
    }

    function isInMolasses(x, y) {
      const wobble = (b2Noise(x * 0.9, y * 0.9) - 0.5) * 18;
      return b2MolassesDist(x, y) + wobble <= 0;
    }

    // Pomocnik do ręcznie pikselowanych sprite'ów Księgi II z obrysem pixel-art (jak w Księdze I)
    function buildB2PixelGrid(gw, gh, drawFn, outlineColor = "#09070e", scale = 3) {
      const grid = Array.from({ length: gh }, () => new Array(gw).fill(null));
      const setPx = (x, y, col) => {
        const ix = Math.round(x);
        const iy = Math.round(y);
        if (ix >= 0 && ix < gw && iy >= 0 && iy < gh) grid[iy][ix] = col;
      };
      const fillR = (x, y, w, h, col) => {
        for (let yy = Math.round(y); yy < Math.round(y + h); yy++) {
          for (let xx = Math.round(x); xx < Math.round(x + w); xx++) {
            setPx(xx, yy, col);
          }
        }
      };
      drawFn({ setPx, fillR });
      const c = document.createElement("canvas");
      c.width = gw * scale;
      c.height = gh * scale;
      const g = c.getContext("2d");
      g.imageSmoothingEnabled = false;
      if (outlineColor) {
        g.fillStyle = outlineColor;
        for (let y = 0; y < gh; y++) {
          for (let x = 0; x < gw; x++) {
            if (grid[y][x]) continue;
            if (
              (x > 0 && grid[y][x - 1]) ||
              (x < gw - 1 && grid[y][x + 1]) ||
              (y > 0 && grid[y - 1][x]) ||
              (y < gh - 1 && grid[y + 1][x])
            ) {
              g.fillRect(x * scale, y * scale, scale, scale);
            }
          }
        }
      }
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          if (!grid[y][x]) continue;
          g.fillStyle = grid[y][x];
          g.fillRect(x * scale, y * scale, scale, scale);
        }
      }
      return c;
    }

    function renderB2Ascii(rows, palMap, scale = 3) {
      const h = rows.length;
      const w = rows[0].length;
      return buildB2PixelGrid(
        w + 2,
        h + 2,
        ({ setPx }) => {
          for (let y = 0; y < h; y++) {
            const line = rows[y];
            for (let x = 0; x < line.length; x++) {
              const ch = line[x];
              if (ch === "." || ch === " ") continue;
              const col = palMap[ch];
              if (col) setPx(x + 1, y + 1, col);
            }
          }
        },
        "#08060d",
        scale
      );
    }

    // Ręcznie pikselowane 16-bitowe drzewa z wybielonych kości, cierniste krzaki lukrowane i kopce kości
    const BONE_PAL = {
      a: "#4a4347", b: "#6e6567", c: "#998f8c", d: "#c4bab2", e: "#e6ddd3",
      m: "#260d09", M: "#471a11", r: "#5e2932", w: "#b8b0c4"
    };

    const BONE_TREE_1 = [
      "............ee...........",
      ".....ee....ede.....ee....",
      "....ede....dcb....ede....",
      ".....dcb...cb....dcb.....",
      "..ee..cb..edcb..dcb..ee..",
      ".ede...cb.dcba.dcb..ede..",
      "..dcb...cbdcbadcb..dcb...",
      "...dcb..eedcbacb..dcb....",
      "....dcbdcdcbacbdcdcb.....",
      ".....cbacdcbaacbcba......",
      "......aaedcbaaaaba.......",
      "........edcba.m..........",
      "....ee..edcba.M...ee.....",
      "...ede..dcbaa.m..ede.....",
      "....dcb.dcba....dcb......",
      ".....dcbdcbab..dcb.......",
      "......cbdcbaadcb.........",
      "........edcbaaa..........",
      "........edcbam...........",
      "........dcbaaM...........",
      "........dcbaa............",
      "........edcba............",
      ".......eedcbab...........",
      ".......edcbabb...........",
      "......eedcbabbb..........",
      ".....eddcbaabbb..........",
      "....edcb.baa.bbb.........",
      "...dcb...ba...bba........",
      "..ba.....aa....aa........"
    ];

    const BONE_TREE_2 = [
      "........ee...............",
      "...ee..ede......ee.......",
      "..ede...dcb....ede.......",
      "...dcb...cb...dcb...ee...",
      "....dcb..cb..dcb...ede...",
      ".....dcbdcb.dcb...dcb....",
      "..ee..cbdcbadcb..dcb.....",
      ".ede...eedcbacb.dcb......",
      "..dcb..edcbacbadcb.......",
      "...dcbdcdcbacbcba........",
      "....cbacdcbaaaab.........",
      ".......edcba..m..........",
      ".......edcbam.M..........",
      ".......dcbaaM............",
      "....ee.dcbaa.............",
      "...ede.edcba....ee.......",
      "....dcbdcbab...ede.......",
      ".....cbdcbaab.dcb........",
      ".......edcbaadcb.........",
      ".......edcbaaab..........",
      ".......dcbaa.............",
      "......eedcba.............",
      "......edcbab.............",
      ".....eedcbabb............",
      "....eddcbaabbb...........",
      "...edcb.baa.bba..........",
      "..dcb...ba...aa..........",
      "..aa....aa..............."
    ];

    const BONE_TREE_3 = [
      "..........ee.............",
      ".........ede....ee.......",
      "....ee...dcb...ede.......",
      "...ede...cb...dcb........",
      "....dcb.edcb.dcb...ee....",
      ".....cb.dcbadcb...ede....",
      ".....dcbdcbacbd..dcb.....",
      "..ee..cbdcbaacbdcb.......",
      ".ede...eedcbaacba........",
      "..dcb..edcbaaam..........",
      "...dcbdcdcbab.M..........",
      "....cbacdcbaa............",
      ".......edcba.............",
      ".......dcbaa.............",
      "......eedcbab............",
      ".....eedcbabb............",
      "....eddcbaabbb...........",
      "...edcb.baa.bbb..........",
      "..dcb...ba...bba.........",
      "..aa....aa....aa........."
    ];

    const BRIAR_PAL = {
      d: "#1d1421", b: "#302236", m: "#47344f", h: "#634c6e",
      s: "#e3dbd0", S: "#ffffff", r: "#b8253d", R: "#eb4d65"
    };

    const BRIAR_BUSH_1 = [
      ".....sS....h.....",
      "...bbmhhbbbmhbb..",
      "..bmhSshmhbhRhmb.",
      ".bmhmbmmhmbmrrmb.",
      ".bmmhRrmmmbmmhmb.",
      "dbbmrrmbbmmbmbmbd",
      "dbbbmmmbbhSsmbbbd",
      ".ddbbdbbbmmbbbdd.",
      "..ddddbbbbbbddd..",
      "....dddddddddd..."
    ];

    const BRIAR_BUSH_2 = [
      "....h....sS......",
      "..bbmhbbbmhhbb...",
      ".bmhRrmhbhSshmb..",
      "dbmrrmmmbmmhmmbd.",
      "dbmmbbmmhRrmbbbd.",
      "dbbbSsmbrrmbbbbd.",
      ".ddbbbbmmbbbbdd..",
      "..ddddbbbbdddd..."
    ];

    const BONE_MOUND_ART = [
      "....ee......ee...",
      "...ede.....ede...",
      "....dcb...dcb....",
      "..ee.cb..dcb.ee..",
      ".edcbdbbcdcbdedb.",
      "dbcbacbbacbacbbad",
      "ddbbabaaababbabdd",
      ".ddddaaaaaaaaadd."
    ];

    // 4 nowe gatunki dla dużo większej różnorodności biomu: Wierzba Melasowa, Grzyby Bagienne, Złamane Cukierkowe Ruiny i Kopiec Czaszek!
    const TAR_PAL = {
      a: "#1c1218", b: "#2d1d24", c: "#452c33", d: "#5e3d42",
      m: "#4a1c0e", M: "#8a3c19", g: "#d47a2e", l: "#271b2e"
    };
    const TAR_WILLOW_ART = [
      "........bbbbbb...........",
      ".....bbcccddcccbb........",
      "...bbccddccccddccbb......",
      "..bcddccbbccbbccddcb.....",
      ".bcdcb..bccccb..bcdcb....",
      ".bclb.mbccccccbm.blcb....",
      ".blb..M.bccccb.M..blb....",
      ".blb..m..bccb..g..blb....",
      "..lb.....bccb.....lb.....",
      "..lb....mbccb.....lb.....",
      "........Mbccbm...........",
      "........mbccbM...........",
      ".........bccbm...........",
      ".........bccb............",
      "........bbccbb...........",
      "........bbccbb...........",
      ".......bbbccbbb..........",
      "......bbccbbccbb.........",
      ".....bbcb.bb.bcbb........",
      "....bba...aa...abb.......",
      "...aa............aa......"
    ];

    const MUSH_PAL = {
      s: "#bfb5a6", S: "#e6ddd3", d: "#7a7069",
      r: "#6e1c2b", R: "#a82a40", h: "#d94c62", w: "#f5ebd8", g: "#2c3d2d"
    };
    const SWAMP_MUSHROOM_ART = [
      "......rRRRr......",
      "....rRRwRhRRr....",
      "...rRhhRRRwRRr...",
      "..rrRRRRRRRRrrr..",
      "...ddSSsSSdd..rRr",
      ".....dSSsd...rRwr",
      ".....dSSsd..rRRRr",
      "..rRr.dSsd...dSsd",
      ".rRwRr.dSsd..dSsd",
      "rRRRRr.dSsd..dSsd",
      ".dSSd.gdSSdggdSsd",
      ".gddggddssddddssg"
    ];

    const CANDY_PAL = {
      g: "#4a2612", G: "#753f1e", h: "#99572b",
      i: "#dcd0bc", I: "#ffffff", r: "#b82238", R: "#e6455c", m: "#2e4730"
    };
    const CANDY_RUIN_ART = [
      ".........rRRr....",
      "........rIIIRr...",
      "........rRRIIr...",
      "........rIIRRr...",
      "..IIII..rRRIIr...",
      ".IgGGGI.rIIRRr...",
      ".gGhhGgi.rRRr....",
      ".gGGGGgg.rIIr....",
      ".gGhhGgg.rRRr....",
      ".ggGGggg.rIIr....",
      "mmgGGggmmrRRrm...",
      ".mmggggmmmmrrm..."
    ];

    const SKULL_CAIRN_ART = [
      "......eeeee......",
      ".....edeeede.....",
      "....eddeeedde....",
      "....edaeeedae....",
      "....eddeeedde....",
      ".....dcbabcd.....",
      "..ee..cbabc..ee..",
      ".edcbdbbabcdbcde.",
      "dbcbacbbabbbacbad",
      ".ddbbabaaababbdd."
    ];

    const b2Sprites = {
      trees: [
        { canvas: renderB2Ascii(BONE_TREE_1, BONE_PAL, 3), r: 22, footY: 88 },
        { canvas: renderB2Ascii(BONE_TREE_2, BONE_PAL, 3), r: 20, footY: 84 },
        { canvas: renderB2Ascii(BONE_TREE_3, BONE_PAL, 3), r: 18, footY: 60 },
        { canvas: renderB2Ascii(TAR_WILLOW_ART, TAR_PAL, 3), r: 21, footY: 64 }
      ],
      bushes: [
        { canvas: renderB2Ascii(BRIAR_BUSH_1, BRIAR_PAL, 3), r: 20, footY: 30 },
        { canvas: renderB2Ascii(BRIAR_BUSH_2, BRIAR_PAL, 3), r: 18, footY: 24 }
      ],
      mound: { canvas: renderB2Ascii(BONE_MOUND_ART, BONE_PAL, 3), r: 18, footY: 24 },
      mushroom: { canvas: renderB2Ascii(SWAMP_MUSHROOM_ART, MUSH_PAL, 3), r: 16, footY: 36 },
      candyRuin: { canvas: renderB2Ascii(CANDY_RUIN_ART, CANDY_PAL, 3), r: 18, footY: 36 },
      skullCairn: { canvas: renderB2Ascii(SKULL_CAIRN_ART, BONE_PAL, 3), r: 18, footY: 30 }
    };

    // Gęsty, organiczny Las Wybielonych Kości z przestrzenną siatką kolizji (jak w Księdze I!)
    const B2_CELL = 160;
    const b2TreeGrid = new Map();
    function b2CellKey(cx, cy) { return (cx << 16) ^ cy; }
    function insertB2Tree(t) {
      const cx = Math.floor(t.x / B2_CELL);
      const cy = Math.floor(t.y / B2_CELL);
      const k = b2CellKey(cx, cy);
      let arr = b2TreeGrid.get(k);
      if (!arr) { arr = []; b2TreeGrid.set(k, arr); }
      arr.push(t);
    }
    function queryB2Trees(minX, minY, maxX, maxY) {
      const res = [];
      const x0 = Math.floor(minX / B2_CELL);
      const x1 = Math.floor(maxX / B2_CELL);
      const y0 = Math.floor(minY / B2_CELL);
      const y1 = Math.floor(maxY / B2_CELL);
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const arr = b2TreeGrid.get(b2CellKey(cx, cy));
          if (arr) for (let i = 0; i < arr.length; i++) res.push(arr[i]);
        }
      }
      return res;
    }

    function buildBoneTrees() {
      const rng = createRng(0xb00c2026);
      const trees = [];
      const canPlace = (x, y, minDist) => {
        if (x < 56 || x > B2_W - 56 || y < 56 || y > B2_H - 56) return false;
        const near = queryB2Trees(x - minDist, y - minDist, x + minDist, y + minDist);
        for (const t of near) {
          if (Math.hypot(x - t.x, y - t.y) < minDist) return false;
        }
        return true;
      };

      // Pass 1: gęsta ściana drzew kości i ciernistych krzaków wzdłuż krawędzi ścieżek i polan
      for (let gx = 64; gx < B2_W - 64; gx += 62) {
        for (let gy = 64; gy < B2_H - 64; gy += 56) {
          const x = gx + (rng() - 0.5) * 44;
          const y = gy + (rng() - 0.5) * 40;
          const sd = b2SignedDist(x, y);
          if (sd < 24) continue;
          const isEdge = sd < 82;
          const minDist = isEdge ? 44 : 74;
          if (!canPlace(x, y, minDist)) continue;
          const roll = rng();
          const nearCath = Math.hypot(x - B2_CATHEDRAL.x, y - B2_CATHEDRAL.y) < 920;
          const nearMol = b2MolassesDist(x, y) < 120;
          let kind = "tree";
          let variant = Math.floor(rng() * 4);
          if (nearMol && rng() < 0.55) variant = 3; // Wierzba melasowa częściej przy bagnach!
          let r = b2Sprites.trees[variant].r;
          if (isEdge && nearCath && roll < 0.24) {
            kind = "candyRuin";
            variant = 0;
            r = b2Sprites.candyRuin.r;
          } else if (isEdge && roll < 0.28) {
            kind = "bush";
            variant = Math.floor(rng() * 2);
            r = b2Sprites.bushes[variant].r;
          } else if (isEdge && roll < 0.40) {
            kind = "mushroom";
            variant = 0;
            r = b2Sprites.mushroom.r;
          } else if (isEdge && roll < 0.48) {
            kind = "skullCairn";
            variant = 0;
            r = b2Sprites.skullCairn.r;
          } else if (isEdge && roll < 0.54) {
            kind = "mound";
            variant = 0;
            r = b2Sprites.mound.r;
          }
          const t = {
            x: Math.round(x),
            y: Math.round(y),
            kind,
            variant,
            flip: rng() < 0.5,
            r
          };
          trees.push(t);
          insertB2Tree(t);
        }
      }
      return trees;
    }

    const b2Trees = buildBoneTrees();

    // Pre-render organicznego podłoża Bagien Melasy i Lasu Wybielonych Kości (ImageData + Bayer dithering 4x4, 2240x1408 @ 2x)
    function buildBook2Backdrop() {
      const sw = B2_W / 2;
      const sh = B2_H / 2;
      const c = document.createElement("canvas");
      c.width = sw;
      c.height = sh;
      const g = c.getContext("2d");
      g.imageSmoothingEnabled = false;
      const rng = createRng(0x521e1a5a);

      const BAYER4 = [
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5]
      ];
      const pickDither = (val, x, y, palette) => {
        const clamped = Math.max(0, Math.min(0.9999, val));
        const scaled = clamped * (palette.length - 1);
        const idx = Math.floor(scaled);
        const frac = scaled - idx;
        const thresh = (BAYER4[y & 3][x & 3] + 0.5) / 16;
        return palette[Math.min(palette.length - 1, idx + (frac > thresh ? 1 : 0))];
      };

      const PAL_BOG = [
        [14, 11, 18],
        [21, 17, 25],
        [29, 24, 32],
        [38, 32, 39],
        [47, 40, 45]
      ];
      const PAL_BOG_MOSS = [
        [18, 22, 19],
        [26, 33, 25],
        [36, 45, 33],
        [48, 58, 42]
      ];
      const PAL_TRAIL = [
        [42, 34, 38],
        [56, 47, 49],
        [72, 62, 62],
        [90, 78, 75],
        [110, 97, 91],
        [132, 119, 110]
      ];
      const PAL_CATH_EARTH = [
        [40, 23, 16],
        [55, 33, 22],
        [73, 44, 29],
        [92, 57, 36],
        [114, 73, 46],
        [138, 96, 65]
      ];
      const PAL_MOLASSES = [
        [14, 5, 4],
        [26, 9, 6],
        [44, 16, 9],
        [68, 28, 15],
        [96, 44, 22]
      ];

      // Wstępna siatka odległości co 16px (32px świata) z interpolacją dwuliniową = błyskawiczne ImageData!
      const STEP = 16;
      const gw = Math.ceil(sw / STEP) + 1;
      const gh = Math.ceil(sh / STEP) + 1;
      const trailGrid = new Float32Array(gw * gh);
      const molGrid = new Float32Array(gw * gh);
      for (let gy = 0; gy < gh; gy++) {
        const wy = gy * STEP * 2;
        for (let gx = 0; gx < gw; gx++) {
          const wx = gx * STEP * 2;
          trailGrid[gy * gw + gx] = b2TrailDist(wx, wy);
          molGrid[gy * gw + gx] = b2MolassesDist(wx, wy);
        }
      }
      const sampleGrid = (arr, px, py) => {
        const fx = px / STEP;
        const fy = py / STEP;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const tx = fx - x0;
        const ty = fy - y0;
        const x1 = Math.min(gw - 1, x0 + 1);
        const y1 = Math.min(gh - 1, y0 + 1);
        const i00 = y0 * gw + x0;
        const i10 = y0 * gw + x1;
        const i01 = y1 * gw + x0;
        const i11 = y1 * gw + x1;
        return (
          arr[i00] * (1 - tx) * (1 - ty) +
          arr[i10] * tx * (1 - ty) +
          arr[i01] * (1 - tx) * ty +
          arr[i11] * tx * ty
        );
      };

      if (typeof g.createImageData === "function") {
        const img = g.createImageData(sw, sh);
        const data = img.data;
        const cathX = B2_GLADES[7].x;
        const cathY = B2_GLADES[7].y;
        const furnX = B2_OLD_FURNACE.x;
        const furnY = B2_OLD_FURNACE.y;

        for (let py = 0; py < sh; py++) {
          const wy = py * 2;
          for (let px = 0; px < sw; px++) {
            const wx = px * 2;
            const n1 = b2Noise(wx * 0.55, wy * 0.55);
            const n2 = b2Noise(wx * 1.9 + 113, wy * 1.9 + 47);
            const n3 = b2Noise(wx * 4.7 + 29, wy * 4.7 + 191);
            // Drobne ziarno pikselowe (rozbija wszelkie gładkie plamy!)
            const grain = ((((Math.imul(px, 73856093) ^ Math.imul(py, 19349663)) >>> 0) & 255) / 255 - 0.5);
            const wobble = (n1 - 0.5) * 30 + (n2 - 0.5) * 14;

            const td = sampleGrid(trailGrid, px, py) + wobble;
            const md = sampleGrid(molGrid, px, py) + (n1 - 0.5) * 44 + (n2 - 0.5) * 20;

            let col;
            if (md <= 0) {
              // Zawirowana, lepka melasa z ciemnymi wirami i bursztynowym połyskiem
              const depth = Math.min(1, -md / 48);
              const swirl = Math.sin(n1 * 11 + n2 * 6) * 0.5 + 0.5;
              const v = Math.max(0, Math.min(1, (1 - depth * 0.65) * 0.42 + swirl * 0.34 + n3 * 0.20 + grain * 0.12));
              col = pickDither(v, px, py, PAL_MOLASSES);
            } else if (md < 18 && td > 4) {
              // Błotnisty, popękany brzeg melasy
              const shore = 0.14 + n2 * 0.36 + n3 * 0.18 + grain * 0.14;
              col = pickDither(shore, px, py, PAL_CATH_EARTH);
            } else if (td <= 8) {
              // Chropowata, realistyczna ścieżka z popiołu i ubitej ziemi albo polana z ziarnem
              const dCath = Math.hypot((wx - cathX) / 360, (wy - cathY) / 280) + (n1 - 0.5) * 0.32 + (n2 - 0.5) * 0.12;
              const dFurn = Math.hypot((wx - furnX) / 220, (wy - furnY) / 180) + (n1 - 0.5) * 0.26;
              const centerFactor = Math.min(1, Math.max(0, (-td + 8) / 52));
              const tex = centerFactor * 0.52 + n2 * 0.28 + n3 * 0.20 + grain * 0.18;
              if (dCath < 0.96) {
                col = pickDither(tex * 0.92, px, py, PAL_CATH_EARTH);
              } else if (dFurn < 0.96) {
                col = pickDither(tex * 0.55 + 0.08, px, py, PAL_TRAIL);
              } else {
                col = pickDither(tex, px, py, PAL_TRAIL);
              }
            } else {
              // Bogate, wielotonowe poszycie bagienne: plamy ciemnego mchu torfowego, popiołu i wilgotnej ziemi
              const mossPatch = b2Noise(wx * 0.38 + 201, wy * 0.38 + 89);
              const bogVal = n1 * 0.42 + n2 * 0.34 + n3 * 0.24 + grain * 0.20;
              if (mossPatch > 0.56) {
                col = pickDither(bogVal, px, py, PAL_BOG_MOSS);
              } else {
                col = pickDither(bogVal, px, py, PAL_BOG);
              }
            }

            const o = (py * sw + px) * 4;
            data[o] = col[0];
            data[o + 1] = col[1];
            data[o + 2] = col[2];
            data[o + 3] = 255;
          }
        }
        g.putImageData(img, 0, 0);
      } else {
        g.fillStyle = "#140f17";
        g.fillRect(0, 0, sw, sh);
      }

      // Kamienna, obsypana cukrem ścieżka prowadząca na schody Katedry z Piernika
      for (let i = 0; i < 11; i++) {
        const sx = Math.round(B2_CATHEDRAL.x * 0.5 - 12 + Math.sin(i * 0.7) * 8);
        const sy = Math.round((B2_CATHEDRAL.y + 42 + i * 16) * 0.5);
        const w = 13 + (i % 3) * 3;
        g.fillStyle = "#1c1210";
        g.fillRect(sx - 1, sy - 1, w + 2, 7);
        g.fillStyle = i % 2 === 0 ? "#7a6d66" : "#695d57";
        g.fillRect(sx, sy, w, 5);
        g.fillStyle = "#c9bfb4";
        g.fillRect(sx + 1, sy, w - 2, 1);
      }

      // 1. Rozłożyste kępy bagiennych trzcin, suchych paproci i wystających korzeni na obrzeżach ścieżek i bagien
      for (let i = 0; i < 240; i++) {
        const rx = 50 + Math.floor(rng() * (sw - 100));
        const ry = 50 + Math.floor(rng() * (sh - 100));
        const wx = rx * 2, wy = ry * 2;
        const td = b2TrailDist(wx, wy);
        const md = b2MolassesDist(wx, wy);
        if (md <= 2) continue;
        if (td > -6 && td < 55) {
          if (i % 3 === 0) {
            // Kępa ciemnych bagiennych paproci / trzcin
            g.fillStyle = "#1a241b";
            g.fillRect(rx - 4, ry, 9, 3);
            g.fillStyle = "#2b3b28";
            g.fillRect(rx - 3, ry - 3, 2, 4);
            g.fillRect(rx, ry - 4, 2, 5);
            g.fillRect(rx + 3, ry - 2, 2, 3);
            g.fillStyle = "#41543a";
            g.fillRect(rx, ry - 4, 1, 2);
          } else if (i % 3 === 1) {
            // Splątany, wybielony korzeń wystający z poszycia
            g.fillStyle = "#1a141c";
            g.fillRect(rx - 4, ry + 2, 10, 2);
            g.fillStyle = "#6e6562";
            g.fillRect(rx - 4, ry, 8, 2);
            g.fillStyle = "#9c928c";
            g.fillRect(rx - 2, ry - 1, 5, 1);
          } else {
            // Skupisko małych, omszałych kamieni i kościanych drzazg
            g.fillStyle = "#17131a";
            g.fillRect(rx - 1, ry + 2, 6, 2);
            g.fillStyle = "#595054";
            g.fillRect(rx, ry, 5, 3);
            g.fillStyle = "#877c7e";
            g.fillRect(rx + 1, ry, 3, 1);
            g.fillStyle = "#c9bfb2";
            g.fillRect(rx + 6, ry + 2, 3, 2);
          }
        }
      }

      // 2. Naturalne skupiska okruchów kości, kamyków popiołu i pęknięć wzdłuż ścieżek
      for (const tr of b2Trails) {
        for (let idx = 0; idx < tr.pts.length; idx++) {
          const p = tr.pts[idx];
          for (let k = 0; k < 5; k++) {
            const ox = (rng() - 0.5) * 52;
            const oy = (rng() - 0.5) * 52;
            const bx = Math.round(p.x * 0.5 + ox);
            const by = Math.round(p.y * 0.5 + oy);
            if (k === 0) {
              g.fillStyle = "#261f22";
              g.fillRect(bx, by + 1, 4, 2);
              g.fillStyle = "#dfd5c7";
              g.fillRect(bx, by, 3, 2);
            } else if (k === 1) {
              g.fillStyle = "#362d30";
              g.fillRect(bx, by, 5, 2);
              g.fillStyle = "#7d716a";
              g.fillRect(bx + 1, by, 3, 1);
            } else if (k === 2 && rng() < 0.45) {
              // Ciemne pęknięcie wyschniętej ziemi
              g.fillStyle = "#241d21";
              g.fillRect(bx, by, 4, 1);
              g.fillRect(bx + 3, by + 1, 3, 1);
            } else if (rng() < 0.35) {
              g.fillStyle = "#344230";
              g.fillRect(bx, by, 1, 4);
              g.fillRect(bx + 2, by + 1, 1, 3);
            }
          }
        }
      }

      // 3. Pokruszony piernik, cukrowe okruchy i lukier rozsypane wokół polany Katedry
      for (let i = 0; i < 42; i++) {
        const ang = rng() * Math.PI * 2;
        const dist = 40 + rng() * 145;
        const gx = Math.round(B2_GLADES[7].x * 0.5 + Math.cos(ang) * dist);
        const gy = Math.round(B2_GLADES[7].y * 0.5 + Math.sin(ang) * dist * 0.78);
        if (i % 3 === 0) {
          g.fillStyle = "#361b0c";
          g.fillRect(gx, gy + 1, 5, 3);
          g.fillStyle = "#8a4d24";
          g.fillRect(gx, gy, 4, 2);
          g.fillStyle = "#efe5d1";
          g.fillRect(gx + 1, gy, 2, 1);
        } else {
          g.fillStyle = "#d9cfc0";
          g.fillRect(gx, gy, 2, 2);
        }
      }

      // 4. Zróżnicowane, półzatopione żebra i refleksy na kałużach melasy
      for (let mi = 0; mi < B2_MOLASSES_POOLS.length; mi++) {
        const m = B2_MOLASSES_POOLS[mi];
        const mx = Math.round(m.x * 0.5 + (rng() - 0.5) * 24);
        const my = Math.round(m.y * 0.5 + (rng() - 0.5) * 16);
        g.fillStyle = "#7a381d";
        g.fillRect(mx - 12, my - 6, 10 + (mi % 3) * 3, 2);
        if (mi % 2 === 0) {
          g.fillStyle = "#bfb5a6";
          g.fillRect(mx + 4, my + 2, 2, 5);
          g.fillRect(mx + 6, my + 1, 4, 2);
        }
      }

      return c;
    }

    const b2Backdrop = buildBook2Backdrop();

    // Pre-render szczegółowej, trójwymiarowej Katedry z Piernika (3/4 3D, przypory, rozeta, lukier, płonący piec; 380x330 px)
    function buildCathedralSprite() {
      const c = document.createElement("canvas");
      c.width = 380;
      c.height = 330;
      const g = c.getContext("2d");
      g.imageSmoothingEnabled = false;
      const px = (x, y, w, h, col) => {
        g.fillStyle = col;
        g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      };

      // Miękki cień 3D pod katedrą i po jej prawej stronie
      px(22, 282, 310, 36, "rgba(0, 0, 0, 0.52)");
      px(300, 260, 62, 42, "rgba(0, 0, 0, 0.34)");

      // Cofająca się prawa ściana 3D katedry (głębia w cieniu!)
      for (let dx = 0; dx < 32; dx++) {
        const lift = Math.round(dx * 0.45);
        px(312 + dx, 148 - lift, 1, 146, dx % 8 === 0 ? "#2e1508" : "#42200d");
        px(312 + dx, 148 - lift, 1, 8, "#261106"); // cień okapu
      }
      // Boczne okno cukierkowe na prawej ścianie 3D
      for (let dx = 0; dx < 12; dx++) {
        const lift = Math.round(dx * 0.45);
        px(320 + dx, 198 - lift, 1, 28, "#1c0e14");
        if (dx >= 2 && dx <= 9) px(320 + dx, 202 - lift, 1, 20, dx % 3 === 0 ? "#1c0e14" : "#b86b28");
      }

      // Korpus główny z cegiełek piernika
      px(36, 144, 278, 152, "#381c0b");
      px(42, 148, 266, 144, "#6e3b19");
      for (let by = 154; by < 288; by += 12) {
        px(42, by, 266, 2, "#4d2710");
        const sh = ((by / 12) % 2) * 14;
        for (let bx = 46 + sh; bx < 302; bx += 28) {
          px(bx, by, 2, 12, "#4d2710");
          px(bx + 2, by + 2, 10, 2, "#854a22");
        }
      }

      // Dwie gotyckie wieże piernikowe po bokach z 3D krawędzią
      const drawTower = (tx) => {
        px(tx - 2, 74, 62, 222, "#241106");
        px(tx, 76, 56, 218, "#572c12");
        px(tx + 4, 80, 44, 210, "#75401c");
        px(tx + 48, 78, 8, 214, "#3d1e0c"); // prawy bok wieży 3D
        // Sople lukru pod gzymsem wieży
        px(tx - 4, 74, 66, 8, "#f2e8d5");
        for (let ix = tx; ix < tx + 54; ix += 11) {
          px(ix, 82, 5, 7 + ((ix * 7) % 10), ix % 22 === 0 ? "#b82038" : "#e3d7bf");
        }
        // Strzelisty hełm wieży
        for (let r = 0; r < 12; r++) {
          const hw = 30 - r * 2.4;
          px(tx + 28 - hw, 72 - r * 5, hw * 2, 6, r % 2 === 0 ? "#42200d" : "#613216");
          px(tx + 28 + hw - 4, 72 - r * 5, 4, 6, "#291206");
        }
        // Złoty krzyżyk / iglica na szczycie wieży
        px(tx + 26, 6, 4, 14, "#e6bd63");
        px(tx + 22, 10, 12, 3, "#e6bd63");
        // Wąskie okno witrażowe w wieży
        px(tx + 18, 110, 20, 36, "#1f121a");
        px(tx + 22, 114, 12, 28, "#d43d54");
        px(tx + 27, 114, 2, 28, "#1f121a");
      };
      drawTower(32);
      drawTower(260);

      // Główny stromy dach katedry z prawą połacią 3D
      for (let r = 0; r < 16; r++) {
        const hw = 112 - r * 6.5;
        const ry = 144 - r * 6;
        px(174 - hw, ry, hw * 2, 7, r % 2 === 0 ? "#4d2510" : "#693618");
        px(174 + hw - 6, ry, 24, 7, "#331608"); // zacieniona prawa połać 3D dachu
      }
      // Grube sople białego lukru i krwistego karmelu na okapie!
      px(36, 142, 280, 10, "#f5ecd9");
      px(36, 142, 280, 3, "#ffffff");
      for (let ix = 44; ix < 306; ix += 16) {
        const dh = 9 + ((ix * 13) % 18);
        px(ix, 151, 6, dh, ix % 32 === 0 ? "#b81d36" : "#e3d6bc");
      }

      // Cukierkowa rozeta witrażowa + Żółty Znak na szczycie nawy
      drawPixelHalo(g, 174, 104, 22, "#24131c");
      drawPixelHalo(g, 174, 104, 16, "#d97a36");
      drawPixelHalo(g, 174, 104, 9, "#f5ce69");
      px(172, 86, 4, 36, "#24131c");
      px(156, 102, 36, 4, "#24131c");
      px(171, 60, 6, 22, "#f5ce69");
      px(160, 68, 28, 4, "#f5ce69");

      // Wielki, łukowy żarzący się piec-brama w centrum
      px(120, 180, 108, 114, "#141018");
      px(126, 172, 96, 12, "#141018");
      px(128, 188, 92, 102, "#ff5521");
      px(136, 196, 76, 92, "#ff9f38");
      px(148, 208, 52, 76, "#ffe680");
      px(160, 224, 28, 54, "#fff8cf");
      // Masywne żelazne kraty pieca
      for (let kx = 140; kx <= 204; kx += 16) {
        px(kx, 186, 5, 106, "#1f1b26");
        px(kx + 1, 186, 2, 106, "#3a3345");
      }
      px(126, 226, 96, 5, "#1f1b26");
      px(126, 258, 96, 5, "#1f1b26");

      // Kamienno-piernikowe schodki 3D przed wejściem
      px(110, 290, 128, 7, "#8a7d74");
      px(110, 297, 128, 5, "#4f4640");
      px(98, 302, 152, 7, "#756a62");
      px(98, 309, 152, 5, "#3d3632");

      // Boczne okna witrażowe z cukierków
      px(64, 188, 36, 52, "#24131c");
      px(68, 192, 28, 44, "#c93048");
      px(81, 192, 2, 44, "#24131c");
      px(68, 213, 28, 2, "#24131c");
      px(248, 188, 36, 52, "#24131c");
      px(252, 192, 28, 44, "#e09f3e");
      px(265, 192, 2, 44, "#24131c");
      px(252, 213, 28, 2, "#24131c");

      return c;
    }

    // Pre-render szczegółowej Zardzewiałej Klatki 3D (116x112 px)
    function buildCageSprite() {
      return buildB2PixelGrid(58, 56, ({ setPx, fillR }) => {
        // Ciemna tylna ściana krat (głębia 3D)
        fillR(11, 10, 36, 38, "#1b1724");
        for (let bx = 15; bx <= 43; bx += 7) {
          fillR(bx, 10, 2, 38, "#342d40");
        }
        // Dno klatki z rozrzuconymi kośćmi i zębami
        fillR(7, 45, 44, 6, "#2c2536");
        fillR(9, 46, 40, 3, "#453b52");
        fillR(16, 46, 5, 2, "#d9cfc0");
        fillR(32, 47, 6, 2, "#cfc4b4");
        // Przednie grube pręty ze śladami rdzy
        for (let bx = 9; bx <= 47; bx += 7) {
          fillR(bx, 9, 3, 40, "#5c556b");
          fillR(bx, 9, 1, 40, "#837b94");
          if (bx % 14 === 2) fillR(bx, 22, 3, 7, "#7d4128"); // rdza
        }
        // Uchylone drzwiczki klatki z rozbitą kłódką
        fillR(48, 20, 7, 26, "#4c4559");
        fillR(50, 22, 3, 22, "#221d2b");
        fillR(47, 32, 4, 5, "#8f6735");
        // Łukowaty dach klatki i łańcuch u góry
        fillR(7, 8, 44, 4, "#3d364a");
        fillR(11, 5, 36, 4, "#4f475e");
        fillR(17, 3, 24, 3, "#655c75");
        fillR(27, 0, 4, 4, "#7a718a");
        setPx(28, 1, "#a69db8");
      }, "#09070e", 2);
    }

    // Pre-render szczegółowych Ruin Starego Pieca 3D (136x112 px)
    function buildFurnaceSprite() {
      return buildB2PixelGrid(68, 56, ({ setPx, fillR }) => {
        // Pęknięty kamienny komin z prawej strony
        fillR(42, 4, 14, 24, "#3b3645");
        fillR(43, 4, 6, 24, "#544e61");
        fillR(52, 6, 4, 22, "#292530");
        fillR(40, 2, 18, 4, "#635c70");
        // Prawy cofający się bok 3D pieca
        for (let dx = 0; dx < 10; dx++) {
          const lift = Math.round(dx * 0.45);
          fillR(52 + dx, 20 - lift, 1, 31, dx % 4 === 0 ? "#24202b" : "#302b38");
        }
        // Główna kamienno-ceglana bryła starego pieca
        fillR(10, 18, 43, 33, "#363140");
        for (let by = 20; by < 48; by += 6) {
          fillR(11, by, 41, 5, by % 12 === 2 ? "#4a4457" : "#403b4a");
          fillR(11, by, 41, 1, "#5e576e");
          for (let bx = 14 + ((by / 6) % 2) * 5; bx < 48; bx += 10) {
            fillR(bx, by, 1, 5, "#26222e");
          }
        }
        // Łukowe palenisko z chłodnym, błękitnym żarem popiołu
        fillR(20, 28, 22, 23, "#14101a");
        fillR(22, 25, 18, 4, "#14101a");
        fillR(23, 31, 16, 19, "#245473");
        fillR(26, 35, 10, 14, "#4fa8d9");
        fillR(28, 39, 6, 9, "#a3e8ff");
        // Uchylone żelazne drzwiczki pieca po lewej
        fillR(11, 29, 8, 20, "#24202b");
        fillR(12, 31, 6, 16, "#3a3445");
        setPx(17, 38, "#c9a055");
        // Błękitno-szary popiół wysypany przed paleniskiem
        fillR(18, 50, 26, 4, "#4f5e6e");
        fillR(22, 51, 18, 2, "#87b4cc");
      }, "#09070e", 2);
    }

    const b2CathedralCanvas = buildCathedralSprite();
    const b2CageCanvas = buildCageSprite();
    const b2FurnaceCanvas = buildFurnaceSprite();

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
        jasAsked: false,
        drwalAsked: false,
        malgosiaTalked: false,
        malgosiaAsked: false,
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
          orb: { cls: orbCls, label: orbLabel, souvenirs },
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

      if (!s.drwalAsked) {
        openModal({
          title: "Drwal (Ojciec)",
          rightPortrait: "drwal",
          rightName: "Drwal",
          body:
            `Zgarbiony mężczyzna w ciężkiej kapocie wyłania się spomiędzy drzew z białych kości. Na jego ramieniu połyskuje stara, zakrwawiona siekiera.${crippledLine}\n\n` +
            "„Nie jedz niczego, co znajdziesz w tym lesie, obcy. Cukier trzyma tu dłużej niż łańcuch.”",
          choices: [
            {
              label: "„Co tu robisz z tą zakrwawioną siekierą na skraju bagna?”",
              onClick: () => {
                s.drwalAsked = true;
                openModal({
                  title: "Drwal — Ślad Okruchów",
                  rightPortrait: "drwal",
                  rightName: "Drwal",
                  body:
                    "Drwal ciężko wzdycha i opiera topór o wyschnięty korzeń.\n\n" +
                    "„Szukam mojego Jasia i Małgosi... choć boję się, że z tego, co weszło do pieca, wróciło coś zupełnie innego. Zostały po nich tylko białe ślady i zapach spalonego cukru. Powiedz, co zamierzasz z tym zrobić.”",
                  choices: [{ label: "Przejdź do wyboru akcji", onClick: talkToDrwal }]
                });
              }
            },
            { label: "Odejdź bez słowa", onClick: closeModal }
          ]
        });
        return;
      }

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

      if (!s.malgosiaAsked) {
        openModal({
          title: "Małgosia",
          rightPortrait: "malgosia",
          rightName: "Małgosia",
          body:
            `Pośród wybielonych pni stoi drobna dziewczynka w fartuszku poplamionym gęstym karmelem. W jej głosie brzmi słodka, zbyt idealna melodia.${devourerNote}${wolfNote}\n\n` +
            "„Zgubiłeś się w melasie, prawda? Dawno nikt nowy nie zaszedł tak daleko...”",
          choices: [
            {
              label: "„Co robisz sama wśród tych kościanych drzew i skąd ten zapach karmelu?”",
              onClick: () => {
                s.malgosiaAsked = true;
                openModal({
                  title: "Małgosia — Zaproszenie do Katedry",
                  rightPortrait: "malgosia",
                  rightName: "Małgosia",
                  body:
                    "Dziewczynka przekrzywia głowę i uśmiecha się zbyt szeroko.\n\n" +
                    "„Czekam na gości! Jaś pilnuje naszej klatki, a dalej stoi nasza Katedra z Piernika. Jesteśmy tacy głodni, a ty pachniesz jeszcze ciepłym życiem... Pójdziesz ze mną?”",
                  choices: [{ label: "Przejdź do wyboru akcji", onClick: talkToMalgosia }]
                });
              }
            },
            { label: "„Zaczekaj na ścieżce — zbadam jeszcze bagna.”", onClick: closeModal }
          ]
        });
        return;
      }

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

      if (!s.jasAsked) {
        openModal({
          title: "Jaś — Zardzewiała Klatka",
          rightPortrait: "jas",
          rightName: "Jaś",
          body:
            "Obok otwartej, zardzewiałej klatki kuca wychudzony chłopiec. Przesypuje między palcami garść białych zębów zamiast kamyków.\n\n" +
            "„Nie podchodź za szybko... znowu mi burczy w brzuchu.”",
          choices: [
            {
              label: "„Dlaczego siedzisz przy otwartej klatce? Co tu robisz?”",
              onClick: () => {
                s.jasAsked = true;
                openModal({
                  title: "Jaś — Nieustanny Głód",
                  rightPortrait: "jas",
                  rightName: "Jaś",
                  body:
                    "Chłopiec ściska zęby w dłoni tak mocno, aż bieleją mu kłykcie.\n\n" +
                    "„Rzucałem okruchy, ale czarny kruk wszystko wydziobał. Zostały tylko zęby... Tak strasznie boli mnie brzuch. Masz coś ciepłego? Cokolwiek żywego albo słodkiego?”",
                  choices: [{ label: "Przejdź do wyboru akcji", onClick: talkToJas }]
                });
              }
            },
            { label: "Cofnij się od klatki", onClick: closeModal }
          ]
        });
        return;
      }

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

    function resolveB2Circle(pos, rad = 16) {
      let nx = Math.max(76, Math.min(B2_W - 76, pos.x));
      let ny = Math.max(76, Math.min(B2_H - 76, pos.y));

      // 1. Kolizje wyłącznie z fizycznymi obiektami: drzewami, wierzbami, krzakami, grzybami, ruinami i kopcami
      const nearTrees = queryB2Trees(nx - 68, ny - 68, nx + 68, ny + 68);
      for (const t of nearTrees) {
        const ddx = nx - t.x;
        const ddy = ny - t.y;
        const dist = Math.hypot(ddx, ddy);
        const minD = t.r + rad;
        if (dist < minD && dist > 0.001) {
          nx = t.x + (ddx / dist) * minD;
          ny = t.y + (ddy / dist) * minD;
        }
      }

      // 3. Hitbox prostokątny Zardzewiałej Klatki oraz Ruin Starego Pieca
      const pushOutBox = (box) => {
        const cx = Math.max(box.x, Math.min(nx, box.x + box.w));
        const cy = Math.max(box.y, Math.min(ny, box.y + box.h));
        const dx = nx - cx;
        const dy = ny - cy;
        const d = Math.hypot(dx, dy);
        if (d < rad) {
          if (d > 0.001) {
            nx = cx + (dx / d) * rad;
            ny = cy + (dy / d) * rad;
          } else {
            ny = box.y + box.h + rad;
          }
        }
      };
      pushOutBox(B2_CAGE_COLLIDER);
      pushOutBox(B2_FURNACE_COLLIDER);

      // 4. Kolizja z bryłą Katedry z Piernika
      const cdx = nx - B2_CATHEDRAL.x;
      const cdy = ny - (B2_CATHEDRAL.y - 16);
      const cn = Math.hypot(cdx / B2_CATHEDRAL.rx, cdy / B2_CATHEDRAL.ry);
      if (cn < 1.0 && cn > 0.001) {
        nx = B2_CATHEDRAL.x + cdx / cn;
        ny = B2_CATHEDRAL.y - 16 + cdy / cn;
      }

      pos.x = nx;
      pos.y = ny;
    }

    function movePlayer(dx, dy) {
      player.x += dx;
      player.y += dy;
      resolveB2Circle(player, 16);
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

      if (s.followers.wolf.active) updateFollower(s.followers.wolf, 84, dt, "wolf", (p) => resolveB2Circle(p, 12));
      if (s.followers.malgosia.active) updateFollower(s.followers.malgosia, s.followers.wolf.active ? 156 : 80, dt, "malgosia", (p) => resolveB2Circle(p, 12));
    }

    // Pikselowy, bezszwowy kafelek mgły bagiennej (identyczna technika 2x jak w Księdze I!)
    function buildB2FogTile() {
      const N = 256;
      const c = document.createElement("canvas");
      c.width = N;
      c.height = N;
      const g = c.getContext("2d");
      if (typeof g.createImageData !== "function") return c;
      const img = g.createImageData(N, N);
      const data = img.data;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const v = b2Noise(x * 4, y * 4) * 0.65 + b2Noise(x * 8 + 73, y * 8 + 29) * 0.35;
          const b = v > 0.68 ? 1.0 : v > 0.56 ? 0.66 : v > 0.45 ? 0.32 : 0.0;
          const o = (y * N + x) * 4;
          data[o] = 188;
          data[o + 1] = 166;
          data[o + 2] = 178;
          data[o + 3] = Math.round(b * 64);
        }
      }
      g.putImageData(img, 0, 0);
      return c;
    }

    const b2FogTile = buildB2FogTile();
    const b2FogOverlay = document.createElement("canvas");
    b2FogOverlay.width = VIEW_W / 2;
    b2FogOverlay.height = VIEW_H / 2;
    const b2FogCtx = b2FogOverlay.getContext("2d");

    function renderFog(camX, camY) {
      const fw = b2FogOverlay.width;
      const fh = b2FogOverlay.height;
      const t = getAnimTime();

      b2FogCtx.save();
      b2FogCtx.globalCompositeOperation = "source-over";
      b2FogCtx.clearRect(0, 0, fw, fh);

      // 1. Gęsta, mroczna zasłona spowijająca oddalone części Bagien Melasy
      b2FogCtx.fillStyle = "rgba(11, 7, 14, 0.86)";
      b2FogCtx.fillRect(0, 0, fw, fh);

      // 2. Dwie przesuwające się warstwy pikselowej mgły zakotwiczone w przestrzeni świata
      const tileN = b2FogTile.width;
      const drawFogLayer = (scrollX, scrollY, alpha, scale) => {
        const step = tileN * scale;
        const ox = -((((camX * 0.5 + scrollX) % step) + step) % step);
        const oy = -((((camY * 0.5 + scrollY) % step) + step) % step);
        b2FogCtx.globalAlpha = alpha;
        for (let y = oy; y < fh; y += step) {
          for (let x = ox; x < fw; x += step) {
            b2FogCtx.drawImage(b2FogTile, Math.round(x), Math.round(y), step, step);
          }
        }
      };
      b2FogCtx.imageSmoothingEnabled = false;
      drawFogLayer(t * 9, t * 3.2, 0.44, 1);
      drawFogLayer(-t * 5.5 + 84, t * 4.6 + 36, 0.28, 1.5);
      b2FogCtx.globalAlpha = 1;

      // 3. Oddychające przerzedzenie mgły wokół gracza
      const px = (player.x - camX) * 0.5;
      const py = (player.y - 22 - camY) * 0.5;
      const breathe = Math.sin(t * 1.4) * 4;
      const clearInner = 84 + breathe;
      const clearOuter = 236 + breathe;

      b2FogCtx.globalCompositeOperation = "destination-out";
      const playerCut = b2FogCtx.createRadialGradient(px, py, clearInner * 0.35, px, py, clearOuter);
      playerCut.addColorStop(0.0, "rgba(0, 0, 0, 1.0)");
      playerCut.addColorStop(0.42, "rgba(0, 0, 0, 0.96)");
      playerCut.addColorStop(0.72, "rgba(0, 0, 0, 0.52)");
      playerCut.addColorStop(0.90, "rgba(0, 0, 0, 0.16)");
      playerCut.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
      b2FogCtx.fillStyle = playerCut;
      b2FogCtx.fillRect(0, 0, fw, fh);

      // Prześwity mgły wokół żarzącej się Katedry z Piernika oraz Ruin Starego Pieca
      const cutGlow = (wx, wy, rInner, rOuter, strength) => {
        const gx = (wx - camX) * 0.5;
        const gy = (wy - camY) * 0.5;
        if (gx < -180 || gx > fw + 180 || gy < -180 || gy > fh + 180) return;
        const gCut = b2FogCtx.createRadialGradient(gx, gy, rInner, gx, gy, rOuter);
        gCut.addColorStop(0.0, `rgba(0, 0, 0, ${strength})`);
        gCut.addColorStop(0.55, `rgba(0, 0, 0, ${(strength * 0.45).toFixed(2)})`);
        gCut.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
        b2FogCtx.fillStyle = gCut;
        b2FogCtx.fillRect(0, 0, fw, fh);
      };
      cutGlow(B2_CATHEDRAL.x, B2_CATHEDRAL.y - 30, 24, 155, 0.72);
      cutGlow(B2_OLD_FURNACE.x, B2_OLD_FURNACE.y - 24, 14, 105, 0.58);

      b2FogCtx.restore();

      // 4. Nałożenie warstwy pikselowej mgły 2x + eteryczna bursztynowo-popielata poświata brzegowa
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(b2FogOverlay, 0, 0, VIEW_W, VIEW_H);

      const worldPx = player.x - camX;
      const worldPy = player.y - 22 - camY;
      const rimGrad = ctx.createRadialGradient(worldPx, worldPy, clearInner * 1.4, worldPx, worldPy, clearOuter * 2.1);
      rimGrad.addColorStop(0.0, "rgba(0, 0, 0, 0)");
      rimGrad.addColorStop(0.45, "rgba(182, 142, 118, 0.08)");
      rimGrad.addColorStop(0.75, "rgba(138, 108, 128, 0.13)");
      rimGrad.addColorStop(1.0, "rgba(12, 7, 16, 0.22)");
      ctx.fillStyle = rimGrad;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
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

      // Zbierane Okruchy Kości (grafika z assets/items/okruch_kosci.png + miękki cień)
      for (const cr of s.crumbs) {
        if (cr.taken) continue;
        const sx = cr.x - camX;
        const sy = cr.y - camY;
        if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
        actors.push({
          sortY: cr.y,
          draw: () => {
            drawPixelHalo(ctx, sx, sy - 4, 20, "rgba(235, 224, 202, 0.14)");
            drawGroundShadow(ctx, sx, sy + 4, 13, 4);
            drawItemWorld(ctx, "okruchKosci", sx, sy - 5, 28);
          }
        });
      }

      // Pierniki Pokusy (grafika z assets/items/piernik_pokusy.png + ciepła poświata i miękki cień)
      for (const sw of s.sweets) {
        if (sw.taken) continue;
        const sx = sw.x - camX;
        const sy = sw.y - camY;
        if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
        actors.push({
          sortY: sw.y,
          draw: () => {
            const pulse = 20 + Math.sin(t * 4 + sw.x) * 4;
            drawPixelHalo(ctx, sx, sy - 6, pulse, "rgba(224, 92, 62, 0.22)");
            drawGroundShadow(ctx, sx, sy + 5, 15, 5);
            drawItemWorld(ctx, "piernikPokusy", sx, sy - 7, 32);
          }
        });
      }

      // Drzewa z wybielonych kości, cierniste krzaki i kopce kości (szybkie zapytanie przestrzenne)
      const visTrees = queryB2Trees(camX - 130, camY - 140, camX + VIEW_W + 130, camY + VIEW_H + 160);
      for (const tr of visTrees) {
        const sx = tr.x - camX;
        const sy = tr.y - camY;
        const sp =
          tr.kind === "bush"
            ? b2Sprites.bushes[tr.variant]
            : tr.kind === "mound"
            ? b2Sprites.mound
            : tr.kind === "mushroom"
            ? b2Sprites.mushroom
            : tr.kind === "candyRuin"
            ? b2Sprites.candyRuin
            : tr.kind === "skullCairn"
            ? b2Sprites.skullCairn
            : b2Sprites.trees[tr.variant];
        actors.push({
          sortY: tr.y,
          draw: () => {
            drawGroundShadow(ctx, sx, sy + 4, tr.kind === "tree" ? 30 : 22, tr.kind === "tree" ? 9 : 7);
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.translate(Math.round(sx), Math.round(sy));
            if (tr.flip) ctx.scale(-1, 1);
            ctx.drawImage(sp.canvas, -Math.round(sp.canvas.width / 2), -sp.footY);
            ctx.restore();
          }
        });
      }

      // Szczegółowa Zardzewiała Klatka 3D przy Jasiu
      actors.push({
        sortY: B2_CAGE_POS.y,
        draw: () => {
          const cx = B2_CAGE_POS.x - camX;
          const cy = B2_CAGE_POS.y - camY;
          drawGroundShadow(ctx, cx, cy + 8, 54, 13);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(b2CageCanvas, Math.round(cx - 58), Math.round(cy - 98));
        }
      });

      // Szczegółowe Ruiny Starego Pieca 3D przy Duchu Czarownicy
      actors.push({
        sortY: B2_OLD_FURNACE.y,
        draw: () => {
          const fx = B2_OLD_FURNACE.x - camX;
          const fy = B2_OLD_FURNACE.y - camY;
          drawGroundShadow(ctx, fx, fy + 8, 60, 15);
          drawPixelHalo(ctx, fx - 4, fy - 22, 58, "rgba(102, 204, 255, 0.16)");
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(b2FurnaceCanvas, Math.round(fx - 64), Math.round(fy - 94));
        }
      });

      // Monumentalna Katedra z Piernika 3D (ciepły blask skupiony w samym palenisku!)
      actors.push({
        sortY: B2_CATHEDRAL.y + 42,
        draw: () => {
          const kx = B2_CATHEDRAL.x - camX;
          const ky = B2_CATHEDRAL.y - camY;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(b2CathedralCanvas, Math.round(kx - 174), Math.round(ky - 242));
          drawPixelHalo(ctx, kx, ky - 14, 72, "rgba(255, 134, 66, 0.14)");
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
            drawGroundShadow(ctx, wx, wy + 3, 24, 7);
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
