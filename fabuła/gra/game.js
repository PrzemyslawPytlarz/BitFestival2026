(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  const VIEW_W = 480;
  const VIEW_H = 270;

  // Świat Biblioteki jest 3x szerszy i 2x wyższy niż ekran (6 pełnych ekranów)
  const WORLD_W = 1440;
  const WORLD_H = 540;

  // Elementy UI
  const hudEl = document.getElementById("hud");
  const hudLocationEl = document.getElementById("hud-location");
  const booksCountEl = document.getElementById("books-count");
  const controlsHintEl = document.getElementById("controls-hint");
  const prologueHintEl = document.getElementById("prologue-hint");
  const modalEl = document.getElementById("fullscreen-modal");
  const modalTitleEl = document.getElementById("modal-title");
  const modalBodyEl = document.getElementById("modal-body");
  const modalChoicesEl = document.getElementById("modal-choices");

  // Stan gry
  let scene = "prologue"; // "prologue" | "library"
  let fadeAlpha = 1;
  let fadeDir = -1; // -1 = rozjaśnianie, 1 = ściemnianie, 0 = brak
  let onFadeDone = null;
  let modalOpen = false;
  let time = 0;

  // Sterowanie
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
        startLibraryTransition();
      }
      return;
    }

    if (scene === "library") {
      if (modalOpen) {
        if (k === "escape") {
          closeModal();
        }
        return;
      }
      if (k === "e" || k === " " || k === "enter") {
        e.preventDefault();
        triggerNearestInteraction();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  canvas.addEventListener("click", () => {
    if (scene === "prologue") {
      advancePrologue();
    }
  });

  // ============================================================================
  // PROLOG — rozmowa z Głupcem (gracz po lewej, Głupiec po prawej, dymki nad głową)
  // ============================================================================
  const prologueLines = [
    {
      speaker: "fool",
      text: "Obudziłeś się w końcu. Nie rozglądaj się za scenariuszem — tutaj jeszcze go nie napisano."
    },
    {
      speaker: "player",
      text: "Gdzie ja jestem? I kim jesteś?"
    },
    {
      speaker: "fool",
      text: "Nazywają mnie Głupcem. A to miejsce jest progiem przed Biblioteką zapomnianych historii."
    },
    {
      speaker: "fool",
      text: "Zanim zadasz kolejne pytanie... tak. Twoja dusza jest teraz u mnie."
    },
    {
      speaker: "player",
      text: "Oddaj mi ją."
    },
    {
      speaker: "fool",
      text: "Oczywiście. Z chęcią Ci ją zwrócę. Ale niczego prawdziwego nie odzyskuje się za darmo."
    },
    {
      speaker: "fool",
      text: "Przez dekady stare baśnie wyblakły. Ludzie wycięli z nich ciężar, strach i cenę — aż straciły swoją prawdziwą twarz."
    },
    {
      speaker: "fool",
      text: "Wejdziesz w nie za mnie. Znajdziesz ich Rdzeń, podejmiesz wybory, które bolą, i przywrócisz im znaczenie."
    },
    {
      speaker: "player",
      text: "Poświęcić coś... żeby odzyskać siebie?"
    },
    {
      speaker: "fool",
      text: "Dokładnie tak. Każde poświęcenie zostawia ślad. Chodź — Biblioteka już na Ciebie czeka."
    }
  ];

  let prologueIdx = 0;
  let prologueCharCount = 0;
  const TYPE_SPEED = 42; // znaków na sekundę

  function advancePrologue() {
    if (fadeDir === 1) return;
    const current = prologueLines[prologueIdx];
    if (prologueCharCount < current.text.length) {
      prologueCharCount = current.text.length;
      return;
    }
    prologueIdx++;
    if (prologueIdx >= prologueLines.length) {
      startLibraryTransition();
    } else {
      prologueCharCount = 0;
    }
  }

  function startLibraryTransition() {
    if (fadeDir === 1) return;
    fadeDir = 1;
    onFadeDone = () => {
      scene = "library";
      prologueHintEl.classList.add("hidden");
      hudEl.classList.remove("hidden");
      controlsHintEl.classList.remove("hidden");
      fadeDir = -1;
    };
  }

  // ============================================================================
  // BIBLIOTEKA — Gracz, Kamera, Przeszkody, Głupiec, Biurko Poświęcenia, 11 Ksiąg
  // ============================================================================
  const player = {
    x: 720,
    y: 235,
    w: 14, // hitbox stóp
    h: 10,
    speed: 92,
    facing: 1, // 1 = prawo, -1 = lewo
    moving: false,
    walkTimer: 0
  };

  const camera = {
    x: player.x - VIEW_W / 2,
    y: player.y - VIEW_H / 2
  };

  // Aktywny dymek nad NPC lub obiektem na mapie
  let activeBubble = null; // { x, y, text, timer, speaker }

  // Przeszkody kolizyjne (regały wolnostojące, ściany, meble)
  // Regały są proporcjonalne do postaci (postać ~34px wys., regał ~76px wys.)
  const bookshelves = [
    // Skrzydło Zachodnie
    { x: 110, y: 185, w: 120, h: 28, tall: 74 },
    { x: 280, y: 185, w: 120, h: 28, tall: 74 },
    { x: 110, y: 345, w: 120, h: 28, tall: 74 },
    { x: 280, y: 345, w: 120, h: 28, tall: 74 },

    // Nawa Główna (boki)
    { x: 520, y: 365, w: 110, h: 28, tall: 74 },
    { x: 810, y: 365, w: 110, h: 28, tall: 74 },

    // Skrzydło Wschodnie
    { x: 1040, y: 185, w: 120, h: 28, tall: 74 },
    { x: 1210, y: 185, w: 120, h: 28, tall: 74 },
    { x: 1040, y: 345, w: 120, h: 28, tall: 74 },
    { x: 1210, y: 345, w: 120, h: 28, tall: 74 }
  ];

  // Kolizje statyczne: ściany + regały + fotel Głupca + Biurko Poświęcenia
  const foolNpc = {
    id: "fool",
    x: 785,
    y: 162,
    w: 28,
    h: 18,
    dialogIndex: 0,
    lines: [
      "Zdobądź mi Rdzeń Baśni z księgi Czerwonego Kapturka, a odzyskasz swoją duszę.",
      "Księga leży na czerwonym pulpicie w głównej nawie. Nie każ jej czekać.",
      "Dopiero gdy przejdziesz baśń i wrócisz, porozmawiamy o tym, co było naprawdę ważne."
    ]
  };

  const sacrificeDesk = {
    id: "desk",
    x: 590,
    y: 168,
    w: 56,
    h: 24
  };

  // 1 aktywna baśń (Czerwony Kapturek) + 10 ksiąg na przyszłość = 11 ksiąg
  const books = [
    {
      id: "book_red_riding_hood",
      title: "Czerwony Kapturek",
      active: true,
      x: 720,
      y: 298,
      color: "#b83244",
      accent: "#f0c879",
      discovered: false,
      description:
        "Księga pulsuje słabym, ciepłym światłem. Jej strony pachną mokrym mchem i popiołem.\n\n„Las nie jest zły. Las po prostu pamięta, ile kosztuje przejście na drugą stronę.”"
    },
    // 10 ksiąg na przyszłość rozmieszczonych po całej wielkiej Bibliotece
    {
      id: "book_future_1",
      title: "Księga I — Zatrzymany Zegar",
      active: false,
      x: 170,
      y: 240,
      color: "#3d6a99",
      accent: "#b8d6f0",
      discovered: false,
      whisper: "Okładka jest zimna. Słychać ciche tykanie zegarka, ale strony są jeszcze zapieczętowane."
    },
    {
      id: "book_future_2",
      title: "Księga II — Głos z Głębin",
      active: false,
      x: 340,
      y: 240,
      color: "#2b7a78",
      accent: "#9be3de",
      discovered: false,
      whisper: "Na kartach lśni sól morska. Baśń śpi — jej pora jeszcze nie nadeszła."
    },
    {
      id: "book_future_3",
      title: "Księga III — Odłamek Lodu",
      active: false,
      x: 170,
      y: 412,
      color: "#5f7ea6",
      accent: "#e3f2ff",
      discovered: false,
      whisper: "Szron pokrywa grzbiet tomu. Zbyt wcześnie, by otworzyć tę historię."
    },
    {
      id: "book_future_4",
      title: "Księga IV — Okruchy Chleba",
      active: false,
      x: 340,
      y: 412,
      color: "#8c5b32",
      accent: "#e6be8a",
      discovered: false,
      whisper: "Ścieżka na pierwszej stronie została rozdziobana. Księga czeka na swoją kolej."
    },
    {
      id: "book_future_5",
      title: "Księga V — Drewniane Serce",
      active: false,
      x: 575,
      y: 432,
      color: "#94653f",
      accent: "#f0d399",
      discovered: false,
      whisper: "Pachnie wiórami i starym teatrem. Pieczęć nie pozwala przewrócić kartki."
    },
    {
      id: "book_future_6",
      title: "Księga VI — Wrzeciono Snu",
      active: false,
      x: 865,
      y: 432,
      color: "#6b437a",
      accent: "#dfc2eb",
      discovered: false,
      whisper: "Ciernista nić oplata okładkę. Ta opowieść wciąż śni głęboko."
    },
    {
      id: "book_future_7",
      title: "Księga VII — Szklany Ślad",
      active: false,
      x: 1100,
      y: 240,
      color: "#4d5e8c",
      accent: "#dce7ff",
      discovered: false,
      whisper: "W połyskującej okładce odbija się pusty korytarz. Jeszcze nie teraz."
    },
    {
      id: "book_future_8",
      title: "Księga VIII — Wieża bez Drzwi",
      active: false,
      x: 1270,
      y: 240,
      color: "#8a6d3b",
      accent: "#fae19d",
      discovered: false,
      whisper: "Złota zakładka zwisa bezwładnie. Baśń jest zamknięta na przyszłość."
    },
    {
      id: "book_future_9",
      title: "Księga IX — Zwierciadło Popiołu",
      active: false,
      x: 1100,
      y: 412,
      color: "#733949",
      accent: "#e8a5b5",
      discovered: false,
      whisper: "Z kart bije zapach gorzkiego jabłka. Tom pozostaje zamknięty."
    },
    {
      id: "book_future_10",
      title: "Księga X — Pusta Kronika",
      active: false,
      x: 1270,
      y: 412,
      color: "#4a4459",
      accent: "#c9c1d9",
      discovered: false,
      whisper: "Na okładce nie ma żadnego tytułu. Jakby czekała na kogoś bez duszy."
    }
  ];

  // Pyłki w powietrzu
  const dust = Array.from({ length: 75 }, () => ({
    x: Math.random() * WORLD_W,
    y: 90 + Math.random() * (WORLD_H - 120),
    r: Math.random() < 0.7 ? 1 : 2,
    vy: -3 - Math.random() * 6,
    vx: (Math.random() - 0.5) * 4,
    phase: Math.random() * Math.PI * 2
  }));

  // ============================================================================
  // KOLIZJE I INTERAKCJE
  // ============================================================================
  function getColliders() {
    const list = [
      // Ściany zewnętrzne Biblioteki
      { x: 0, y: 0, w: WORLD_W, h: 128 }, // górna ściana + wysokie regały
      { x: 0, y: WORLD_H - 22, w: WORLD_W, h: 22 }, // dolna ściana
      { x: 0, y: 0, w: 28, h: WORLD_H }, // lewa ściana
      { x: WORLD_W - 28, y: 0, w: 28, h: WORLD_H }, // prawa ściana
      // Fotel Głupca
      { x: foolNpc.x - 14, y: foolNpc.y - 10, w: foolNpc.w, h: foolNpc.h },
      // Biurko Poświęcenia
      { x: sacrificeDesk.x - 28, y: sacrificeDesk.y - 10, w: sacrificeDesk.w, h: sacrificeDesk.h }
    ];

    for (const s of bookshelves) {
      list.push({ x: s.x, y: s.y, w: s.w, h: s.h });
    }
    for (const b of books) {
      list.push({ x: b.x - 10, y: b.y - 6, w: 20, h: 12 });
    }
    return list;
  }

  const staticColliders = getColliders();

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function movePlayer(dx, dy) {
    if (dx !== 0) {
      const nextX = { x: player.x - player.w / 2 + dx, y: player.y - player.h / 2, w: player.w, h: player.h };
      if (!staticColliders.some((c) => rectsOverlap(nextX, c))) {
        player.x += dx;
      }
    }
    if (dy !== 0) {
      const nextY = { x: player.x - player.w / 2, y: player.y - player.h / 2 + dy, w: player.w, h: player.h };
      if (!staticColliders.some((c) => rectsOverlap(nextY, c))) {
        player.y += dy;
      }
    }
  }

  function findNearestInteractable() {
    let best = null;
    let bestDist = 42;

    // Głupiec
    const dFool = Math.hypot(player.x - foolNpc.x, player.y - (foolNpc.y + 8));
    if (dFool < bestDist) {
      bestDist = dFool;
      best = { type: "fool", target: foolNpc, x: foolNpc.x, y: foolNpc.y - 36 };
    }

    // Biurko Poświęcenia
    const dDesk = Math.hypot(player.x - sacrificeDesk.x, player.y - (sacrificeDesk.y + 8));
    if (dDesk < bestDist) {
      bestDist = dDesk;
      best = { type: "desk", target: sacrificeDesk, x: sacrificeDesk.x, y: sacrificeDesk.y - 30 };
    }

    // Księgi
    for (const b of books) {
      const d = Math.hypot(player.x - b.x, player.y - b.y);
      if (d < bestDist) {
        bestDist = d;
        best = { type: "book", target: b, x: b.x, y: b.y - 32 };
      }
    }

    return best;
  }

  function updateBooksCounter() {
    const count = books.filter((b) => b.discovered).length;
    booksCountEl.textContent = String(count);
  }

  function showBubble(x, y, text, speaker = "") {
    activeBubble = {
      x,
      y,
      text,
      speaker,
      timer: 5.5
    };
  }

  function openModal(title, body, choices) {
    modalOpen = true;
    activeBubble = null;
    modalTitleEl.textContent = title;
    modalBodyEl.textContent = body;
    modalChoicesEl.innerHTML = "";
    for (const ch of choices) {
      const btn = document.createElement("button");
      btn.className = "choice-btn" + (ch.crimson ? " crimson" : "");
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

  function triggerNearestInteraction() {
    const near = findNearestInteractable();
    if (!near) {
      activeBubble = null;
      return;
    }

    if (near.type === "fool") {
      const line = foolNpc.lines[foolNpc.dialogIndex % foolNpc.lines.length];
      foolNpc.dialogIndex++;
      showBubble(foolNpc.x, foolNpc.y - 34, line, "Głupiec");
      return;
    }

    if (near.type === "desk") {
      openModal(
        "Biurko Poświęcenia",
        "Na ciemnym blacie stoi mosiężna waga i dwie dopalające się świece.\n\nTutaj możesz poświęcić Pamiątki zdobyte w baśniach (np. Futerko Patrika, Kieł Wilka), aby otrzymać modyfikatory ułatwiające przemieszczanie się.\n\nObecnie nie posiadasz żadnych Pamiątek do poświęcenia.",
        [
          {
            label: "Odejdź od biurka",
            onClick: () => closeModal()
          }
        ]
      );
      return;
    }

    if (near.type === "book") {
      const b = near.target;
      if (!b.discovered) {
        b.discovered = true;
        updateBooksCounter();
      }

      if (b.active) {
        openModal(
          `Księga Baśni: ${b.title}`,
          b.description,
          [
            {
              label: "Wejdź w baśń: Czerwony Kapturek",
              crimson: true,
              onClick: () => {
                openModal(
                  "Czerwony Kapturek — Las (Wkrótce)",
                  "Strony otwierają się szeroko, wciągając Cię w zamglony las.\n\nTen prototyp obejmuje Prolog oraz pełną, wieloekranową Bibliotekę z interakcjami. Etap lasu Czerwonego Kapturka zostanie podpięty jako kolejny moduł gry.",
                  [
                    {
                      label: "Wróć do Biblioteki",
                      onClick: () => closeModal()
                    }
                  ]
                );
              }
            },
            {
              label: "Zamknij księgę i zostań w Bibliotece",
              onClick: () => closeModal()
            }
          ]
        );
      } else {
        showBubble(b.x, b.y - 26, b.whisper, b.title);
      }
    }
  }

  // ============================================================================
  // RYSOWANIE PIXEL-ARTU (proporcjonalna skala)
  // ============================================================================
  function drawPixelRect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  // Nasza postać (bazowo 20x34 px, skalowalna np. 2x w prologu)
  function drawPlayerSprite(cx, footY, scale = 1, facing = 1, walkFrame = 0) {
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(footY));
    ctx.scale(facing * scale, scale);

    const bob = walkFrame % 2 === 1 ? -1 : 0;

    // Cień pod stopami
    drawPixelRect(-7, -2, 14, 4, "rgba(0,0,0,0.45)");

    // Nogi (animacja kroku)
    const leftLegY = walkFrame === 1 ? -7 : -6;
    const rightLegY = walkFrame === 3 ? -7 : -6;
    drawPixelRect(-4, leftLegY, 3, 6, "#1b1826");
    drawPixelRect(1, rightLegY, 3, 6, "#1b1826");

    // Płaszcz / peleryna
    drawPixelRect(-7, -21 + bob, 14, 16, "#2c2840");
    drawPixelRect(-6, -20 + bob, 12, 14, "#3b3554");
    drawPixelRect(-2, -19 + bob, 4, 13, "#4c456b"); // przód tuniki
    // Szalik
    drawPixelRect(-6, -22 + bob, 12, 3, "#a84452");
    drawPixelRect(-7, -20 + bob, 3, 5, "#873340");

    // Głowa
    drawPixelRect(-5, -31 + bob, 10, 9, "#e6dcd0");
    // Włosy
    drawPixelRect(-6, -33 + bob, 12, 4, "#1e1a2b");
    drawPixelRect(-6, -30 + bob, 2, 5, "#1e1a2b");
    drawPixelRect(4, -30 + bob, 2, 3, "#1e1a2b");
    // Oczy (skierowane w stronę facing)
    drawPixelRect(0, -28 + bob, 1, 2, "#191524");
    drawPixelRect(3, -28 + bob, 1, 2, "#191524");

    ctx.restore();
  }

  // Głupiec (placeholder sylwetki — łatwy do podmiany na gotowy model)
  function drawFoolSprite(cx, footY, scale = 1, facing = -1, seated = false) {
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(footY));
    ctx.scale(facing * scale, scale);

    if (seated) {
      // Fotel za Głupcem
      drawPixelRect(-15, -36, 30, 34, "#38232d");
      drawPixelRect(-13, -34, 26, 26, "#4f2d3b");
      drawPixelRect(-16, -16, 4, 16, "#2b1921");
      drawPixelRect(12, -16, 4, 16, "#2b1921");
      drawPixelRect(-14, -8, 28, 6, "#2b1921");
    } else {
      drawPixelRect(-8, -2, 16, 4, "rgba(0,0,0,0.45)");
    }

    const yOff = seated ? -3 : 0;

    // Nogi
    if (!seated) {
      drawPixelRect(-4, -8, 3, 8, "#181524");
      drawPixelRect(1, -8, 3, 8, "#181524");
    } else {
      drawPixelRect(-5, -6, 4, 6, "#181524");
      drawPixelRect(1, -6, 4, 6, "#181524");
    }

    // Długi płaszcz Głupca
    drawPixelRect(-8, -24 + yOff, 16, 17, "#241d38");
    drawPixelRect(-6, -23 + yOff, 12, 15, "#33294f");
    // Kołnierz / kryza
    drawPixelRect(-9, -25 + yOff, 18, 4, "#d9c7a3");
    drawPixelRect(-7, -23 + yOff, 14, 2, "#b59d74");

    // Głowa / maska (placeholder pod model użytkownika)
    drawPixelRect(-5, -34 + yOff, 10, 9, "#ebe4d8");
    drawPixelRect(-4, -33 + yOff, 8, 7, "#f5f0e6");
    // Czapka / rogi Głupca
    drawPixelRect(-6, -37 + yOff, 12, 3, "#433266");
    drawPixelRect(-9, -39 + yOff, 4, 3, "#584285");
    drawPixelRect(5, -39 + yOff, 4, 3, "#584285");
    drawPixelRect(-10, -37 + yOff, 2, 2, "#e3c074");
    drawPixelRect(8, -37 + yOff, 2, 2, "#e3c074");

    ctx.restore();
  }

  // Dymek czatu z łamaniem tekstu
  function wrapText(text, maxWidth) {
    ctx.font = "9px 'Courier New', monospace";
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

  function drawSpeechBubble(anchorX, anchorY, text, speaker = "", maxW = 190) {
    ctx.font = "9px 'Courier New', monospace";
    const lines = wrapText(text, maxW - 14);
    const lineH = 11;
    const headerH = speaker ? 11 : 0;
    const boxW = Math.min(
      maxW,
      Math.max(
        70,
        ...lines.map((l) => ctx.measureText(l).width + 16),
        speaker ? ctx.measureText(speaker).width + 16 : 0
      )
    );
    const boxH = headerH + lines.length * lineH + 10;

    let bx = Math.round(anchorX - boxW / 2);
    let by = Math.round(anchorY - boxH - 8);

    // Trzymaj dymek w obrębie ekranu
    bx = Math.max(8, Math.min(VIEW_W - boxW - 8, bx));
    by = Math.max(8, Math.min(VIEW_H - boxH - 16, by));

    // Tło i ramka pixel-art
    drawPixelRect(bx - 1, by - 1, boxW + 2, boxH + 2, "#0b0912");
    drawPixelRect(bx, by, boxW, boxH, "#171324");
    ctx.strokeStyle = "#8a75a8";
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);

    // Ogonek dymka wskazujący na mówiącego
    const tailX = Math.max(bx + 10, Math.min(bx + boxW - 10, Math.round(anchorX)));
    drawPixelRect(tailX - 3, by + boxH, 6, 2, "#171324");
    drawPixelRect(tailX - 2, by + boxH + 2, 4, 2, "#171324");
    drawPixelRect(tailX - 1, by + boxH + 4, 2, 2, "#8a75a8");

    // Tekst
    let ty = by + 11;
    if (speaker) {
      ctx.fillStyle = "#e8c47c";
      ctx.fillText(speaker, bx + 7, ty);
      ty += headerH;
    }
    ctx.fillStyle = "#efe8dc";
    for (const line of lines) {
      ctx.fillText(line, bx + 7, ty);
      ty += lineH;
    }
  }

  // ============================================================================
  // RENDER PROLOGU
  // ============================================================================
  function renderPrologue() {
    // Tło pustki
    drawPixelRect(0, 0, VIEW_W, VIEW_H, "#0d0b16");

    // Subtelna mgławica / łuna w centrum
    const grad = ctx.createRadialGradient(VIEW_W / 2, 130, 15, VIEW_W / 2, 130, 210);
    grad.addColorStop(0, "rgba(74, 56, 110, 0.25)");
    grad.addColorStop(1, "rgba(13, 11, 22, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Gwiazdki / pyłki w tle
    for (let i = 0; i < 35; i++) {
      const sx = (i * 73) % VIEW_W;
      const sy = (i * 41) % 180;
      const alpha = 0.2 + 0.35 * Math.sin(time * 1.4 + i);
      ctx.fillStyle = `rgba(220, 210, 240, ${alpha.toFixed(2)})`;
      ctx.fillRect(sx, sy, 1, 1);
    }

    // Kamienna posadzka prologu
    drawPixelRect(40, 204, VIEW_W - 80, 6, "#221d33");
    drawPixelRect(56, 210, VIEW_W - 112, 4, "#181426");
    drawPixelRect(40, 204, VIEW_W - 80, 1, "#3b3257");

    // Gracz po LEWEJ, Głupiec po PRAWEJ (skala 2x dla czytelnej konwersacji)
    const playerX = 128;
    const foolX = 352;
    const floorY = 204;

    drawPlayerSprite(playerX, floorY, 2, 1, 0);
    drawFoolSprite(foolX, floorY, 2, -1, false);

    // Dymek nad aktualnie mówiącą postacią
    const current = prologueLines[Math.min(prologueIdx, prologueLines.length - 1)];
    const shownText = current.text.slice(0, Math.floor(prologueCharCount));
    if (current.speaker === "fool") {
      drawSpeechBubble(foolX, floorY - 82, shownText, "Głupiec", 220);
    } else {
      drawSpeechBubble(playerX, floorY - 76, shownText, "Ty", 200);
    }
  }

  // ============================================================================
  // RENDER BIBLIOTEKI
  // ============================================================================
  function renderLibraryBackground() {
    const ox = -Math.round(camera.x);
    const oy = -Math.round(camera.y);

    // Podłoga (ciemne deski)
    drawPixelRect(ox, oy + 112, WORLD_W, WORLD_H - 112, "#1c1624");
    for (let y = 116; y < WORLD_H; y += 14) {
      drawPixelRect(ox, oy + y, WORLD_W, 1, "#14101c");
      for (let x = (y % 28 === 0 ? 0 : 28); x < WORLD_W; x += 56) {
        drawPixelRect(ox + x, oy + y, 1, 14, "#15111e");
      }
    }

    // Dywany prowadzące przez Nawę Główną i skrzydła
    // Główny dywan poziomy
    drawPixelRect(ox + 60, oy + 265, WORLD_W - 120, 44, "#3b1d2b");
    drawPixelRect(ox + 64, oy + 269, WORLD_W - 128, 36, "#4d2335");
    drawPixelRect(ox + 66, oy + 271, WORLD_W - 132, 2, "#a37b4b");
    drawPixelRect(ox + 66, oy + 301, WORLD_W - 132, 2, "#a37b4b");

    // Dywan pionowy w Nawie Głównej (od Głupca/Biurka przez Kapturka w dół)
    drawPixelRect(ox + 688, oy + 132, 64, 340, "#3b1d2b");
    drawPixelRect(ox + 692, oy + 132, 56, 340, "#4d2335");
    drawPixelRect(ox + 695, oy + 132, 2, 340, "#a37b4b");
    drawPixelRect(ox + 743, oy + 132, 2, 340, "#a37b4b");

    // Górna ściana Biblioteki (wysokie regały + gotyckie okna z księżycowym światłem)
    drawPixelRect(ox, oy, WORLD_W, 118, "#161121");
    drawPixelRect(ox, oy + 114, WORLD_W, 14, "#292038"); // listwa podłogowa

    // Powtarzalny rytm: regały ścienne + okna
    const bookColors = ["#7c3442", "#3b5678", "#5b6e49", "#87673c", "#5c4273", "#426b69"];
    for (let x = 28; x < WORLD_W - 28; x += 140) {
      // Okno gotyckie co 280px
      if (((x - 28) / 140) % 2 === 1) {
        const wx = ox + x + 36;
        const wy = oy + 16;
        drawPixelRect(wx, wy, 56, 86, "#1f2a47");
        drawPixelRect(wx + 4, wy + 4, 48, 78, "#2c3d66");
        // Kratownica okna
        drawPixelRect(wx + 27, wy, 2, 86, "#161121");
        drawPixelRect(wx, wy + 34, 56, 2, "#161121");
        drawPixelRect(wx, wy + 60, 56, 2, "#161121");
        // Smuga światła księżyca na podłodze
        ctx.fillStyle = "rgba(120, 155, 220, 0.08)";
        ctx.beginPath();
        ctx.moveTo(wx, oy + 118);
        ctx.lineTo(wx + 56, oy + 118);
        ctx.lineTo(wx + 74, oy + 178);
        ctx.lineTo(wx - 18, oy + 178);
        ctx.closePath();
        ctx.fill();
      } else {
        // Wysoki regał ścienny (proporcjonalny: 98px wys. przy postaci 34px)
        const sx = ox + x + 6;
        const sy = oy + 14;
        drawPixelRect(sx, sy, 122, 100, "#2b1f29");
        drawPixelRect(sx + 4, sy + 4, 114, 92, "#1c141d");
        for (let row = 0; row < 4; row++) {
          const ry = sy + 24 + row * 22;
          drawPixelRect(sx + 4, ry, 114, 3, "#3b2a36");
          // Książki na półce
          for (let bx = sx + 7; bx < sx + 112; bx += 7) {
            const bh = 12 + ((bx * 13 + row * 7) % 6);
            const col = bookColors[(bx + row) % bookColors.length];
            drawPixelRect(bx, ry - bh, 5, bh, col);
          }
        }
      }

      // Świecznik ścienny między segmentami
      const cx = ox + x;
      const cy = oy + 76;
      drawPixelRect(cx - 2, cy, 4, 8, "#6e5638");
      const flicker = Math.sin(time * 9 + x) * 1.2;
      drawPixelRect(cx - 1, cy - 4, 2, 4, "#ffd57a");
      ctx.fillStyle = "rgba(255, 195, 100, 0.14)";
      ctx.beginPath();
      ctx.arc(cx, cy - 3, 18 + flicker, 0, Math.PI * 2);
      ctx.fill();
    }

    // Boczne i dolne mury ramujące
    drawPixelRect(ox, oy, 28, WORLD_H, "#120e1a");
    drawPixelRect(ox + WORLD_W - 28, oy, 28, WORLD_H, "#120e1a");
    drawPixelRect(ox, oy + WORLD_H - 22, WORLD_W, 22, "#120e1a");
    drawPixelRect(ox + 28, oy + WORLD_H - 24, WORLD_W - 56, 2, "#322742");
  }

  function drawFreestandingBookshelf(s) {
    const sx = Math.round(s.x - camera.x);
    const sy = Math.round(s.y + s.h - s.tall - camera.y);
    const bookColors = ["#7c3442", "#3b5678", "#5b6e49", "#87673c", "#5c4273"];

    // Cień u podstawy
    drawPixelRect(sx - 3, Math.round(s.y + s.h - 4 - camera.y), s.w + 6, 8, "rgba(0,0,0,0.4)");

    // Korpus regału
    drawPixelRect(sx, sy, s.w, s.tall, "#2e212b");
    drawPixelRect(sx + 3, sy + 6, s.w - 6, s.tall - 10, "#1c141d");
    // Górny gzyms
    drawPixelRect(sx - 2, sy, s.w + 4, 5, "#422f3c");

    // Półki z książkami
    for (let row = 0; row < 3; row++) {
      const ry = sy + 22 + row * 18;
      drawPixelRect(sx + 3, ry, s.w - 6, 3, "#402d3a");
      for (let bx = sx + 6; bx < sx + s.w - 10; bx += 7) {
        const bh = 10 + ((bx * 7 + row * 5) % 5);
        const col = bookColors[(bx + row) % bookColors.length];
        drawPixelRect(bx, ry - bh, 5, bh, col);
      }
    }
  }

  function drawSacrificeDesk() {
    const dx = Math.round(sacrificeDesk.x - 28 - camera.x);
    const dy = Math.round(sacrificeDesk.y - 16 - camera.y);

    // Cień
    drawPixelRect(dx - 3, dy + 24, 62, 7, "rgba(0,0,0,0.45)");
    // Nogi biurka
    drawPixelRect(dx + 3, dy + 14, 5, 14, "#291c22");
    drawPixelRect(dx + 48, dy + 14, 5, 14, "#291c22");
    // Korpus / blat
    drawPixelRect(dx, dy, 56, 16, "#452d36");
    drawPixelRect(dx + 2, dy + 2, 52, 10, "#593944");
    // Aksamitny bieżnik
    drawPixelRect(dx + 20, dy + 1, 16, 17, "#7d293b");
    drawPixelRect(dx + 22, dy + 2, 12, 14, "#963348");
    // Mosiężna waga na środku
    drawPixelRect(dx + 27, dy - 7, 2, 10, "#d4b26a");
    drawPixelRect(dx + 21, dy - 6, 14, 1, "#d4b26a");
    drawPixelRect(dx + 20, dy - 3, 4, 2, "#b5924c");
    drawPixelRect(dx + 32, dy - 3, 4, 2, "#b5924c");
    // Dwie świece po bokach
    drawPixelRect(dx + 8, dy - 4, 3, 6, "#ede5d5");
    drawPixelRect(dx + 9, dy - 6, 1, 2, "#ffd97d");
    drawPixelRect(dx + 45, dy - 4, 3, 6, "#ede5d5");
    drawPixelRect(dx + 46, dy - 6, 1, 2, "#ffd97d");
  }

  function drawBookPedestal(b) {
    const bx = Math.round(b.x - camera.x);
    const by = Math.round(b.y - camera.y);

    // Cień
    drawPixelRect(bx - 10, by + 1, 20, 5, "rgba(0,0,0,0.42)");

    // Pulpit (proporcjonalny — sięga postaci do pasa, ok. 22px wys.)
    drawPixelRect(bx - 8, by - 4, 16, 6, "#2c2233");
    drawPixelRect(bx - 3, by - 18, 6, 15, "#3d2f47");
    drawPixelRect(bx - 10, by - 22, 20, 5, "#4f3d5c");

    // Poświata dla aktywnej księgi (Czerwony Kapturek)
    if (b.active) {
      const pulse = 18 + Math.sin(time * 3.5) * 3;
      ctx.fillStyle = "rgba(210, 55, 78, 0.22)";
      ctx.beginPath();
      ctx.arc(bx, by - 24, pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // Księga na pulpicie
    drawPixelRect(bx - 7, by - 27, 14, 7, b.color);
    drawPixelRect(bx - 5, by - 26, 10, 5, b.active ? "#f4ead5" : b.accent);
    if (b.active) {
      // Czerwona wstążka wystająca z księgi
      drawPixelRect(bx, by - 24, 2, 7, "#c92a3e");
    }
  }

  function renderLibrary() {
    renderLibraryBackground();

    // Zbieramy obiekty do Y-sortowania, żeby postać mogła chodzić przed i za regałami
    const renderables = [];

    for (const s of bookshelves) {
      renderables.push({
        sortY: s.y + s.h,
        draw: () => drawFreestandingBookshelf(s)
      });
    }

    renderables.push({
      sortY: sacrificeDesk.y + 10,
      draw: () => drawSacrificeDesk()
    });

    renderables.push({
      sortY: foolNpc.y + 6,
      draw: () => drawFoolSprite(foolNpc.x - camera.x, foolNpc.y + 6 - camera.y, 1, -1, true)
    });

    for (const b of books) {
      renderables.push({
        sortY: b.y + 2,
        draw: () => drawBookPedestal(b)
      });
    }

    const walkFrame = player.moving ? Math.floor(player.walkTimer * 8) % 4 : 0;
    renderables.push({
      sortY: player.y + 4,
      draw: () => drawPlayerSprite(player.x - camera.x, player.y + 4 - camera.y, 1, player.facing, walkFrame)
    });

    renderables.sort((a, b) => a.sortY - b.sortY);
    for (const r of renderables) {
      r.draw();
    }

    // Unoszące się pyłki
    for (const p of dust) {
      const px = Math.round(p.x - camera.x);
      const py = Math.round(p.y - camera.y);
      if (px >= -4 && px <= VIEW_W + 4 && py >= -4 && py <= VIEW_H + 4) {
        const a = 0.25 + 0.25 * Math.sin(time * 2 + p.phase);
        ctx.fillStyle = `rgba(240, 224, 190, ${a.toFixed(2)})`;
        ctx.fillRect(px, py, p.r, p.r);
      }
    }

    // Podpowiedź [E] nad najbliższym obiektem interaktywnym
    if (!modalOpen) {
      const near = findNearestInteractable();
      if (near) {
        const px = Math.round(near.x - camera.x);
        const py = Math.round(near.y - camera.y + Math.sin(time * 5) * 1.5);
        drawPixelRect(px - 8, py - 11, 16, 12, "#151121");
        ctx.strokeStyle = "#e8c47c";
        ctx.lineWidth = 1;
        ctx.strokeRect(px - 7.5, py - 10.5, 15, 11);
        ctx.font = "9px 'Courier New', monospace";
        ctx.fillStyle = "#f5ebd6";
        ctx.fillText("E", px - 3, py - 2);
      }
    }

    // Aktywny dymek czatu nad NPC/księgą
    if (activeBubble && !modalOpen) {
      drawSpeechBubble(
        activeBubble.x - camera.x,
        activeBubble.y - camera.y,
        activeBubble.text,
        activeBubble.speaker,
        205
      );
    }
  }

  // ============================================================================
  // PĘTLA AKTUALIZACJI
  // ============================================================================
  function updateLocationHud() {
    let wing = "Nawa Główna";
    if (player.x < 460) wing = "Skrzydło Zachodnie";
    else if (player.x > 980) wing = "Skrzydło Wschodnie";
    else if (player.y > 370) wing = "Archiwum Południowe";
    hudLocationEl.textContent = `Biblioteka — ${wing}`;
  }

  function update(dt) {
    time += dt;

    // Przejście fade
    if (fadeDir !== 0) {
      fadeAlpha += fadeDir * dt * 1.8;
      if (fadeDir === 1 && fadeAlpha >= 1) {
        fadeAlpha = 1;
        fadeDir = 0;
        if (onFadeDone) {
          const cb = onFadeDone;
          onFadeDone = null;
          cb();
        }
      } else if (fadeDir === -1 && fadeAlpha <= 0) {
        fadeAlpha = 0;
        fadeDir = 0;
      }
    }

    if (scene === "prologue") {
      const current = prologueLines[Math.min(prologueIdx, prologueLines.length - 1)];
      if (prologueCharCount < current.text.length) {
        prologueCharCount = Math.min(current.text.length, prologueCharCount + TYPE_SPEED * dt);
      }
      return;
    }

    if (scene === "library") {
      // Pyłki
      for (const p of dust) {
        p.y += p.vy * dt;
        p.x += p.vx * dt;
        if (p.y < 85) {
          p.y = WORLD_H - 28;
          p.x = Math.random() * WORLD_W;
        }
      }

      if (activeBubble) {
        activeBubble.timer -= dt;
        if (activeBubble.timer <= 0) {
          activeBubble = null;
        }
      }

      if (!modalOpen) {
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
          player.moving = true;
          player.walkTimer += dt;
          movePlayer(vx * player.speed * dt, vy * player.speed * dt);
          // Jeśli gracz odejdzie daleko od dymka, zamknij dymek
          if (activeBubble && Math.hypot(player.x - activeBubble.x, player.y - activeBubble.y) > 95) {
            activeBubble = null;
          }
        } else {
          player.moving = false;
          player.walkTimer = 0;
        }
      }

      // Płynna kamera śledząca postać po całej wieloekranowej Bibliotece
      const targetCamX = Math.max(0, Math.min(WORLD_W - VIEW_W, player.x - VIEW_W / 2));
      const targetCamY = Math.max(0, Math.min(WORLD_H - VIEW_H, player.y - VIEW_H / 2));
      camera.x += (targetCamX - camera.x) * Math.min(1, dt * 8);
      camera.y += (targetCamY - camera.y) * Math.min(1, dt * 8);

      updateLocationHud();
    }
  }

  function render() {
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (scene === "prologue") {
      renderPrologue();
    } else {
      renderLibrary();
    }

    if (fadeAlpha > 0) {
      ctx.fillStyle = `rgba(7, 6, 12, ${fadeAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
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
