(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  const VIEW_W = 1280;
  const VIEW_H = 720;

  // Biblioteka: ponad 2x większa w obu osiach niż ekran 1280x720
  const LIB_W = 2880;
  const LIB_H = 1280;

  // Las Czerwonego Kapturka: 35x22 kafelków po 128px = 4480x2816 (ponad 3.4x większy od Biblioteki)
  const TILE = 128;

  // Elementy UI
  const hudEl = document.getElementById("hud");
  const hudLocationEl = document.getElementById("hud-location");
  const hudStatusEl = document.getElementById("hud-status");
  const hudRightEl = document.getElementById("hud-right");
  const hudOrbsEl = document.getElementById("hud-orbs");
  const controlsHintEl = document.getElementById("controls-hint");
  const prologueHintEl = document.getElementById("prologue-hint");
  const modalEl = document.getElementById("fullscreen-modal");
  const modalTitleEl = document.getElementById("modal-title");
  const modalPortraitsEl = document.getElementById("modal-portraits");
  const portraitLeftCanvas = document.getElementById("portrait-left");
  const portraitRightImg = document.getElementById("portrait-right-img");
  const portraitRightCanvas = document.getElementById("portrait-right-canvas");
  const portraitRightNameEl = document.getElementById("portrait-right-name");
  const modalOrbWrapEl = document.getElementById("modal-orb-wrap");
  const modalOrbEl = document.getElementById("modal-orb");
  const modalOrbCaptionEl = document.getElementById("modal-orb-caption");
  const modalBodyEl = document.getElementById("modal-body");
  const modalChoicesEl = document.getElementById("modal-choices");

  // ============================================================================
  // ŁADOWANIE GRAFIK POSTACI (przezroczyste PNG z folderu assets/)
  // ============================================================================
  const spritePaths = {
    foolProlog: "assets/glupiec_prolog.png",
    foolLibrary: "assets/glupiec_biblioteka.png",
    hunter: "assets/mysliwy.png",
    wolf: "assets/wilk.png",
    kapturek: "assets/kapturek.png",
    patrik: "assets/patrik.png"
  };

  const sprites = {};
  for (const [key, src] of Object.entries(spritePaths)) {
    const img = new Image();
    img.src = src;
    sprites[key] = img;
  }

  function drawSprite(img, cx, footY, drawW, drawH, flipX = false) {
    if (!img || !img.complete || img.naturalWidth === 0) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(cx), Math.round(footY));
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(img, Math.round(-drawW / 2), Math.round(-drawH), Math.round(drawW), Math.round(drawH));
    ctx.restore();
  }

  // ============================================================================
  // GLOBALNY STAN GRY (przenoszony między Biblioteką a baśniami)
  // ============================================================================
  let scene = "prologue"; // "prologue" | "library" | "forest"
  let modalOpen = false;
  let activeBubble = null; // { x, y, text, speaker }

  const globalState = {
    completedRedRidingHood: false,
    orbs: [], // { color: "gold"|"crimson"|"blue", name: string }
    permanentWolf: false, // Jeśli oswojony Wilk przeżył, zostaje na stałe
    isCrippled: false, // Efekt "Kulawy" po kolaboracji z Myśliwym
    speedBonus: 0, // Z Biurka Poświęcenia
    souvenirs: [], // Pamiątki do poświęcenia przy Biurku
    lastEndingType: null, // "original" | "evil" | "truth"
    lastEndingSummary: ""
  };

  const keys = {};
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    keys[k] = true;

    if (scene === "prologue") {
      if (k === " " || k === "enter") {
        e.preventDefault();
        advancePrologue();
      } else if (k === "escape") {
        e.preventDefault();
        enterLibrary();
      }
      return;
    }

    if (modalOpen) {
      if (k === "escape") {
        closeModal();
      }
      return;
    }

    if (k === "e" || k === " " || k === "enter") {
      e.preventDefault();
      if (scene === "library") triggerLibraryInteraction();
      else if (scene === "forest") triggerForestInteraction();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  canvas.addEventListener("click", () => {
    if (scene === "prologue") advancePrologue();
  });

  // ============================================================================
  // POMOCNICZE RYSOWANIE (statyczny pixel-art BEZ ANIMACJI, czcionka VT323)
  // ============================================================================
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  // Statyczny pixel-art gracza (skala ~44x72 px na mapie, bez animacji)
  function drawPlayerStatic(targetCtx, cx, footY, scale = 1, facing = 1) {
    targetCtx.save();
    targetCtx.translate(Math.round(cx), Math.round(footY));
    targetCtx.scale(facing * scale, scale);

    const p = (x, y, w, h, c) => {
      targetCtx.fillStyle = c;
      targetCtx.fillRect(x, y, w, h);
    };

    // Cień
    p(-16, -4, 32, 8, "rgba(0,0,0,0.45)");
    // Buty i nogi
    p(-11, -16, 8, 16, "#161321");
    p(3, -16, 8, 16, "#161321");
    p(-12, -5, 10, 5, "#2b2028");
    p(2, -5, 10, 5, "#2b2028");
    // Płaszcz
    p(-18, -48, 36, 34, "#1e1a2e");
    p(-15, -46, 30, 30, "#2f2947");
    p(-6, -44, 12, 28, "#40385e");
    // Czerwony szal
    p(-15, -50, 30, 7, "#9e3748");
    p(-17, -45, 7, 13, "#7d2938");
    // Głowa
    p(-12, -68, 24, 20, "#e6dcd0");
    // Włosy / kaptur
    p(-14, -72, 28, 9, "#191524");
    p(-14, -66, 5, 12, "#191524");
    p(9, -66, 5, 8, "#191524");
    // Oczy
    p(0, -61, 3, 5, "#171321");
    p(7, -61, 3, 5, "#171321");

    targetCtx.restore();
  }

  // Statyczny pixel-art Babci (skala ~46x72 px, bez animacji)
  function drawGrandmaStatic(targetCtx, cx, footY, scale = 1) {
    targetCtx.save();
    targetCtx.translate(Math.round(cx), Math.round(footY));
    targetCtx.scale(scale, scale);

    const p = (x, y, w, h, c) => {
      targetCtx.fillStyle = c;
      targetCtx.fillRect(x, y, w, h);
    };

    p(-16, -4, 32, 8, "rgba(0,0,0,0.45)");
    // Suknia
    p(-18, -44, 36, 42, "#3a2e45");
    p(-14, -42, 28, 38, "#4d3d5c");
    // Fartuch
    p(-10, -34, 20, 30, "#cfc5b6");
    // Chusta na ramionach
    p(-16, -48, 32, 10, "#75485a");
    // Głowa i siwy kok
    p(-11, -66, 22, 18, "#e3d4c3");
    p(-13, -72, 26, 9, "#c9c4cc");
    p(-7, -76, 14, 6, "#b0aab5");
    // Okulary
    p(-8, -60, 6, 5, "#262033");
    p(2, -60, 6, 5, "#262033");
    p(-6, -59, 3, 3, "#a8c7e0");
    p(4, -59, 3, 3, "#a8c7e0");

    targetCtx.restore();
  }

  // Dymek czatu z łamaniem tekstu (czcionka VT323, statyczny)
  function wrapText(text, maxWidth) {
    ctx.font = '24px "VT323", monospace';
    const words = text.split(" ");
    const lines = [];
    let current = "";
    for (const w of words) {
      const test = current ? current + " " + w : w;
      if (ctx.measureText(test).width > maxWidth) {
        if (current) lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawSpeechBubble(anchorX, anchorY, text, speaker = "", maxW = 420) {
    ctx.font = '24px "VT323", monospace';
    const lines = wrapText(text, maxW - 28);
    const lineH = 25;
    const headerH = speaker ? 24 : 0;
    const boxW = Math.min(
      maxW,
      Math.max(
        160,
        ...lines.map((l) => ctx.measureText(l).width + 30),
        speaker ? ctx.measureText(speaker).width + 30 : 0
      )
    );
    const boxH = headerH + lines.length * lineH + 22;

    let bx = Math.round(anchorX - boxW / 2);
    let by = Math.round(anchorY - boxH - 16);

    bx = Math.max(16, Math.min(VIEW_W - boxW - 16, bx));
    by = Math.max(16, Math.min(VIEW_H - boxH - 28, by));

    rect(bx - 3, by - 3, boxW + 6, boxH + 6, "#08070d");
    rect(bx, by, boxW, boxH, "#171324");
    ctx.strokeStyle = "#8a75a8";
    ctx.lineWidth = 2;
    ctx.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);

    const tailX = Math.max(bx + 20, Math.min(bx + boxW - 20, Math.round(anchorX)));
    rect(tailX - 6, by + boxH, 12, 4, "#171324");
    rect(tailX - 4, by + boxH + 4, 8, 4, "#171324");
    rect(tailX - 2, by + boxH + 8, 4, 4, "#8a75a8");

    let ty = by + 25;
    if (speaker) {
      ctx.fillStyle = "#f0c874";
      ctx.fillText(speaker, bx + 14, ty);
      ty += headerH;
    }
    ctx.fillStyle = "#f2ebde";
    for (const line of lines) {
      ctx.fillText(line, bx + 14, ty);
      ty += lineH;
    }
  }

  // ============================================================================
  // MODAL PEŁNOEKRANOWY (konwersacje fabularne, Biurko Poświęcenia, Kule)
  // ============================================================================
  function openModal({ title, body, choices, rightPortrait = null, rightName = "", orb = null }) {
    modalOpen = true;
    activeBubble = null;
    modalTitleEl.textContent = title;
    modalBodyEl.textContent = body;

    // Portrety dwupostaciowe
    if (rightPortrait) {
      modalPortraitsEl.classList.remove("hidden");
      const pCtx = portraitLeftCanvas.getContext("2d");
      pCtx.clearRect(0, 0, portraitLeftCanvas.width, portraitLeftCanvas.height);
      drawPlayerStatic(pCtx, 70, 152, 1.9, 1);

      portraitRightNameEl.textContent = rightName;
      if (rightPortrait === "grandma") {
        portraitRightImg.classList.add("hidden");
        portraitRightCanvas.classList.remove("hidden");
        const gCtx = portraitRightCanvas.getContext("2d");
        gCtx.clearRect(0, 0, portraitRightCanvas.width, portraitRightCanvas.height);
        drawGrandmaStatic(gCtx, 70, 152, 1.9);
      } else {
        portraitRightCanvas.classList.add("hidden");
        portraitRightImg.classList.remove("hidden");
        portraitRightImg.src = rightPortrait;
      }
    } else {
      modalPortraitsEl.classList.add("hidden");
    }

    // Kula zakończenia
    if (orb) {
      modalOrbWrapEl.classList.remove("hidden");
      modalOrbEl.className = "orb-display " + orb.cls;
      modalOrbCaptionEl.textContent = orb.label;
    } else {
      modalOrbWrapEl.classList.add("hidden");
    }

    modalChoicesEl.innerHTML = "";
    for (const ch of choices) {
      const btn = document.createElement("button");
      btn.className = "choice-btn" + (ch.style ? " " + ch.style : "");
      btn.textContent = ch.label;
      btn.addEventListener("click", ch.onClick);
      modalChoicesEl.appendChild(btn);
    }
    modalEl.classList.remove("hidden");
  }

  function closeModal() {
    modalOpen = false;
    modalEl.classList.add("hidden");
  }

  // ============================================================================
  // SCENA 1: PROLOG (Gracz z lewej, Głupiec z prawej, dymki nad postaciami)
  // ============================================================================
  const prologueLines = [
    { speaker: "fool", text: "W końcu otworzyłeś oczy. Nie szukaj tu gotowego scenariusza — wchodzisz w nieznane." },
    { speaker: "player", text: "Kim jesteś? I co to za miejsce?" },
    { speaker: "fool", text: "Jestem Głupcem. A za mną rozciąga się Biblioteka starych, wyblakłych baśni." },
    { speaker: "fool", text: "Zanim zapytasz o drogę powrotną... Twoja dusza jest u mnie." },
    { speaker: "player", text: "Oddaj mi ją." },
    { speaker: "fool", text: "Odzyskasz ją, jeśli zapłacisz cenę. Przez dekady baśnie osłabły i straciły swoją prawdziwą twarz." },
    { speaker: "fool", text: "Wejdziesz w nie i przyniesiesz mi ich Rdzeń — Kulę, której kolor zależy od tego, jak domkniesz historię." },
    { speaker: "player", text: "Mam coś poświęcić, żeby odzyskać duszę?" },
    { speaker: "fool", text: "Tak działa ten świat. Chodź — w Bibliotece czeka już pierwsza księga." }
  ];

  let prologueIdx = 0;

  function advancePrologue() {
    prologueIdx++;
    if (prologueIdx >= prologueLines.length) {
      enterLibrary();
    }
  }

  function renderPrologue() {
    rect(0, 0, VIEW_W, VIEW_H, "#0c0a14");
    // Kamienna posadzka (statyczna)
    rect(120, 560, VIEW_W - 240, 14, "#231d36");
    rect(160, 574, VIEW_W - 320, 10, "#171326");
    rect(120, 560, VIEW_W - 240, 3, "#433863");

    // Gracz po LEWEJ, Głupiec po PRAWEJ
    const leftX = 330;
    const rightX = 940;
    const floorY = 560;

    drawPlayerStatic(ctx, leftX, floorY, 3.0, 1);
    drawSprite(sprites.foolProlog, rightX, floorY, 240, 270, false);

    const current = prologueLines[Math.min(prologueIdx, prologueLines.length - 1)];
    if (current.speaker === "fool") {
      drawSpeechBubble(rightX, floorY - 278, current.text, "Głupiec", 520);
    } else {
      drawSpeechBubble(leftX, floorY - 230, current.text, "Ty", 440);
    }
  }

  // ============================================================================
  // SCENA 2: BIBLIOTEKA (2880 x 1280, kamera śledzi postać, 1 + 10 ksiąg)
  // ============================================================================
  const player = {
    x: 1440,
    y: 520,
    w: 32,
    h: 20,
    baseSpeed: 230,
    facing: 1
  };

  const camera = { x: 0, y: 0 };

  function getPlayerSpeed() {
    let spd = player.baseSpeed + globalState.speedBonus;
    if (globalState.isCrippled) spd = Math.max(95, Math.round(spd * 0.55));
    return spd;
  }

  const libBookshelves = [
    // Skrzydło Zachodnie
    { x: 220, y: 420, w: 260, h: 52, tall: 185 },
    { x: 580, y: 420, w: 260, h: 52, tall: 185 },
    { x: 220, y: 820, w: 260, h: 52, tall: 185 },
    { x: 580, y: 820, w: 260, h: 52, tall: 185 },
    // Nawa Główna
    { x: 1020, y: 860, w: 240, h: 52, tall: 185 },
    { x: 1620, y: 860, w: 240, h: 52, tall: 185 },
    // Skrzydło Wschodnie
    { x: 2040, y: 420, w: 260, h: 52, tall: 185 },
    { x: 2400, y: 420, w: 260, h: 52, tall: 185 },
    { x: 2040, y: 820, w: 260, h: 52, tall: 185 },
    { x: 2400, y: 820, w: 260, h: 52, tall: 185 }
  ];

  const libFool = {
    x: 1600,
    y: 350,
    w: 68,
    h: 44,
    lineIdx: 0,
    preLines: [
      "Zdobądź mi Kulę z księgi Czerwonego Kapturka, a odzyskasz swoją duszę.",
      "Czerwona księga leży w głównej nawie. Pamiętaj — nic nie jest tam za darmo.",
      "Wróć dopiero wtedy, gdy domkniesz historię lasu. Wtedy porozmawiamy."
    ]
  };

  const libDesk = {
    x: 1230,
    y: 365,
    w: 136,
    h: 54
  };

  const libBooks = [
    {
      id: "red",
      title: "Czerwony Kapturek",
      active: true,
      x: 1440,
      y: 660,
      color: "#b83042",
      accent: "#f2ca7e",
      discovered: false,
      description:
        "Księga otwiera się na pierwszej stronie z zapachem wilgotnego lasu i popiołu.\n\nWewnątrz czeka labirynt ścieżek, 3 polany, Zając Patrik, Wilk, Myśliwy, Czerwony Kapturek i Chatka Babci w najdalszym punkcie."
    },
    { id: "f1", title: "Księga I — Zatrzymany Zegar", active: false, x: 350, y: 540, color: "#3b6896", accent: "#bdd9f5", discovered: false, whisper: "Okładka tyka cicho. Ta baśń jest jeszcze zamknięta na przyszłość." },
    { id: "f2", title: "Księga II — Głos z Głębin", active: false, x: 710, y: 540, color: "#287573", accent: "#9ce0dc", discovered: false, whisper: "Pachnie solą morską. Strony nie chcą się jeszcze rozkleić." },
    { id: "f3", title: "Księga III — Odłamek Lodu", active: false, x: 350, y: 960, color: "#5d7ba3", accent: "#e3f2ff", discovered: false, whisper: "Zamarznięta pieczęć blokuje otwarcie tego tomu." },
    { id: "f4", title: "Księga IV — Okruchy Chleba", active: false, x: 710, y: 960, color: "#8a5930", accent: "#ebc38f", discovered: false, whisper: "Ścieżka na okładce urwana. Czeka na swoją kolej." },
    { id: "f5", title: "Księga V — Drewniane Serce", active: false, x: 1140, y: 1000, color: "#91633d", accent: "#f2d69b", discovered: false, whisper: "Pachnie wiórami. Tom pozostaje zapieczętowany." },
    { id: "f6", title: "Księga VI — Wrzeciono Snu", active: false, x: 1740, y: 1000, color: "#684178", accent: "#dfc2eb", discovered: false, whisper: "Opleciona cierniem. Historia śpi." },
    { id: "f7", title: "Księga VII — Szklany Ślad", active: false, x: 2170, y: 540, color: "#4b5c8a", accent: "#dce7ff", discovered: false, whisper: "Północ jeszcze nie wybiła. Księga zamknięta." },
    { id: "f8", title: "Księga VIII — Wieża bez Drzwi", active: false, x: 2530, y: 540, color: "#876b39", accent: "#fae19d", discovered: false, whisper: "Złota zakładka nie drgnie. Baśń na przyszłość." },
    { id: "f9", title: "Księga IX — Zwierciadło Popiołu", active: false, x: 2170, y: 960, color: "#703747", accent: "#e8a5b5", discovered: false, whisper: "Z kart bije zapach gorzkiego jabłka. Zamknięta." },
    { id: "f10", title: "Księga X — Pusta Kronika", active: false, x: 2530, y: 960, color: "#474157", accent: "#c9c1d9", discovered: false, whisper: "Bez tytułu. Czeka na koniec wszystkich innych ksiąg." }
  ];

  const libColliders = [
    { x: 0, y: 0, w: LIB_W, h: 270 },
    { x: 0, y: LIB_H - 48, w: LIB_W, h: 48 },
    { x: 0, y: 0, w: 60, h: LIB_H },
    { x: LIB_W - 60, y: 0, w: 60, h: LIB_H },
    { x: libFool.x - 36, y: libFool.y - 24, w: libFool.w, h: libFool.h },
    { x: libDesk.x - 68, y: libDesk.y - 24, w: libDesk.w, h: libDesk.h },
    ...libBookshelves.map((s) => ({ x: s.x, y: s.y, w: s.w, h: s.h })),
    ...libBooks.map((b) => ({ x: b.x - 24, y: b.y - 14, w: 48, h: 28 }))
  ];

  function enterLibrary() {
    scene = "library";
    modalOpen = false;
    activeBubble = null;
    prologueHintEl.classList.add("hidden");
    hudEl.classList.remove("hidden");
    controlsHintEl.classList.remove("hidden");
    player.x = 1440;
    player.y = 520;
    player.facing = 1;
    snapCamera(LIB_W, LIB_H);
    updateHud();
  }

  function findNearestLibraryInteractable() {
    let best = null;
    let bestDist = 110;

    const dFool = Math.hypot(player.x - libFool.x, player.y - (libFool.y + 18));
    if (dFool < bestDist) {
      bestDist = dFool;
      best = { type: "fool", target: libFool, x: libFool.x, y: libFool.y - 86 };
    }

    const dDesk = Math.hypot(player.x - libDesk.x, player.y - (libDesk.y + 16));
    if (dDesk < bestDist) {
      bestDist = dDesk;
      best = { type: "desk", target: libDesk, x: libDesk.x, y: libDesk.y - 68 };
    }

    for (const b of libBooks) {
      const d = Math.hypot(player.x - b.x, player.y - b.y);
      if (d < bestDist) {
        bestDist = d;
        best = { type: "book", target: b, x: b.x, y: b.y - 72 };
      }
    }
    return best;
  }

  function openSacrificeDeskModal() {
    if (globalState.souvenirs.length === 0) {
      openModal({
        title: "Biurko Poświęcenia",
        body:
          "Tutaj oddajesz zdobyte w baśniach Pamiątki w zamian za modyfikatory przemieszczania się.\n\n" +
          `Aktualny bonus prędkości: +${globalState.speedBonus} px/s` +
          (globalState.isCrippled ? "\nAktywna kara: KULAWY (-45% prędkości ruchu)" : "") +
          "\n\nNie posiadasz teraz żadnych Pamiątek do poświęcenia.",
        choices: [{ label: "Odejdź od biurka", onClick: closeModal }]
      });
      return;
    }

    const choices = globalState.souvenirs.map((item, idx) => ({
      label: `Poświęć: ${item.name} -> ${item.modLabel}`,
      style: "crimson",
      onClick: () => {
        globalState.speedBonus += item.speedAdd;
        globalState.souvenirs.splice(idx, 1);
        updateHud();
        openSacrificeDeskModal();
      }
    }));
    choices.push({ label: "Odejdź od biurka", onClick: closeModal });

    openModal({
      title: "Biurko Poświęcenia",
      body:
        "Wybierz Pamiątkę, którą chcesz oddać na wadze, aby na stałe ulepszyć swoje przemieszczanie się.\n" +
        `Aktualny bonus prędkości: +${globalState.speedBonus} px/s`,
      choices
    });
  }

  function openPostTaleFoolConversation() {
    const endingNote =
      globalState.lastEndingType === "truth"
        ? "Odkryłeś, kto naprawdę trzymał nóż za plecami w tym lesie. Myśliwy nie żyje — Błękitna Kula Prawdy świeci zimnym, czystym światłem."
        : globalState.lastEndingType === "evil"
        ? "Wszedłeś w układ z Myśliwym. Karmazynowa Kula Zdrady jest ciężka, a Twój krok już nigdy nie będzie taki sam."
        : "Domknąłeś legendę klasycznie. Złota Kula Legendy przywróciła księdze jej dawny kształt.";

    const wolfLine = globalState.permanentWolf
      ? "\n\nWidzę też, że Wilk został przy Tobie. Oswojony instynkt to rzadki towarzysz — pójdzie za Tobą do kolejnych ksiąg."
      : "";

    openModal({
      title: "Rozmowa z Głupcem",
      rightPortrait: spritePaths.foolProlog,
      rightName: "Głupiec",
      body:
        `„${endingNote}${wolfLine}\n\nWiesz już, dlaczego ta historia musiała boleć. Bez straty nie ma ciężaru.”`,
      choices: [
        {
          label: "Zapytaj o swoją duszę",
          onClick: () =>
            openModal({
              title: "Rozmowa z Głupcem",
              rightPortrait: spritePaths.foolProlog,
              rightName: "Głupiec",
              body:
                "„Jedna Kula to dopiero początek. W tej Bibliotece drzemie jeszcze dziesięć ksiąg. Gdy kolejne się obudzą, wrócimy do rozmowy o Twojej duszy.”",
              choices: [{ label: "Zakończ rozmowę", onClick: closeModal }]
            })
        },
        {
          label: "Zapytaj o Biurko Poświęcenia",
          onClick: () =>
            openModal({
              title: "Rozmowa z Głupcem",
              rightPortrait: spritePaths.foolProlog,
              rightName: "Głupiec",
              body:
                "„Jeśli wyniosłeś z lasu jakieś Pamiątki, połóż je na Biurku Poświęcenia obok mnie. Każda ofiara uczyni Twój krok szybszym.”",
              choices: [{ label: "Zakończ rozmowę", onClick: closeModal }]
            })
        },
        {
          label: "Zakończ rozmowę",
          onClick: closeModal
        }
      ]
    });
  }

  function triggerLibraryInteraction() {
    const near = findNearestLibraryInteractable();
    if (!near) {
      activeBubble = null;
      return;
    }

    if (near.type === "fool") {
      if (globalState.completedRedRidingHood) {
        openPostTaleFoolConversation();
      } else {
        const line = libFool.preLines[libFool.lineIdx % libFool.preLines.length];
        libFool.lineIdx++;
        activeBubble = { x: libFool.x, y: libFool.y - 84, text: line, speaker: "Głupiec" };
      }
      return;
    }

    if (near.type === "desk") {
      openSacrificeDeskModal();
      return;
    }

    if (near.type === "book") {
      const b = near.target;
      b.discovered = true;
      updateHud();

      if (b.active) {
        openModal({
          title: `Księga Baśni: ${b.title}`,
          body: b.description,
          choices: [
            {
              label: "Wejdź do lasu: Czerwony Kapturek",
              style: "crimson",
              onClick: () => {
                closeModal();
                enterForest();
              }
            },
            { label: "Zostań w Bibliotece", onClick: closeModal }
          ]
        });
      } else {
        activeBubble = { x: b.x, y: b.y - 68, text: b.whisper, speaker: b.title };
      }
    }
  }

  function renderLibrary() {
    const ox = -Math.round(camera.x);
    const oy = -Math.round(camera.y);

    // Podłoga (ciemne deski w wysokiej rozdzielczości)
    rect(ox, oy + 240, LIB_W, LIB_H - 240, "#1c1624");
    for (let y = 250; y < LIB_H; y += 32) {
      rect(ox, oy + y, LIB_W, 2, "#130f1a");
      for (let x = (y % 64 === 0 ? 0 : 64); x < LIB_W; x += 128) {
        rect(ox + x, oy + y, 2, 32, "#15111e");
      }
    }

    // Dywany
    rect(ox + 120, oy + 610, LIB_W - 240, 100, "#3b1c2a");
    rect(ox + 130, oy + 620, LIB_W - 260, 80, "#4f2336");
    rect(ox + 136, oy + 626, LIB_W - 272, 4, "#a87e4d");
    rect(ox + 136, oy + 690, LIB_W - 272, 4, "#a87e4d");

    rect(ox + 1370, oy + 275, 140, 820, "#3b1c2a");
    rect(ox + 1380, oy + 275, 120, 820, "#4f2336");
    rect(ox + 1386, oy + 275, 4, 820, "#a87e4d");
    rect(ox + 1490, oy + 275, 4, 820, "#a87e4d");

    // Górna ściana (regały + gotyckie okna, proporcjonalne do postaci ~64px)
    rect(ox, oy, LIB_W, 250, "#151020");
    rect(ox, oy + 244, LIB_W, 26, "#2a203b");

    const bColors = ["#7c3442", "#3b5678", "#5b6e49", "#87673c", "#5c4273", "#426b69"];
    for (let x = 60; x < LIB_W - 60; x += 280) {
      if (((x - 60) / 280) % 2 === 1) {
        const wx = ox + x + 70;
        const wy = oy + 32;
        rect(wx, wy, 124, 188, "#1e2947");
        rect(wx + 8, wy + 8, 108, 172, "#2c3d66");
        rect(wx + 60, wy, 4, 188, "#151020");
        rect(wx, wy + 70, 124, 4, "#151020");
        rect(wx, wy + 130, 124, 4, "#151020");
      } else {
        const sx = ox + x + 12;
        const sy = oy + 24;
        rect(sx, sy, 252, 212, "#2b1f29");
        rect(sx + 8, sy + 8, 236, 196, "#1b131c");
        for (let row = 0; row < 4; row++) {
          const ry = sy + 52 + row * 46;
          rect(sx + 8, ry, 236, 6, "#3e2c39");
          for (let bx = sx + 14; bx < sx + 232; bx += 14) {
            const bh = 26 + ((bx * 13 + row * 7) % 12);
            rect(bx, ry - bh, 10, bh, bColors[(bx + row) % bColors.length]);
          }
        }
      }
      // Statyczny świecznik ścienny
      const cx = ox + x;
      const cy = oy + 165;
      rect(cx - 4, cy, 8, 18, "#705738");
      rect(cx - 3, cy - 10, 6, 10, "#f2c86b");
    }

    // Mury boczne i dolny
    rect(ox, oy, 60, LIB_H, "#110d19");
    rect(ox + LIB_W - 60, oy, 60, LIB_H, "#110d19");
    rect(ox, oy + LIB_H - 48, LIB_W, 48, "#110d19");
    rect(ox + 60, oy + LIB_H - 52, LIB_W - 120, 4, "#352947");

    // Y-sorting obiektów
    const items = [];

    for (const s of libBookshelves) {
      items.push({
        sortY: s.y + s.h,
        draw: () => {
          const sx = Math.round(s.x - camera.x);
          const sy = Math.round(s.y + s.h - s.tall - camera.y);
          rect(sx - 6, Math.round(s.y + s.h - 8 - camera.y), s.w + 12, 16, "rgba(0,0,0,0.4)");
          rect(sx, sy, s.w, s.tall, "#2e212b");
          rect(sx + 8, sy + 12, s.w - 16, s.tall - 20, "#1b131c");
          rect(sx - 4, sy, s.w + 8, 10, "#45313f");
          for (let row = 0; row < 3; row++) {
            const ry = sy + 52 + row * 44;
            rect(sx + 8, ry, s.w - 16, 6, "#402d3a");
            for (let bx = sx + 14; bx < sx + s.w - 22; bx += 14) {
              const bh = 22 + ((bx * 7 + row * 5) % 12);
              rect(bx, ry - bh, 10, bh, bColors[(bx + row) % bColors.length]);
            }
          }
        }
      });
    }

    // Biurko Poświęcenia
    items.push({
      sortY: libDesk.y + 20,
      draw: () => {
        const dx = Math.round(libDesk.x - 68 - camera.x);
        const dy = Math.round(libDesk.y - 34 - camera.y);
        rect(dx - 6, dy + 48, 148, 14, "rgba(0,0,0,0.45)");
        rect(dx + 8, dy + 28, 12, 30, "#291c22");
        rect(dx + 116, dy + 28, 12, 30, "#291c22");
        rect(dx, dy, 136, 36, "#452d36");
        rect(dx + 6, dy + 6, 124, 22, "#5c3b47");
        rect(dx + 50, dy + 2, 36, 38, "#7d293b");
        rect(dx + 66, dy - 16, 4, 22, "#d4b26a");
        rect(dx + 52, dy - 14, 32, 3, "#d4b26a");
        rect(dx + 50, dy - 8, 10, 5, "#b5924c");
        rect(dx + 76, dy - 8, 10, 5, "#b5924c");
        rect(dx + 18, dy - 12, 6, 14, "#ede5d5");
        rect(dx + 20, dy - 18, 3, 6, "#ffd97d");
        rect(dx + 112, dy - 12, 6, 14, "#ede5d5");
        rect(dx + 114, dy - 18, 3, 6, "#ffd97d");
      }
    });

    // Siedzący Głupiec (PNG bez tła!)
    items.push({
      sortY: libFool.y + 20,
      draw: () => {
        drawSprite(sprites.foolLibrary, libFool.x - camera.x, libFool.y + 24 - camera.y, 88, 94, false);
      }
    });

    // Księgi na pulpitach
    for (const b of libBooks) {
      items.push({
        sortY: b.y + 6,
        draw: () => {
          const bx = Math.round(b.x - camera.x);
          const by = Math.round(b.y - camera.y);
          rect(bx - 22, by + 2, 44, 12, "rgba(0,0,0,0.42)");
          rect(bx - 18, by - 8, 36, 12, "#2c2233");
          rect(bx - 7, by - 40, 14, 34, "#3d2f47");
          rect(bx - 24, by - 50, 48, 12, "#524061");
          if (b.active) {
            rect(bx - 28, by - 66, 56, 22, "rgba(184, 48, 66, 0.35)");
          }
          rect(bx - 18, by - 62, 36, 16, b.color);
          rect(bx - 13, by - 59, 26, 10, b.active ? "#f4ead5" : b.accent);
          if (b.active) rect(bx, by - 54, 4, 16, "#d92b40");
        }
      });
    }

    // Stały towarzysz Wilk w Bibliotece (jeśli przeżył jako przyjaciel!)
    if (globalState.permanentWolf) {
      items.push({
        sortY: player.y + 2,
        draw: () => {
          const wx = player.x - player.facing * 64 - camera.x;
          const wy = player.y + 10 - camera.y;
          drawSprite(sprites.wolf, wx, wy, 78, 58, player.facing > 0);
        }
      });
    }

    // Gracz
    items.push({
      sortY: player.y + 10,
      draw: () => drawPlayerStatic(ctx, player.x - camera.x, player.y + 10 - camera.y, 1, player.facing)
    });

    items.sort((a, b) => a.sortY - b.sortY);
    for (const it of items) it.draw();

    // Podpowiedź [E]
    if (!modalOpen) {
      const near = findNearestLibraryInteractable();
      if (near) {
        drawInteractPrompt(near.x - camera.x, near.y - camera.y);
      }
    }

    if (activeBubble && !modalOpen) {
      drawSpeechBubble(activeBubble.x - camera.x, activeBubble.y - camera.y, activeBubble.text, activeBubble.speaker);
    }
  }

  function drawInteractPrompt(px, py) {
    const x = Math.round(px);
    const y = Math.round(py);
    rect(x - 16, y - 26, 32, 26, "#141020");
    ctx.strokeStyle = "#f0c874";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 15, y - 25, 30, 24);
    ctx.font = '24px "VT323", monospace';
    ctx.fillStyle = "#f6eedc";
    ctx.fillText("E", x - 5, y - 6);
  }

  // ============================================================================
  // SCENA 3: LAS CZERWONEGO KAPTURKA (Labirynt 35x22 = 4480x2816 px)
  // ============================================================================
  // Legenda:
  // # = gęsty las (ściana)
  // . = ścieżka
  // 1, 2, 3 = 3 polany (tutaj respią się uciekające Zające)
  // S = start
  // C = środek labiryntu (Czerwony Kapturek)
  // B = najdalszy punkt (Chatka Babci)
  const FOREST_GRID = [
    "###################################",
    "#................................##",
    "#.S.#.1111.#......#.......#......##",
    "#...#.1111.#.####.#.#####.#.2222..#",
    "#...#.1111...#....#.#.....#.2222..#",
    "###.#.1111.###.####.#.###.#.2222.##",
    "#...#......#...#....#.#...#.2222..#",
    "#.########.#.###.####.#.###.#####.#",
    "#.#........#.#...#....#.#.......#.#",
    "#.#.########.#.###.####.#.#####.#.#",
    "#.#..........#.#........#.....#.#.#",
    "#.######.###.#.#.C.######.###.#.#.#",
    "#......#.#...#.#...#......#...#...#",
    "######.#.#.###.###.#.######.#####.#",
    "#......#.#.#.....#.#.#......#.....#",
    "#.####.#.#.#.###.#.#.#.####.#.###.#",
    "#.#....3333..#...#...#.#..#...#...#",
    "#.#.##.3333.##.#######.#..#####.#.#",
    "#...##.3333.#..........#........#.#",
    "###.##.3333.#.##########.#####.BB.#",
    "#...........#..................BB.#",
    "###################################"
  ];

  const FOREST_ROWS = FOREST_GRID.length;
  const FOREST_COLS = FOREST_GRID[0].length;
  const FOREST_W = FOREST_COLS * TILE;
  const FOREST_H = FOREST_ROWS * TILE;

  let forestState = null;

  function tileCenter(col, row) {
    return { x: col * TILE + TILE / 2, y: row * TILE + TILE / 2 };
  }

  function isForestWalkable(px, py) {
    const col = Math.floor(px / TILE);
    const row = Math.floor(py / TILE);
    if (row < 0 || row >= FOREST_ROWS || col < 0 || col >= FOREST_COLS) return false;
    return FOREST_GRID[row][col] !== "#";
  }

  function enterForest() {
    scene = "forest";
    modalOpen = false;
    activeBubble = null;

    // Losowe punkty dla Myśliwego i Wilka (na ścieżkach przed środkiem labiryntu)
    const hunterSpots = [
      tileCenter(12, 2),
      tileCenter(3, 6),
      tileCenter(14, 4),
      tileCenter(21, 6)
    ];
    const wolfSpots = [
      tileCenter(19, 8),
      tileCenter(11, 10),
      tileCenter(23, 12),
      tileCenter(13, 14)
    ];

    const hPos = hunterSpots[Math.floor(Math.random() * hunterSpots.length)];
    const wPos = wolfSpots[Math.floor(Math.random() * wolfSpots.length)];
    const kPos = tileCenter(17, 11); // Środek labiryntu
    const bPos = tileCenter(31, 19); // Najdalszy punkt (Chatka Babci)

    // Sałata respi się przy ścieżkach w 4 miejscach
    const lettuces = [
      { ...tileCenter(3, 4), taken: false },
      { ...tileCenter(12, 8), taken: false },
      { ...tileCenter(22, 2), taken: false },
      { ...tileCenter(5, 14), taken: false }
    ];

    // Zając Patrik respi się na KAŻDEJ z 3 polan i ucieka przed graczem
    const rabbits = [
      {
        id: "r1",
        clearing: "1",
        x: tileCenter(7, 3).x,
        y: tileCenter(7, 3).y,
        minX: 6 * TILE + 26,
        maxX: 10 * TILE - 26,
        minY: 2 * TILE + 26,
        maxY: 6 * TILE - 26,
        caught: false
      },
      {
        id: "r2",
        clearing: "2",
        x: tileCenter(29, 4).x,
        y: tileCenter(29, 4).y,
        minX: 28 * TILE + 26,
        maxX: 32 * TILE - 26,
        minY: 3 * TILE + 26,
        maxY: 7 * TILE - 26,
        caught: false
      },
      {
        id: "r3",
        clearing: "3",
        x: tileCenter(8, 17).x,
        y: tileCenter(8, 17).y,
        minX: 7 * TILE + 26,
        maxX: 11 * TILE - 26,
        minY: 16 * TILE + 26,
        maxY: 20 * TILE - 26,
        caught: false
      }
    ];

    forestState = {
      lettuceCount: 0,
      hasRabbit: false,
      hasRifle: false,
      hasBasket: false,
      knowsHunterPlan: false,
      hunterTalked: false,
      wolfState: "unmet", // "unmet" | "wild" | "threatened" | "friendly"
      kapturekState: "waiting", // "waiting" | "following" | "dead"
      hunter: { x: hPos.x, y: hPos.y, active: true, invite: "Hej, wędrowcze! Podejdź, mam sprawę..." },
      wolf: { x: wPos.x, y: wPos.y, active: true, invite: "Grrr... podejdź bliżej, nieznajomy." },
      kapturek: { x: kPos.x, y: kPos.y, active: true, invite: "Zgubiłam się w lesie! Pomożesz mi?" },
      grandma: { x: bPos.x, y: bPos.y },
      lettuces,
      rabbits
    };

    const start = tileCenter(2, 2);
    player.x = start.x;
    player.y = start.y;
    player.facing = 1;
    snapCamera(FOREST_W, FOREST_H);
    updateHud();
  }

  function finishForestTale({ route, orbColor, orbLabel, title, summary, wolfSurvivesFriendly = false, crippled = false, souvenirs = [] }) {
    globalState.completedRedRidingHood = true;
    globalState.lastEndingType = route;
    globalState.lastEndingSummary = summary;

    // Zawsze jak na koniec oswojony Wilk przeżyje, zostaje na stałe
    if (wolfSurvivesFriendly) {
      globalState.permanentWolf = true;
    }
    if (crippled) {
      globalState.isCrippled = true;
    }

    // Zapisz Kulę (nie duplikujemy identycznej)
    if (!globalState.orbs.some((o) => o.color === orbColor)) {
      globalState.orbs.push({ color: orbColor, name: orbLabel });
    }

    // Dodaj zdobyte Pamiątki do Biurka Poświęcenia
    for (const s of souvenirs) {
      if (!globalState.souvenirs.some((x) => x.name === s.name)) {
        globalState.souvenirs.push(s);
      }
    }

    const orbCls = orbColor === "gold" ? "orb-gold" : orbColor === "crimson" ? "orb-crimson" : "orb-blue";
    let extraNote = "";
    if (wolfSurvivesFriendly) extraNote += "\n\n[STAŁY EFEKT] Oswojony Wilk przeżył — od teraz towarzyszy Ci na stałe w pozostałych legendach!";
    if (crippled) extraNote += "\n\n[STAŁA KARA] Efekt KULAWY — Twoja prędkość poruszania się została trwale obniżona.";
    if (souvenirs.length > 0) extraNote += `\n\n[PAMIĄTKI] Zdobyto: ${souvenirs.map((s) => s.name).join(", ")} (możesz je poświęcić przy Biurku Poświęcenia).`;

    openModal({
      title,
      orb: { cls: orbCls, label: orbLabel },
      body: summary + extraNote,
      choices: [
        {
          label: "Wróć do Biblioteki z Kulą",
          onClick: () => {
            closeModal();
            enterLibrary();
          }
        }
      ]
    });
  }

  // Konwersacja: Myśliwy
  function talkToHunter() {
    const fs = forestState;
    fs.hunterTalked = true;
    const beforeWolf = fs.wolfState === "unmet";

    const choices = [];
    if (beforeWolf && !fs.hasRifle) {
      choices.push({
        label: "Weź od niego Strzelbę, by zastraszyć Wilka",
        onClick: () => {
          fs.hasRifle = true;
          fs.hunter.active = false;
          updateHud();
          openModal({
            title: "Myśliwy",
            rightPortrait: spritePaths.hunter,
            rightName: "Myśliwy",
            body: "„Bierz ją. Jak spotkasz Wilka, pogroź mu lufą — pójdzie za Tobą jak pies. Spotkamy się pod chatką Babci...”",
            choices: [{ label: "Ruszaj dalej", onClick: closeModal }]
          });
        }
      });
    }

    if (!fs.knowsHunterPlan) {
      choices.push({
        label: "Wypytaj go uważnie — po co naprawdę tu jest?",
        style: "truth",
        onClick: () => {
          fs.knowsHunterPlan = true;
          updateHud();
          openModal({
            title: "Myśliwy — Odkryty Zamiar",
            rightPortrait: spritePaths.hunter,
            rightName: "Myśliwy",
            body:
              "W jego oczach błyska szaleństwo. Zauważasz przy jego pasie zakrwawiony klucz do chatki Babci.\n\n" +
              "Zrozumiałeś prawdę: Myśliwy nie poluje na Wilka — on chce zabić Babcię!\n" +
              "Z tą wiedzą możesz go zdemaskować pod chatką albo spróbować przekonać, by zabił Wilka za koszyk Kapturka.",
            choices: [
              ...(beforeWolf && !fs.hasRifle
                ? [
                    {
                      label: "Udawaj, że nic nie wiesz i weź Strzelbę",
                      onClick: () => {
                        fs.hasRifle = true;
                        fs.hunter.active = false;
                        updateHud();
                        closeModal();
                      }
                    }
                  ]
                : []),
              {
                label: "Odejdź bez słowa (zachowaj tę wiedzę)",
                onClick: () => {
                  fs.hunter.active = false;
                  closeModal();
                }
              }
            ]
          });
        }
      });
    }

    choices.push({
      label: "Wejdź z nim w kolaborację — zabijcie wszystkich (Droga Zła)",
      style: "crimson",
      onClick: () => {
        finishForestTale({
          route: "evil",
          orbColor: "crimson",
          orbLabel: "Karmazynowa Kula (Kula Zdrady)",
          title: "Droga Zła — Kolaboracja z Myśliwym",
          summary:
            "Uścisnąłeś dłoń Myśliwego. Wspólnie przeszliście przez las, eliminując Wilka, Czerwonego Kapturka i Babcię w jej chatce.\n\n" +
            "Las zapadł w martwą ciszę, ale ciężar zdrady złamał Twoje ciało.",
          crippled: true,
          souvenirs: [{ name: "Nabój Myśliwego", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }]
        });
      }
    });

    choices.push({ label: "Odejdź", onClick: closeModal });

    openModal({
      title: "Myśliwy",
      rightPortrait: spritePaths.hunter,
      rightName: "Myśliwy",
      body:
        "„Heh... kolejny zagubiony w tym labiryncie? W lesie kręci się głodny Wilk. Jeśli idziesz w stronę chatki Babci, lepiej się przygotuj.”",
      choices
    });
  }

  // Konwersacja: Wilk
  function talkToWolf() {
    const fs = forestState;
    const choices = [];

    if (fs.hasRabbit) {
      choices.push({
        label: "Nakarm Wilka złapanym Zającem (Oswój go)",
        style: "truth",
        onClick: () => {
          fs.hasRabbit = false;
          fs.wolfState = "friendly";
          fs.wolf.active = false;
          updateHud();
          openModal({
            title: "Wilk — Oswojony Przyjaciel",
            rightPortrait: spritePaths.wolf,
            rightName: "Wilk",
            body:
              "Wilk rzuca się łapczywie na Zająca Patrika. Gdy zaspokaja głód, kładzie łeb nisko i podchodzi spokojnie do Twojej nogi.\n\n" +
              "Od teraz Wilk jest oswojony — słucha Cię i nie skrzywdzi Czerwonego Kapturka.",
            choices: [{ label: "Ruszaj dalej z Wilkiem", onClick: closeModal }]
          });
        }
      });
    }

    if (fs.hasRifle) {
      choices.push({
        label: "Zagróź Wilkowi Strzelbą od Myśliwego",
        style: "crimson",
        onClick: () => {
          fs.wolfState = "threatened";
          fs.wolf.active = false;
          updateHud();
          openModal({
            title: "Wilk — Zastraszony",
            rightPortrait: spritePaths.wolf,
            rightName: "Wilk",
            body:
              "Celujesz ze strzelby. Wilk warczy wściekle, ale cofa się i rusza za Tobą z podkulonym ogonem.\n\n" +
              "Jest pełen paniki i głodu — strach nie zabił jego instynktu.",
            choices: [{ label: "Ruszaj dalej", onClick: closeModal }]
          });
        }
      });
    }

    choices.push({
      label: "Odejdź bez oswajania Wilka",
      onClick: () => {
        fs.wolfState = "wild";
        fs.wolf.active = false;
        updateHud();
        closeModal();
      }
    });

    openModal({
      title: "Wilk",
      rightPortrait: spritePaths.wolf,
      rightName: "Wilk",
      body:
        "„Grrr... Czuję zapach tej dziewczynki w czerwieni ze środka lasu. Jestem zbyt głodny, żeby ją wypuścić.”",
      choices
    });
  }

  // Konwersacja: Czerwony Kapturek (środek labiryntu)
  function talkToKapturek() {
    const fs = forestState;

    // Jeśli Wilk jest dziki lub zastraszony -> rozszarpuje Kapturka!
    if (fs.wolfState === "wild" || fs.wolfState === "threatened") {
      fs.kapturekState = "dead";
      fs.kapturek.active = false;
      fs.hasBasket = true;
      updateHud();

      const reason =
        fs.wolfState === "threatened"
          ? "Zastraszony Strzelbą Wilk wpada w szał na widok czerwonego płaszcza i natychmiast rzuca się na Czerwonego Kapturka!"
          : "Nieoswojony Wilk wyskakuje z gęstwiny i rozszarpuje Czerwonego Kapturka, zanim zdążysz ją ostrzec!";

      openModal({
        title: "Czerwony Kapturek — Tragedia w środku lasu",
        rightPortrait: spritePaths.kapturek,
        rightName: "Czerwony Kapturek",
        body:
          `${reason}\n\nNa ścieżce zostaje tylko jej wiklinowy koszyk. Podnosisz go — musisz teraz sam dostarczyć koszyk Babci w najdalszym punkcie lasu.`,
        choices: [{ label: "Zabierz koszyk i idź do Chatki Babci", onClick: closeModal }]
      });
      return;
    }

    // Jeśli Wilk oswojony -> Kapturek przeżywa!
    if (fs.wolfState === "friendly") {
      fs.kapturekState = "following";
      fs.kapturek.active = false;
      fs.hasBasket = true;
      updateHud();
      openModal({
        title: "Czerwony Kapturek",
        rightPortrait: spritePaths.kapturek,
        rightName: "Czerwony Kapturek",
        body:
          "„Och! Ten wielki Wilk... on wcale nie chce mnie zjeść! Słucha Cię jak wierny pies.\n\n" +
          "Pomożesz mi zanieść koszyk do Chatki Babci na samym końcu lasu?”",
        choices: [{ label: "Idziemy razem do Chatki Babci", onClick: closeModal }]
      });
      return;
    }

    // Jeśli gracz jeszcze nie spotkał Wilka
    openModal({
      title: "Czerwony Kapturek",
      rightPortrait: spritePaths.kapturek,
      rightName: "Czerwony Kapturek",
      body:
        "„Boję się iść dalej sama — w krzakach coś warczy. Czy możesz najpierw zająć się Wilkiem albo zabrać mnie bezpiecznie do Babci?”",
      choices: [
        {
          label: "Zabierz jej koszyk i idź z nią do Chatki Babci",
          onClick: () => {
            fs.kapturekState = "following";
            fs.kapturek.active = false;
            fs.hasBasket = true;
            updateHud();
            closeModal();
          }
        },
        { label: "Najpierw przeszukam resztę lasu", onClick: closeModal }
      ]
    });
  }

  // Finał pod Chatką Babci (najdalszy punkt labiryntu)
  function talkToGrandmaFinal() {
    const fs = forestState;

    if (!fs.hasBasket && fs.kapturekState === "waiting") {
      openModal({
        title: "Chatka Babci",
        rightPortrait: "grandma",
        rightName: "Babcia",
        body: "„Drzwi są uchylone, ale nie widzę mojej wnuczki ani koszyka... Najpierw znajdź Czerwonego Kapturka w środku labiryntu.”",
        choices: [{ label: "Wróć do lasu", onClick: closeModal }]
      });
      return;
    }

    const choices = [];

    // Scenariusz 1: Kapturek ZJEDZONY (idziemy sami z koszykiem)
    if (fs.kapturekState === "dead") {
      choices.push({
        label: "Poświęć Wilka, aby zamknąć legendę (przeżywa sama Babcia)",
        onClick: () =>
          finishForestTale({
            route: "original",
            orbColor: "gold",
            orbLabel: "Złota Kula (Kula Legendy)",
            title: "Droga I — Oryginalne zakończenie (Gorzki wariant)",
            summary:
              "Oddajesz Wilka Myśliwemu, by zamknąć legendę. Strzał kończy życie bestii.\n\n" +
              "Babcia przeżywa samotnie w swojej chatce, ściskając koszyk po wnuczce.",
            souvenirs: [
              { name: "Czerwona Wstążka", modLabel: "+30 do prędkości ruchu", speedAdd: 30 },
              { name: "Kieł Wilka", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }
            ]
          })
      });

      choices.push({
        label: "Daj Myśliwemu zabić Babcię, a Wilkowi daj wolność (Sad End)",
        style: "crimson",
        onClick: () =>
          finishForestTale({
            route: "evil",
            orbColor: "crimson",
            orbLabel: "Karmazynowa Kula (Kula Zdrady)",
            title: "Zakończenie Ciemne — Wolność Wilka",
            summary:
              "Odwracasz wzrok, gdy Myśliwy wchodzi do chatki Babci. W zamian otwierasz Wilkowi drogę w głąb lasu — bestia znika na wolności.",
            souvenirs: [{ name: "Złamane Okulary Babci", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }]
          })
      });

      if (fs.hasRifle || fs.knowsHunterPlan) {
        choices.push({
          label: "Zdemaskuj i zabij Myśliwego, ratując Babcię (Odkrycie Prawdy)",
          style: "truth",
          onClick: () =>
            finishForestTale({
              route: "truth",
              orbColor: "blue",
              orbLabel: "Błękitna Kula (Kula Prawdy)",
              title: "Droga III — Odkrycie Prawdy (Wariant A)",
              summary:
                "Nie dajesz się zwieść Myśliwemu — zabijasz go, zanim zdąży przekroczyć próg chatki.\n\n" +
                "Kapturek nie żyje, ale Babcia zostaje ocalona i zna prawdę o tym, kto był prawdziwym potworem tego lasu.",
              souvenirs: [
                { name: "Nabój Myśliwego", modLabel: "+35 do prędkości ruchu", speedAdd: 35 },
                { name: "Złamane Okulary Babci", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }
              ]
            })
        });
      }

      openModal({
        title: "Chatka Babci — Konfrontacja z Myśliwym",
        rightPortrait: spritePaths.hunter,
        rightName: "Myśliwy",
        body:
          "Docierasz z koszykiem pod chatkę Babci. Z cienia wychodzi Myśliwy ze strzelbą, a za Tobą warczy Wilk.\n\n" +
          "„Dziewczynka nie żyje... Została tylko Babcia i ta bestia. Wybieraj, co teraz zrobimy.”",
        choices
      });
      return;
    }

    // Scenariusz 2: Kapturek ŻYJE (i Wilk oswojony lub nie spotkany)
    if (fs.wolfState === "friendly") {
      choices.push({
        label: "Poświęć Wilka, aby ocalić Kapturka przed Myśliwym (Oryginalne)",
        onClick: () =>
          finishForestTale({
            route: "original",
            orbColor: "gold",
            orbLabel: "Złota Kula (Kula Legendy)",
            title: "Droga I — Oryginalne zakończenie",
            summary:
              "Poświęcasz oswojonego Wilka, aby powstrzymać Myśliwego i bezpiecznie wprowadzić Czerwonego Kapturka do chatki Babci.\n\n" +
              "Babcia i Kapturek żyją. Baśń odzyskuje swoją klasyczną twarz.",
            souvenirs: [
              { name: "Futerko Patrika", modLabel: "+35 do prędkości ruchu", speedAdd: 35 },
              { name: "Kieł Wilka", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }
            ]
          })
      });

      choices.push({
        label: "Zabij Kapturka, a z Wilkiem zabij Myśliwego i zostań przyjaciółmi (Odkrycie Prawdy)",
        style: "truth",
        onClick: () =>
          finishForestTale({
            route: "truth",
            orbColor: "blue",
            orbLabel: "Błękitna Kula (Kula Prawdy)",
            title: "Droga III — Odkrycie Prawdy (Pakt z Wilkiem)",
            summary:
              "Wybierasz lojalność wobec Wilka kosztem Czerwonego Kapturka. Wściekły Wilk rozszarpuje Myśliwego pod chatką, ratując Was oboje.\n\n" +
              "Prawda o Myśliwym wyszła na jaw, a Wilk przysiągł Ci wieczną wierność.",
            wolfSurvivesFriendly: true,
            souvenirs: [{ name: "Futerko Patrika", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }]
          })
      });

      if (fs.knowsHunterPlan) {
        choices.push({
          label: "Zdemaskuj plan Myśliwego i obróć na niego oswojonego Wilka (Ocal Kapturka i Babcię!)",
          style: "truth",
          onClick: () =>
            finishForestTale({
              route: "truth",
              orbColor: "blue",
              orbLabel: "Błękitna Kula (Kula Prawdy)",
              title: "Droga III — Odkrycie Prawdy (Pełne Zdemaskowanie)",
              summary:
                "Ponieważ poznałeś prawdziwe zamiary Myśliwego na początku, nie dajesz się zaskoczyć. Dajesz znak oswojonemu Wilkowi — Myśliwy ginie pod progiem chatki.\n\n" +
                "Babcia i Czerwony Kapturek są bezpieczne, a oswojony Wilk zostaje przy Tobie!",
              wolfSurvivesFriendly: true,
              souvenirs: [
                { name: "Futerko Patrika", modLabel: "+35 do prędkości ruchu", speedAdd: 35 },
                { name: "Czerwona Wstążka", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }
              ]
            })
        });
      }
    }

    if (fs.knowsHunterPlan) {
      choices.push({
        label: "Przekonaj Myśliwego: zabije Wilka w zamian za koszyk Kapturka (Ocalenie ludzi)",
        onClick: () =>
          finishForestTale({
            route: "original",
            orbColor: "gold",
            orbLabel: "Złota Kula (Kula Legendy)",
            title: "Droga I — Oryginalne zakończenie (Układ za Koszyk)",
            summary:
              "Wykorzystujesz wiedzę o zamiarach Myśliwego i dobijasz targu: oddajesz mu cały koszyk Kapturka w zamian za zabicie Wilka i oszczędzenie Babci.\n\n" +
              "Babcia i Czerwony Kapturek przeżywają bez szwanku.",
            souvenirs: [{ name: "Nabój Myśliwego", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }]
          })
      });
    }

    if (choices.length === 0) {
      choices.push({
        label: "Oddaj koszyk Babci i zakończ historię",
        onClick: () =>
          finishForestTale({
            route: "original",
            orbColor: "gold",
            orbLabel: "Złota Kula (Kula Legendy)",
            title: "Droga I — Oryginalne zakończenie",
            summary: "Dostarczyłeś koszyk Babci i Czerwony Kapturek jest bezpieczny.",
            souvenirs: [{ name: "Czerwona Wstążka", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }]
          })
      });
    }

    openModal({
      title: "Chatka Babci — Finałowa Konfrontacja",
      rightPortrait: spritePaths.hunter,
      rightName: "Myśliwy",
      body:
        "Docieracie pod Chatkę Babci. Przed drzwiami stoi już Myśliwy z uniesioną strzelbą — jego uśmiech zdradza, że przyszedł po Babcię.\n\n" +
        "To chwila ostatecznego wyboru.",
      choices
    });
  }

  function findNearestForestInteractable() {
    const fs = forestState;
    let best = null;
    let bestDist = 115;

    for (const l of fs.lettuces) {
      if (l.taken) continue;
      const d = Math.hypot(player.x - l.x, player.y - l.y);
      if (d < bestDist) {
        bestDist = d;
        best = { type: "lettuce", target: l, x: l.x, y: l.y - 36 };
      }
    }

    for (const r of fs.rabbits) {
      if (r.caught) continue;
      const d = Math.hypot(player.x - r.x, player.y - r.y);
      if (d < 105 && d < bestDist) {
        bestDist = d;
        best = { type: "rabbit", target: r, x: r.x, y: r.y - 54 };
      }
    }

    if (fs.hunter.active) {
      const d = Math.hypot(player.x - fs.hunter.x, player.y - fs.hunter.y);
      if (d < bestDist) {
        bestDist = d;
        best = { type: "hunter", target: fs.hunter, x: fs.hunter.x, y: fs.hunter.y - 84 };
      }
    }

    if (fs.wolf.active) {
      const d = Math.hypot(player.x - fs.wolf.x, player.y - fs.wolf.y);
      if (d < bestDist) {
        bestDist = d;
        best = { type: "wolf", target: fs.wolf, x: fs.wolf.x, y: fs.wolf.y - 64 };
      }
    }

    if (fs.kapturek.active) {
      const d = Math.hypot(player.x - fs.kapturek.x, player.y - fs.kapturek.y);
      if (d < bestDist) {
        bestDist = d;
        best = { type: "kapturek", target: fs.kapturek, x: fs.kapturek.x, y: fs.kapturek.y - 80 };
      }
    }

    const dGrandma = Math.hypot(player.x - fs.grandma.x, player.y - fs.grandma.y);
    if (dGrandma < 130 && dGrandma < bestDist) {
      bestDist = dGrandma;
      best = { type: "grandma", target: fs.grandma, x: fs.grandma.x, y: fs.grandma.y - 80 };
    }

    return best;
  }

  function triggerForestInteraction() {
    const near = findNearestForestInteractable();
    if (!near) {
      activeBubble = null;
      return;
    }

    const fs = forestState;
    if (near.type === "lettuce") {
      near.target.taken = true;
      fs.lettuceCount++;
      activeBubble = { x: player.x, y: player.y - 76, text: "Zebrałeś dziką Sałatę. Możesz nią zwabić Zająca na polanie.", speaker: "Ekwipunek" };
      updateHud();
      return;
    }

    if (near.type === "rabbit") {
      if (fs.hasRabbit) {
        activeBubble = { x: near.target.x, y: near.target.y - 50, text: "Masz już jednego Zająca Patrika.", speaker: "Patrik" };
        return;
      }
      if (fs.lettuceCount <= 0) {
        activeBubble = { x: near.target.x, y: near.target.y - 50, text: "Zając ucieka! Potrzebujesz Sałaty ze ścieżki, żeby go złapać.", speaker: "Zając Patrik" };
        return;
      }
      fs.lettuceCount--;
      fs.hasRabbit = true;
      near.target.caught = true;
      activeBubble = { x: player.x, y: player.y - 76, text: "Złapałeś Zająca Patrika na sałatę! Możesz go oddać Wilkowi, by go oswoić.", speaker: "Ekwipunek" };
      updateHud();
      return;
    }

    if (near.type === "hunter") talkToHunter();
    else if (near.type === "wolf") talkToWolf();
    else if (near.type === "kapturek") talkToKapturek();
    else if (near.type === "grandma") talkToGrandmaFinal();
  }

  function renderForest() {
    const startCol = Math.max(0, Math.floor(camera.x / TILE) - 1);
    const endCol = Math.min(FOREST_COLS - 1, Math.ceil((camera.x + VIEW_W) / TILE) + 1);
    const startRow = Math.max(0, Math.floor(camera.y / TILE) - 1);
    const endRow = Math.min(FOREST_ROWS - 1, Math.ceil((camera.y + VIEW_H) / TILE) + 1);

    // Kafelki lasu (statyczny pixel-art w wysokiej rozdzielczości)
    for (let r = startRow; r <= endRow; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const ch = FOREST_GRID[r][c];
        const tx = Math.round(c * TILE - camera.x);
        const ty = Math.round(r * TILE - camera.y);

        if (ch === "#") {
          // Gęsty las (nieprzechodni)
          rect(tx, ty, TILE, TILE, "#0f1a15");
          // Korony drzew (proporcjonalne do 64px postaci)
          rect(tx + 8, ty + 10, 112, 92, "#162920");
          rect(tx + 20, ty + 4, 88, 76, "#1f382b");
          rect(tx + 34, ty + 14, 60, 44, "#284736");
          // Pień u dołu
          rect(tx + 52, ty + 96, 24, 30, "#2b1d17");
          rect(tx + 56, ty + 96, 12, 30, "#3b2820");
        } else if (ch === "1" || ch === "2" || ch === "3") {
          // Polana
          rect(tx, ty, TILE, TILE, "#2d422c");
          rect(tx + 12, ty + 18, 16, 6, "#3a5438");
          rect(tx + 82, ty + 74, 20, 6, "#3a5438");
          rect(tx + 46, ty + 98, 12, 6, "#466343");
        } else if (ch === "B") {
          // Polana przy Chatce Babci
          rect(tx, ty, TILE, TILE, "#364530");
        } else {
          // Ścieżka labiryntu
          rect(tx, ty, TILE, TILE, "#3b3026");
          rect(tx + 8, ty + 8, TILE - 16, TILE - 16, "#473a2e");
          rect(tx + 24, ty + 30, 14, 8, "#362b22");
          rect(tx + 78, ty + 84, 18, 8, "#362b22");
        }
      }
    }

    const fs = forestState;

    // Chatka Babci (w najdalszym punkcie labiryntu)
    const cx = Math.round(fs.grandma.x - camera.x);
    const cy = Math.round(fs.grandma.y - camera.y);
    rect(cx - 88, cy - 170, 176, 120, "#4a3326"); // ściana
    rect(cx - 98, cy - 220, 196, 56, "#63282e"); // dach
    rect(cx - 76, cy - 246, 152, 28, "#783138");
    rect(cx - 24, cy - 118, 48, 68, "#2b1b14"); // drzwi
    rect(cx + 36, cy - 134, 34, 34, "#f0c975"); // ciepłe okno
    rect(cx + 51, cy - 134, 4, 34, "#3b261c");
    rect(cx + 36, cy - 119, 34, 4, "#3b261c");

    // Sałaty przy ścieżkach
    for (const l of fs.lettuces) {
      if (l.taken) continue;
      const lx = Math.round(l.x - camera.x);
      const ly = Math.round(l.y - camera.y);
      rect(lx - 14, ly - 10, 28, 20, "#3b8744");
      rect(lx - 10, ly - 14, 20, 16, "#5eb858");
      rect(lx - 5, ly - 9, 10, 8, "#94e082");
    }

    // Y-sorting postaci w lesie
    const actors = [];

    // Babcia przed chatką
    actors.push({
      sortY: fs.grandma.y,
      draw: () => drawGrandmaStatic(ctx, fs.grandma.x - camera.x, fs.grandma.y - camera.y, 1)
    });

    // Zające na 3 polanach
    for (const r of fs.rabbits) {
      if (r.caught) continue;
      actors.push({
        sortY: r.y,
        draw: () => drawSprite(sprites.patrik, r.x - camera.x, r.y - camera.y, 38, 50, false)
      });
    }

    if (fs.hunter.active) {
      actors.push({
        sortY: fs.hunter.y,
        draw: () => drawSprite(sprites.hunter, fs.hunter.x - camera.x, fs.hunter.y - camera.y, 54, 82, false)
      });
    }

    if (fs.wolf.active) {
      actors.push({
        sortY: fs.wolf.y,
        draw: () => drawSprite(sprites.wolf, fs.wolf.x - camera.x, fs.wolf.y - camera.y, 78, 58, false)
      });
    }

    if (fs.kapturek.active) {
      actors.push({
        sortY: fs.kapturek.y,
        draw: () => drawSprite(sprites.kapturek, fs.kapturek.x - camera.x, fs.kapturek.y - camera.y, 38, 76, false)
      });
    }

    // Towarzyszący Wilk (oswojony lub zastraszony)
    if (fs.wolfState === "friendly" || fs.wolfState === "threatened") {
      actors.push({
        sortY: player.y - 2,
        draw: () =>
          drawSprite(
            sprites.wolf,
            player.x - player.facing * 64 - camera.x,
            player.y + 4 - camera.y,
            78,
            58,
            player.facing > 0
          )
      });
    }

    // Towarzyszący Kapturek
    if (fs.kapturekState === "following") {
      actors.push({
        sortY: player.y - 4,
        draw: () =>
          drawSprite(
            sprites.kapturek,
            player.x - player.facing * 120 - camera.x,
            player.y + 4 - camera.y,
            38,
            76,
            false
          )
      });
    }

    // Gracz
    actors.push({
      sortY: player.y + 8,
      draw: () => drawPlayerStatic(ctx, player.x - camera.x, player.y + 8 - camera.y, 1, player.facing)
    });

    actors.sort((a, b) => a.sortY - b.sortY);
    for (const a of actors) a.draw();

    // Automatyczne dymki zachęty przy przechodzeniu obok postaci (zgodnie z ustaleniami!)
    if (!modalOpen) {
      const inviteList = [
        fs.hunter.active ? { x: fs.hunter.x, y: fs.hunter.y - 84, text: fs.hunter.invite, name: "Myśliwy" } : null,
        fs.wolf.active ? { x: fs.wolf.x, y: fs.wolf.y - 62, text: fs.wolf.invite, name: "Wilk" } : null,
        fs.kapturek.active ? { x: fs.kapturek.x, y: fs.kapturek.y - 80, text: fs.kapturek.invite, name: "Czerwony Kapturek" } : null
      ].filter(Boolean);

      let showedInvite = false;
      for (const inv of inviteList) {
        if (Math.hypot(player.x - inv.x, player.y - (inv.y + 70)) < 190) {
          drawSpeechBubble(inv.x - camera.x, inv.y - camera.y, inv.text, inv.name, 360);
          showedInvite = true;
          break;
        }
      }

      const near = findNearestForestInteractable();
      if (near) {
        drawInteractPrompt(near.x - camera.x, near.y - camera.y);
      }

      if (!showedInvite && activeBubble) {
        drawSpeechBubble(activeBubble.x - camera.x, activeBubble.y - camera.y, activeBubble.text, activeBubble.speaker);
      }
    }
  }

  // ============================================================================
  // RUCH, KAMERA I HUD
  // ============================================================================
  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function moveInLibrary(dx, dy) {
    if (dx !== 0) {
      const box = { x: player.x - player.w / 2 + dx, y: player.y - player.h / 2, w: player.w, h: player.h };
      if (!libColliders.some((c) => rectsOverlap(box, c))) player.x += dx;
    }
    if (dy !== 0) {
      const box = { x: player.x - player.w / 2, y: player.y - player.h / 2 + dy, w: player.w, h: player.h };
      if (!libColliders.some((c) => rectsOverlap(box, c))) player.y += dy;
    }
  }

  function moveInForest(dx, dy) {
    const hw = 16;
    const hh = 12;
    if (dx !== 0) {
      const nx = player.x + dx;
      if (
        isForestWalkable(nx - hw, player.y - hh) &&
        isForestWalkable(nx + hw, player.y - hh) &&
        isForestWalkable(nx - hw, player.y + hh) &&
        isForestWalkable(nx + hw, player.y + hh)
      ) {
        player.x = nx;
      }
    }
    if (dy !== 0) {
      const ny = player.y + dy;
      if (
        isForestWalkable(player.x - hw, ny - hh) &&
        isForestWalkable(player.x + hw, ny - hh) &&
        isForestWalkable(player.x - hw, ny + hh) &&
        isForestWalkable(player.x + hw, ny + hh)
      ) {
        player.y = ny;
      }
    }
  }

  function snapCamera(worldW, worldH) {
    camera.x = Math.max(0, Math.min(worldW - VIEW_W, player.x - VIEW_W / 2));
    camera.y = Math.max(0, Math.min(worldH - VIEW_H, player.y - VIEW_H / 2));
  }

  function updateHud() {
    if (scene === "library") {
      let wing = "Nawa Główna";
      if (player.x < 940) wing = "Skrzydło Zachodnie";
      else if (player.x > 1940) wing = "Skrzydło Wschodnie";
      else if (player.y > 800) wing = "Archiwum Południowe";
      hudLocationEl.textContent = `Biblioteka — ${wing}`;

      const found = libBooks.filter((b) => b.discovered).length;
      hudRightEl.textContent = `Księgi: ${found} / 11`;

      const statuses = [];
      if (globalState.permanentWolf) statuses.push("Towarzysz: Wilk");
      if (globalState.isCrippled) statuses.push("Efekt: Kulawy");
      if (globalState.speedBonus > 0) statuses.push(`Ruch: +${globalState.speedBonus}`);
      if (statuses.length > 0) {
        hudStatusEl.textContent = statuses.join(" | ");
        hudStatusEl.classList.remove("hidden");
      } else {
        hudStatusEl.classList.add("hidden");
      }

      if (globalState.orbs.length > 0) {
        hudOrbsEl.classList.remove("hidden");
        hudOrbsEl.innerHTML =
          "Kule: " +
          globalState.orbs
            .map((o) => {
              const cls = o.color === "gold" ? "orb-gold" : o.color === "crimson" ? "orb-crimson" : "orb-blue";
              return `<span class="orb-dot ${cls}" title="${o.name}"></span>`;
            })
            .join(" ");
      } else {
        hudOrbsEl.classList.add("hidden");
      }
      return;
    }

    if (scene === "forest" && forestState) {
      const col = Math.floor(player.x / TILE);
      const row = Math.floor(player.y / TILE);
      const ch = FOREST_GRID[row]?.[col] || ".";
      let zone = "Labirynt Leśny";
      if (ch === "1") zone = "Polana I (Północno-Zachodnia)";
      else if (ch === "2") zone = "Polana II (Północno-Wschodnia)";
      else if (ch === "3") zone = "Polana III (Południowo-Zachodnia)";
      else if (col >= 15 && col <= 19 && row >= 9 && row <= 13) zone = "Środek Labiryntu";
      else if (col >= 28 && row >= 17) zone = "Najdalszy Punkt — Chatka Babci";
      hudLocationEl.textContent = `Czerwony Kapturek — ${zone}`;

      const inv = [];
      if (forestState.lettuceCount > 0) inv.push(`Sałata x${forestState.lettuceCount}`);
      if (forestState.hasRabbit) inv.push("Zając Patrik");
      if (forestState.hasRifle) inv.push("Strzelba");
      if (forestState.hasBasket) inv.push("Koszyk");
      hudRightEl.textContent = inv.length > 0 ? `Ekwipunek: ${inv.join(", ")}` : "Ekwipunek: pusty";

      const st = [];
      if (forestState.wolfState === "friendly") st.push("Wilk: Oswojony");
      if (forestState.wolfState === "threatened") st.push("Wilk: Zastraszony");
      if (forestState.knowsHunterPlan) st.push("Znasz plan Myśliwego");
      if (globalState.isCrippled) st.push("Kulawy");
      if (st.length > 0) {
        hudStatusEl.textContent = st.join(" | ");
        hudStatusEl.classList.remove("hidden");
      } else {
        hudStatusEl.classList.add("hidden");
      }
      hudOrbsEl.classList.add("hidden");
    }
  }

  function update(dt) {
    if (scene === "prologue" || modalOpen) return;

    let vx = 0;
    let vy = 0;
    if (keys["a"] || keys["arrowleft"]) vx -= 1;
    if (keys["d"] || keys["arrowright"]) vx += 1;
    if (keys["w"] || keys["arrowup"]) vy -= 1;
    if (keys["s"] || keys["arrowdown"]) vy += 1;

    if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy);
      vx /= len;
      vy /= len;
      if (vx < 0) player.facing = -1;
      if (vx > 0) player.facing = 1;
      const spd = getPlayerSpeed();
      if (scene === "library") {
        moveInLibrary(vx * spd * dt, vy * spd * dt);
        snapCamera(LIB_W, LIB_H);
      } else if (scene === "forest") {
        moveInForest(vx * spd * dt, vy * spd * dt);
        snapCamera(FOREST_W, FOREST_H);
      }

      if (activeBubble && Math.hypot(player.x - activeBubble.x, player.y - activeBubble.y) > 190) {
        activeBubble = null;
      }
      updateHud();
    }

    // Uciekające Zające na 3 polanach
    if (scene === "forest" && forestState) {
      for (const r of forestState.rabbits) {
        if (r.caught) continue;
        const dx = r.x - player.x;
        const dy = r.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 1 && dist < 240) {
          const fleeSpeed = 145;
          r.x = Math.max(r.minX, Math.min(r.maxX, r.x + (dx / dist) * fleeSpeed * dt));
          r.y = Math.max(r.minY, Math.min(r.maxY, r.y + (dy / dist) * fleeSpeed * dt));
        }
      }
    }
  }

  function render() {
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (scene === "prologue") renderPrologue();
    else if (scene === "library") renderLibrary();
    else if (scene === "forest") renderForest();
  }

  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
