(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  const VIEW_W = 1280;
  const VIEW_H = 720;
  // Skrót perspektywiczny osi Y (widok od przodu pod kątem ~48° — ruch góra/dół i po skosie odpowiada rzutowi płaszczyzny XY)
  const PERSP_Y_SCALE = 0.66;

  // Biblioteka: ponad 2x większa w obu osiach niż ekran 1280x720
  const LIB_W = 2880;
  const LIB_H = 1280;

  // Las Czerwonego Kapturka: rozległy naturalny las 4480x2816 (ponad 3.4x większy od Biblioteki)
  const FOREST_W = 4480;
  const FOREST_H = 2816;

  // Elementy UI
  const hudEl = document.getElementById("hud");
  const hudLocationEl = document.getElementById("hud-location");
  const hudStatusEl = document.getElementById("hud-status");
  const hudRightEl = document.getElementById("hud-right");
  const hudOrbsEl = document.getElementById("hud-orbs");
  const controlsHintEl = document.getElementById("controls-hint");
  const prologueHintEl = document.getElementById("prologue-hint");
  const modalEl = document.getElementById("fullscreen-modal");
  const modalCardEl = document.getElementById("modal-card");
  const modalTitleEl = document.getElementById("modal-title");
  const modalPortraitsEl = document.getElementById("modal-portraits");
  const portraitLeftCanvas = document.getElementById("portrait-left");
  const portraitRightCanvas = document.getElementById("portrait-right-canvas");
  const portraitRightNameEl = document.getElementById("portrait-right-name");
  const modalOrbWrapEl = document.getElementById("modal-orb-wrap");
  const modalOrbHaloEl = document.getElementById("modal-orb-halo");
  const modalOrbEl = document.getElementById("modal-orb");
  const modalOrbCaptionEl = document.getElementById("modal-orb-caption");
  const modalSouvenirsRowEl = document.getElementById("modal-souvenirs-row");
  const modalBodyEl = document.getElementById("modal-body");
  const modalChoicesLabelEl = document.getElementById("modal-choices-label");
  const modalChoicesEl = document.getElementById("modal-choices");
  const modalEscHintEl = document.getElementById("modal-esc-hint");
  const cutsceneEl = document.getElementById("scene-cutscene");
  const cutsceneImg = document.getElementById("cutscene-img");
  const cutsceneBadgeEl = document.getElementById("cutscene-badge");
  const cutsceneTitleEl = document.getElementById("cutscene-title");
  const cutsceneCaptionEl = document.getElementById("cutscene-caption");
  const cutsceneScrollAreaEl = document.getElementById("cutscene-scroll-area");
  const cutsceneScrollHintEl = document.getElementById("cutscene-scroll-hint");
  const cutsceneContinueBtn = document.getElementById("cutscene-continue-btn");
  const bgmToggleBtn = document.getElementById("bgm-toggle");

  // ============================================================================
  // SILNIK ŚCIEŻKI DŹWIĘKOWEJ (Dual-Deck Equal-Power Crossfade Loop & Scene Fade)
  // Płynne zapętlenie bez nagłego ucięcia oraz płynne przejście Biblioteka <-> Księga I
  // ============================================================================
  const BGM_TRACKS = {
    library: {
      src: "assets/audio/biblioteka_10657.mp3",
      baseVolume: 0.42,
      loopStart: 0.0,
      loopTriggerAt: 85.0, // dur ~91.48s, lastStrong ~90.5s -> 5.5s miękkiego przenikania
      loopFadeSec: 5.5
    },
    forest: {
      src: "assets/audio/ksiega1_czerwony_kapturek_8853.mp3",
      baseVolume: 0.44,
      loopStart: 0.0,
      loopTriggerAt: 187.0, // dur ~197.45s, lastStrong ~193.0s -> 6.0s miękkiego przenikania
      loopFadeSec: 6.0
    },
    // Architektura gotowa pod przyszły soundtrack Księgi II (wystarczy dodać MP3 do assets/audio/ i wpisać ścieżkę w src)
    gingerbread: {
      src: null,
      baseVolume: 0.44,
      loopStart: 0.0,
      loopTriggerAt: 85.0,
      loopFadeSec: 5.5
    }
  };

  function createAudioDeck(src) {
    const a = new Audio(src);
    a.preload = "auto";
    a.loop = false;
    a.volume = 0;
    return {
      audio: a,
      gain: 0, // znormalizowany poziom [0..1] przed skalowaniem baseVolume
      targetGain: 0,
      fadeRate: 0,
      baseVolume: 0.42,
      trackKey: null,
      loopTriggered: false
    };
  }

  const bgmState = {
    unlocked: false,
    muted: false,
    currentTrackKey: "library",
    decks: [], // wszystkie aktywne / wyciszane decki (każdy tor ma własne 2 decki A/B)
    trackPools: {
      library: [createAudioDeck(BGM_TRACKS.library.src), createAudioDeck(BGM_TRACKS.library.src)],
      forest: [createAudioDeck(BGM_TRACKS.forest.src), createAudioDeck(BGM_TRACKS.forest.src)]
    },
    activeDeck: null
  };

  for (const [key, pool] of Object.entries(bgmState.trackPools)) {
    for (const d of pool) {
      d.trackKey = key;
      d.baseVolume = BGM_TRACKS[key].baseVolume;
      bgmState.decks.push(d);
    }
  }

  function updateBgmToggleUi() {
    if (!bgmToggleBtn) return;
    bgmToggleBtn.classList.toggle("muted", bgmState.muted);
    bgmToggleBtn.innerHTML = bgmState.muted
      ? `♪ Dźwięk: WYŁ <kbd>M</kbd>`
      : `♪ Dźwięk: WŁ <kbd>M</kbd>`;
  }

  function applyDeckVolume(deck) {
    // Krzywa równomocowa (sinusoidalna): łagodne przejścia bez spadku głośności w połowie crossfade'u
    const curved = Math.sin(Math.max(0, Math.min(1, deck.gain)) * Math.PI * 0.5);
    const vol = bgmState.muted ? 0 : Math.max(0, Math.min(1, curved * deck.baseVolume));
    try {
      deck.audio.volume = vol;
    } catch {
      // ignoruj błędy urządzeń bez audio
    }
  }

  function startDeck(trackKey, fadeInSec = 1.8, startTime = 0) {
    const cfg = BGM_TRACKS[trackKey];
    const pool = bgmState.trackPools[trackKey];
    if (!cfg || !pool) return null;

    // Wybierz wolny deck (inny niż aktualnie grający z tego samego utworu)
    const deck = pool.find((d) => d !== bgmState.activeDeck) || pool[0];
    deck.trackKey = trackKey;
    deck.baseVolume = cfg.baseVolume;
    deck.loopTriggered = false;
    deck.gain = 0;
    deck.targetGain = 1;
    deck.fadeRate = fadeInSec > 0 ? 1 / fadeInSec : 100;

    try {
      deck.audio.currentTime = startTime;
    } catch {
      // currentTime może być niedostępne przed załadowaniem metadanych
    }
    applyDeckVolume(deck);
    const p = deck.audio.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        // Autoplay zablokowany przed pierwszym kliknięciem — odblokujemy przy następnym zdarzeniu
        bgmState.unlocked = false;
      });
    }
    bgmState.activeDeck = deck;
    return deck;
  }

  function fadeOutAllExcept(keepDeck, fadeOutSec = 2.4) {
    for (const d of bgmState.decks) {
      if (d === keepDeck) continue;
      if (d.gain > 0.001 || !d.audio.paused) {
        d.targetGain = 0;
        d.fadeRate = fadeOutSec > 0 ? Math.max(d.fadeRate, 1 / fadeOutSec) : 100;
      }
    }
  }

  function setBgmTrack(trackKey, crossfadeSec = 2.4) {
    if (!BGM_TRACKS[trackKey]) return;
    const prevKey = bgmState.currentTrackKey;
    bgmState.currentTrackKey = trackKey;
    if (!bgmState.unlocked) return;

    // Jeśli ten sam utwór już gra płynnie (np. Prolog -> Biblioteka), nie przerywaj go!
    if (
      prevKey === trackKey &&
      bgmState.activeDeck &&
      bgmState.activeDeck.trackKey === trackKey &&
      !bgmState.activeDeck.audio.paused
    ) {
      return;
    }

    const cfg = BGM_TRACKS[trackKey];
    if (!cfg || !cfg.src) {
      // Brak przypisanego pliku audio dla sceny (np. Księga II) — łagodne wyciszenie poprzedniego utworu
      fadeOutAllExcept(null, crossfadeSec);
      bgmState.activeDeck = null;
      return;
    }
    const nextDeck = startDeck(trackKey, crossfadeSec, cfg.loopStart);
    fadeOutAllExcept(nextDeck, crossfadeSec);
  }

  function unlockBgm() {
    ensureSfxCtx();
    if (bgmState.unlocked && bgmState.activeDeck && !bgmState.activeDeck.audio.paused) return;
    bgmState.unlocked = true;
    const cfg = BGM_TRACKS[bgmState.currentTrackKey];
    if (!cfg || !cfg.src) return;
    const deck = startDeck(bgmState.currentTrackKey, 1.8, cfg.loopStart);
    fadeOutAllExcept(deck, 1.5);
  }

  function toggleBgmMute() {
    bgmState.muted = !bgmState.muted;
    if (!bgmState.muted) {
      if (!bgmState.unlocked) unlockBgm();
      else ensureSfxCtx();
      playUiSelect();
    }
    for (const d of bgmState.decks) applyDeckVolume(d);
    updateBgmToggleUi();
  }

  function updateBgm(dt) {
    if (!bgmState.unlocked) return;

    // 1. Sprawdź, czy aktywny utwór zbliża się do końca -> uruchom bezszwowy crossfade na drugim decku
    const active = bgmState.activeDeck;
    if (active && !active.loopTriggered && !active.audio.paused) {
      const cfg = BGM_TRACKS[active.trackKey];
      const dur = Number.isFinite(active.audio.duration) && active.audio.duration > 15 ? active.audio.duration : null;
      const triggerAt = dur ? Math.min(cfg.loopTriggerAt, Math.max(10, dur - cfg.loopFadeSec - 0.6)) : cfg.loopTriggerAt;
      if (active.audio.currentTime >= triggerAt) {
        active.loopTriggered = true;
        const nextDeck = startDeck(active.trackKey, cfg.loopFadeSec, cfg.loopStart);
        fadeOutAllExcept(nextDeck, cfg.loopFadeSec);
      }
    }

    // 2. Płynna interpolacja głośności wszystkich decków (fade-in / fade-out / crossfade)
    for (const d of bgmState.decks) {
      if (d.gain < d.targetGain) {
        d.gain = Math.min(d.targetGain, d.gain + d.fadeRate * dt);
      } else if (d.gain > d.targetGain) {
        d.gain = Math.max(d.targetGain, d.gain - d.fadeRate * dt);
      }
      applyDeckVolume(d);
      if (d.targetGain === 0 && d.gain <= 0.001 && !d.audio.paused) {
        d.audio.pause();
        d.gain = 0;
        d.loopTriggered = false;
      }
    }
  }

  if (bgmToggleBtn) {
    bgmToggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleBgmMute();
    });
    updateBgmToggleUi();
  }

  // ============================================================================
  // SILNIK EFEKTÓW DŹWIĘKOWYCH (Web Audio API):
  // - Delikatne, głuche, ekspresyjne dźwięki mowy (inspirowane R2D2, lecz miękkie i organiczne)
  // - Dźwięki nawigacji i wyboru interfejsu
  // - Fanfary zdobycia Trofeum (Złota / Karmazynowa / Błękitna Kula)
  // ============================================================================
  let sfxCtx = null;
  let lastVoiceBlipMs = 0;

  function ensureSfxCtx() {
    if (bgmState.muted) return null;
    if (!sfxCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        sfxCtx = new AC();
      } catch {
        return null;
      }
    }
    if (sfxCtx.state === "suspended") {
      sfxCtx.resume().catch(() => {});
    }
    return sfxCtx;
  }

  // Profile głosu postaci (częstotliwość bazowa, skala melodyjna, miękkość filtra, ekspresja ślizgu)
  const VOICE_PROFILES = {
    fool:     { base: 290, ratios: [1.0, 1.12, 1.26, 1.41, 1.5], cutoff: 1020, dur: 0.082, gain: 0.085, glide: 1.14, warbleChance: 0.24 },
    player:   { base: 196, ratios: [1.0, 1.08, 1.18, 1.33],      cutoff: 680,  dur: 0.072, gain: 0.072, glide: 0.94, warbleChance: 0.10 },
    hunter:   { base: 132, ratios: [1.0, 1.06, 1.15, 1.25],      cutoff: 540,  dur: 0.085, gain: 0.095, glide: 0.90, warbleChance: 0.08 },
    wolf:     { base: 104, ratios: [1.0, 1.07, 1.16, 1.24],      cutoff: 440,  dur: 0.098, gain: 0.105, glide: 0.86, warbleChance: 0.12 },
    kapturek: { base: 380, ratios: [1.0, 1.12, 1.20, 1.35, 1.5], cutoff: 1120, dur: 0.074, gain: 0.072, glide: 1.11, warbleChance: 0.22 },
    devourer: { base: 310, ratios: [1.0, 1.06, 1.19, 1.33],      cutoff: 880,  dur: 0.088, gain: 0.080, glide: 0.88, warbleChance: 0.20 },
    grandma:  { base: 232, ratios: [1.0, 1.09, 1.20, 1.32],      cutoff: 760,  dur: 0.090, gain: 0.076, glide: 0.95, warbleChance: 0.16 },
    patrik:    { base: 460, ratios: [1.0, 1.12, 1.26, 1.42],      cutoff: 1180, dur: 0.055, gain: 0.060, glide: 1.18, warbleChance: 0.25 },
    malgosia:  { base: 410, ratios: [1.0, 1.14, 1.25, 1.40, 1.5], cutoff: 1160, dur: 0.074, gain: 0.072, glide: 1.14, warbleChance: 0.26 },
    jas:       { base: 335, ratios: [1.0, 1.07, 1.18, 1.30],      cutoff: 900,  dur: 0.078, gain: 0.072, glide: 0.90, warbleChance: 0.16 },
    bliznieta: { base: 245, ratios: [1.0, 1.06, 1.19, 1.34],      cutoff: 760,  dur: 0.095, gain: 0.090, glide: 0.85, warbleChance: 0.24 },
    drwal:     { base: 118, ratios: [1.0, 1.06, 1.14, 1.22],      cutoff: 480,  dur: 0.092, gain: 0.098, glide: 0.88, warbleChance: 0.07 },
    kruk:      { base: 495, ratios: [1.0, 1.15, 1.28, 1.44],      cutoff: 1220, dur: 0.052, gain: 0.062, glide: 1.22, warbleChance: 0.30 },
    czarownica:{ base: 265, ratios: [1.0, 1.12, 1.26, 1.38],      cutoff: 860,  dur: 0.096, gain: 0.074, glide: 1.08, warbleChance: 0.22 },
    narrator:  { base: 168, ratios: [1.0, 1.08, 1.18],            cutoff: 560,  dur: 0.060, gain: 0.048, glide: 0.95, warbleChance: 0.05 }
  };

  function resolveVoiceKey(speaker = "") {
    const s = String(speaker || "").toLowerCase();
    if (s === "fool" || s.includes("głup")) return "fool";
    if (s === "player" || s === "ty") return "player";
    if (s.includes("myśliw")) return "hunter";
    if (s.includes("wilk")) return "wolf";
    if (s.includes("pożeracz")) return "devourer";
    if (s.includes("kapturek")) {
      return forestState && forestState.kapturekState === "devourer" ? "devourer" : "kapturek";
    }
    if (s.includes("babci")) return "grandma";
    if (s.includes("patrik") || s.includes("zając")) return "patrik";
    if (s.includes("małgos")) return "malgosia";
    if (s.includes("bliźni") || s.includes("lukr")) return "bliznieta";
    if (s.includes("jaś") || s.includes("jasi")) return "jas";
    if (s.includes("drwal") || s.includes("ojci")) return "drwal";
    if (s.includes("kruk")) return "kruk";
    if (s.includes("czarown") || s.includes("spalon")) return "czarownica";
    return "narrator";
  }

  // Delikatna, głucha sylaba z miękkim ślizgiem wysokości (mniej robotyczna, bardziej organiczna wersja R2D2)
  function playVoiceSyllable(speaker, ch = "", nextCh = "") {
    if (bgmState.muted) return;
    const nowMs = performance.now();
    if (nowMs - lastVoiceBlipMs < 46) return;
    const ac = ensureSfxCtx();
    if (!ac) return;
    lastVoiceBlipMs = nowMs;

    const profile = VOICE_PROFILES[resolveVoiceKey(speaker)] || VOICE_PROFILES.narrator;
    const t0 = ac.currentTime + 0.002;
    const code = ch ? ch.charCodeAt(0) : Math.floor(Math.random() * 12);
    const ratio = profile.ratios[code % profile.ratios.length];
    const jitter = 0.95 + Math.random() * 0.10;
    const fStart = profile.base * ratio * jitter;

    // Ekspresyjna intonacja zależna od znaków interpunkcyjnych
    let glideMult = profile.glide;
    if (nextCh === "?" || ch === "?") glideMult = 1.24;
    else if (nextCh === "!" || ch === "!") glideMult = 1.15;
    else if (nextCh === "." || nextCh === "," || nextCh === "…") glideMult = 0.86;
    else if (Math.random() < 0.42) glideMult = 1 / Math.max(0.82, profile.glide);

    const fEnd = Math.max(65, fStart * glideMult);
    const dur = profile.dur * (0.86 + Math.random() * 0.28);

    // Filtr dolnoprzepustowy: nadaje miękki, przytłumiony, „głuchy” charakter bez metalicznych pisków
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(profile.cutoff, t0);
    filter.Q.setValueAtTime(1.6, t0);

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(profile.gain, t0 + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    // Główny głos: czysta sinusoida (miękka i gładka)
    const osc1 = ac.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(fStart, t0);
    osc1.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur * 0.85);

    // Delikatny, przytłumiony podton trójkątny dla ciepła drewna/okaryny
    const osc2 = ac.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(fStart * 0.5, t0);
    osc2.frequency.exponentialRampToValueAtTime(fEnd * 0.5, t0 + dur * 0.85);
    const subGain = ac.createGain();
    subGain.gain.setValueAtTime(0.24, t0);

    osc1.connect(filter);
    osc2.connect(subGain);
    subGain.connect(filter);
    filter.connect(env);
    env.connect(ac.destination);

    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + dur + 0.02);
    osc2.stop(t0 + dur + 0.02);

    // Okazjonalna druga, jeszcze cichsza nuta-ślizg (subtelny akcent „mowy” jak u R2D2)
    if (Math.random() < profile.warbleChance) {
      const t1 = t0 + dur * 0.58;
      const dur2 = dur * 0.65;
      const f2Start = fEnd;
      const f2End = Math.max(70, fStart * (0.92 + Math.random() * 0.24));
      const oscW = ac.createOscillator();
      oscW.type = "sine";
      oscW.frequency.setValueAtTime(f2Start, t1);
      oscW.frequency.exponentialRampToValueAtTime(f2End, t1 + dur2);
      const envW = ac.createGain();
      envW.gain.setValueAtTime(0.0001, t1);
      envW.gain.linearRampToValueAtTime(profile.gain * 0.52, t1 + 0.01);
      envW.gain.exponentialRampToValueAtTime(0.0001, t1 + dur2);
      oscW.connect(filter);
      oscW.start(t1);
      oscW.stop(t1 + dur2 + 0.02);
    }
  }

  // Krótkie, przytłumione mruknięcie / przywitanie przy pojawieniu się dymka zachęty NPC
  function playVoiceGreeting(speaker) {
    playVoiceSyllable(speaker, "a", "?");
  }

  // Dźwięk przesunięcia kursora / najechania na opcję interfejsu (miękki, głuchy stuk pergaminu/drewna)
  function playUiHover() {
    if (bgmState.muted) return;
    const ac = ensureSfxCtx();
    if (!ac) return;
    const t0 = ac.currentTime + 0.001;
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(860, t0);

    const osc = ac.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, t0);
    osc.frequency.exponentialRampToValueAtTime(210, t0 + 0.036);

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.065, t0 + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.042);

    osc.connect(filter);
    filter.connect(env);
    env.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + 0.05);
  }

  // Dźwięk zatwierdzenia wyboru w interfejsie (ciepły, głuchy dwudźwięk gotycki)
  function playUiSelect() {
    if (bgmState.muted) return;
    const ac = ensureSfxCtx();
    if (!ac) return;
    const t0 = ac.currentTime + 0.001;
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1150, t0);
    filter.connect(ac.destination);

    const notes = [
      { f: 293.66, start: 0.0, dur: 0.09, gain: 0.08 },
      { f: 440.0, start: 0.045, dur: 0.14, gain: 0.075 }
    ];
    for (const n of notes) {
      const osc = ac.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(n.f, t0 + n.start);
      osc.frequency.exponentialRampToValueAtTime(n.f * 0.99, t0 + n.start + n.dur);
      const env = ac.createGain();
      env.gain.setValueAtTime(0.0001, t0 + n.start);
      env.gain.linearRampToValueAtTime(n.gain, t0 + n.start + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + n.start + n.dur);
      osc.connect(env);
      env.connect(filter);
      osc.start(t0 + n.start);
      osc.stop(t0 + n.start + n.dur + 0.02);
    }
  }

  // Dźwięk anulowania / zamknięcia okna (Esc)
  function playUiCancel() {
    if (bgmState.muted) return;
    const ac = ensureSfxCtx();
    if (!ac) return;
    const t0 = ac.currentTime + 0.001;
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(700, t0);
    filter.connect(ac.destination);

    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(260, t0);
    osc.frequency.exponentialRampToValueAtTime(165, t0 + 0.09);

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.065, t0 + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.095);

    osc.connect(env);
    env.connect(filter);
    osc.start(t0);
    osc.stop(t0 + 0.11);
  }

  // Dźwięk zdobycia Trofeum — Kuli Zakończenia (unikalny, mroczno-baśniowy akord dla Złotej / Karmazynowej / Błękitnej Kuli)
  function playOrbTrophySound(orbColor = "gold") {
    if (bgmState.muted) return;
    const ac = ensureSfxCtx();
    if (!ac) return;
    const t0 = ac.currentTime + 0.02;

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(orbColor === "blue" ? 2100 : orbColor === "crimson" ? 1200 : 1650, t0);
    filter.Q.setValueAtTime(1.2, t0);
    filter.connect(ac.destination);

    const palettes = {
      // Złota Kula (Legenda): gorzko-szlachetny dzwonkowo-harfowy arpeggio D-dur / add9
      gold: {
        bass: 146.83,
        notes: [293.66, 369.99, 440.0, 587.33, 659.25],
        step: 0.13
      },
      // Karmazynowa Kula (Grzech / Zdrada): głęboki, niepokojący akord molowo-zmniejszony
      crimson: {
        bass: 130.81,
        notes: [261.63, 311.13, 369.99, 493.88, 523.25],
        step: 0.15
      },
      // Błękitna Kula (Prawda): krystaliczny, przejrzysty, eteryczny blask
      blue: {
        bass: 164.81,
        notes: [329.63, 493.88, 659.25, 739.99, 987.77],
        step: 0.12
      }
    };
    const pal = palettes[orbColor] || palettes.gold;

    // Głęboki, ciepły podkład basowy rezonujący pod dzwonkami
    const pad = ac.createOscillator();
    pad.type = "sine";
    pad.frequency.setValueAtTime(pal.bass, t0);
    const padEnv = ac.createGain();
    padEnv.gain.setValueAtTime(0.0001, t0);
    padEnv.gain.linearRampToValueAtTime(0.11, t0 + 0.18);
    padEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.2);
    pad.connect(padEnv);
    padEnv.connect(filter);
    pad.start(t0);
    pad.stop(t0 + 2.25);

    // Kaskada miękkich, pogłosowych tonów trofeum (główny + harmoniczny blask)
    pal.notes.forEach((freq, i) => {
      const start = t0 + i * pal.step;
      const tail = i === pal.notes.length - 1 ? 1.55 : 0.85;

      const osc = ac.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      const env = ac.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.095, start + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, start + tail);
      osc.connect(env);
      env.connect(filter);
      osc.start(start);
      osc.stop(start + tail + 0.03);

      // Subtelny harmoniczny alikwot (efekt starego kryształowego dzwonka)
      const chime = ac.createOscillator();
      chime.type = "triangle";
      chime.frequency.setValueAtTime(freq * 2.0, start);
      const cEnv = ac.createGain();
      cEnv.gain.setValueAtTime(0.0001, start);
      cEnv.gain.linearRampToValueAtTime(0.026, start + 0.015);
      cEnv.gain.exponentialRampToValueAtTime(0.0001, start + tail * 0.6);
      chime.connect(cEnv);
      cEnv.connect(filter);
      chime.start(start);
      chime.stop(start + tail * 0.65);
    });
  }

  // ============================================================================
  // SYSTEM PŁYNNEGO WYPISYWANIA TEKSTU (TYPEWRITER) ZSYNCHRONIZOWANY Z GŁOSEM
  // ============================================================================
  const typeState = {
    prologueChars: 0,
    prologueLastStep: -1,
    modalItems: [], // { el, fullText, voice, shown }
    modalItemIdx: 0,
    modalAcc: 0,
    modalStepCounter: 0,
    cutsceneFull: "",
    cutsceneShown: 0,
    cutsceneAcc: 0,
    cutsceneVoice: "narrator",
    cutsceneStepCounter: 0,
    bubbleRef: null,
    bubbleShown: 0,
    bubbleAcc: 0,
    bubbleStepCounter: 0,
    lastInviteNpc: null
  };

  function resetPrologueTypewriter() {
    typeState.prologueChars = 0;
    typeState.prologueLastStep = -1;
  }

  function finishModalTypewriter() {
    for (const item of typeState.modalItems) {
      item.shown = item.fullText.length;
      item.el.textContent = item.fullText;
    }
    typeState.modalItemIdx = typeState.modalItems.length;
  }

  function updateTypewriters(dt) {
    // 1. Prolog
    if (scene === "prologue") {
      const current = prologueLines[Math.min(prologueIdx, prologueLines.length - 1)];
      if (current && typeState.prologueChars < current.text.length) {
        const prevFloor = Math.floor(typeState.prologueChars);
        typeState.prologueChars = Math.min(current.text.length, typeState.prologueChars + dt * 56);
        const curFloor = Math.floor(typeState.prologueChars);
        if (curFloor > prevFloor) {
          const ch = current.text[curFloor - 1] || "";
          const nextCh = current.text[curFloor] || "";
          if (ch.trim() && curFloor - typeState.prologueLastStep >= 2) {
            typeState.prologueLastStep = curFloor;
            playVoiceSyllable(current.speaker, ch, nextCh);
          }
        }
      }
      return;
    }

    // 2. Pełnoekranowa scena konsekwencji / zakończenia (statyczna ilustracja + pergaminowy opis)
    if (cutsceneOpen) {
      if (typeState.cutsceneShown < typeState.cutsceneFull.length) {
        typeState.cutsceneAcc += dt * 46;
        const add = Math.floor(typeState.cutsceneAcc);
        if (add > 0) {
          typeState.cutsceneAcc -= add;
          typeState.cutsceneShown = Math.min(typeState.cutsceneFull.length, typeState.cutsceneShown + add);
          cutsceneCaptionEl.textContent = typeState.cutsceneFull.slice(0, typeState.cutsceneShown);
          const ch = typeState.cutsceneFull[typeState.cutsceneShown - 1] || "";
          const nextCh = typeState.cutsceneFull[typeState.cutsceneShown] || "";
          if (ch.trim()) {
            typeState.cutsceneStepCounter++;
            if (typeState.cutsceneStepCounter % 3 === 0) {
              playVoiceSyllable(typeState.cutsceneVoice, ch, nextCh);
            }
          }
          if (cutsceneScrollAreaEl && !cutsceneUserScrolled) {
            cutsceneScrollAreaEl.scrollTop = cutsceneScrollAreaEl.scrollHeight;
          }
          updateCutsceneScrollHint();
        }
      }
      return;
    }

    // 3. Pełnoekranowy modal konwersacji
    if (modalOpen && typeState.modalItemIdx < typeState.modalItems.length) {
      typeState.modalAcc += dt * 78;
      let steps = Math.floor(typeState.modalAcc);
      if (steps > 0) {
        typeState.modalAcc -= steps;
        while (steps > 0 && typeState.modalItemIdx < typeState.modalItems.length) {
          const item = typeState.modalItems[typeState.modalItemIdx];
          const remain = item.fullText.length - item.shown;
          const take = Math.min(steps, remain);
          item.shown += take;
          steps -= take;
          item.el.textContent = item.fullText.slice(0, item.shown);
          const ch = item.fullText[item.shown - 1] || "";
          const nextCh = item.fullText[item.shown] || "";
          if (ch.trim()) {
            typeState.modalStepCounter++;
            if (typeState.modalStepCounter % 2 === 0) {
              playVoiceSyllable(item.voice, ch, nextCh);
            }
          }
          if (item.shown >= item.fullText.length) {
            typeState.modalItemIdx++;
          }
        }
      }
      return;
    }

    // 4. Dymek nad postacią / obiektem na mapie (Biblioteka / Las)
    if (activeBubble) {
      if (typeState.bubbleRef !== activeBubble) {
        typeState.bubbleRef = activeBubble;
        typeState.bubbleShown = 0;
        typeState.bubbleAcc = 0;
        typeState.bubbleStepCounter = 0;
      }
      if (typeState.bubbleShown < activeBubble.text.length) {
        typeState.bubbleAcc += dt * 62;
        const add = Math.floor(typeState.bubbleAcc);
        if (add > 0) {
          typeState.bubbleAcc -= add;
          typeState.bubbleShown = Math.min(activeBubble.text.length, typeState.bubbleShown + add);
          const ch = activeBubble.text[typeState.bubbleShown - 1] || "";
          const nextCh = activeBubble.text[typeState.bubbleShown] || "";
          if (ch.trim()) {
            typeState.bubbleStepCounter++;
            if (typeState.bubbleStepCounter % 2 === 0) {
              playVoiceSyllable(activeBubble.speaker, ch, nextCh);
            }
          }
        }
      }
    } else {
      typeState.bubbleRef = null;
    }
  }

  // ============================================================================
  // ŁADOWANIE ANIMOWANYCH AWATARÓW POSTACI (folder assets/characters/)
  // ============================================================================
  const DIR_ROW = {
    down: 0,
    up: 1,
    right: 2,
    left: 3,
    down_right: 4,
    down_left: 5,
    up_right: 6,
    up_left: 7
  };

  // Sektory kąta atan2(dy, dx) co 45°: →, ↘, ↓, ↙, ←, ↖, ↑, ↗
  const SECTOR_TO_DIR_ROW = [
    DIR_ROW.right,
    DIR_ROW.down_right,
    DIR_ROW.down,
    DIR_ROW.down_left,
    DIR_ROW.left,
    DIR_ROW.up_left,
    DIR_ROW.up,
    DIR_ROW.up_right
  ];

  function vectorToDirRow(dx, dy, fallbackRow = DIR_ROW.down) {
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return fallbackRow;
    const sector = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
    return SECTOR_TO_DIR_ROW[sector];
  }

  const ASSETS_ROOT = "assets";
  const CHARACTERS_ROOT = `${ASSETS_ROOT}/characters`;

  const AVATAR_SPECS = {
    player: {
      type: "walk8",
      src: `${CHARACTERS_ROOT}/maincharacter/spritesheet_walk_8dir.png`,
      icon: `${CHARACTERS_ROOT}/maincharacter/base.png`,
      fw: 44,
      fh: 72,
      frames: 4,
      fps: 7,
      idleFrame: 1,
      bottomPad: 2,
      bobSplitY: 60
    },
    playerProlog: {
      type: "idle",
      src: `${CHARACTERS_ROOT}/maincharacter_prolog/spritesheet_idle.png`,
      icon: `${CHARACTERS_ROOT}/maincharacter_prolog/base.png`,
      fw: 44,
      fh: 72,
      frames: 4,
      fps: 4,
      bottomPad: 3
    },
    foolProlog: {
      type: "idle",
      src: `${CHARACTERS_ROOT}/glupiec_prolog/spritesheet_idle.png`,
      icon: `${CHARACTERS_ROOT}/glupiec_prolog/base.png`,
      fw: 61,
      fh: 69,
      frames: 4,
      fps: 4,
      bottomPad: 2
    },
    foolLibrary: {
      type: "idle",
      src: `${CHARACTERS_ROOT}/glupiec_biblioteka/spritesheet_idle.png`,
      icon: `${CHARACTERS_ROOT}/glupiec_biblioteka/base.png`,
      fw: 63,
      fh: 68,
      frames: 4,
      fps: 4,
      bottomPad: 2
    },
    grandma: {
      type: "idle",
      src: `${CHARACTERS_ROOT}/babcia/spritesheet_idle.png`,
      icon: `${CHARACTERS_ROOT}/babcia/base.png`,
      fw: 56,
      fh: 72,
      frames: 4,
      fps: 4,
      bottomPad: 3
    },
    hunter: {
      type: "walk8",
      src: `${CHARACTERS_ROOT}/mysliwy/spritesheet_walk_8dir.png`,
      icon: `${CHARACTERS_ROOT}/mysliwy/base.png`,
      fw: 64,
      fh: 74,
      frames: 4,
      fps: 6,
      idleFrame: 1,
      bottomPad: 2,
      bobSplitY: 62
    },
    wolf: {
      type: "walk8",
      src: `${CHARACTERS_ROOT}/wilk/spritesheet_walk_8dir.png`,
      icon: `${CHARACTERS_ROOT}/wilk/base.png`,
      fw: 88,
      fh: 66,
      frames: 4,
      fps: 7,
      idleFrame: 0,
      bottomPad: 2,
      bobSplitY: 52
    },
    kapturek: {
      type: "walk8",
      src: `${CHARACTERS_ROOT}/czerwony_kapturek/spritesheet_walk_8dir.png`,
      icon: `${CHARACTERS_ROOT}/czerwony_kapturek/base.png`,
      fw: 40,
      fh: 62,
      frames: 4,
      fps: 7,
      idleFrame: 1,
      bottomPad: 2,
      bobSplitY: 52
    },
    kapturekWolf: {
      type: "walk8",
      src: `${CHARACTERS_ROOT}/czerwony_kapturek_w_skorze_wilka/spritesheet_walk_8dir.png`,
      icon: `${CHARACTERS_ROOT}/czerwony_kapturek_w_skorze_wilka/base.png`,
      fw: 40,
      fh: 62,
      frames: 4,
      fps: 7,
      idleFrame: 1,
      bottomPad: 2,
      bobSplitY: 52
    },
    patrik: {
      type: "walk8",
      src: `${CHARACTERS_ROOT}/Patrik/spritesheet_walk_8dir.png`,
      icon: `${CHARACTERS_ROOT}/Patrik/base.png`,
      fw: 60,
      fh: 66,
      frames: 4,
      fps: 7,
      idleFrame: 0,
      bottomPad: 4,
      isHop: true,
      bobSplitY: 54
    },
    malgosia: {
      type: "walk8",
      src: `${CHARACTERS_ROOT}/malgosia/spritesheet_walk_8dir.png`,
      icon: `${CHARACTERS_ROOT}/malgosia/base.png`,
      fw: 40,
      fh: 62,
      frames: 4,
      fps: 7,
      idleFrame: 1,
      bottomPad: 2,
      bobSplitY: 52
    },
    jas: {
      type: "walk8",
      src: `${CHARACTERS_ROOT}/jas/spritesheet_walk_8dir.png`,
      icon: `${CHARACTERS_ROOT}/jas/base.png`,
      fw: 40,
      fh: 62,
      frames: 4,
      fps: 7,
      idleFrame: 1,
      bottomPad: 2,
      bobSplitY: 52
    },
    bliznieta: {
      type: "idle",
      src: `${CHARACTERS_ROOT}/bliznieta/spritesheet_idle.png`,
      icon: `${CHARACTERS_ROOT}/bliznieta/base.png`,
      fw: 80,
      fh: 78,
      frames: 4,
      fps: 4,
      bottomPad: 3
    },
    drwal: {
      type: "walk8",
      src: `${CHARACTERS_ROOT}/drwal/spritesheet_walk_8dir.png`,
      icon: `${CHARACTERS_ROOT}/drwal/base.png`,
      fw: 64,
      fh: 74,
      frames: 4,
      fps: 6,
      idleFrame: 1,
      bottomPad: 2,
      bobSplitY: 62
    },
    kruk: {
      type: "walk8",
      src: `${CHARACTERS_ROOT}/kruk/spritesheet_walk_8dir.png`,
      icon: `${CHARACTERS_ROOT}/kruk/base.png`,
      fw: 52,
      fh: 52,
      frames: 4,
      fps: 7,
      idleFrame: 0,
      bottomPad: 3,
      isHop: true,
      bobSplitY: 42
    },
    czarownica: {
      type: "idle",
      src: `${CHARACTERS_ROOT}/czarownica/spritesheet_idle.png`,
      icon: `${CHARACTERS_ROOT}/czarownica/base.png`,
      fw: 58,
      fh: 74,
      frames: 4,
      fps: 4,
      bottomPad: 3
    }
  };

  const avatarImages = {};
  for (const [key, spec] of Object.entries(AVATAR_SPECS)) {
    const img = new Image();
    img.src = spec.src;
    avatarImages[key] = img;
  }

  let animTime = 0;

  function getIdleFrame(spec, timeSec = animTime, phase = 0) {
    return Math.floor((timeSec + phase) * spec.fps) % spec.frames;
  }

  function drawAvatar(targetCtx, key, cx, footY, scale = 1, opts = {}) {
    const spec = AVATAR_SPECS[key];
    const img = avatarImages[key];
    if (!spec || !img || !img.complete || img.naturalWidth === 0) return;

    const flipX = Boolean(opts.flipX);
    const dirRow = spec.type === "walk8" ? (opts.dirRow ?? DIR_ROW.down) : 0;
    const frameIdx =
      opts.frameIdx !== undefined
        ? ((opts.frameIdx % spec.frames) + spec.frames) % spec.frames
        : spec.type === "idle"
        ? getIdleFrame(spec, animTime, opts.phase || 0)
        : spec.idleFrame ?? 0;

    const sx = frameIdx * spec.fw;
    const sy = dirRow * spec.fh;
    const drawW = Math.round(spec.fw * scale);
    const drawH = Math.round(spec.fh * scale);
    const footOffset = Math.round((spec.bottomPad || 0) * scale);

    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.translate(Math.round(cx), Math.round(footY + footOffset));
    if (flipX) targetCtx.scale(-1, 1);

    // Subtelny, zakotwiczony przy stopach ruch idle dla postaci 8-kierunkowych w bezruchu
    if (opts.subtleBob && spec.type === "walk8" && spec.bobSplitY) {
      const bobSteps = [0, -1, 0, 1];
      const bobIdx = Math.floor((animTime + (opts.phase || 0)) * 4) % 4;
      const bobPx = bobSteps[bobIdx];
      if (bobPx !== 0) {
        const splitY = spec.bobSplitY;
        const dx = Math.round(-drawW / 2);
        const dy = Math.round(-drawH);
        const lowerSrcY = Math.max(0, splitY - 2);
        const lowerSrcH = spec.fh - lowerSrcY;
        const lowerDstOffset = Math.round(lowerSrcY * scale);
        const lowerDstY = dy + lowerDstOffset;
        const lowerDstH = drawH - lowerDstOffset;
        const upperDstH = Math.round(splitY * scale);

        targetCtx.drawImage(
          img,
          sx,
          sy + lowerSrcY,
          spec.fw,
          lowerSrcH,
          dx,
          lowerDstY,
          drawW,
          lowerDstH
        );
        targetCtx.drawImage(
          img,
          sx,
          sy,
          spec.fw,
          splitY,
          dx,
          dy + Math.round(bobPx * scale),
          drawW,
          upperDstH
        );
        targetCtx.restore();
        return;
      }
    }

    targetCtx.drawImage(
      img,
      sx,
      sy,
      spec.fw,
      spec.fh,
      Math.round(-drawW / 2),
      Math.round(-drawH),
      drawW,
      drawH
    );
    targetCtx.restore();
  }

  // ============================================================================
  // GLOBALNY STAN GRY (przenoszony między Biblioteką a baśniami)
  // ============================================================================
  let scene = "prologue"; // "prologue" | "library" | "forest"
  let modalOpen = false;
  let modalDismissable = true;
  let modalPortraitKey = null;
  let modalChoiceHandlers = [];
  let modalSelectedIdx = 0;
  let cutsceneOpen = false;
  let cutsceneOnContinue = null;
  let activeBubble = null; // { x, y, text, speaker }

  const globalState = {
    completedRedRidingHood: false,
    completedHanselGretel: false,
    lastBookCompleted: null, // "red" | "hansel"
    orbs: [], // { bookId: "red"|"hansel", color: "gold"|"crimson"|"blue", name: string }
    permanentWolf: false, // Jeśli oswojony Wilk przeżył, zostaje na stałe
    isCrippled: false, // Efekt "Kulawy" po kolaboracji z Myśliwym
    kapturekDevourer: false, // Czy Kapturek przywdziała futro Wilka (echo w Lochu)
    corruption: 0, // Skaza (Skażenie Tekstem)
    insight: 0, // Wgląd (Odkrywanie prawdy o Żółtym Znaku i Głupcu)
    speedBonus: 0, // Z Biurka Poświęcenia
    souvenirs: [], // Pamiątki do poświęcenia przy Biurku
    lastEndingType: null, // "original" | "evil" | "truth"
    lastEndingKey: null,
    lastEndingSummary: "",
    lastBook2EndingType: null,
    lastBook2EndingKey: null,
    lastBook2SweetsEaten: 0
  };

  const keys = {};
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    unlockBgm();

    if (k === "m") {
      e.preventDefault();
      toggleBgmMute();
      return;
    }

    if (cutsceneOpen) {
      if (k === "arrowup" || k === "w") {
        e.preventDefault();
        if (cutsceneScrollAreaEl) {
          cutsceneUserScrolled = true;
          cutsceneScrollAreaEl.scrollBy({ top: -36, behavior: "smooth" });
        }
        return;
      }
      if (k === "arrowdown" || k === "s") {
        e.preventDefault();
        if (cutsceneScrollAreaEl) {
          cutsceneUserScrolled = true;
          cutsceneScrollAreaEl.scrollBy({ top: 36, behavior: "smooth" });
        }
        return;
      }
      if (k === " " || k === "enter" || k === "e" || k === "escape") {
        e.preventDefault();
        if (k !== "escape" && typeState.cutsceneShown < typeState.cutsceneFull.length) {
          typeState.cutsceneShown = typeState.cutsceneFull.length;
          cutsceneCaptionEl.textContent = typeState.cutsceneFull;
          updateCutsceneScrollHint();
        } else {
          if (k === "escape") playUiCancel();
          else playUiSelect();
          closeSceneCutscene();
        }
      }
      return;
    }

    if (scene === "prologue") {
      if (k === " " || k === "enter") {
        e.preventDefault();
        advancePrologue();
      } else if (k === "escape") {
        e.preventDefault();
        playUiCancel();
        enterLibrary();
      }
      return;
    }

    if (modalOpen) {
      if (k === "escape") {
        e.preventDefault();
        if (modalDismissable) {
          playUiCancel();
          closeModal();
        }
        return;
      }
      if (k === "arrowup" || k === "w") {
        e.preventDefault();
        if (modalChoiceHandlers.length > 0) {
          setModalSelectedIdx((modalSelectedIdx - 1 + modalChoiceHandlers.length) % modalChoiceHandlers.length);
        }
        return;
      }
      if (k === "arrowdown" || k === "s") {
        e.preventDefault();
        if (modalChoiceHandlers.length > 0) {
          setModalSelectedIdx((modalSelectedIdx + 1) % modalChoiceHandlers.length);
        }
        return;
      }
      if (k === "enter" || k === " ") {
        e.preventDefault();
        const fn = modalChoiceHandlers[modalSelectedIdx];
        if (fn) {
          playUiSelect();
          fn();
        }
        return;
      }
      if (k >= "1" && k <= "9") {
        const idx = Number(k) - 1;
        if (idx < modalChoiceHandlers.length) {
          e.preventDefault();
          setModalSelectedIdx(idx, true);
          playUiSelect();
          modalChoiceHandlers[idx]();
        }
      }
      return;
    }

    if (k === "e" || k === " " || k === "enter") {
      e.preventDefault();
      if (scene === "library") triggerLibraryInteraction();
      else if (scene === "forest") triggerForestInteraction();
      else if (scene === "book2" && book2Module) book2Module.triggerInteraction();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  window.addEventListener("blur", () => {
    for (const k of Object.keys(keys)) keys[k] = false;
  });

  window.addEventListener("pointerdown", () => {
    unlockBgm();
  });

  canvas.addEventListener("click", () => {
    unlockBgm();
    if (scene === "prologue") advancePrologue();
  });

  // ============================================================================
  // GENERATOR IKON PIXEL-ART DO EKWIPUNKU, STATUSÓW I PAMIĄTEK (16x16 @ 2x)
  // ============================================================================
  function createIconDataUrl(drawFn) {
    const c = document.createElement("canvas");
    c.width = 32;
    c.height = 32;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    const px = (x, y, w, h, color) => {
      g.fillStyle = color;
      g.fillRect(x * 2, y * 2, w * 2, h * 2);
    };
    drawFn(px);
    try {
      return typeof c.toDataURL === "function" ? c.toDataURL("image/png") : "";
    } catch {
      return "";
    }
  }

  function buildItemIcons() {
    const O = "#090710";
    const ITEMS_ROOT = `${ASSETS_ROOT}/items`;
    return {
      // Szczegółowe, ręcznie pikselowane miniatury 16x16 px z folderu assets/items/
      lettuce: `${ITEMS_ROOT}/dzika_salata.png`,
      rifle: `${ITEMS_ROOT}/strzelba_mysliwego.png`,
      basket: `${ITEMS_ROOT}/koszyk_kapturka.png`,
      fur: `${ITEMS_ROOT}/futerko_patrika.png`,
      fang: `${ITEMS_ROOT}/kiel_wilka.png`,
      ribbon: `${ITEMS_ROOT}/czerwona_wstazka.png`,
      bullet: `${ITEMS_ROOT}/naboj_mysliwego.png`,
      glasses: `${ITEMS_ROOT}/zlamane_okulary_babci.png`,
      wolfPelt: `${ITEMS_ROOT}/wilcza_skora_kapturka.png`,
      orbGold: `${ITEMS_ROOT}/kula_zlota.png`,
      orbCrimson: `${ITEMS_ROOT}/kula_karmazynowa.png`,
      orbBlue: `${ITEMS_ROOT}/kula_blekitna.png`,
      // Przedmioty i pamiątki Księgi II (Jaś i Małgosia)
      okruchKosci: `${ITEMS_ROOT}/okruch_kosci.png`,
      piernikPokusy: `${ITEMS_ROOT}/piernik_pokusy.png`,
      siekieraDrwala: `${ITEMS_ROOT}/siekiera_drwala.png`,
      kluczDoPieca: `${ITEMS_ROOT}/klucz_do_pieca.png`,
      zlotyOkruch: `${ITEMS_ROOT}/zloty_okruch.png`,
      widelecBlizniat: `${ITEMS_ROOT}/widelec_blizniat.png`,
      popiolCzarownicy: `${ITEMS_ROOT}/popiol_czarownicy.png`,
      zabJasia: `${ITEMS_ROOT}/zab_jasia.png`,
      znakDrwala: `${ITEMS_ROOT}/znak_drwala.png`,

      // Księga baśni (do licznika w Bibliotece)
      book: createIconDataUrl((px) => {
        px(2, 1, 12, 14, O);
        px(3, 2, 10, 12, "#8f2c3c");
        px(3, 2, 2, 12, "#5e1a26");
        px(5, 3, 7, 10, "#ab384a");
        px(11, 2, 2, 12, "#e8dcc4");
        px(12, 3, 1, 10, "#c7b89d");
        // Złote okucia i symbol
        px(5, 3, 2, 2, "#e6c173"); px(9, 3, 2, 2, "#e6c173");
        px(5, 11, 2, 2, "#e6c173"); px(9, 11, 2, 2, "#e6c173");
        px(7, 6, 2, 4, "#f5d78c"); px(6, 7, 4, 2, "#f5d78c");
      }),

      // Znasz plan Myśliwego (zakrwawiony klucz)
      hunterPlan: createIconDataUrl((px) => {
        px(2, 5, 5, 6, O); px(6, 7, 8, 3, O); px(10, 9, 4, 3, O);
        px(3, 6, 3, 4, "#c7a35a"); px(4, 7, 1, 2, "#171222");
        px(6, 8, 7, 1, "#d9b76c");
        px(10, 9, 1, 2, "#c7a35a"); px(12, 9, 1, 2, "#c7a35a");
        px(11, 8, 2, 2, "#c93446");
      }),

      // Efekt Kulawy (pęknięty but)
      crippled: createIconDataUrl((px) => {
        px(4, 2, 6, 8, O); px(3, 9, 10, 5, O);
        px(5, 3, 4, 7, "#593b33"); px(4, 10, 8, 3, "#704b40");
        px(6, 5, 2, 2, "#d93b4d"); px(7, 7, 2, 2, "#ff7888");
      }),

      // Bonus prędkości (skrzydlaty but / wiatr)
      speed: createIconDataUrl((px) => {
        px(2, 5, 11, 2, "#7bd8f5");
        px(4, 8, 10, 2, "#b5ecff");
        px(1, 11, 9, 2, "#5cb4d9");
      }),

      // Skaza (Skażenie Tekstem — kropla krwawego atramentu)
      sinMark: createIconDataUrl((px) => {
        px(7, 2, 2, 2, O); px(5, 4, 6, 3, O); px(4, 7, 8, 5, O); px(5, 12, 6, 2, O);
        px(7, 3, 2, 2, "#b82a45");
        px(5, 5, 6, 6, "#8c1d34");
        px(6, 6, 4, 5, "#d63b58");
        px(6, 7, 2, 2, "#ff8ca0");
      }),

      // Wgląd (Oko Żółtego Znaku)
      insightEye: createIconDataUrl((px) => {
        px(3, 5, 10, 6, O); px(5, 4, 6, 8, O);
        px(4, 6, 8, 4, "#243b59");
        px(5, 5, 6, 6, "#3b6b8f");
        px(6, 6, 4, 4, "#f0cf73");
        px(7, 7, 2, 2, "#0c0914");
      })
    };
  }

  const itemIcons = buildItemIcons();
  const itemImages = {};
  for (const [key, src] of Object.entries(itemIcons)) {
    const img = new Image();
    img.src = src;
    itemImages[key] = img;
  }

  function drawItemWorld(targetCtx, key, cx, cy, size = 32) {
    const img = itemImages[key];
    if (!img || !img.complete || img.naturalWidth === 0) return;
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.drawImage(img, Math.round(cx - size / 2), Math.round(cy - size / 2), size, size);
    targetCtx.restore();
  }

  function getSouvenirIcon(name = "") {
    const n = name.toLowerCase();
    if (n.includes("skór") || n.includes("skor") || n.includes("wilcz")) return itemIcons.wolfPelt;
    if (n.includes("futer")) return itemIcons.fur;
    if (n.includes("kieł") || n.includes("kiel")) return itemIcons.fang;
    if (n.includes("wstąż") || n.includes("wstaz")) return itemIcons.ribbon;
    if (n.includes("nabój") || n.includes("naboj")) return itemIcons.bullet;
    if (n.includes("okular")) return itemIcons.glasses;
    if (n.includes("okruch")) return itemIcons.zlotyOkruch;
    if (n.includes("widelec")) return itemIcons.widelecBlizniat;
    if (n.includes("popiół") || n.includes("popiol")) return itemIcons.popiolCzarownicy;
    if (n.includes("ząb") || n.includes("zab")) return itemIcons.zabJasia;
    if (n.includes("drwal") || n.includes("znak")) return itemIcons.znakDrwala;
    return itemIcons.book;
  }

  // ============================================================================
  // POMOCNICZE RYSOWANIE (wysokoszczegółowy pixel-art z obrysem, czcionka VT323)
  // ============================================================================
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  // Miękka, okrągła pikselowa poświata (zamiast kwadratowych prostokątów wokół świec i okien)
  function drawPixelHalo(targetCtx, cx, cy, radius, color) {
    targetCtx.fillStyle = color;
    const step = 4;
    for (let dy = -radius; dy <= radius; dy += step) {
      const span = Math.sqrt(Math.max(0, radius * radius - dy * dy));
      const w = Math.floor((span * 2) / step) * step;
      if (w > 0) {
        targetCtx.fillRect(Math.round(cx - w / 2), Math.round(cy + dy), w, step);
      }
    }
  }

  // Buduje szczegółowy sprite pixel-art na siatce (w x h) z automatycznym ostrym obrysem
  function buildPixelGridSprite(w, h, drawFn, outlineColor = "#0a0812", pixelScale = 2) {
    const grid = new Array(w * h).fill(null);
    const setPx = (x, y, c) => {
      const ix = Math.round(x);
      const iy = Math.round(y);
      if (ix >= 0 && ix < w && iy >= 0 && iy < h) grid[iy * w + ix] = c;
    };
    const fillR = (x, y, rw, rh, c) => {
      const x0 = Math.max(0, Math.round(x));
      const y0 = Math.max(0, Math.round(y));
      const x1 = Math.min(w, Math.round(x + rw));
      const y1 = Math.min(h, Math.round(y + rh));
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) grid[py * w + px] = c;
      }
    };
    const ditherR = (x, y, rw, rh, c1, c2) => {
      const x0 = Math.max(0, Math.round(x));
      const y0 = Math.max(0, Math.round(y));
      const x1 = Math.min(w, Math.round(x + rw));
      const y1 = Math.min(h, Math.round(y + rh));
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          if ((px + py) % 2 === 0 && c1) grid[py * w + px] = c1;
          else if ((px + py) % 2 === 1 && c2) grid[py * w + px] = c2;
        }
      }
    };

    drawFn({ setPx, fillR, ditherR, w, h });

    const out = document.createElement("canvas");
    out.width = w * pixelScale;
    out.height = h * pixelScale;
    const g = out.getContext("2d");
    g.imageSmoothingEnabled = false;

    if (outlineColor) {
      g.fillStyle = outlineColor;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (grid[y * w + x]) continue;
          if (
            (x > 0 && grid[y * w + x - 1]) ||
            (x + 1 < w && grid[y * w + x + 1]) ||
            (y > 0 && grid[(y - 1) * w + x]) ||
            (y + 1 < h && grid[(y + 1) * w + x])
          ) {
            g.fillRect(x * pixelScale, y * pixelScale, pixelScale, pixelScale);
          }
        }
      }
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = grid[y * w + x];
        if (c) {
          g.fillStyle = c;
          g.fillRect(x * pixelScale, y * pixelScale, pixelScale, pixelScale);
        }
      }
    }
    return out;
  }

  function drawGroundShadow(targetCtx, cx, footY, rx, ry) {
    const x = Math.round(cx);
    const y = Math.round(footY);
    const rX = Math.max(4, rx);
    const rY = Math.max(2, ry);
    targetCtx.save();
    targetCtx.translate(x, y);
    targetCtx.scale(1, rY / rX);
    const grad = targetCtx.createRadialGradient(0, 0, rX * 0.12, 0, 0, rX * 1.15);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.52)");
    grad.addColorStop(0.55, "rgba(0, 0, 0, 0.34)");
    grad.addColorStop(0.84, "rgba(0, 0, 0, 0.12)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    targetCtx.fillStyle = grad;
    targetCtx.beginPath();
    targetCtx.arc(0, 0, rX * 1.15, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.restore();
  }

  function drawPlayerWorld(targetCtx, cx, footY) {
    drawGroundShadow(targetCtx, cx, footY - 1, 19, 6);
    drawAvatar(targetCtx, "player", cx, footY, 1.25, {
      dirRow: player.dirRow,
      frameIdx: player.moving ? player.animFrame : AVATAR_SPECS.player.idleFrame,
      subtleBob: !player.moving,
      phase: 0
    });
  }

  function drawGrandmaWorld(targetCtx, cx, footY, flipX = false) {
    drawGroundShadow(targetCtx, cx, footY - 1, 22, 6);
    drawAvatar(targetCtx, "grandma", cx, footY, 1.2, {
      flipX,
      phase: 0.2
    });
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

  function getSpeakerAccent(speaker = "") {
    const s = speaker.toLowerCase();
    if (s.includes("głup")) return { border: "#d9b368", name: "#f5d387", bg: "#1a1429" };
    if (s.includes("myśliw")) return { border: "#c79054", name: "#ebb475", bg: "#171c19" };
    if (s.includes("wilk")) return { border: "#d47d50", name: "#f2a072", bg: "#1b161f" };
    if (s.includes("kapturek")) return { border: "#d45566", name: "#f58997", bg: "#21141d" };
    if (s.includes("babci")) return { border: "#e0b563", name: "#f7d48b", bg: "#1f1824" };
    if (s.includes("patrik") || s.includes("zając")) return { border: "#8ca894", name: "#c2dfc9", bg: "#151f1b" };
    if (s.includes("małgos")) return { border: "#d4556e", name: "#ff9eb0", bg: "#21131b" };
    if (s.includes("jaś") || s.includes("jasi")) return { border: "#9e9078", name: "#e0d2b8", bg: "#1b1817" };
    if (s.includes("bliźni")) return { border: "#d9324d", name: "#ff8c9e", bg: "#240f17" };
    if (s.includes("drwal")) return { border: "#b8764d", name: "#ebb288", bg: "#1c1512" };
    if (s.includes("kruk")) return { border: "#7d90b3", name: "#c2d6fa", bg: "#121721" };
    if (s.includes("czarown")) return { border: "#55b5e6", name: "#a8e4ff", bg: "#101b24" };
    if (s === "ty") return { border: "#8e9ed6", name: "#c4d0fa", bg: "#15172b" };
    if (s.includes("ekwipunek")) return { border: "#6cb874", name: "#a5e8ac", bg: "#132117" };
    return { border: "#917cb5", name: "#e6c98a", bg: "#171324" };
  }

  function drawSpeechBubble(anchorX, anchorY, text, speaker = "", maxW = 430, opts = {}) {
    ctx.font = '24px "VT323", monospace';
    const accent = getSpeakerAccent(speaker);
    const lines = wrapText(text, maxW - 34);
    const lineH = 26;
    const progressText = opts.progress || "";
    const progressH = progressText ? 18 : 0;

    let textMaxW = 0;
    for (const l of lines) {
      textMaxW = Math.max(textMaxW, ctx.measureText(l).width);
    }
    const speakerTagW = speaker ? Math.ceil(ctx.measureText(speaker).width) + 24 : 0;
    const boxW = Math.min(maxW, Math.max(180, Math.ceil(textMaxW) + 36, speakerTagW + 28));
    const boxH = lines.length * lineH + 26 + progressH;

    let bx = Math.round(anchorX - boxW / 2);
    let by = Math.round(anchorY - boxH - 18);

    bx = Math.max(18, Math.min(VIEW_W - boxW - 18, bx));
    by = Math.max(speaker ? 34 : 18, Math.min(VIEW_H - boxH - 30, by));

    // Pikselowy cień dymku
    rect(bx + 5, by + 5, boxW, boxH, "rgba(0, 0, 0, 0.55)");

    // Zewnętrzna ciemna obwódka + tło + ramka akcentowa
    rect(bx - 3, by - 3, boxW + 6, boxH + 6, "#07050c");
    rect(bx, by, boxW, boxH, accent.bg);
    rect(bx + 2, by + 2, boxW - 4, 2, "rgba(255, 245, 224, 0.08)");
    ctx.strokeStyle = accent.border;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);

    // Drobne narożniki ozdobne
    rect(bx + 4, by + 4, 3, 3, accent.border);
    rect(bx + boxW - 7, by + 4, 3, 3, accent.border);
    rect(bx + 4, by + boxH - 7, 3, 3, accent.border);
    rect(bx + boxW - 7, by + boxH - 7, 3, 3, accent.border);

    // Ostro zarysowany ogonek wskazujący rozmówcę
    const tailX = Math.max(bx + 26, Math.min(bx + boxW - 26, Math.round(anchorX)));
    rect(tailX - 9, by + boxH - 1, 18, 3, accent.bg);
    rect(tailX - 8, by + boxH + 2, 16, 4, "#07050c");
    rect(tailX - 6, by + boxH + 1, 12, 4, accent.border);
    rect(tailX - 4, by + boxH, 8, 4, accent.bg);
    rect(tailX - 4, by + boxH + 5, 8, 4, "#07050c");
    rect(tailX - 2, by + boxH + 4, 4, 4, accent.border);

    // Zakładka z imieniem rozmówcy na górnej krawędzi dymku
    if (speaker) {
      const tabX = bx + 12;
      const tabY = by - 18;
      const tabW = speakerTagW;
      const tabH = 24;
      rect(tabX - 2, tabY - 2, tabW + 4, tabH + 4, "#07050c");
      rect(tabX, tabY, tabW, tabH, "#110d1b");
      ctx.strokeStyle = accent.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(tabX + 1, tabY + 1, tabW - 2, tabH - 2);
      ctx.font = '21px "VT323", monospace';
      ctx.fillStyle = accent.name;
      ctx.fillText(speaker, tabX + 12, tabY + 18);
    }

    // Treść wypowiedzi (z opcjonalnym stopniowym wypisywaniem bez skakania rozmiaru dymku)
    ctx.font = '24px "VT323", monospace';
    ctx.fillStyle = "#f5eee0";
    let ty = by + 30;
    if (opts.revealChars !== undefined) {
      let remaining = Math.max(0, Math.floor(opts.revealChars));
      for (const line of lines) {
        if (remaining <= 0) break;
        const visible = line.slice(0, remaining);
        ctx.fillText(visible, bx + 18, ty);
        remaining -= line.length + 1;
        ty += lineH;
      }
    } else {
      for (const line of lines) {
        ctx.fillText(line, bx + 18, ty);
        ty += lineH;
      }
    }

    // Opcjonalny licznik kroku rozmowy (Prolog)
    if (progressText) {
      ctx.font = '19px "VT323", monospace';
      ctx.fillStyle = accent.name;
      const pw = ctx.measureText(progressText).width;
      ctx.fillText(progressText, bx + boxW - pw - 14, by + boxH - 9);
    }
  }

  // ============================================================================
  // MODAL PEŁNOEKRANOWY (konwersacje fabularne, Biurko Poświęcenia, Kule)
  // ============================================================================
  function setModalSelectedIdx(idx, silent = false) {
    const btns = modalChoicesEl.querySelectorAll(".choice-btn");
    if (btns.length === 0) return;
    const prevIdx = modalSelectedIdx;
    modalSelectedIdx = Math.max(0, Math.min(btns.length - 1, idx));
    btns.forEach((b, i) => {
      b.classList.toggle("selected", i === modalSelectedIdx);
    });
    if (!silent && modalSelectedIdx !== prevIdx) {
      playUiHover();
    }
  }

  function inferModalTheme({ title = "", rightPortrait = null, rightName = "", orb = null, theme = null }) {
    if (theme) return theme;
    if (orb) {
      if (orb.cls.includes("gold")) return "ending-gold";
      if (orb.cls.includes("crimson")) return "ending-crimson";
      if (orb.cls.includes("blue")) return "ending-blue";
    }
    const nameL = rightName.toLowerCase();
    const titleL = title.toLowerCase();
    if (rightPortrait === "foolProlog" || nameL.includes("głup")) return "fool";
    if (rightPortrait === "hunter" || nameL.includes("myśliw")) return "hunter";
    if (rightPortrait === "wolf" || nameL.includes("wilk")) return "wolf";
    if (rightPortrait === "kapturek" || nameL.includes("kapturek")) return "kapturek";
    if (rightPortrait === "grandma" || nameL.includes("babci")) return "grandma";
    if (rightPortrait === "malgosia" || nameL.includes("małgos")) return "malgosia";
    if (rightPortrait === "jas" || nameL.includes("jaś")) return "jas";
    if (rightPortrait === "bliznieta" || nameL.includes("bliźni")) return "bliznieta";
    if (rightPortrait === "drwal" || nameL.includes("drwal")) return "drwal";
    if (rightPortrait === "czarownica" || nameL.includes("czarown")) return "czarownica";
    if (titleL.includes("biurko")) return "desk";
    if (titleL.includes("księga")) return "book";
    return "default";
  }

  function renderModalPortraits() {
    if (!modalOpen || !modalPortraitKey) return;

    const pCtx = portraitLeftCanvas.getContext("2d");
    pCtx.imageSmoothingEnabled = false;
    pCtx.clearRect(0, 0, portraitLeftCanvas.width, portraitLeftCanvas.height);
    drawAvatar(pCtx, "playerProlog", portraitLeftCanvas.width / 2, portraitLeftCanvas.height - 2, 2, {
      phase: 0
    });

    const rCtx = portraitRightCanvas.getContext("2d");
    rCtx.imageSmoothingEnabled = false;
    rCtx.clearRect(0, 0, portraitRightCanvas.width, portraitRightCanvas.height);
    const rx = portraitRightCanvas.width / 2;
    const ry = portraitRightCanvas.height - 2;

    if (modalPortraitKey === "foolProlog") {
      drawAvatar(rCtx, "foolProlog", rx, ry, 2, { phase: 0.35 });
    } else if (modalPortraitKey === "grandma") {
      // Babcia na oryginalnym arkuszu patrzy w prawo — odwracamy ją twarzą do gracza
      drawAvatar(rCtx, "grandma", rx, ry, 2, { flipX: true, phase: 0.35 });
    } else if (modalPortraitKey === "hunter") {
      drawAvatar(rCtx, "hunter", rx, ry, 2, {
        dirRow: DIR_ROW.down_left,
        frameIdx: AVATAR_SPECS.hunter.idleFrame,
        subtleBob: true,
        phase: 0.35
      });
    } else if (modalPortraitKey === "wolf") {
      drawAvatar(rCtx, "wolf", rx, ry - 4, 2, {
        dirRow: DIR_ROW.down_left,
        frameIdx: AVATAR_SPECS.wolf.idleFrame,
        subtleBob: true,
        phase: 0.35
      });
    } else if (modalPortraitKey === "kapturek") {
      const kKey = forestState && forestState.kapturekState === "devourer" ? "kapturekWolf" : "kapturek";
      drawAvatar(rCtx, kKey, rx, ry, 2, {
        dirRow: DIR_ROW.down_left,
        frameIdx: AVATAR_SPECS[kKey].idleFrame,
        subtleBob: true,
        phase: 0.35
      });
    } else if (AVATAR_SPECS[modalPortraitKey]) {
      const spec = AVATAR_SPECS[modalPortraitKey];
      drawAvatar(rCtx, modalPortraitKey, rx, ry, 2, {
        dirRow: spec.type === "walk8" ? DIR_ROW.down_left : 0,
        frameIdx: spec.type === "walk8" ? spec.idleFrame : undefined,
        subtleBob: spec.type === "walk8",
        phase: 0.35
      });
    }
  }

  function renderModalBodyBlocks(bodyText, speakerName) {
    modalBodyEl.innerHTML = "";
    typeState.modalItems = [];
    typeState.modalItemIdx = 0;
    typeState.modalAcc = 0;
    typeState.modalStepCounter = 0;

    const rawParts = bodyText
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);

    // Łączenie wieloakapitowych cytatów zaczynających się od „ w jeden spójny dymek mowy
    const mergedParts = [];
    for (let i = 0; i < rawParts.length; i++) {
      let part = rawParts[i];
      if (part.startsWith("„") && !part.includes("”")) {
        while (i + 1 < rawParts.length && !part.includes("”")) {
          i++;
          part += "\n\n" + rawParts[i];
        }
      }
      mergedParts.push(part);
    }

    let sawFirstSpeech = false;
    for (const part of mergedParts) {
      // Plakietki efektów / kar / pamiątek na ekranie zakończenia
      const tagMatch = part.match(/^\[(STAŁY EFEKT|STAŁA KARA|PAMIĄTKI)\]\s*(.*)$/s);
      if (tagMatch) {
        const label = tagMatch[1];
        const desc = tagMatch[2];
        const tagEl = document.createElement("div");
        const cls =
          label === "STAŁY EFEKT"
            ? "tag-buff"
            : label === "STAŁA KARA"
            ? "tag-curse"
            : "tag-souvenir";
        tagEl.className = `dialogue-tag ${cls}`;
        const badge = document.createElement("span");
        badge.className = "dialogue-tag-badge";
        badge.textContent = label;
        const textSpan = document.createElement("span");
        textSpan.textContent = desc;
        tagEl.appendChild(badge);
        tagEl.appendChild(textSpan);
        modalBodyEl.appendChild(tagEl);
        continue;
      }

      // Wypowiedź postaci w dymku dialogowym
      if (part.startsWith("„")) {
        const bubbleEl = document.createElement("div");
        bubbleEl.className = "dialogue-speech-bubble" + (!sawFirstSpeech ? " first-speech" : "");
        sawFirstSpeech = true;
        if (speakerName) {
          const tag = document.createElement("div");
          tag.className = "dialogue-speaker-tag";
          tag.textContent = speakerName;
          bubbleEl.appendChild(tag);
        }
        const content = document.createElement("div");
        content.textContent = part;
        bubbleEl.appendChild(content);
        modalBodyEl.appendChild(bubbleEl);
        typeState.modalItems.push({ el: content, fullText: part, voice: speakerName || "narrator", shown: 0 });
        continue;
      }

      // Narracja / opis sceny
      const narEl = document.createElement("div");
      narEl.className = "dialogue-narration";
      narEl.textContent = part;
      modalBodyEl.appendChild(narEl);
      typeState.modalItems.push({ el: narEl, fullText: part, voice: "narrator", shown: 0 });
    }
  }

  function openModal({
    title,
    body,
    choices,
    rightPortrait = null,
    rightName = "",
    orb = null,
    theme = null,
    dismissable = true
  }) {
    modalOpen = true;
    modalDismissable = dismissable;
    modalPortraitKey = rightPortrait || null;
    activeBubble = null;
    controlsHintEl.classList.add("hidden");
    player.moving = false;
    player.animFrame = AVATAR_SPECS.player.idleFrame;

    const resolvedTheme = inferModalTheme({ title, rightPortrait, rightName, orb, theme });
    modalCardEl.dataset.theme = resolvedTheme;
    modalCardEl.classList.toggle("has-portraits", Boolean(rightPortrait));
    modalCardEl.classList.toggle("compact-modal", !rightPortrait);
    modalCardEl.classList.toggle("split-layout", Boolean(rightPortrait) && choices.length >= 2);
    modalCardEl.classList.toggle("many-choices", choices.length >= 4);
    modalCardEl.classList.remove("dense-modal");
    modalTitleEl.textContent = title;
    modalEscHintEl.classList.toggle("hidden", !dismissable);

    // Animowane portrety dwupostaciowe (Gracz po lewej, Rozmówca po prawej)
    if (rightPortrait) {
      modalPortraitsEl.classList.remove("hidden");
      portraitRightNameEl.textContent = rightName;
      renderModalPortraits();
    } else {
      modalPortraitsEl.classList.add("hidden");
    }

    // Kula zakończenia + zdobyte Pamiątki (grafiki z assets/items/)
    if (orb) {
      modalOrbWrapEl.classList.remove("hidden");
      const orbIconSrc =
        orb.cls === "orb-gold"
          ? itemIcons.orbGold
          : orb.cls === "orb-crimson"
          ? itemIcons.orbCrimson
          : itemIcons.orbBlue;
      modalOrbHaloEl.className = "orb-halo " + orb.cls;
      modalOrbEl.src = orbIconSrc;
      modalOrbEl.alt = orb.label || "Kula Fabuły";
      modalOrbCaptionEl.textContent = orb.label;
      if (modalSouvenirsRowEl) {
        if (orb.souvenirs && orb.souvenirs.length > 0) {
          modalSouvenirsRowEl.innerHTML = orb.souvenirs
            .map(
              (s) =>
                `<span class="modal-souvenir-badge"><img src="${getSouvenirIcon(s.name)}" alt="${s.name}" /><span>${s.name}</span></span>`
            )
            .join("");
          modalSouvenirsRowEl.classList.remove("hidden");
        } else {
          modalSouvenirsRowEl.innerHTML = "";
          modalSouvenirsRowEl.classList.add("hidden");
        }
      }
    } else {
      modalOrbWrapEl.classList.add("hidden");
      if (modalSouvenirsRowEl) {
        modalSouvenirsRowEl.innerHTML = "";
        modalSouvenirsRowEl.classList.add("hidden");
      }
    }

    // Treść rozmowy / narracji
    renderModalBodyBlocks(body, rightName);

    // Opcje wyboru z numeracją klawiszową [1]..[N]
    modalChoicesLabelEl.textContent = choices.length > 1 ? "Twoja decyzja" : "Kontynuuj";
    modalChoicesEl.innerHTML = "";
    modalChoiceHandlers = choices.map((ch) => ch.onClick);
    modalSelectedIdx = 0;

    choices.forEach((ch, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-btn" + (ch.style ? " " + ch.style : "") + (idx === 0 ? " selected" : "");

      const keyBadge = document.createElement("span");
      keyBadge.className = "choice-key";
      keyBadge.textContent = String(idx + 1);

      const arrow = document.createElement("span");
      arrow.className = "choice-arrow";
      arrow.textContent = "▸";

      btn.appendChild(keyBadge);
      btn.appendChild(arrow);

      if (ch.icon) {
        const iconImg = document.createElement("img");
        iconImg.className = "choice-icon";
        iconImg.src = ch.icon;
        iconImg.alt = "";
        btn.appendChild(iconImg);
      }

      const labelSpan = document.createElement("span");
      labelSpan.className = "choice-text";
      labelSpan.textContent = ch.label;
      btn.appendChild(labelSpan);

      btn.addEventListener("mouseenter", () => setModalSelectedIdx(idx));
      btn.addEventListener("focus", () => setModalSelectedIdx(idx));
      btn.addEventListener("click", () => {
        playUiSelect();
        ch.onClick();
      });
      modalChoicesEl.appendChild(btn);
    });

    modalCardEl.scrollTop = 0;
    modalEl.classList.remove("hidden");

    // Automatyczne zagęszczenie przy wyjątkowo długich dialogach — gwarancja braku scrollowania
    if (modalCardEl.scrollHeight > modalCardEl.clientHeight + 2) {
      modalCardEl.classList.add("dense-modal");
    }

    // Zablokuj wysokość bloków tekstowych przed uruchomieniem maszyny do pisania (brak skakania karty)
    for (const item of typeState.modalItems) {
      const measuredH = item.el.offsetHeight;
      if (measuredH > 0) {
        item.el.style.minHeight = `${measuredH}px`;
      }
      item.el.textContent = "";
      item.shown = 0;
    }
  }

  function closeModal() {
    modalOpen = false;
    modalPortraitKey = null;
    modalChoiceHandlers = [];
    typeState.modalItems = [];
    typeState.modalItemIdx = 0;
    modalEl.classList.add("hidden");
    if (scene !== "prologue" && !cutsceneOpen) {
      controlsHintEl.classList.remove("hidden");
    }
  }

  modalBodyEl.addEventListener("click", () => {
    if (modalOpen && typeState.modalItemIdx < typeState.modalItems.length) {
      finishModalTypewriter();
    }
  });

  // ============================================================================
  // STATYCZNE SCENY WYDARZEŃ I ZAKOŃCZEŃ (ILUSTRACJA + MAŁE PERGAMINOWE POLE OPISU)
  // ============================================================================
  const CUTSCENE_IMAGE_DIR = "assets/scenes/ksiega_1_czerwony_kapturek/";
  const CUTSCENE_STATIC_SCENES = {
    poswiecenie_patrika: {
      src: `${CUTSCENE_IMAGE_DIR}poswiecenie_patrika.jpeg`,
      pos: "top-right",
      ribbon: "Ofiara"
    },
    zastraszenie_wilka: {
      src: `${CUTSCENE_IMAGE_DIR}zastraszenie_wilka.jpeg`,
      pos: "top-right",
      ribbon: "Strach"
    },
    kapturek_futro_wilka: {
      src: `${CUTSCENE_IMAGE_DIR}kapturek_futro_wilka.png`,
      pos: "top-left",
      ribbon: "Skóra Wilka"
    },
    wilk_rozszarpuje_kapturka: {
      src: `${CUTSCENE_IMAGE_DIR}wilk_rozszarpuje_kapturka.jpeg`,
      pos: "top-right",
      ribbon: "Szkarłat"
    },
    zdemaskowanie_mysliwego: {
      src: `${CUTSCENE_IMAGE_DIR}zdemaskowanie_mysliwego.jpeg`,
      pos: "top-right",
      ribbon: "Wyrok"
    },
    ending_kapturek_karmazyn_rzez: {
      src: `${CUTSCENE_IMAGE_DIR}ending_kapturek_karmazyn_rzez.png`,
      pos: "top-left",
      ribbon: "Upadek"
    },
    ending_kapturek_karmazyn_pozeraczka: {
      src: `${CUTSCENE_IMAGE_DIR}ending_kapturek_karmazyn_pozeraczka.jpeg`,
      pos: "bottom-right",
      ribbon: "Obsesja"
    },
    ending_kapturek_karmazyn_wolnosc_wilka: {
      src: `${CUTSCENE_IMAGE_DIR}ending_kapturek_karmazyn_wolnosc_wilka.jpeg`,
      pos: "top-left",
      ribbon: "Zdrada"
    },
    ending_kapturek_pakt_z_wilkiem: {
      src: `${CUTSCENE_IMAGE_DIR}ending_kapturek_pakt_z_wilkiem.jpeg`,
      pos: "top-right",
      ribbon: "Pakt"
    },
    ending_kapturek_blekit_prawda: {
      src: `${CUTSCENE_IMAGE_DIR}ending_kapturek_blekit_prawda.jpeg`,
      pos: "top-right",
      ribbon: "Prawda"
    },
    ending_kapturek_zlota_legenda_strzal: {
      src: `${CUTSCENE_IMAGE_DIR}ending_kapturek_zlota_legenda_strzal.jpeg`,
      pos: "top-left",
      ribbon: "Legenda"
    },
    ending_kapturek_zlota_legenda_koszyk: {
      src: `${CUTSCENE_IMAGE_DIR}ending_kapturek_zlota_legenda_koszyk.jpeg`,
      pos: "top-right",
      ribbon: "Legenda"
    }
  };

  let cutsceneUserScrolled = false;
  let cutsceneDragActive = false;
  let cutsceneDragStartY = 0;
  let cutsceneDragStartScroll = 0;

  function resolveCutsceneSceneConfig(sceneId, variant = "") {
    if (sceneId === "ending_kapturek_zlota_legenda") {
      return variant === "strzal"
        ? CUTSCENE_STATIC_SCENES.ending_kapturek_zlota_legenda_strzal
        : CUTSCENE_STATIC_SCENES.ending_kapturek_zlota_legenda_koszyk;
    }
    return CUTSCENE_STATIC_SCENES[sceneId] || null;
  }

  function extractShortRibbonLabel(badge, fallback = "Kronika") {
    if (!badge) return fallback;
    const parts = badge.split("—");
    const last = (parts[parts.length - 1] || badge).trim();
    return last.length <= 14 ? last : fallback;
  }

  function updateCutsceneScrollHint() {
    if (!cutsceneScrollAreaEl || !cutsceneScrollHintEl) return;
    const canScroll = cutsceneScrollAreaEl.scrollHeight > cutsceneScrollAreaEl.clientHeight + 4;
    cutsceneScrollHintEl.classList.toggle("visible", canScroll);
  }

  if (cutsceneScrollAreaEl) {
    cutsceneScrollAreaEl.addEventListener("wheel", () => {
      cutsceneUserScrolled = true;
    }, { passive: true });

    cutsceneScrollAreaEl.addEventListener("mousedown", (e) => {
      cutsceneDragActive = true;
      cutsceneUserScrolled = true;
      cutsceneDragStartY = e.clientY;
      cutsceneDragStartScroll = cutsceneScrollAreaEl.scrollTop;
    });

    window.addEventListener("mousemove", (e) => {
      if (!cutsceneDragActive || !cutsceneOpen) return;
      cutsceneScrollAreaEl.scrollTop = cutsceneDragStartScroll - (e.clientY - cutsceneDragStartY);
    });

    window.addEventListener("mouseup", () => {
      cutsceneDragActive = false;
    });

    cutsceneScrollAreaEl.addEventListener("touchstart", () => {
      cutsceneUserScrolled = true;
    }, { passive: true });
  }

  function openSceneCutscene({ sceneId, badge = "KONSEKWENCJA", title, caption, tone = "crimson", variant = "", onContinue = null }) {
    cutsceneOpen = true;
    cutsceneOnContinue = onContinue;
    cutsceneUserScrolled = false;
    activeBubble = null;
    controlsHintEl.classList.add("hidden");
    player.moving = false;
    player.animFrame = AVATAR_SPECS.player.idleFrame;

    const cfg = resolveCutsceneSceneConfig(sceneId, variant);
    cutsceneEl.dataset.tone = tone;
    cutsceneEl.dataset.pos = cfg ? cfg.pos : "bottom-right";
    cutsceneBadgeEl.textContent = cfg && cfg.ribbon ? cfg.ribbon : extractShortRibbonLabel(badge, "Kronika");
    cutsceneTitleEl.textContent = title || "";
    cutsceneCaptionEl.textContent = "";

    typeState.cutsceneFull = caption || "";
    typeState.cutsceneShown = 0;
    typeState.cutsceneAcc = 0;
    typeState.cutsceneVoice = "narrator";
    typeState.cutsceneStepCounter = 0;

    if (cfg && cfg.src) {
      cutsceneImg.src = cfg.src;
      cutsceneImg.alt = title || "Scena wydarzenia";
      cutsceneImg.classList.remove("hidden");
    } else {
      cutsceneImg.removeAttribute("src");
      cutsceneImg.classList.add("hidden");
    }

    if (cutsceneScrollAreaEl) {
      cutsceneScrollAreaEl.scrollTop = 0;
    }
    if (cutsceneScrollHintEl) {
      cutsceneScrollHintEl.classList.remove("visible");
    }

    cutsceneEl.classList.remove("hidden");
  }

  function closeSceneCutscene() {
    if (!cutsceneOpen) return;
    const cb = cutsceneOnContinue;
    cutsceneOpen = false;
    cutsceneDragActive = false;
    cutsceneOnContinue = null;
    typeState.cutsceneFull = "";
    typeState.cutsceneShown = 0;
    cutsceneEl.classList.add("hidden");
    if (cb) {
      cb();
    } else if (!modalOpen && scene !== "prologue") {
      controlsHintEl.classList.remove("hidden");
    }
  }

  cutsceneContinueBtn.addEventListener("click", () => {
    if (!cutsceneOpen) return;
    if (typeState.cutsceneShown < typeState.cutsceneFull.length) {
      typeState.cutsceneShown = typeState.cutsceneFull.length;
      cutsceneCaptionEl.textContent = typeState.cutsceneFull;
      updateCutsceneScrollHint();
      return;
    }
    playUiSelect();
    closeSceneCutscene();
  });

  // ============================================================================
  // SCENA 1: PROLOG (Gracz z lewej, Głupiec z prawej, dymki nad postaciami)
  // ============================================================================
  const prologueLines = [
    { speaker: "fool", text: "Spokojnie... nie próbuj jeszcze chwytać oddechu. Płuca pamiętają powietrze dłużej, niż ciało pamięta życie." },
    { speaker: "player", text: "Nie czuję zimna. Tylko popiół na języku... Czy to już po wszystkim?" },
    { speaker: "fool", text: "Po wszystkim — i tuż przed pierwszym aktem. Umarłeś w świecie z krwi i kości, Wędrowcze. Twoja pamięć rozsypała się po drodze jak stary papier." },
    { speaker: "player", text: "Kim jesteś? I dlaczego nie widzę, gdzie kończą się te regały?" },
    { speaker: "fool", text: "Nazywają mnie Głupcem. Zerową kartą, od której zaczyna się każda podróż... albo każde koło. A za moimi plecami gnije Biblioteka na Granicy." },
    { speaker: "fool", text: "Zanim spytasz, co trzymam za pazuchą — tak, mam to, czego szukasz. Twoja dusza jest u mnie. A raczej to, co z niej zostało, gdy pękła na siedem skaz." },
    { speaker: "player", text: "Na siedem? Mówisz zagadkami. Jeśli mam tu dług, nazwij cenę wprost." },
    { speaker: "fool", text: "Lubię konkretnych aktorów. Twoja dusza wsiąkła w siedem starych, niedokończonych ksiąg — siedem baśni, które wyblakły i zdziczały bez prawdziwego finału." },
    { speaker: "fool", text: "Siedem opowieści. Siedem grzechów, które nie chcą umrzeć: Obsesja, Głód, Chciwość, Zazdrość, Gniew, Apatia i Pycha. Każda utknęła tuż przed ostatnim zdaniem." },
    { speaker: "player", text: "Chcesz, żebym wszedł w cudze bajki i dokończył je za ciebie?" },
    { speaker: "fool", text: "Nie za mnie — dla siebie. Dopisz im finał własnym ostrzem, krwią lub prawdą, i przynieś mi ich siedem Rdzeni. Kolor każdej Kuli zdradzi, jaką cenę zapłaciłeś." },
    { speaker: "fool", text: "Przynieś mi wszystkie siedem, a złożę cię z powrotem i otworzę drzwi do świata żywych. Przecież Głupiec nigdy nie kłamie — czasem tylko nie dopowiada." },
    { speaker: "player", text: "Brzmi jak pułapka. Ale skoro tam, skąd przyszedłem, została tylko ciemność... gdzie jest pierwsza księga?" },
    { speaker: "fool", text: "Pachnie mokrą ziemią, żelazem i czerwienią. Schowała się w głębi Skrzydła Zachodniego — idź między regały, dopóki atrament nie zacznie krwawić. Kurtyna w górę." }
  ];

  let prologueIdx = 0;

  function advancePrologue() {
    const current = prologueLines[Math.min(prologueIdx, prologueLines.length - 1)];
    if (current && typeState.prologueChars < current.text.length) {
      typeState.prologueChars = current.text.length;
      return;
    }
    playUiSelect();
    prologueIdx++;
    resetPrologueTypewriter();
    if (prologueIdx >= prologueLines.length) {
      enterLibrary();
    }
  }

  // Pre-renderowane tło prologu (wysokoszczegółowy gotycki próg Biblioteki 640x360 @ 2x)
  function buildPrologueBackdrop() {
    const pw = VIEW_W / 2;
    const ph = VIEW_H / 2;
    const c = document.createElement("canvas");
    c.width = pw;
    c.height = ph;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    const px = (x, y, w, h, col) => {
      g.fillStyle = col;
      g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };

    // Głęboka nocna pustka z subtelną poświatą za bramą
    px(0, 0, pw, ph, "#08060f");
    px(90, 20, pw - 180, ph - 60, "#0c0916");
    px(160, 36, pw - 320, ph - 90, "#100c1e");
    px(220, 56, pw - 440, 224, "#151026");

    // Zarys dalekiej biblioteki za progiem (wysokie cienie półek i gotyckie okno w głębi)
    px(250, 74, 140, 206, "#0d0a17");
    for (let ry = 92; ry < 268; ry += 22) {
      px(256, ry, 42, 2, "#1a142b");
      px(342, ry, 42, 2, "#1a142b");
    }
    // Dalekie ostrołukowe okno księżycowe w osi bramy
    px(302, 82, 36, 98, "#171d36");
    px(306, 74, 28, 12, "#171d36");
    px(312, 68, 16, 10, "#171d36");
    px(306, 86, 28, 88, "#222c4f");
    px(318, 74, 4, 106, "#0d0a17");
    px(302, 118, 36, 3, "#0d0a17");
    px(302, 150, 36, 3, "#0d0a17");

    // Gotycki portal z kamiennych ciosów (filary + ostrołukowy nadproże)
    const drawColumn = (x) => {
      px(x, 42, 26, 238, "#181326");
      px(x + 2, 42, 6, 238, "#241d38");
      px(x + 12, 42, 4, 238, "#120e1e");
      px(x + 20, 42, 4, 238, "#100c1a");
      // Poziome spoiny bloków kamiennych
      for (let y = 62; y < 276; y += 24) {
        px(x, y, 26, 2, "#0d0a17");
        px(x + 2, y + 2, 20, 1, "#2b2342");
      }
      // Głowica i cokół kolumny
      px(x - 5, 34, 36, 10, "#241d38");
      px(x - 3, 44, 32, 4, "#33294d");
      px(x - 5, 270, 36, 10, "#241d38");
      px(x - 3, 268, 32, 3, "#362b52");
    };
    drawColumn(98);
    drawColumn(pw - 124);

    // Gzyms górny z kamiennymi blokami i zwornikiem
    px(92, 24, pw - 184, 14, "#1c162e");
    px(92, 24, pw - 184, 3, "#33294f");
    px(92, 36, pw - 184, 2, "#0c0916");
    for (let x = 112; x < pw - 112; x += 28) {
      px(x, 26, 2, 10, "#100c1c");
    }
    px(pw / 2 - 14, 20, 28, 22, "#2a2242");
    px(pw / 2 - 10, 22, 20, 16, "#3a2f59");

    // Wewnętrzne ościeże bramy
    px(228, 60, 14, 220, "#171226");
    px(230, 60, 4, 220, "#251e3b");
    px(398, 60, 14, 220, "#171226");
    px(406, 60, 4, 220, "#251e3b");
    px(228, 56, 184, 10, "#1d1730");
    px(228, 56, 184, 2, "#352b52");

    // Dwa kute żelazne świeczniki z miękką okrągłą poświatą przy bramie
    const drawCandelabra = (cx) => {
      drawPixelHalo(g, cx, 188, 22, "rgba(240, 190, 95, 0.05)");
      drawPixelHalo(g, cx, 187, 14, "rgba(248, 204, 112, 0.08)");
      drawPixelHalo(g, cx, 186, 8, "rgba(255, 224, 145, 0.14)");
      // Podstawa i trzon
      px(cx - 6, 276, 12, 4, "#241d2e");
      px(cx - 3, 272, 6, 4, "#352c42");
      px(cx - 1, 198, 2, 74, "#2c2438");
      px(cx - 8, 198, 16, 2, "#3b304a");
      px(cx - 8, 194, 2, 5, "#3b304a");
      px(cx + 6, 194, 2, 5, "#3b304a");
      // 3 świece i płomyki
      px(cx - 8, 188, 2, 6, "#e8dfd0");
      px(cx - 1, 185, 2, 13, "#efe6d8");
      px(cx + 6, 188, 2, 6, "#e8dfd0");
      px(cx - 8, 185, 2, 3, "#ffd778");
      px(cx - 1, 181, 2, 4, "#ffe69e");
      px(cx + 6, 185, 2, 3, "#ffd778");
    };
    drawCandelabra(206);
    drawCandelabra(434);

    // Szczegółowa kamienna posadzka tarasu (płyty, pęknięcia, schodki, luźne kartki)
    px(48, 280, pw - 96, 12, "#231d36");
    px(64, 292, pw - 128, 9, "#171326");
    px(86, 301, pw - 172, 7, "#110d1c");
    px(48, 280, pw - 96, 2, "#54467a");
    px(52, 282, pw - 104, 1, "#392f57");

    const slabTones = ["#27203d", "#201a33", "#2b2442", "#1e1930"];
    let idx = 0;
    for (let sx = 54; sx < pw - 64; sx += 38) {
      const sw = Math.min(36, pw - 54 - sx);
      px(sx, 283, sw, 8, slabTones[idx % slabTones.length]);
      px(sx + sw, 281, 2, 11, "#120e1e");
      if (idx % 3 === 1) {
        // Drobne pęknięcie kamienia
        px(sx + 10, 285, 5, 1, "#151124");
        px(sx + 14, 286, 3, 1, "#151124");
      }
      idx++;
    }

    // Dwie zgubione kartki pergaminu na kamieniach
    px(268, 281, 10, 3, "#cfc3ab");
    px(270, 282, 6, 1, "#8c7f6b");
    px(364, 283, 8, 2, "#bdb099");

    return c;
  }

  const prologueBgCanvas = buildPrologueBackdrop();

  function renderPrologue() {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(prologueBgCanvas, 0, 0, VIEW_W, VIEW_H);

    // Gracz po LEWEJ, Głupiec po PRAWEJ
    const leftX = 330;
    const rightX = 940;
    const floorY = 560;

    const current = prologueLines[Math.min(prologueIdx, prologueLines.length - 1)];

    // Subtelne podświetlenie posadzki pod aktualnym rozmówcą
    if (current.speaker === "fool") {
      rect(rightX - 120, floorY - 4, 240, 8, "rgba(232, 194, 116, 0.24)");
      rect(rightX - 84, floorY - 2, 168, 4, "rgba(245, 212, 138, 0.42)");
    } else {
      rect(leftX - 96, floorY - 4, 192, 8, "rgba(150, 174, 238, 0.24)");
      rect(leftX - 66, floorY - 2, 132, 4, "rgba(184, 202, 250, 0.42)");
    }

    drawGroundShadow(ctx, leftX, floorY, 54, 10);
    drawGroundShadow(ctx, rightX, floorY, 74, 11);
    drawAvatar(ctx, "playerProlog", leftX, floorY, 3.7, { phase: 0 });
    drawAvatar(ctx, "foolProlog", rightX, floorY, 4.0, { phase: 0.4 });

    const progress = `${Math.min(prologueIdx + 1, prologueLines.length)} / ${prologueLines.length} ▸`;
    const revealChars = Math.floor(typeState.prologueChars);
    if (current.speaker === "fool") {
      drawSpeechBubble(rightX, floorY - 284, current.text, "Głupiec", 530, { progress, revealChars });
    } else {
      drawSpeechBubble(leftX, floorY - 252, current.text, "Ty", 450, { progress, revealChars });
    }
  }

  // ============================================================================
  // POMOCNICZY GENERATOR LOSOWY (deterministyczny PRNG bez migania klatek)
  // ============================================================================
  function createRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Paleta grzbietów ksiąg w Bibliotece (zmatowiałe, nadgniłe, zawilgocone odcienie)
  const BOOK_PALETTE = [
    { fill: "#59222d", shade: "#3b141c", band: "#967e4f" },
    { fill: "#28394f", shade: "#192433", band: "#77899c" },
    { fill: "#384730", shade: "#242e1f", band: "#8c875e" },
    { fill: "#5e4629", shade: "#3d2c19", band: "#a38d62" },
    { fill: "#402d4f", shade: "#291b36", band: "#8d7b9c" },
    { fill: "#274542", shade: "#182c2a", band: "#6f8f8b" },
    { fill: "#4f342c", shade: "#33201a", band: "#947a60" },
    { fill: "#363442", shade: "#22212b", band: "#7e7a8c" },
    { fill: "#69322c", shade: "#451e1a", band: "#a68565" },
    { fill: "#4d4735", shade: "#332e22", band: "#968e73" },
    { fill: "#232d3d", shade: "#151c26", band: "#947e52" },
    { fill: "#4f2134", shade: "#331320", band: "#997281" }
  ];

  // Generuje raz losowy, naturalny układ książek i drobnych rekwizytów na półkach
  // (różne szerokości, wysokości, przerwy, leżące stosiki, klepsydry, zwoje i świeczki)
  function generateShelfRows(innerWidth, rowCount, maxBookHeight, rng) {
    const rows = [];
    for (let row = 0; row < rowCount; row++) {
      const entries = [];
      let cx = 3 + Math.floor(rng() * 5);
      let lastColorIdx = -1;

      while (cx < innerWidth - 10) {
        const remaining = innerWidth - 4 - cx;

        // Losowa luka między grupami książek (czasem z drobnym rekwizytem bibliotecznym!)
        if (rng() < 0.17 && remaining > 20) {
          const gapW = 10 + Math.floor(rng() * 14);
          if (gapW >= 14 && rng() < 0.34) {
            const propTypes = ["candle", "scroll", "hourglass"];
            entries.push({
              kind: "prop",
              prop: propTypes[Math.floor(rng() * propTypes.length)],
              x: cx + Math.floor((gapW - 10) / 2)
            });
          }
          cx += gapW;
          continue;
        }

        // Czasem mały stosik 2–3 książek leżących poziomo
        if (rng() < 0.14 && remaining >= 32) {
          const stackW = Math.min(remaining - 2, 24 + Math.floor(rng() * 10));
          const count = rng() < 0.5 ? 2 : 3;
          const stackBooks = [];
          let sy = 0;
          for (let i = 0; i < count; i++) {
            let colorIdx = Math.floor(rng() * BOOK_PALETTE.length);
            if (colorIdx === lastColorIdx) {
              colorIdx = (colorIdx + 1 + Math.floor(rng() * (BOOK_PALETTE.length - 1))) % BOOK_PALETTE.length;
            }
            lastColorIdx = colorIdx;
            const sh = 6 + (rng() < 0.45 ? 2 : 0);
            const sw = Math.max(18, stackW - Math.floor(rng() * 5));
            const ox = Math.floor(rng() * Math.max(1, stackW - sw + 1));
            stackBooks.push({ ox, sy, w: sw, h: sh, palette: BOOK_PALETTE[colorIdx], pagesRight: rng() < 0.5 });
            sy += sh;
          }
          entries.push({ kind: "stack", x: cx, books: stackBooks });
          cx += stackW + 3 + Math.floor(rng() * 6);
          continue;
        }

        // Standardowa stojąca książka o losowej grubości i wysokości
        const bw = Math.min(remaining, 6 + Math.floor(rng() * 9)); // 6..14 px
        if (bw < 6) break;
        const minH = Math.max(16, Math.floor(maxBookHeight * 0.52));
        const bh = minH + Math.floor(rng() * Math.max(2, maxBookHeight - minH + 1));

        let colorIdx = Math.floor(rng() * BOOK_PALETTE.length);
        if (colorIdx === lastColorIdx) {
          colorIdx = (colorIdx + 1 + Math.floor(rng() * (BOOK_PALETTE.length - 1))) % BOOK_PALETTE.length;
        }
        lastColorIdx = colorIdx;

        entries.push({
          kind: "book",
          x: cx,
          w: bw,
          h: bh,
          palette: BOOK_PALETTE[colorIdx],
          topBand: rng() < 0.55,
          bottomBand: rng() < 0.35,
          ribbed: bw >= 8 && rng() < 0.38,
          label: bw >= 9 && bh >= 24 && rng() < 0.24
        });

        cx += bw + 1 + (rng() < 0.22 ? 2 : 0);
      }
      rows.push(entries);
    }
    return rows;
  }

  function drawShelfRowsToCtx(targetCtx, originX, baseY, rows, rowStartY, rowStepY, innerWidth) {
    const r = (x, y, w, h, c) => {
      targetCtx.fillStyle = c;
      targetCtx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };

    for (let row = 0; row < rows.length; row++) {
      const ry = baseY + rowStartY + row * rowStepY;
      // Głęboki cień wewnątrz wnęki półki
      r(originX, ry - rowStepY + 8, innerWidth, 6, "rgba(0,0,0,0.34)");
      // Półka drewniana z krawędzią świetlną, słojami i cieniem pod spodem
      r(originX, ry, innerWidth, 2, "#593e4e");
      r(originX, ry + 2, innerWidth, 4, "#3b2835");
      r(originX, ry + 6, innerWidth, 3, "#0d080f");

      for (const entry of rows[row]) {
        if (entry.kind === "book") {
          const bx = originX + entry.x;
          const by = ry - entry.h;
          // Ciemna obwódka grzbietu i wypełnienie
          r(bx - 1, by - 1, entry.w + 2, entry.h + 1, "#120c14");
          r(bx, by, entry.w, entry.h, entry.palette.fill);
          // Jasna lewa krawędź i ciemna prawa dla efektu 3D
          r(bx, by + 1, 2, entry.h - 1, "rgba(255,245,225,0.12)");
          if (entry.w >= 7) {
            r(bx + entry.w - 2, by, 2, entry.h, entry.palette.shade);
          }
          // Górna krawędź kartek
          r(bx + 1, by, Math.max(2, entry.w - 2), 2, "#d1c5ad");
          r(bx, by + 2, entry.w, 1, entry.palette.shade);
          if (entry.topBand) {
            r(bx + 1, by + 6, Math.max(2, entry.w - 3), 2, entry.palette.band);
          }
          if (entry.bottomBand) {
            r(bx + 1, ry - 6, Math.max(2, entry.w - 3), 2, entry.palette.band);
          }
          if (entry.ribbed) {
            r(bx + 1, by + Math.floor(entry.h * 0.55), Math.max(2, entry.w - 3), 2, entry.palette.shade);
            r(bx + 1, by + Math.floor(entry.h * 0.72), Math.max(2, entry.w - 3), 2, entry.palette.shade);
          }
          if (entry.label) {
            r(bx + 2, by + Math.floor(entry.h * 0.34), entry.w - 5, 6, "#dfd3ba");
            r(bx + 3, by + Math.floor(entry.h * 0.34) + 2, Math.max(1, entry.w - 7), 2, "#6e5c4d");
          }
        } else if (entry.kind === "stack") {
          for (const sb of entry.books) {
            const bx = originX + entry.x + sb.ox;
            const by = ry - sb.sy - sb.h;
            r(bx - 1, by - 1, sb.w + 2, sb.h + 1, "#120c14");
            r(bx, by, sb.w, sb.h, sb.palette.fill);
            r(bx, by, sb.w, 2, sb.palette.shade);
            if (sb.pagesRight) {
              r(bx + sb.w - 5, by + 2, 5, Math.max(2, sb.h - 3), "#dcd1ba");
              r(bx + sb.w - 4, by + 3, 4, 1, "#b0a38b");
            } else {
              r(bx, by + 2, 5, Math.max(2, sb.h - 3), "#dcd1ba");
              r(bx, by + 3, 4, 1, "#b0a38b");
            }
          }
        } else if (entry.kind === "prop") {
          const px = originX + entry.x;
          if (entry.prop === "candle") {
            r(px - 3, ry - 20, 14, 16, "rgba(245, 200, 100, 0.14)");
            r(px, ry - 4, 8, 4, "#8a6b38");
            r(px + 2, ry - 12, 4, 8, "#ebe2cf");
            r(px + 3, ry - 16, 2, 4, "#ffd778");
          } else if (entry.prop === "hourglass") {
            r(px, ry - 16, 10, 2, "#b58d48");
            r(px, ry - 2, 10, 2, "#b58d48");
            r(px + 1, ry - 14, 2, 12, "#876731");
            r(px + 7, ry - 14, 2, 12, "#876731");
            r(px + 3, ry - 13, 4, 5, "#8db4cc");
            r(px + 4, ry - 8, 2, 2, "#e8cf90");
            r(px + 3, ry - 6, 4, 4, "#d9b971");
          } else {
            // Zwinięty zwój pergaminu z czerwoną pieczęcią
            r(px, ry - 8, 12, 6, "#d9ccb2");
            r(px, ry - 8, 2, 6, "#a6977d");
            r(px + 10, ry - 8, 2, 6, "#a6977d");
            r(px + 5, ry - 7, 2, 4, "#a82d3f");
          }
        }
      }
    }
  }

  // ============================================================================
  // SCENA 2: BIBLIOTEKA (2880 x 1280, kamera śledzi postać, 7 Ksiąg Grzechów)
  // ============================================================================
  const player = {
    x: 1440,
    y: 520,
    w: 32,
    h: 20,
    baseSpeed: 230,
    facing: 1,
    dirRow: DIR_ROW.down,
    moving: false,
    animElapsed: 0,
    animFrame: AVATAR_SPECS.player.idleFrame
  };

  const camera = { x: 0, y: 0 };
  const CAM_SMOOTH = 5.0;

  // ============================================================================
  // SYSTEM ŚLADU GRACZA I PODĄŻAJĄCYCH TOWARZYSZY
  // ============================================================================
  let playerTrail = [];
  const libWolfFollower = {
    active: false,
    x: 0,
    y: 0,
    facing: 1,
    dirRow: DIR_ROW.right,
    moving: false,
    animElapsed: 0,
    animFrame: AVATAR_SPECS.wolf.idleFrame
  };

  function resetPlayerTrail(x, y, backDx = -1, backDy = 0, seedDist = 0) {
    playerTrail = [{ x, y }];
    if (seedDist > 0) {
      const steps = Math.ceil(seedDist / 6);
      for (let i = 1; i <= steps; i++) {
        const d = (i / steps) * seedDist;
        playerTrail.push({ x: x + backDx * d, y: y + backDy * d });
      }
    }
  }

  function recordPlayerTrail() {
    if (playerTrail.length === 0) {
      playerTrail.push({ x: player.x, y: player.y });
      return;
    }
    const head = playerTrail[0];
    const dist = Math.hypot(player.x - head.x, player.y - head.y);
    if (dist < 4) return;
    playerTrail.unshift({ x: player.x, y: player.y });

    let acc = 0;
    for (let i = 1; i < playerTrail.length; i++) {
      acc += Math.hypot(
        playerTrail[i].x - playerTrail[i - 1].x,
        playerTrail[i].y - playerTrail[i - 1].y
      );
      if (acc > 460) {
        playerTrail.length = i + 1;
        break;
      }
    }
  }

  function getTrailTotalLength() {
    let acc = 0;
    for (let i = 1; i < playerTrail.length; i++) {
      acc += Math.hypot(
        playerTrail[i].x - playerTrail[i - 1].x,
        playerTrail[i].y - playerTrail[i - 1].y
      );
    }
    return acc;
  }

  function sampleTrailAtDistance(targetDist) {
    if (playerTrail.length === 0) return { x: player.x, y: player.y };
    let acc = 0;
    for (let i = 1; i < playerTrail.length; i++) {
      const a = playerTrail[i - 1];
      const b = playerTrail[i];
      const seg = Math.hypot(b.x - a.x, b.y - a.y);
      if (acc + seg >= targetDist && seg > 0.001) {
        const t = (targetDist - acc) / seg;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      }
      acc += seg;
    }
    return playerTrail[playerTrail.length - 1];
  }

  function activateFollower(follower, startX, startY, facing = 1, avatarKey = "wolf") {
    const spec = AVATAR_SPECS[avatarKey];
    follower.active = true;
    follower.x = startX;
    follower.y = startY;
    follower.facing = facing;
    follower.dirRow = facing >= 0 ? DIR_ROW.right : DIR_ROW.left;
    follower.moving = false;
    follower.animElapsed = 0;
    follower.animFrame = spec?.idleFrame ?? 0;
  }

  function updateFollower(follower, targetDist, dt, otherFollowers = [], clampPosFn = null, avatarKey = "wolf") {
    if (!follower.active) return;

    const spec = AVATAR_SPECS[avatarKey] || AVATAR_SPECS.wolf;
    const prevX = follower.x;
    const prevY = follower.y;

    const trailLen = getTrailTotalLength();
    let tx;
    let ty;

    if (trailLen >= targetDist) {
      const pt = sampleTrailAtDistance(targetDist);
      tx = pt.x;
      ty = pt.y;
    } else {
      const dxP = follower.x - player.x;
      const dyP = follower.y - player.y;
      const distP = Math.hypot(dxP, dyP);
      if (distP > targetDist + 6) {
        tx = player.x + (dxP / distP) * targetDist;
        ty = player.y + (dyP / distP) * targetDist;
      } else if (distP > 0.01 && distP < 48) {
        tx = player.x + (dxP / distP) * 52;
        ty = player.y + (dyP / distP) * 52;
      } else {
        tx = follower.x;
        ty = follower.y;
      }
    }

    // Delikatna separacja między towarzyszami, żeby nie nakładali się na siebie
    for (const other of otherFollowers) {
      if (!other || !other.active || other === follower) continue;
      const sdx = tx - other.x;
      const sdy = ty - other.y;
      const sdist = Math.hypot(sdx, sdy);
      if (sdist > 0.01 && sdist < 50) {
        const push = (50 - sdist) * 0.5;
        tx += (sdx / sdist) * push;
        ty += (sdy / sdist) * push;
      }
    }

    // Nie wchodź bezpośrednio na gracza
    const pdx = tx - player.x;
    const pdy = ty - player.y;
    const pdist = Math.hypot(pdx, pdy);
    if (pdist > 0.01 && pdist < 46) {
      tx = player.x + (pdx / pdist) * 46;
      ty = player.y + (pdy / pdist) * 46;
    }

    const dx = tx - follower.x;
    const dy = ty - follower.y;
    const gDist = Math.hypot(dx, dy / PERSP_Y_SCALE);

    if (gDist > 2.5) {
      const maxSpd = Math.max(getPlayerSpeed() * 1.18, 225);
      const spd = Math.min(maxSpd, Math.max(52, gDist * 5.0));
      const t = Math.min(1, (spd * dt) / gDist);
      const mx = dx * t;
      const my = dy * t;
      follower.x += mx;
      follower.y += my;
      if (clampPosFn) clampPosFn(follower);
      if (Math.abs(mx) > 0.35) {
        follower.facing = mx > 0 ? 1 : -1;
      }
    }

    const movedDx = follower.x - prevX;
    const movedDy = follower.y - prevY;
    const movedGroundDist = Math.hypot(movedDx, movedDy / PERSP_Y_SCALE);
    if (movedGroundDist > 0.35) {
      follower.dirRow = vectorToDirRow(movedDx, movedDy / PERSP_Y_SCALE, follower.dirRow);
      if (!follower.moving) {
        follower.moving = true;
        follower.animElapsed = 0;
        follower.animFrame = ((spec.idleFrame ?? 0) + 1) % spec.frames;
      } else {
        const speedRatio = Math.max(0.75, Math.min(1.45, (movedGroundDist / Math.max(dt, 0.001)) / 210));
        follower.animElapsed += dt * spec.fps * speedRatio;
        while (follower.animElapsed >= 1) {
          follower.animElapsed -= 1;
          follower.animFrame = (follower.animFrame + 1) % spec.frames;
        }
      }
    } else {
      follower.moving = false;
      follower.animElapsed = 0;
      follower.animFrame = spec.idleFrame ?? 0;
    }
  }

  function getPlayerSpeed() {
    let spd = player.baseSpeed + globalState.speedBonus;
    if (globalState.isCrippled) spd = Math.max(95, Math.round(spd * 0.55));
    if (scene === "book2" && book2Module) {
      const mod = book2Module.getSpeedModifier();
      spd = Math.max(80, Math.round((spd + mod.add) * mod.mult));
    }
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

  // Jednorazowa losowa generacja książek na wszystkich regałach (ściennych i wolnostojących)
  const libBookRng = createRng((Date.now() ^ 0x5f3759df) >>> 0);
  const libWallSections = [];
  for (let x = 60; x < LIB_W - 60; x += 280) {
    if (((x - 60) / 280) % 2 === 1) {
      libWallSections.push({ type: "window", x });
    } else {
      libWallSections.push({
        type: "shelf",
        x,
        rows: generateShelfRows(236, 4, 38, libBookRng)
      });
    }
  }
  for (const s of libBookshelves) {
    s.rows = generateShelfRows(s.w - 16, 3, 36, libBookRng);
  }

  const libFool = {
    x: 1600,
    y: 350,
    w: 68,
    h: 44,
    lineIdx: 0,
    preLines: [
      "Szukasz pierwszej księgi? Pójdź w głąb Skrzydła Zachodniego — tam, gdzie regały pachną mokrym mchem i żelazem.",
      "Siedem tomów, siedem skaz. Sześć wciąż śpi pod pieczęcią, ale Czerwony Kapturek już szarpie własne kartki.",
      "Nie ufaj w lesie nikomu, kto mówi o litości. Dopisz jej finał, a potem usiądziemy do prawdziwej rozmowy."
    ]
  };

  const libDesk = {
    x: 1230,
    y: 365,
    w: 136,
    h: 54
  };

  // Krata do podziemnego Lochu Biblioteki (Archiwum Południowe)
  const libDungeon = {
    x: 1740,
    y: 1015,
    w: 84,
    h: 44
  };

  const libBooks = [
    {
      id: "red",
      title: "Księga I — Czerwony Kapturek",
      sin: "Nieczystość / Obsesja",
      active: true,
      x: 350,
      y: 960,
      color: "#9e2032",
      accent: "#f2ca7e",
      discovered: false,
      description:
        "Grzbiet księgi jest ciepły jak świeżo zdarta skóra, a z otwartych kart bije zapach żywicy, wina i starej krwi. Na marginesie ktoś wydrapał ledwie widoczny, żółty znak.\n\n" +
        "Grzech: NIECZYSTOŚĆ."
    },
    {
      id: "hansel",
      title: "Księga II — Jaś i Małgosia",
      sin: "Nieumiarkowanie / Głód",
      active: false,
      x: 350,
      y: 540,
      color: "#7d4b24",
      accent: "#e8be84",
      discovered: false,
      description:
        "Z otwartej okładki sączy się ciepła, czarna melasa, a między pożółkłymi kartkami sypie się biały pył kości i słodki zapach pieczonego piernika. Pieczęć puściła — druga skaza czeka na dokończenie.\n\n" +
        "Grzech: NIEUMIARKOWANIE.",
      whisper: "Grzech: Nieumiarkowanie. Z okładki kapie gęsta, czarna melasa, a spomiędzy kart słychać mokre mlaskanie bliźniąt, które pożarły własną czarownicę. Pieczęć puści dopiero po ukończeniu Księgi I."
    },
    {
      id: "cinderella",
      title: "Księga III — Kopciuszek",
      sin: "Chciwość",
      active: false,
      x: 710,
      y: 540,
      color: "#4a4354",
      accent: "#f0d399",
      discovered: false,
      whisper: "Grzech: Chciwość. Okładka parzy jak popiół z wygasłego pieca. Ktoś wsunął między strony okruch szkła zabarwiony krwią i ucięty złoty pierścień. Tom jeszcze śpi."
    },
    {
      id: "snowwhite",
      title: "Księga IV — Królewna Śnieżka",
      sin: "Zazdrość",
      active: false,
      x: 2170,
      y: 540,
      color: "#36546e",
      accent: "#cfe8ff",
      discovered: false,
      whisper: "Grzech: Zazdrość. W oprawę wprawiono pęknięty odłamek lustra — twoje odbicie mruga w nim o sekundę za późno, a z głębi bije słodkawa woń zatrutego jabłka."
    },
    {
      id: "aurora",
      title: "Księga V — Śpiąca Królewna",
      sin: "Gniew",
      active: false,
      x: 2530,
      y: 540,
      color: "#6b2442",
      accent: "#ebb0c4",
      discovered: false,
      whisper: "Grzech: Gniew. Opleciona czarnym, krwawiącym głogiem. Pod zaciśniętą klamrą słychać bezgłośny krzyk stu lat paraliżu. Ta księga otworzy się dopiero, gdy inne zgasną."
    },
    {
      id: "beauty",
      title: "Księga VI — Piękna i Bestia",
      sin: "Lenistwo / Acedia",
      active: false,
      x: 2350,
      y: 960,
      color: "#3b5446",
      accent: "#c9d4a5",
      discovered: false,
      whisper: "Grzech: Lenistwo (Acedia). Kartki pokrywa miękka, wilgotna pleśń. Gdy kładziesz na niej dłoń, powieki stają się ciężkie, jakby świat za drzwiami nie był już wart żadnego wysiłku."
    },
    {
      id: "alice",
      title: "Księga VII — Alicja w Krainie Czarów",
      sin: "Pycha",
      active: false,
      x: 1440,
      y: 1045,
      color: "#522d6b",
      accent: "#f7d472",
      discovered: false,
      whisper: "Grzech: Pycha. Siedem mosiężnych zamków i wyraźny Żółty Znak wypalony na okładce. Z wnętrza dobiega szept: «Nie masz prawa tu wejść, dopóki nie połkniesz sześciu pozostałych win»."
    }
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
    typeState.lastInviteNpc = null;
    setBgmTrack("library", 2.4);
    prologueHintEl.classList.add("hidden");
    hudEl.classList.remove("hidden");
    controlsHintEl.classList.remove("hidden");
    player.x = 1440;
    player.y = 520;
    player.facing = 1;
    player.dirRow = DIR_ROW.down;
    player.moving = false;
    player.animElapsed = 0;
    player.animFrame = AVATAR_SPECS.player.idleFrame;
    resetPlayerTrail(player.x, player.y, -1, 0, globalState.permanentWolf ? 82 : 0);
    if (globalState.permanentWolf) {
      activateFollower(libWolfFollower, player.x - 82, player.y + 4, 1, "wolf");
    } else {
      libWolfFollower.active = false;
    }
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

    const dDungeon = Math.hypot(player.x - libDungeon.x, player.y - libDungeon.y);
    if (dDungeon < bestDist) {
      bestDist = dDungeon;
      best = { type: "dungeon", target: libDungeon, x: libDungeon.x, y: libDungeon.y - 46 };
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
          "Na ciężkim blacie stoi mosiężna waga, której szale nigdy nie drgają od wiatru. Tutaj oddajesz Pamiątki wyrwane ze świata baśni, by na stałe wyostrzyć swój krok.\n\n" +
          `Aktualny bonus prędkości: +${globalState.speedBonus} px/s` +
          (globalState.isCrippled ? "\nAktywne piętno: KULAWY (-45% prędkości ruchu — rana po Pakcie Krwi)" : "") +
          "\n\nSzale są puste. Nie masz przy sobie żadnych Pamiątek do złożenia w ofierze.",
        choices: [{ label: "Odejdź od wagi", onClick: closeModal }]
      });
      return;
    }

    const choices = globalState.souvenirs.map((item, idx) => ({
      label: `Złóż w ofierze: ${item.name} -> ${item.modLabel}`,
      style: "crimson",
      icon: getSouvenirIcon(item.name),
      onClick: () => {
        globalState.speedBonus += item.speedAdd;
        if (item.corruptionAdd) globalState.corruption += item.corruptionAdd;
        globalState.souvenirs.splice(idx, 1);
        updateHud();
        openSacrificeDeskModal();
      }
    }));
    choices.push({ label: "Odejdź od wagi", onClick: closeModal });

    openModal({
      title: "Biurko Poświęcenia",
      body:
        "Każda Pamiątka niesie w sobie ciężar cudzej śmierci lub obsesji. Połóż ją na szali, by spalić wspomnienie i przyspieszyć swój krok w kolejnych księgach.\n" +
        `Aktualny bonus prędkości: +${globalState.speedBonus} px/s`,
      choices
    });
  }

  function openDungeonModal() {
    let body;
    if (globalState.kapturekDevourer) {
      body =
        "Przez zimne, zardzewiałe pręty bije odór mokrego futra i żelaza. Z głębi mroku pod Biblioteką dobiega ciche drapanie pazurów o kamień.\n\n" +
        "„Czy to znów ty, mój myśliwy? Przyniosłeś mi coś ciepłego? Pod jej futrem wciąż bije moje serce...”\n\n" +
        "Echo Czerwonego Kapturka w Wilczej Skórze wsiąkło w cele Lochu. Pozostałe sześć klatek stoi jeszcze otworem — jakby czekały na bohaterów kolejnych ksiąg.";
    } else if (globalState.completedRedRidingHood) {
      body =
        "Ciężka żelazna krata zamyka zejście do podziemnych cel pod posadzką Biblioteki. Na ścianie schodów ktoś wydrapał siedem rzymskich cyfr i ledwie widoczny Żółty Znak.\n\n" +
        "Na razie podziemia milczą — ale w ciemności widać przygotowane łańcuchy dla tych, których zamiast zabić, zechcesz kiedyś złamać.";
    } else {
      body =
        "Krata w kamiennej posadzce prowadzi w głąb mrocznych lochów pod Biblioteką. Z dołu ciągnie zapach starego atramentu, pleśni i rdzy.\n\n" +
        "Siedem pustych cel czeka w ciszy. Po co bibliotekarzowi więzienie?";
    }

    openModal({
      title: "Krata do Lochu Biblioteki",
      theme: "desk",
      body,
      choices: [
        ...(globalState.insight === 0 && !globalState.completedRedRidingHood
          ? [
              {
                label: "Przyjrzyj się uważnie znakom wyrytym na prętach",
                style: "truth",
                onClick: () => {
                  globalState.insight++;
                  updateHud();
                  openModal({
                    title: "Krata do Lochu — Ślad na Żelazie",
                    theme: "ending-blue",
                    body:
                      "Na wewnętrznej stronie kraty nie wyryto imion potworów. Ktoś wydrapał paznokciami jedno zdanie, powtarzane w kółko: «ON NIE ODDAJE DUSZ. ON KOŃCZY SZTUKĘ».\n\n" +
                      "[STAŁY EFEKT] Zdobywasz +1 Wglądu.",
                    choices: [{ label: "Cofnij się od kraty", onClick: closeModal }]
                  });
                }
              }
            ]
          : []),
        { label: "Odejdź od kraty", onClick: closeModal }
      ]
    });
  }

  function isBookCompleted(b) {
    if (b.id === "red") return Boolean(globalState.completedRedRidingHood);
    if (b.id === "hansel") return Boolean(globalState.completedHanselGretel);
    return false;
  }

  function isBookActive(b) {
    if (b.id === "red") return !globalState.completedRedRidingHood;
    if (b.id === "hansel") return Boolean(globalState.completedRedRidingHood) && !globalState.completedHanselGretel;
    return Boolean(b.active);
  }

  function openPostTaleFoolConversation() {
    const hasBook2 = Boolean(globalState.completedHanselGretel);
    const blueOrbsCount = globalState.orbs.filter((o) => o.color === "blue").length;

    let openingLine = "";
    if (hasBook2 && globalState.lastBookCompleted === "hansel") {
      if (globalState.lastBook2EndingKey === "pelna_prawda_jas" || globalState.lastBook2EndingKey === "zgaszony_piec") {
        openingLine =
          "Zgaszony piec... i rozbity znak nad Katedrą z Piernika. " +
          (blueOrbsCount >= 2
            ? "Dwie Błękitne Kule Prawdy. Zaczynasz czytać między wierszami szybciej niż poprzedni aktorzy — uważaj, Wędrowcze, bo autor tej sztuki nie lubi, gdy ktoś poprawia jego rękopis."
            : "Błękitna Kula Przesytu chłodzi mi dłonie. Niewielu potrafi odmówić słodyczy, gdy głód ściska gardło.");
      } else if (globalState.lastBook2EndingKey === "korona_glodu") {
        openingLine =
          "Ach, Korona Głodu! Zrośnięte Bliźnięta z Piernika urosły do samej kopuły, a ty wyniosłeś z ich uczty ciepłą Karmazynową Kulę." +
          (globalState.lastBook2SweetsEaten >= 2
            ? " A po kącikach twoich ust wciąż widać okruchy Pierników Pokusy. Czyż Nieumiarkowanie nie smakuje znajomo?"
            : " Nikt nie wychodzi z bagien melasy z czystymi rękami.");
      } else if (globalState.lastBook2EndingKey === "pakt_drwala") {
        openingLine =
          "Pakt Siekiery z własnym ojcem dzieci. Brutalne, szybkie i tak bardzo ludzkie — zamiast leczyć głód, odrąbałeś głowę. Karmazynowa Kula aż paruje od krwi na lukrze.";
      } else {
        openingLine =
          "Złota Kula Popiołu. Wepchnąłeś głód z powrotem do pieca i zatrzasnąłeś żelazne drzwiczki, ratując klasyczny morał. Świat lubi bajki, w których potwory płoną za zamkniętymi drzwiami.";
      }
      openingLine +=
        "\n\nDwa z siedmiu grzechów zostały zamknięte: Nieczystość i Nieumiarkowanie. Za północnym regałem powoli stygnie już popiół Księgi III — Kopciuszka i grzechu Chciwości.";
    } else {
      let endingNote = "";
      if (globalState.lastEndingKey === "pozeraczka") {
        endingNote =
          "Ach... pozwoliłeś jej przywdziać skórę bestii i wejść na próg chatki. Jakież to szczere. Karmazynowa Kula aż drży od głodu — a w lochu pod nami coś już drapie w kamień.";
      } else if (globalState.lastEndingType === "truth") {
        endingNote =
          "Przebiłeś papierową maskę lasu i wyciągnąłeś na światło dnia prawdziwego rzeźnika. Błękitna Kula Prawdy jest zimna jak lód — i nieco zbyt dociekliwa jak na mój gust.";
      } else if (globalState.lastEndingType === "evil") {
        endingNote =
          "Krew wsiąkła w karty szybciej, niż się spodziewałem. Karmazynowa Kula Zdrady ciąży w dłoni jak ołów — a piętno lasu zostało w twoim ciele.";
      } else {
        endingNote =
          "Złota Kula Legendy. Ocaliłeś pozór dawnej opowieści, choć oboje wiemy, ile kosztowało utrzymanie tej maski. Publiczność byłaby wzruszona.";
      }
      const wolfLine = globalState.permanentWolf
        ? "\n\nA ten szary cień u twojej nogi? Wilk rzadko wybacza ręce, która go karmiła krwią zająca. Zabierz go w następną księgę — jego nos wyczuje prawdę tam, gdzie oczy widzą tylko cukier."
        : "";
      openingLine =
        `${endingNote}${wolfLine}\n\nPierwszy z siedmiu grzechów został zapisany: Nieczystość. Słyszysz to mokre syczenie z Północnej Galerii Skrzydła Zachodniego? Pieczęć Księgi II — „Jaś i Małgosia” — właśnie puściła.`;
    }

    const choices = [
      {
        label: "„W księgach znów widziałem ten sam, żółty znak. Czym on właściwie jest?”",
        style: "truth",
        onClick: () => {
          if (globalState.insight < 2 || (hasBook2 && globalState.insight < 4)) globalState.insight++;
          updateHud();
          openModal({
            title: "Rozmowa z Głupcem — Żółty Znak",
            rightPortrait: "foolProlog",
            rightName: "Głupiec",
            body:
              (hasBook2 && blueOrbsCount >= 2
                ? "Na sekundę świece w całej Nawię Głównej przygasają, a pod kapturem błazna majaczy pusta, złocista bezdeń bez twarzy. Zaraz potem Głupiec znów się kłania z dworskim uśmiechem.\n\n" +
                  "„Zbyt uważnie badasz podpisy na marginesach, Wędrowcze. Ten znak należy do sztuki starszej niż ta Biblioteka — sztuki, której ostatni akt dopiero piszesz własnymi krokami.”"
                : "Uśmiech Głupca na ułamek sekundy zastyga. W jego dłoni biała róża traci jeden płatek, który rozpada się w popiół, zanim dotknie podłogi.\n\n" +
                  "„Stara sygnatura wydawcy, Wędrowcze. Niektóre sztuki mają autora, który nie lubi, gdy aktorzy czytają przypisy na marginesach. Skup się na swojej roli.”"),
            choices: [{ label: "Zapamiętaj jego reakcję", onClick: closeModal }]
          });
        }
      },
      {
        label: "„Dlaczego zawsze trzymasz w dłoni tę białą różę?”",
        style: "truth",
        onClick: () =>
          openModal({
            title: "Rozmowa z Głupcem — Biała Róża",
            rightPortrait: "foolProlog",
            rightName: "Głupiec",
            body:
              "Głupiec obraca łodygę w chudych palcach. Płatki są nienaturalnie chłodne i nie więdną mimo zgnilizny całej Biblioteki.\n\n" +
              "„Każdy Arkan Zero nosi ze sobą jedną rzecz bez skazy — wspomnienie chwili przed pierwszym grzechem. Gdybyś kiedyś położył ją na wszystkich siedmiu księgach naraz... ale skąd, po co palić tak piękną kronikę?”",
            choices: [{ label: "Zapamiętaj wzmiankę o Białej Róży", onClick: closeModal }]
          })
      },
      {
        label: "„Czuję, że te księgi przypominają coś z mojego dawnego życia...”",
        style: "truth",
        onClick: () =>
          openModal({
            title: "Rozmowa z Głupcem — Echa Pamięci",
            rightPortrait: "foolProlog",
            rightName: "Głupiec",
            body:
              (globalState.corruption >= 3
                ? "Głupiec śmieje się cicho, wskazując ciemną smugę Skazy na twoim płaszczu.\n\n" +
                  "„Nie dziwię się. Człowiek o tak ciężkim atramentowym śladzie zawsze rozpoznaje własne odbicie w krwi i głodzie. Im więcej grzechów połkniesz, tym szybciej przypomnisz sobie, dlaczego tu umarłeś.”"
                : "Głupiec przechyla głowę w milczeniu. Przez chwilę słyszysz w oddali cichy trzask płonącego drewna.\n\n" +
                  "„Ludzie zawsze widzą swoje twarze w cudzych baśniach, Wędrowcze. Obsesja, Głód, Chciwość... to tylko lustra z papieru. Albo spowiedź, której nie zdążyłeś dokończyć za życia.”"),
            choices: [{ label: "Zakończ rozmowę", onClick: closeModal }]
          })
      },
      {
        label: hasBook2
          ? "„Co czeka za pieczęcią Księgi III i pozostałych tomów?”"
          : "„Czego mam się spodziewać w Księdze II — Jaś i Małgosia?”",
        onClick: () =>
          openModal({
            title: hasBook2 ? "Rozmowa z Głupcem — Kolejne Akty" : "Rozmowa z Głupcem — Drugi Grzech",
            rightPortrait: "foolProlog",
            rightName: "Głupiec",
            body: hasBook2
              ? "„Dwie Kule to dopiero preludium. Za nimi śpią jeszcze: Chciwość Kopciuszka w popiele spalonego zamku, Zazdrość luster Śnieżki, stuletni Gniew Śpiącej Królewny, Apatia dworu Bestii i Pycha na południowym ołtarzu.\n\n" +
                "Każda kolejna księga będzie pamiętała rany i towarzyszy z poprzednich.”"
              : "„Idź do Północnej Galerii Skrzydła Zachodniego — okładka już ocieka melasą. W tamtym lesie nie ufaj słodyczy na mchu ani łzom dzieci. Głód potrafi skleić dwie dusze w jedno ciało.\n\n" +
                "A jeśli szukasz prawdy zamiast popiołu — poszukaj tej, która spłonęła jako pierwsza.”",
            choices: [{ label: "Zakończ rozmowę", onClick: closeModal }]
          })
      },
      {
        label: "„Opowiedz mi o Biurku Poświęcenia.”",
        onClick: () =>
          openModal({
            title: "Rozmowa z Głupcem — Waga Ofiary",
            rightPortrait: "foolProlog",
            rightName: "Głupiec",
            body:
              "„Waga obok mnie bierze to, co wyniosłeś z baśni — futerko, kieł, zdartą skórę, złoty okruch, popiół czy zakrwawiony widelec — i zamienia cudzą pamięć w lekkość twojego kroku.\n\n" +
              "Nic w tej Bibliotece nie znika. Wszystko tylko zmienia formę.”",
            choices: [{ label: "Zakończ rozmowę", onClick: closeModal }]
          })
      },
      {
        label: "Odejdź bez słowa",
        onClick: closeModal
      }
    ];

    openModal({
      title: hasBook2 ? "Rozmowa z Głupcem — Dwie Pieczęcie" : "Rozmowa z Głupcem",
      rightPortrait: "foolProlog",
      rightName: "Głupiec",
      body: `„${openingLine}”`,
      choices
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

    if (near.type === "dungeon") {
      openDungeonModal();
      return;
    }

    if (near.type === "book") {
      const b = near.target;
      b.discovered = true;
      updateHud();

      if (isBookCompleted(b)) {
        activeBubble = {
          x: b.x,
          y: b.y - 68,
          text: "Ta księga została już ukończona i zamknięta. Jej grzech spoczywa w twojej Kuli.",
          speaker: b.title
        };
      } else if (isBookActive(b)) {
        const isBook2 = b.id === "hansel";
        openModal({
          title: `${b.title}`,
          body: b.description,
          choices: [
            {
              label: isBook2 ? "Otwórz księgę i wejdź w Bagna Melasy" : "Otwórz księgę i wejdź w Las Nieczystości",
              style: "crimson",
              onClick: () => {
                closeModal();
                if (isBook2) enterBook2Scene();
                else enterForest();
              }
            },
            { label: "Zamknij okładkę i zostań w Bibliotece", onClick: closeModal }
          ]
        });
      } else {
        activeBubble = { x: b.x, y: b.y - 68, text: b.whisper, speaker: b.title };
      }
    }
  }

  // Pre-render wysokoszczegółowej, klimatycznej architektury i mebli Biblioteki
  function buildLibraryAssets() {
    const rng = createRng(0xb1b17026);
    const OUT = "#08060d";

    // Pomocnik do ręcznie pikselowanych rekwizytów bibliotecznych (świeczniki, stosy ksiąg)
    function renderLibAscii(rows, palMap, scale = 3) {
      const h = rows.length;
      const w = rows[0].length;
      return buildPixelGridSprite(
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
        OUT,
        scale
      );
    }

    // 1. Całe statyczne tło Biblioteki (2880x1280)
    const bg = document.createElement("canvas");
    bg.width = LIB_W;
    bg.height = LIB_H;
    const g = bg.getContext("2d");
    g.imageSmoothingEnabled = false;
    const r = (x, y, w, h, c) => {
      g.fillStyle = c;
      g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };

    // Pomocnik: pajęczyna pikselowa w narożniku (dirX/dirY: 1 lub -1)
    function drawCobweb(targetCtx, cx, cy, size, dirX = 1, dirY = 1) {
      targetCtx.fillStyle = "rgba(182, 192, 184, 0.24)";
      for (let i = 0; i <= size; i += 2) {
        targetCtx.fillRect(Math.round(cx + i * dirX), Math.round(cy + Math.floor(i * 0.28) * dirY), 2, 2);
        targetCtx.fillRect(Math.round(cx + Math.floor(i * 0.28) * dirX), Math.round(cy + i * dirY), 2, 2);
        targetCtx.fillRect(Math.round(cx + Math.floor(i * 0.72) * dirX), Math.round(cy + Math.floor(i * 0.72) * dirY), 2, 2);
      }
      targetCtx.fillStyle = "rgba(155, 168, 158, 0.16)";
      for (let ring = 8; ring <= size; ring += 8) {
        for (let step = 0; step <= ring; step += 3) {
          const rx = Math.round(cx + step * dirX);
          const ry = Math.round(cy + (ring - step) * dirY);
          targetCtx.fillRect(rx, ry, 2, 2);
        }
      }
    }

    // Pomocnik: kępka zielonkawej pleśni i drobnych grzybków rozkładu
    function drawMoldPatch(targetCtx, cx, cy, radius, seedRng, withMushrooms = true) {
      const mCols = ["rgba(22, 39, 27, 0.72)", "rgba(33, 56, 37, 0.65)", "rgba(48, 74, 47, 0.55)", "rgba(18, 28, 22, 0.75)"];
      const count = Math.max(6, Math.floor(radius * 0.9));
      for (let i = 0; i < count; i++) {
        const ang = seedRng() * Math.PI * 2;
        const dist = Math.sqrt(seedRng()) * radius;
        const mx = Math.round(cx + Math.cos(ang) * dist);
        const my = Math.round(cy + Math.sin(ang) * dist * 0.72);
        const mw = 4 + Math.floor(seedRng() * 10);
        const mh = 3 + Math.floor(seedRng() * 7);
        targetCtx.fillStyle = mCols[Math.floor(seedRng() * mCols.length)];
        targetCtx.fillRect(mx, my, mw, mh);
      }
      if (withMushrooms && seedRng() < 0.75) {
        const shrooms = 1 + Math.floor(seedRng() * 3);
        for (let k = 0; k < shrooms; k++) {
          const sx = Math.round(cx + (seedRng() - 0.5) * radius * 0.9);
          const sy = Math.round(cy + (seedRng() - 0.5) * radius * 0.55);
          targetCtx.fillStyle = "#0b0c0c";
          targetCtx.fillRect(sx - 2, sy - 5, 8, 8);
          targetCtx.fillStyle = "#8a8576";
          targetCtx.fillRect(sx + 1, sy - 1, 2, 4);
          targetCtx.fillStyle = k % 2 === 0 ? "#667858" : "#9c947c";
          targetCtx.fillRect(sx - 1, sy - 4, 6, 3);
          targetCtx.fillStyle = "#c7bfa8";
          targetCtx.fillRect(sx, sy - 4, 3, 1);
        }
      }
    }

    // Podłoga z gnijących, spęczniałych i spróchniałych dębowych desek
    const plankTones = ["#161517", "#1a191a", "#141615", "#1d1b1c", "#171a17", "#121314", "#1b1718"];
    r(0, 240, LIB_W, LIB_H - 240, "#101112");
    for (let y = 248, rowIdx = 0; y < LIB_H; y += 32, rowIdx++) {
      let x = rowIdx % 2 === 0 ? 0 : -64;
      while (x < LIB_W) {
        const pw = 128 + Math.floor(rng() * 3) * 32;
        const tone = plankTones[Math.floor(rng() * plankTones.length)];
        r(x, y, pw, 30, tone);
        // Zbutwiała krawędź i wilgotny cień między deskami
        r(x + 2, y, pw - 2, 2, "rgba(180, 198, 165, 0.025)");
        r(x + 2, y + 26, pw - 2, 4, "rgba(0, 0, 0, 0.28)");
        // Ciemne słoje i pęknięcia wilgotnego drewna
        const g1 = 6 + Math.floor(rng() * 5);
        const g2 = 16 + Math.floor(rng() * 6);
        r(x + 10, y + g1, pw - 24, 2, "rgba(175, 194, 160, 0.025)");
        r(x + 22, y + g1 + 4, Math.max(16, pw - 54), 2, "rgba(0, 0, 0, 0.16)");
        r(x + 14, y + g2, pw - 34, 2, "rgba(0, 0, 0, 0.22)");
        // Zbutwiały sęk lub zielonkawy nalot pleśni na desce
        if (rng() < 0.28 && pw >= 128) {
          const kx = x + 28 + Math.floor(rng() * (pw - 64));
          const ky = y + 9 + Math.floor(rng() * 10);
          r(kx, ky, 12, 7, "#0b0c0d");
          r(kx + 2, ky + 2, 7, 3, "#1f2920");
        }
        // Co któraś deska ma delikatne pęknięcie lub ciemniejszy sęk (bez czarnych prostokątnych dziur)
        if (rng() < 0.14 && pw >= 128 && y > 310 && y < LIB_H - 90) {
          const hx = x + 28 + Math.floor(rng() * (pw - 64));
          const hw = 16 + Math.floor(rng() * 18);
          r(hx, y + 13, hw, 2, "#0b0a0f");
          r(hx + 4, y + 15, Math.max(6, hw - 8), 2, "#0e0d12");
          r(hx + 2, y + 11, Math.max(4, hw - 6), 1, "rgba(180, 196, 165, 0.04)");
        }
        // Pionowe łączenie desek + zardzewiałe gwoździe
        r(x, y, 3, 32, "#09080c");
        r(x + 5, y + 5, 3, 3, "#2e1a16");
        r(x + 5, y + 22, 3, 3, "#2e1a16");
        r(x + pw - 7, y + 5, 3, 3, "#2e1a16");
        r(x + pw - 7, y + 22, 3, 3, "#2e1a16");
        x += pw;
      }
      r(0, y + 29, LIB_W, 3, "#09080c");
    }

    // Bogate plamy wilgoci i pleśni na deskach podłogi (z pominięciem głównych pasów dywanów)
    for (let i = 0; i < 36; i++) {
      const mx = 95 + rng() * (LIB_W - 190);
      const my = 290 + rng() * (LIB_H - 380);
      if ((my > 596 && my < 728) || (mx > 1352 && mx < 1528 && my < 1120)) continue;
      drawMoldPatch(g, mx, my, 16 + rng() * 26, rng, rng() < 0.42);
    }

    // Głęboki, wilgotny cień rzucany przez ściany na deski + zacieki pleśni przy listwach
    r(60, 268, LIB_W - 120, 22, "rgba(0,0,0,0.52)");
    r(60, 290, LIB_W - 120, 16, "rgba(14,24,16,0.28)");
    r(60, 270, 20, LIB_H - 318, "rgba(0,0,0,0.42)");
    r(LIB_W - 80, 270, 20, LIB_H - 318, "rgba(0,0,0,0.42)");

    // Postrzępione, wyblakłe i nadgniłe dywany (zaśniedziały haft, dziury po molach, plamy pleśni)
    function drawOrnateCarpet(x, y, w, h, vertical = false) {
      r(x - 4, y - 4, w + 8, h + 8, "rgba(0,0,0,0.5)");
      r(x, y, w, h, "#1c0b12");
      r(x + 4, y + 4, w - 8, h - 8, "#291119");
      r(x + 10, y + 10, w - 20, h - 20, "#33161f");
      // Faktura zmatowiałego, wilgotnego aksamitu
      for (let ty = y + 14; ty < y + h - 14; ty += 6) {
        r(x + 14, ty, w - 28, 2, "rgba(0,0,0,0.16)");
      }
      // Zaśniedziały, przygaszony brązowo-zielonkawy szlak zamiast jasnego złota
      r(x + 12, y + 12, w - 24, 4, "#756542");
      r(x + 12, y + h - 16, w - 24, 4, "#756542");
      r(x + 12, y + 12, 4, h - 24, "#756542");
      r(x + w - 16, y + 12, 4, h - 24, "#756542");
      r(x + 12, y + 12, w - 24, 2, "#8f7e56");
      r(x + 20, y + 20, w - 40, 2, "#4f422d");
      r(x + 20, y + h - 22, w - 40, 2, "#4f422d");
      r(x + 20, y + 20, 2, h - 40, "#4f422d");
      r(x + w - 22, y + 20, 2, h - 40, "#4f422d");

      // Wyblakły, częściowo zatarty deseń rombowy
      const drawDiamondMotif = (cx, cy) => {
        if (rng() < 0.22) return; // zatarte przez wilgoć fragmenty
        r(cx - 14, cy - 4, 28, 8, "#291019");
        r(cx - 4, cy - 14, 8, 28, "#291019");
        r(cx - 10, cy - 10, 20, 20, "#3f1c27");
        r(cx - 6, cy - 6, 12, 12, "#291019");
        r(cx - 4, cy - 4, 8, 8, "#6e5d3d");
        r(cx - 2, cy - 2, 4, 4, "#948358");
      };

      if (!vertical) {
        for (let cx = x + 56; cx < x + w - 56; cx += 72) {
          drawDiamondMotif(cx, y + Math.floor(h / 2));
        }
        // Postrzępione, częściowo wyrwane frędzle
        for (let fy = y + 6; fy < y + h - 6; fy += 8) {
          if (rng() > 0.28) {
            const fl = 5 + Math.floor(rng() * 7);
            r(x - fl, fy, fl, 4, "#6b5d3f");
          }
          if (rng() > 0.28) {
            const fr = 5 + Math.floor(rng() * 7);
            r(x + w, fy, fr, 4, "#6b5d3f");
          }
        }
      } else {
        for (let cy = y + 56; cy < y + h - 56; cy += 72) {
          drawDiamondMotif(x + Math.floor(w / 2), cy);
        }
        for (let fx = x + 6; fx < x + w - 6; fx += 8) {
          if (rng() > 0.25) {
            const fb = 5 + Math.floor(rng() * 7);
            r(fx, y + h, 4, fb, "#6b5d3f");
          }
        }
      }
    }
    drawOrnateCarpet(120, 608, LIB_W - 240, 108, false);
    drawOrnateCarpet(1364, 272, 152, 836, true);

    // Centralny medalion na skrzyżowaniu dywanów — czysty, bez plam i śmieci na tkaninie
    const mcx = 1440, mcy = 662;
    drawPixelHalo(g, mcx, mcy, 74, "#240e17");
    drawPixelHalo(g, mcx, mcy, 66, "#78663d");
    drawPixelHalo(g, mcx, mcy, 60, "#30131e");
    drawPixelHalo(g, mcx, mcy, 44, "#3d1926");
    drawPixelHalo(g, mcx, mcy, 38, "#8a7545");
    drawPixelHalo(g, mcx, mcy, 34, "#1d0c14");
    // Zatarty Żółty Znak
    r(mcx - 2, mcy - 24, 4, 48, "#b09551");
    r(mcx - 18, mcy - 10, 36, 4, "#b09551");
    r(mcx - 12, mcy + 8, 24, 4, "#967e42");
    r(mcx - 18, mcy - 18, 4, 10, "#856e39");
    r(mcx + 14, mcy - 18, 4, 10, "#856e39");
    r(mcx - 4, mcy - 4, 8, 8, "#cfa95b");

    // Krwawy ślad płatków prowadzący z krawędzi dywanu do Księgi I (zaczyna się już na deskach poniżej dywanu)
    const scarletTrail = [
      [485, 730], [440, 774], [405, 830], [385, 895], [350, 960]
    ];
    for (let i = 0; i < scarletTrail.length; i++) {
      const [tx, ty] = scarletTrail[i];
      r(tx - 6, ty - 2, 6, 4, "#7a1a2a");
      r(tx + 4, ty + 3, 5, 3, "#a82438");
      r(tx - 2, ty + 6, 4, 3, "#d44256");
    }

    // Zardzewiała, omszała Krata do podziemnego Lochu Biblioteki (Archiwum Południowe)
    const dgx = libDungeon.x - 42;
    const dgy = libDungeon.y - 22;
    drawMoldPatch(g, libDungeon.x - 36, libDungeon.y + 20, 20, rng, true);
    drawMoldPatch(g, libDungeon.x + 40, libDungeon.y - 16, 18, rng, false);
    r(dgx - 6, dgy - 6, 96, 56, "#18161a");
    r(dgx - 4, dgy - 4, 92, 52, "#29272b");
    r(dgx, dgy, 84, 44, "#050408");
    drawPixelHalo(g, libDungeon.x, libDungeon.y, 28, "rgba(122, 28, 44, 0.18)");
    for (let bx = dgx + 8; bx < dgx + 80; bx += 12) {
      r(bx, dgy, 4, 44, "#292226");
      r(bx, dgy, 2, 44, "#4a3833");
      // Zacieki rdzy i wilgotny mech na prętach
      r(bx, dgy + 8 + ((bx * 3) % 18), 4, 7, "#633223");
      if (bx % 24 === 8) r(bx - 1, dgy + 2, 5, 5, "#243b27");
    }
    r(dgx, dgy + 19, 84, 5, "#241d21");
    r(dgx, dgy + 19, 84, 2, "#5c3326");

    // Północna ściana z zawilgoconych, pękających kamiennych ciosów + zacieki pleśni
    r(0, 0, LIB_W, 250, "#0e0d12");
    const stoneTones = ["#15141a", "#19181e", "#121417", "#1a1c1d", "#161519", "#141817"];
    for (let sy = 14, sr = 0; sy < 240; sy += 24, sr++) {
      for (let sx = sr % 2 === 0 ? 0 : -28; sx < LIB_W; sx += 56) {
        const col = stoneTones[Math.floor(rng() * stoneTones.length)];
        r(sx + 2, sy + 2, 52, 20, col);
        r(sx + 2, sy + 2, 52, 2, "rgba(185,205,180,0.025)");
        r(sx + 2, sy + 20, 52, 2, "rgba(0,0,0,0.3)");
        // Okazjonalne pęknięcie ciosu i zaciek wilgoci
        if (rng() < 0.22) {
          r(sx + 14, sy + 4, 2, 14, "#09080c");
          r(sx + 16, sy + 12, 8, 2, "#09080c");
        }
        if (rng() < 0.16) {
          r(sx + 6, sy + 4, 26, 12, "rgba(24, 44, 29, 0.35)");
        }
      }
    }
    // Górny popękany gzyms i zbutwiała boazeria
    r(0, 0, LIB_W, 14, "#1c1a21");
    r(0, 12, LIB_W, 4, "#08070b");
    for (let dx = 12; dx < LIB_W; dx += 24) {
      if (rng() > 0.16) r(dx, 14, 12, 4, "#17151c");
    }
    r(0, 238, LIB_W, 32, "#1f1b1f");
    r(0, 238, LIB_W, 4, "#332e33");
    r(0, 242, LIB_W, 2, "#0d0b0f");
    r(0, 266, LIB_W, 4, "#09080b");
    for (let px = 68; px < LIB_W - 68; px += 44) {
      r(px, 246, 36, 18, "#141216");
      r(px + 2, 248, 32, 14, rng() < 0.2 ? "#19241b" : "#221e23");
      r(px + 4, 250, 28, 2, "#302b33");
      if (rng() < 0.24) {
        r(px + 14, 246, 2, 18, "#08070a");
      }
    }

    // Sekcje ściany: popękane pilastry, zbite witraże z kałużami na podłodze, zbutwiałe regały, bluszcz i pajęczyny
    let shelfCounter = 0;
    let secIndex = 0;
    for (const sec of libWallSections) {
      const x = sec.x;
      secIndex++;

      // Spękany kamienny pilaster z wilgotnymi zaciekami i pnączami
      r(x - 14, 14, 28, 226, "#18171d");
      r(x - 10, 14, 6, 226, "#222129");
      r(x - 2, 14, 4, 226, "#100f14");
      r(x + 6, 14, 6, 226, "#121414");
      r(x - 18, 14, 36, 10, "#24222b");
      r(x - 18, 228, 36, 12, "#1f241f");
      // Zacieki zgnilizny spływające w dół pilastra
      r(x - 8, 24, 5, 64 + (secIndex % 3) * 32, "rgba(22, 42, 26, 0.5)");
      r(x + 2, 160, 6, 68, "rgba(26, 48, 30, 0.48)");
      // Pęknięcie pilastra
      r(x - 12, 86, 16, 2, "#08070a");
      r(x - 4, 88, 10, 2, "#08070a");
      // Pajęczyna przy głowicy pilastra
      drawCobweb(g, x + 14, 24, 24, 1, 1);

      if (sec.type === "window") {
        const wx = x + 64;
        const wy = 22;
        // Ostrołukowa, spękana kamienna rama okna
        r(wx - 10, wy + 34, 148, 174, "#1d1b24");
        r(wx - 2, wy + 18, 132, 24, "#1d1b24");
        r(wx + 12, wy + 6, 104, 18, "#1d1b24");
        r(wx + 30, wy - 2, 68, 14, "#1d1b24");
        r(wx + 52, wy - 6, 24, 14, "#2d2a36");
        // Wewnętrzna głęboka rama
        r(wx - 4, wy + 36, 136, 168, "#0c0b12");
        r(wx + 4, wy + 20, 120, 22, "#0c0b12");
        r(wx + 18, wy + 10, 92, 16, "#0c0b12");
        r(wx + 36, wy + 2, 56, 12, "#0c0b12");

        // Brudne, chorobliwe nocne witraże (chłodna, zgniło-księżycowa poświata)
        r(wx + 4, wy + 38, 120, 162, "#142129");
        r(wx + 10, wy + 22, 108, 174, "#1a2b33");
        r(wx + 22, wy + 12, 84, 120, "#213840");
        r(wx + 38, wy + 6, 52, 64, "#2b4a52");
        r(wx + 16, wy + 44, 96, 84, "#233c42");
        drawPixelHalo(g, wx + 64, wy + 32, 16, "#395e61");
        drawPixelHalo(g, wx + 64, wy + 32, 8, "#59827f");
        // Ołowiane szprosy
        r(wx + 62, wy + 4, 4, 198, "#0c0b12");
        r(wx + 32, wy + 22, 3, 180, "#12111a");
        r(wx + 93, wy + 22, 3, 180, "#12111a");
        r(wx + 4, wy + 90, 120, 4, "#0c0b12");
        r(wx + 4, wy + 144, 120, 4, "#0c0b12");

        // Wybite kwatery szyby z ciemną pustką i ostrymi odłamkami szkła!
        r(wx + 35, wy + 94, 27, 46, "#07070c");
        r(wx + 35, wy + 94, 10, 8, "#29464d");
        r(wx + 52, wy + 130, 10, 10, "#29464d");
        if (secIndex % 4 === 0) {
          r(wx + 66, wy + 148, 27, 46, "#07070c");
          r(wx + 82, wy + 148, 11, 10, "#29464d");
        }
        // Zwisające z góry zgniłe pnącza i pajęczyny w oknie
        r(wx + 16, wy + 34, 4, 54, "#1a301e");
        r(wx + 20, wy + 42, 4, 34, "#244028");
        r(wx + 102, wy + 36, 4, 44, "#1a301e");
        drawCobweb(g, wx + 4, wy + 38, 22, 1, 1);
        drawCobweb(g, wx + 124, wy + 38, 22, -1, 1);

        // Omszały parapet z zaciekami wody deszczowej
        r(wx - 14, wy + 202, 156, 10, "#27252e");
        r(wx - 14, wy + 202, 156, 3, "#3b3842");
        r(wx + 10, wy + 202, 42, 5, "#1f3623");
        r(wx + 96, wy + 203, 30, 5, "#1f3623");
        r(wx - 14, wy + 212, 156, 4, "#0a090d");

        // Chore, zielonkawo-sine smugi światła księżycowego na podłodze + wilgotna kałuża pod rozbitym oknem!
        for (let step = 0; step < 34; step++) {
          const sy = 272 + step * 4;
          const sx = wx + 8 + Math.round(step * 1.35);
          const alpha = Math.max(0.01, 0.065 * (1 - step / 36));
          const col = `rgba(116, 168, 164, ${alpha.toFixed(3)})`;
          r(sx, sy, 48, 4, col);
          r(sx + 56, sy, 48, 4, col);
        }
      } else {
        const sx = x + 16;
        const sy = 18;
        // Zawilgocona, zbutwiała zabudowa regału ściennego
        r(sx - 6, sy, 256, 12, "#2f2326");
        r(sx - 6, sy, 256, 3, "#453639");
        r(sx - 4, sy + 12, 252, 4, "#0b090c");
        r(sx, sy + 14, 244, 210, "#1f181c");
        r(sx + 8, sy + 16, 228, 200, "#0e0b0f");
        r(sx + 2, sy + 14, 4, 208, "#2e2328");
        r(sx + 238, sy + 14, 4, 208, "#2e2328");
        drawShelfRowsToCtx(g, sx + 8, sy + 6, sec.rows, 52, 46, 228);

        // Plamy pleśni i zwisające pajęczyny na regale ściennym
        drawCobweb(g, sx + 8, sy + 16, 24, 1, 1);
        drawCobweb(g, sx + 236, sy + 16, 22, -1, 1);
        drawMoldPatch(g, sx + 26, sy + 206, 18, rng, false);
        drawMoldPatch(g, sx + 216, sy + 196, 16, rng, false);
        // Ciemny zaciek z sufitu po grzbietach ksiąg
        r(sx + 92 + (shelfCounter % 3) * 32, sy + 14, 14, 118, "rgba(14, 26, 17, 0.42)");

        // Nadgniła drabinka biblioteczna (z brakującym szczebelkiem!) oparta o co drugi regał
        if (shelfCounter % 2 === 1) {
          const lx = sx + 178;
          r(lx - 2, sy + 20, 32, 206, "rgba(0,0,0,0.28)");
          r(lx, sy + 16, 5, 210, "#3b2c25");
          r(lx + 1, sy + 16, 2, 210, "#523e35");
          r(lx + 24, sy + 16, 5, 210, "#3b2c25");
          r(lx + 25, sy + 16, 2, 210, "#523e35");
          for (let ry = sy + 32, rung = 0; ry < sy + 218; ry += 22, rung++) {
            if (rung === 4) {
              // Złamany szczebel!
              r(lx + 4, ry, 7, 4, "#30231d");
              r(lx + 19, ry + 2, 6, 3, "#30231d");
              continue;
            }
            r(lx + 4, ry, 21, 4, "#30231d");
            r(lx + 4, ry, 21, 2, "#4a372e");
          }
        }
        shelfCounter++;
      }

      // Zardzewiały kinkiet ścienny — co trzecia świeca wygasła, reszta tli się słabym, chorym światłem
      const cx = x;
      const cy = 158;
      const lit = secIndex % 3 !== 0;
      if (lit) {
        drawPixelHalo(g, cx, cy - 12, 42, "rgba(214, 162, 74, 0.045)");
        drawPixelHalo(g, cx, cy - 13, 24, "rgba(232, 180, 88, 0.07)");
        drawPixelHalo(g, cx, cy - 14, 12, "rgba(247, 206, 118, 0.14)");
      }
      r(cx - 6, cy + 4, 12, 22, "#19151c");
      r(cx - 9, cy, 18, 5, "#5e4a30");
      r(cx - 9, cy, 18, 2, "#7d6442");
      r(cx - 4, cy + 5, 8, 14, "#473724");
      // Skapujący wosk
      r(cx - 5, cy + 2, 2, 10, "#bdb39e");
      r(cx - 3, cy - (lit ? 10 : 6), 6, lit ? 10 : 6, "#cfc5b0");
      if (lit) {
        r(cx - 3, cy - 16, 6, 6, "#e6ad49");
        r(cx - 2, cy - 18, 4, 5, "#fae49b");
      } else {
        // Wygasły knot i smużka szarego dymu
        r(cx - 1, cy - 9, 2, 3, "#120f14");
        r(cx - 1, cy - 16, 2, 6, "rgba(150, 162, 158, 0.25)");
        r(cx + 1, cy - 22, 2, 6, "rgba(150, 162, 158, 0.16)");
      }
    }

    // Mury boczne i południowy — zawilgocone, popękane z nalotem pleśni
    const drawBorderWall = (wx, wy, ww, wh) => {
      r(wx, wy, ww, wh, "#0c0b10");
      for (let by = wy; by < wy + wh; by += 28) {
        for (let bx = wx; bx < wx + ww; bx += 28) {
          r(bx + 2, by + 2, Math.min(24, wx + ww - bx - 2), Math.min(24, wy + wh - by - 2), (bx + by) % 56 === 0 ? "#141817" : "#15141a");
        }
      }
    };
    drawBorderWall(0, 0, 60, LIB_H);
    drawBorderWall(LIB_W - 60, 0, 60, LIB_H);
    drawBorderWall(0, LIB_H - 48, LIB_W, 48);
    r(60, 270, 4, LIB_H - 318, "#252928");
    r(LIB_W - 64, 270, 4, LIB_H - 318, "#252928");
    r(60, LIB_H - 52, LIB_W - 120, 4, "#252928");

    // Pełne prostokąty rysowania (AABB) wszystkich stałych mebli i dywanów — gwarancja ZERO nakładania i ucinania!
    const boxOverlap = (a, b, pad = 4) =>
      a.x - pad < b.x + b.w && a.x + a.w + pad > b.x && a.y - pad < b.y + b.h && a.y + a.h + pad > b.y;

    const libStaticBoxes = [
      // Dywany (poziomy i pionowy)
      { x: 110, y: 600, w: LIB_W - 220, h: 124 },
      { x: 1356, y: 268, w: 168, h: 852 },
      // Wolnostojące regały (pełny obrys z 3D blatem, prawym bokiem i cieniem)
      ...libBookshelves.map((s) => ({ x: s.x - 12, y: s.y + s.h - s.tall - 22, w: s.w + 38, h: s.tall + 34 })),
      // Pulpity z księgami
      ...libBooks.map((b) => ({ x: b.x - 40, y: b.y - 86, w: 80, h: 102 })),
      // Biurko Poświęcenia, Głupiec i Krata Lochu
      { x: libDesk.x - 82, y: libDesk.y - 82, w: 164, h: 120 },
      { x: libFool.x - 46, y: libFool.y - 72, w: 92, h: 108 },
      { x: libDungeon.x - 52, y: libDungeon.y - 32, w: 104, h: 66 },
      // Wolnostojące świeczniki
      { x: 960 - 30, y: 560 - 76, w: 60, h: 88 },
      { x: 1920 - 30, y: 560 - 76, w: 60, h: 88 },
      { x: 960 - 30, y: 760 - 76, w: 60, h: 88 },
      { x: 1920 - 30, y: 760 - 76, w: 60, h: 88 },
      { x: 1320 - 30, y: 1090 - 76, w: 60, h: 88 },
      { x: 1560 - 30, y: 1090 - 76, w: 60, h: 88 }
    ];

    // 14 zróżnicowanych, trójwymiarowych stosów zamkniętych ksiąg ustawionych CZYSTO obok regałów (zero ucinania!)
    const rawFloorStacks = [
      // Przy regałach ściennych (otwarte miejsca pod północną ścianą)
      { x: 170, y: 320, variant: 4 },
      { x: 1855, y: 320, variant: 2 },
      // Przy wolnostojących regałach Skrzydła Zachodniego (x: 220..480 i 580..840)
      { x: 172, y: 472, variant: 0 },
      { x: 534, y: 472, variant: 3 },
      { x: 896, y: 472, variant: 1 },
      { x: 172, y: 872, variant: 2 },
      { x: 534, y: 872, variant: 5 },
      { x: 896, y: 872, variant: 6 },
      // Przy wolnostojących regałach Nawy Głównej (x: 1020..1260 i 1620..1860)
      { x: 974, y: 912, variant: 3 },
      { x: 1316, y: 912, variant: 0 },
      { x: 1572, y: 912, variant: 2 },
      { x: 1916, y: 912, variant: 4 },
      // Przy wolnostojących regałach Skrzydła Wschodniego (x: 2040..2300 i 2400..2660)
      { x: 1992, y: 472, variant: 6 },
      { x: 2716, y: 472, variant: 5 }
    ];
    const placedPropBoxes = [];
    const floorStacks = [];
    for (const st of rawFloorStacks) {
      const box = { x: st.x - 30, y: st.y - 48, w: 62, h: 56 };
      if (libStaticBoxes.some((b) => boxOverlap(box, b, 2))) continue;
      if (placedPropBoxes.some((b) => boxOverlap(box, b, 6))) continue;
      placedPropBoxes.push(box);
      floorStacks.push(st);
    }

    // Wyważona liczba detali skupionych wokół regałów z pełnym sprawdzeniem AABB (zero nakładania!)
    const rawPaperSpots = [
      // Pod regałami przy ścianie północnej
      [96, 294], [244, 294], [1105, 294], [1768, 294], [1928, 294], [2335, 294], [2485, 294],
      // Wokół górnych regałów Skrzydła Zachodniego
      [252, 502], [430, 502], [516, 400], [608, 502], [798, 502], [898, 396],
      // Wokół dolnych regałów Skrzydła Zachodniego
      [252, 902], [434, 902], [516, 804], [612, 902], [792, 902], [898, 800],
      // Wokół regałów Nawy Głównej
      [1046, 942], [1202, 942], [1306, 838], [1642, 942], [1798, 942], [1906, 838],
      // Wokół górnych i dolnych regałów Skrzydła Wschodniego
      [2064, 502], [2252, 502], [2344, 470], [2424, 502], [2612, 502],
      [2064, 902], [2248, 902], [2428, 902], [2612, 902]
    ];
    const paperSpots = [];
    for (const [px, py] of rawPaperSpots) {
      const box = { x: px - 2, y: py - 4, w: 32, h: 26 };
      if (libStaticBoxes.some((b) => boxOverlap(box, b, 4))) continue;
      if (placedPropBoxes.some((b) => boxOverlap(box, b, 10))) continue;
      placedPropBoxes.push(box);
      paperSpots.push([px, py]);
    }
    for (let i = 0; i < paperSpots.length; i++) {
      const [px, py] = paperSpots[i];
      const kind = i % 10;
      if (kind === 0) {
        // Zaklejona koperta / list z woskową pieczęcią
        r(px + 2, py + 3, 22, 14, "rgba(0,0,0,0.44)");
        r(px, py, 22, 14, "#8a7f68");
        r(px + 2, py + 2, 18, 10, "#aba086");
        r(px + 2, py + 2, 18, 2, "#c2b699");
        r(px + 4, py + 4, 4, 2, "#736954");
        r(px + 14, py + 4, 4, 2, "#736954");
        r(px + 8, py + 6, 6, 5, i % 2 === 0 ? "#8c2333" : "#9c7c32");
        r(px + 9, py + 7, 3, 2, i % 2 === 0 ? "#bd3a4e" : "#cfb05b");
      } else if (kind === 1) {
        // Zamknięta księga 3D leżąca grzbietem do przodu (orientacja pozioma ze złotymi prążkami)
        r(px + 2, py + 10, 26, 9, "rgba(0,0,0,0.46)");
        r(px + 3, py, 22, 3, "#5d8254");
        r(px + 2, py + 3, 22, 4, "#44613d");
        r(px, py + 7, 22, 3, "#44613d");
        r(px + 8, py + 3, 6, 3, "#c9a555");
        r(px, py + 10, 22, 6, "#2c4027");
        r(px + 1, py + 11, 20, 2, "#3c5736");
        r(px + 4, py + 10, 2, 6, "#cfa959");
        r(px + 16, py + 10, 2, 6, "#cfa959");
        r(px + 22, py + 6, 4, 9, "#dcd0b4");
        r(px + 23, py + 7, 2, 7, "#b5a78b");
      } else if (kind === 2) {
        // Przewiązany wstążką zwój pergaminu z wystającymi końcówkami
        r(px + 2, py + 3, 24, 10, "rgba(0,0,0,0.45)");
        r(px, py + 1, 4, 8, "#6e6552");
        r(px + 20, py + 1, 4, 8, "#6e6552");
        r(px + 2, py, 20, 9, "#998f76");
        r(px + 2, py, 20, 3, "#b8ad91");
        r(px + 10, py, 4, 9, "#6e2636");
        r(px + 11, py + 8, 2, 4, "#8c3346");
        r(px + 13, py + 8, 2, 3, "#6e2636");
      } else if (kind === 3) {
        // Kartka pergaminu + przewrócony kałamarz i gęsie pióro
        r(px + 2, py + 2, 18, 14, "rgba(0,0,0,0.4)");
        r(px, py, 18, 14, "#968c74");
        r(px + 2, py + 2, 14, 10, "#aba187");
        r(px + 4, py + 4, 9, 2, "#3f3830");
        r(px + 4, py + 8, 6, 2, "#3f3830");
        r(px + 19, py + 4, 6, 7, "#242938");
        r(px + 20, py + 2, 4, 2, "#4a536b");
        r(px + 15, py - 3, 3, 3, "#d9d2c3");
        r(px + 17, py - 1, 3, 3, "#bfb7a6");
        r(px + 19, py + 1, 2, 3, "#8a8274");
      } else if (kind === 4) {
        // Podarta, nadpalona mapa / schemat z czerwonym znakiem
        r(px + 2, py + 2, 22, 16, "rgba(0,0,0,0.44)");
        r(px, py, 20, 15, "#8f8368");
        r(px + 2, py + 2, 16, 11, "#a69879");
        r(px + 16, py + 11, 5, 5, "#241d1a");
        r(px + 4, py + 6, 10, 2, "#594e3e");
        r(px + 8, py + 3, 2, 8, "#594e3e");
        r(px + 11, py + 4, 4, 4, "#8c2b3b");
      } else if (kind === 5) {
        // Dwie rozsunięte kartki pergaminu
        r(px + 2, py + 2, 15, 11, "rgba(0,0,0,0.4)");
        r(px, py, 15, 11, "#827a66");
        r(px + 2, py + 2, 11, 7, "#968d76");
        r(px + 11, py + 7, 16, 11, "rgba(0,0,0,0.4)");
        r(px + 9, py + 5, 16, 11, "#998f78");
        r(px + 11, py + 7, 12, 7, "#b0a58b");
        r(px + 13, py + 9, 8, 2, "#4d4539");
      } else if (kind === 6) {
        // Zamknięta, ciepła skórzana księga 3D w orientacji pionowej (grzbiet z lewej, jasne kartki z przodu)
        r(px + 3, py + 11, 24, 9, "rgba(0,0,0,0.45)");
        const cTop = i % 2 === 0 ? "#8a3646" : "#3d6685";
        const cHi = i % 2 === 0 ? "#ab485a" : "#5284a8";
        const cSh = i % 2 === 0 ? "#59202b" : "#274359";
        r(px + 4, py, 20, 3, cHi);
        r(px + 2, py + 3, 20, 4, cTop);
        r(px, py + 7, 20, 4, cTop);
        r(px + 8, py + 4, 6, 3, "#d4ae5e");
        r(px, py + 11, 20, 5, "#dfd3b8");
        r(px, py + 11, 20, 1, cSh);
        r(px, py + 15, 20, 1, cSh);
        r(px + 2, py + 13, 16, 1, "#b5a78d");
        r(px + 9, py + 11, 3, 5, "#d4ae5e");
        r(px + 20, py + 7, 4, 8, cSh);
      } else if (kind === 7) {
        // Pognieciona notatka ze szpilką i okruchem wosku
        r(px + 2, py + 2, 16, 15, "rgba(0,0,0,0.42)");
        r(px + 1, py, 14, 14, "#8c826b");
        r(px + 3, py + 2, 10, 10, "#a69b80");
        r(px + 10, py + 1, 5, 4, "#6e6552");
        r(px + 5, py + 5, 6, 2, "#474036");
        r(px + 5, py + 8, 5, 2, "#474036");
        r(px + 16, py + 10, 4, 3, "#7a2330");
      } else if (kind === 8) {
        // Przewrócony mosiężny świecznik z zastygłą kałużą wosku i złamaną świecą
        r(px + 1, py + 5, 24, 9, "rgba(0,0,0,0.44)");
        r(px, py + 2, 5, 9, "#99763b"); // podstawa świecznika na boku
        r(px + 1, py + 3, 3, 7, "#cfa557");
        r(px + 5, py + 5, 8, 3, "#b58d45"); // trzon
        r(px + 13, py + 4, 8, 5, "#e3d9c3"); // leżąca świeca
        r(px + 13, py + 4, 8, 2, "#f5ecd9");
        r(px + 20, py + 6, 6, 4, "#cfc4ab"); // zastygły wosk
        r(px + 21, py + 5, 2, 1, "#2b2520"); // spalony knot
      } else {
        // Dwa skrzyżowane, związane rzemieniem zwoje pergaminu
        r(px + 2, py + 6, 24, 10, "rgba(0,0,0,0.44)");
        r(px, py + 4, 22, 6, "#8c826b");
        r(px + 1, py + 4, 20, 2, "#aba086");
        r(px + 4, py, 20, 6, "#a69b80");
        r(px + 5, py, 18, 2, "#c4b89b");
        r(px + 11, py, 4, 10, "#5e3627"); // skórzany rzemień
        r(px + 12, py + 2, 2, 6, "#854f3a");
      }
    }

    // 2. Pre-render wolnostojących regałów w perspektywie 3/4 (widoczny blat górny, boczna głębia, wgłębione półki 3D)
    for (const s of libBookshelves) {
      const topDepth = 14;
      const sideDepth = 8;
      const cw = s.w + 24 + sideDepth;
      const ch = s.tall + 24 + topDepth;
      const sc = document.createElement("canvas");
      sc.width = cw;
      sc.height = ch;
      const sg = sc.getContext("2d");
      sg.imageSmoothingEnabled = false;
      const sr = (x, y, w, h, c) => {
        sg.fillStyle = c;
        sg.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      };

      // Cień rzucany na podłogę z przesunięciem 3D (w prawo i w dół)
      sr(8, topDepth + s.tall - 2, s.w + 18 + sideDepth, 20, "rgba(0,0,0,0.52)");
      sr(14, topDepth + s.tall + 12, s.w + 12 + sideDepth, 8, "rgba(0,0,0,0.28)");

      // Zewnętrzny obrys 3D bryły regału (przód + górny blat + prawy bok)
      sr(8, topDepth + 2, s.w + 4 + sideDepth, s.tall + 4, OUT);

      // Górna płaszczyzna blatu 3D (widoczna z góry w perspektywie 3/4)
      for (let ty = 0; ty < topDepth; ty++) {
        const shift = Math.round(((topDepth - ty) / topDepth) * sideDepth);
        const col = ty < 3 ? "#4a3840" : ty < 9 ? "#3a2c33" : "#2f2329";
        sr(6 + shift, ty + 1, s.w + 10, 1, OUT);
        sr(7 + shift, ty + 2, s.w + 8, 1, col);
      }
      // Słoje i kurz na górnym blacie regału
      sr(16, 4, s.w - 10, 2, "rgba(255, 240, 220, 0.06)");
      sr(24, 9, s.w - 28, 2, "rgba(0, 0, 0, 0.2)");

      // Prawa boczna ściana regału (głębia 3D w cieniu!)
      for (let sy = 0; sy < s.tall; sy++) {
        sr(10 + s.w, topDepth + 6 + sy, sideDepth, 1, sy < 10 ? "#1f171c" : "#161114");
      }
      sr(10 + s.w, topDepth + 8, 2, s.tall - 4, "#2b2026");
      sr(10 + s.w + sideDepth - 2, topDepth + 8, 2, s.tall - 4, "#0b080c");

      // Przednia fasada regału
      sr(10, topDepth + 8, s.w, s.tall - 4, "#21191e");
      sr(18, topDepth + 16, s.w - 16, s.tall - 22, "#0b080d");
      // Wewnętrzne boczne ścianki wnęki (dodatkowa głębia 3D w środku półek!)
      sr(18, topDepth + 16, 4, s.tall - 22, "#191217");
      sr(18 + s.w - 20, topDepth + 16, 4, s.tall - 22, "#140e12");

      // Zawilgocone pilastry regału
      sr(12, topDepth + 14, 5, s.tall - 18, "#30252b");
      sr(12, topDepth + 14, 2, s.tall - 18, "#45363e");
      sr(10 + s.w - 7, topDepth + 14, 5, s.tall - 18, "#30252b");
      sr(10 + s.w - 7, topDepth + 14, 2, s.tall - 18, "#45363e");

      // Rzeźbiony górny gzyms (przednia krawędź blatu)
      sr(4, topDepth + 2, s.w + 12, 13, OUT);
      sr(6, topDepth + 4, s.w + 8, 10, "#382a30");
      sr(6, topDepth + 4, s.w + 8, 3, "#54414a");
      for (let dx = 12; dx < s.w + 4; dx += 12) {
        if (rng() > 0.22) sr(dx, topDepth + 14, 6, 3, "#261c21");
      }
      // Zaśniedziała, zieleniejąca tabliczka mosiężna
      const mx = Math.floor((s.w + 20) / 2);
      sr(mx - 18, topDepth + 5, 36, 8, "#4f472c");
      sr(mx - 16, topDepth + 6, 32, 6, "#786c43");
      sr(mx - 12, topDepth + 8, 24, 2, "#384534");
      // Omszały dolny cokół
      sr(8, topDepth + s.tall - 6, s.w + 4, 10, "#261e22");
      sr(10, topDepth + s.tall - 6, s.w, 2, "#423d39");

      drawShelfRowsToCtx(sg, 18, topDepth + 4, s.rows, 52, 44, s.w - 16);

      // Głębokie cienie pod każdą półką i górnym gzymsem (wzmacniają efekt 3D wnęk!)
      sr(18, topDepth + 16, s.w - 16, 6, "rgba(0, 0, 0, 0.45)");
      for (let rIdx = 0; rIdx < 3; rIdx++) {
        const shelfTopY = topDepth + 4 + (rIdx + 1) * 52;
        sr(18, shelfTopY - 2, s.w - 16, 2, "#4f3e46"); // jasna górna krawędź półki 3D
        sr(18, shelfTopY + 6, s.w - 16, 5, "rgba(0, 0, 0, 0.42)"); // cień rzucany w dół
      }

      // Pajęczyny i nalot pleśni na wolnostojących regałach
      drawCobweb(sg, 18, topDepth + 16, 22, 1, 1);
      drawCobweb(sg, s.w + 2, topDepth + 16, 20, -1, 1);
      drawMoldPatch(sg, 28, topDepth + s.tall - 10, 16, rng, false);
      drawMoldPatch(sg, s.w - 12, topDepth + s.tall - 8, 14, rng, false);
      sr(12, topDepth + 24, 5, 42 + Math.floor(rng() * 50), "rgba(26, 48, 30, 0.5)");
      sr(10 + s.w - 7, topDepth + 90, 5, 60, "rgba(26, 48, 30, 0.45)");

      s.canvas = sc;
      s.topDepth = topDepth;
    }

    // 3. Ręcznie pikselowane wolnostojące kute świeczniki oraz 7 RÓŻNYCH, trójwymiarowych stosów ksiąg na podłodze!
    const CANDELABRA_ART = [
      "......f.......",
      ".....fF.......",
      ".f...ww...f...",
      "fF...ww..fF...",
      "ww...ww..ww...",
      "ww..gGGg.ww...",
      "gGg..ii..gGg..",
      ".i...ii...i...",
      ".iiiiiiiii....",
      "....iiii......",
      ".....ii.......",
      ".....ii.......",
      ".....ii.......",
      ".....ii.......",
      ".....ii.......",
      ".....ii.......",
      ".....ii.......",
      ".....ii.......",
      ".....ii.......",
      "....iiii......",
      "...iiIIii.....",
      "..iiiIIiii....",
      ".ii..ii..ii..."
    ];
    const candelabraCanvas = renderLibAscii(
      CANDELABRA_ART,
      { i: "#2b2436", I: "#4a3f5c", g: "#8f6b38", G: "#d9b066", w: "#efe6d5", f: "#f5be4e", F: "#fff2b3" },
      3
    );

    // Generator 3D książek w perspektywie 3/4 (widoczna górna okładka, przednie kartki/grzbiet, prawy bok z głębią)
    function build3DBookStackCanvas(variantIdx) {
      return buildPixelGridSprite(30, 26, ({ setPx, fillR }) => {
        // Pomocnik rysujący pojedynczą książkę 3D (górna okładka z perspektywą + przód kartek + prawy bok)
        const drawBook3D = (x, y, w, d, h, cover, hi, shade, spineLeft = true, clasp = false) => {
          // Górna okładka (równoległobok 3/4)
          for (let row = 0; row < d; row++) {
            const sx = x + (d - 1 - row);
            fillR(sx, y + row, w, 1, row === 0 ? hi : cover);
            if (spineLeft) setPx(sx, y + row, shade);
          }
          // Złote zdobienie na środku górnej okładki
          if (w >= 11 && d >= 5) {
            fillR(x + Math.floor(d / 2) + Math.floor(w / 2) - 2, y + Math.floor(d / 2), 4, 1, "#c7a158");
          }
          // Przednia krawędź (kartki z paskami albo grzbiet)
          const fy = y + d;
          fillR(x, fy, w, h, spineLeft ? "#d4c7ab" : cover);
          fillR(x, fy, w, 1, shade);
          fillR(x, fy + h - 1, w, 1, shade);
          if (spineLeft) {
            fillR(x, fy, 2, h, shade);
            if (h >= 4) fillR(x + 2, fy + 2, w - 3, 1, "#b0a287");
          }
          // Prawy bok 3D książki (w cieniu, cofający się w głąb)
          for (let row = 0; row < d; row++) {
            const bx = x + w + row;
            const by = fy - row;
            fillR(bx, by, 1, h, row === 0 ? shade : "#1a131c");
            if (h >= 3 && row > 0 && row < d - 1) {
              setPx(bx, by + 1, spineLeft ? "#9c8f76" : shade);
            }
          }
          if (clasp) {
            fillR(x + Math.floor(w / 2), fy, 2, h, "#cfa659");
          }
        };

        if (variantIdx === 0) {
          // 2 grube tomy (bordowy + granatowy) z wystającą czerwoną wstążką
          drawBook3D(3, 13, 16, 6, 4, "#2a3f5c", "#3f5f8a", "#192638", true, true);
          drawBook3D(5, 7, 14, 5, 4, "#6e2230", "#993446", "#42131c", true, false);
          fillR(11, 13, 2, 5, "#b82c40"); setPx(12, 18, "#e0485e");
        } else if (variantIdx === 1) {
          // 4 wysokie, nierówno ułożone tomy + mała dogasająca świeczka na szczycie
          drawBook3D(2, 16, 17, 5, 3, "#3b4f34", "#54704a", "#23301f", true, false);
          drawBook3D(4, 12, 15, 5, 3, "#543866", "#785291", "#332140", false, false);
          drawBook3D(3, 8, 14, 5, 3, "#7a582e", "#a67940", "#4a341a", true, false);
          drawBook3D(6, 5, 11, 4, 3, "#2b5250", "#3f7572", "#193332", true, false);
          // Ogarek świeczki na samej górze
          fillR(12, 2, 3, 4, "#e6dcc8");
          setPx(13, 1, "#f7c459"); setPx(13, 0, "#fff2b3");
        } else if (variantIdx === 2) {
          // Solidny, stabilny stos 3 zamkniętych ksiąg 3D leżących równo jedna na drugiej (zielona, granatowa, bordowa)
          drawBook3D(2, 16, 17, 6, 4, "#36543a", "#4e7a54", "#1f3322", true, false);
          drawBook3D(3, 12, 15, 5, 4, "#2a3f5c", "#3f5f8a", "#192638", false, false);
          drawBook3D(4, 7, 13, 5, 4, "#7a2a38", "#a63d4f", "#47161f", true, true);
        } else if (variantIdx === 3) {
          // 3 księgi (indygo, wino, ochra) równo ułożone + zwinięty zwój na górnej okładce
          drawBook3D(2, 15, 16, 6, 3, "#2d3b59", "#435782", "#1a2336", true, false);
          drawBook3D(4, 11, 14, 5, 3, "#70323e", "#994757", "#451c24", true, false);
          drawBook3D(3, 7, 13, 5, 3, "#6e5a33", "#967b47", "#42351d", false, false);
          // Zwój leżący w poprzek na wierzchu
          fillR(6, 6, 12, 3, "#d9ccb2");
          fillR(6, 6, 12, 1, "#f0e5ce");
          fillR(11, 6, 2, 3, "#8c2636");
        } else if (variantIdx === 4) {
          // 2 ciężkie, okute mosiądzem foliały (czarno-złoty i karmazynowy)
          drawBook3D(2, 13, 18, 6, 5, "#262333", "#3e3952", "#14121c", true, true);
          drawBook3D(4, 7, 16, 5, 4, "#66202c", "#8f2e3f", "#3d121a", true, true);
        } else if (variantIdx === 5) {
          // 2 książki ułożone płasko + trzecia mniejsza oparta ukośnie z boku
          drawBook3D(2, 15, 14, 5, 3, "#2b4f4d", "#3e7370", "#18302f", true, false);
          drawBook3D(3, 10, 12, 5, 4, "#7a4431", "#a65e44", "#4a271b", true, false);
          // Oparta książka po prawej
          fillR(20, 10, 4, 11, "#4e3366");
          fillR(21, 10, 2, 11, "#6f4a91");
          fillR(24, 11, 2, 10, "#d4c7ab");
        } else {
          // 3 smukłe tomy (oliwkowy, granat, śliwka) z małą mosiężną klepsydrą na górze
          drawBook3D(2, 16, 16, 5, 3, "#4a5233", "#697549", "#2c301e", true, false);
          drawBook3D(4, 12, 15, 5, 3, "#2e3d59", "#455b85", "#1a2336", true, false);
          drawBook3D(5, 8, 13, 5, 3, "#612c42", "#8a405f", "#381826", true, false);
          // Mini klepsydra na górnej książce
          fillR(11, 3, 5, 1, "#cfa659");
          fillR(11, 8, 5, 1, "#cfa659");
          fillR(12, 4, 3, 2, "#a3c9e0");
          setPx(13, 6, "#e8c87a");
          fillR(12, 7, 3, 1, "#e8c87a");
        }
      }, OUT, 2);
    }
    const floorStackCanvases = Array.from({ length: 7 }, (_, i) => build3DBookStackCanvas(i));

    // Pozycje wolnostojących świeczników (floorStacks zdefiniowane wyżej przed sprawdzaniem odstępów detali)
    const candelabras = [
      { x: 960, y: 560 },
      { x: 1920, y: 560 },
      { x: 960, y: 760 },
      { x: 1920, y: 760 },
      { x: 1320, y: 1090 },
      { x: 1560, y: 1090 }
    ];

    // 4. Pre-render szczegółowego Biurka Poświęcenia z wagą, łańcuszkami, świecami i księgą
    const deskCanvas = buildPixelGridSprite(78, 58, ({ setPx, fillR, ditherR }) => {
      fillR(6, 38, 8, 18, "#291a20");
      fillR(64, 38, 8, 18, "#291a20");
      fillR(8, 38, 3, 17, "#3d2831");
      fillR(66, 38, 3, 17, "#3d2831");
      fillR(14, 47, 50, 4, "#24161c");
      fillR(14, 47, 50, 1, "#3d2831");

      fillR(3, 21, 72, 18, "#3d262f");
      fillR(5, 22, 68, 14, "#543440");
      fillR(6, 23, 66, 10, "#633d4b");
      fillR(5, 36, 68, 3, "#2b1a21");
      fillR(10, 26, 16, 1, "#4a2e38");
      fillR(52, 29, 14, 1, "#4a2e38");

      fillR(28, 22, 22, 23, "#6e1d2d");
      fillR(30, 22, 18, 21, "#8f273b");
      fillR(30, 40, 18, 2, "#d4ae61");
      ditherR(30, 43, 18, 2, "#d4ae61", "#6e1d2d");
      fillR(38, 28, 2, 8, "#cfa759");
      fillR(35, 31, 8, 2, "#cfa759");

      fillR(34, 24, 10, 3, "#9e7b38");
      fillR(36, 22, 6, 2, "#c99f51");
      fillR(38, 7, 2, 16, "#d4ae61");
      setPx(38, 6, "#f7dd94"); setPx(39, 6, "#f7dd94");
      fillR(26, 9, 26, 2, "#d4ae61");
      fillR(27, 9, 24, 1, "#f2d283");
      setPx(27, 11, "#8a6d37"); setPx(26, 13, "#8a6d37"); setPx(28, 13, "#8a6d37");
      setPx(50, 11, "#8a6d37"); setPx(49, 13, "#8a6d37"); setPx(51, 13, "#8a6d37");
      fillR(23, 15, 9, 3, "#b58d45");
      fillR(24, 15, 7, 1, "#f2d283");
      fillR(46, 15, 9, 3, "#b58d45");
      fillR(47, 15, 7, 1, "#f2d283");

      const drawDeskCandle = (cx) => {
        fillR(cx - 3, 24, 7, 2, "#9e7b38");
        fillR(cx - 1, 21, 3, 3, "#c49c4d");
        fillR(cx - 1, 13, 3, 8, "#ebe2cf");
        setPx(cx - 1, 16, "#d4c9b2");
        fillR(cx - 1, 9, 3, 4, "#f7c459");
        setPx(cx, 8, "#fff2b3");
      };
      drawDeskCandle(12);
      drawDeskCandle(65);

      fillR(54, 26, 10, 6, "#dfd3ba");
      fillR(58, 26, 2, 6, "#8c7b65");
      setPx(55, 28, "#5e5045"); setPx(56, 28, "#5e5045"); setPx(61, 28, "#5e5045");
      setPx(63, 23, "#e8e4dc"); setPx(62, 24, "#cfc9be");
    });

    // 5. Pre-render obu wariantów pulpitów (otwarty i zamknięty) dla każdej księgi — dynamiczne zamykanie/otwieranie w locie!
    for (const b of libBooks) {
      const renderLecternBook = (isOpen) =>
        buildPixelGridSprite(36, 46, ({ setPx, fillR }) => {
          fillR(9, 39, 18, 4, "#241b2b");
          fillR(11, 36, 14, 4, "#362940");
          fillR(12, 37, 12, 1, "#523f61");
          fillR(15, 20, 6, 17, "#2e2236");
          fillR(16, 20, 3, 16, "#453452");
          fillR(14, 27, 8, 2, "#b58d48");
          fillR(5, 13, 26, 9, "#33253d");
          fillR(6, 14, 24, 7, "#4b3859");
          fillR(6, 14, 24, 2, "#654d78");

          if (isOpen) {
            fillR(6, 7, 24, 11, b.color);
            fillR(8, 8, 9, 9, "#f5ebd6");
            fillR(19, 8, 9, 9, "#efe3cb");
            fillR(17, 8, 2, 9, "#bfb097");
            fillR(9, 10, 3, 3, b.color);
            fillR(13, 10, 3, 1, "#5c4c40"); fillR(9, 14, 7, 1, "#5c4c40");
            fillR(20, 10, 7, 1, "#5c4c40"); fillR(20, 12, 6, 1, "#5c4c40"); fillR(20, 14, 7, 1, "#5c4c40");
            setPx(6, 7, b.accent); setPx(29, 7, b.accent);
            setPx(6, 17, b.accent); setPx(29, 17, b.accent);
            fillR(17, 15, 2, 11, b.color);
            setPx(17, 26, b.accent);
          } else {
            fillR(8, 7, 20, 11, b.color);
            fillR(8, 7, 3, 11, "rgba(0,0,0,0.32)");
            fillR(11, 8, 16, 9, b.color);
            fillR(10, 17, 17, 2, "#d9ccb2");
            setPx(9, 8, b.accent); setPx(26, 8, b.accent);
            setPx(9, 16, b.accent); setPx(26, 16, b.accent);
            fillR(17, 10, 4, 4, b.accent);
            fillR(18, 11, 2, 2, b.color);
          }
        });
      b.openCanvas = renderLecternBook(true);
      b.closedCanvas = renderLecternBook(false);
      b.canvas = b.active ? b.openCanvas : b.closedCanvas;
    }

    return { bg, deskCanvas, candelabraCanvas, floorStackCanvases, candelabras, floorStacks };
  }

  const libAssets = buildLibraryAssets();

  function renderLibrary() {
    const camX = Math.round(camera.x);
    const camY = Math.round(camera.y);

    // 1. Pre-renderowane bogate tło Biblioteki (deski, dywany, okna, ściany, regały ścienne)
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(libAssets.bg, camX, camY, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H);

    // 2. Y-sorting obiektów wolnostojących i postaci
    const items = [];

    for (const s of libBookshelves) {
      items.push({
        sortY: s.y + s.h,
        draw: () => {
          const sx = s.x - 10 - camX;
          const sy = s.y + s.h - s.tall - (s.topDepth || 0) - 6 - camY;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(s.canvas, sx, sy);
        }
      });
    }

    // Wolnostojące kute świeczniki z ciepłą poświatą (Y-sortowane z graczem)
    for (const c of libAssets.candelabras) {
      items.push({
        sortY: c.y,
        draw: () => {
          const cx = Math.round(c.x) - camX;
          const cy = Math.round(c.y) - camY;
          rect(cx - 18, cy - 4, 36, 9, "rgba(0,0,0,0.42)");
          drawPixelHalo(ctx, cx, cy - 58, 54, "rgba(245, 190, 90, 0.06)");
          drawPixelHalo(ctx, cx, cy - 58, 32, "rgba(255, 206, 105, 0.10)");
          drawPixelHalo(ctx, cx, cy - 60, 16, "rgba(255, 228, 148, 0.16)");
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(libAssets.candelabraCanvas, cx - 24, cy - 72);
        }
      });
    }

    // Zróżnicowane, trójwymiarowe stosy książek przy narożnikach regałów
    for (const st of libAssets.floorStacks) {
      items.push({
        sortY: st.y,
        draw: () => {
          const sx = Math.round(st.x) - camX;
          const sy = Math.round(st.y) - camY;
          const stackCanvas = libAssets.floorStackCanvases[st.variant % libAssets.floorStackCanvases.length];
          rect(sx - 24, sy - 6, 52, 10, "rgba(0,0,0,0.44)");
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(stackCanvas, sx - 28, sy - 46);
        }
      });
    }

    // Biurko Poświęcenia z miękką okrągłą poświatą świec
    items.push({
      sortY: libDesk.y + 20,
      draw: () => {
        const dx = Math.round(libDesk.x - 78) - camX;
        const dy = Math.round(libDesk.y - 78) - camY;
        rect(dx + 6, dy + 94, 144, 16, "rgba(0,0,0,0.44)");
        drawPixelHalo(ctx, dx + 25, dy + 22, 24, "rgba(255, 206, 105, 0.12)");
        drawPixelHalo(ctx, dx + 131, dy + 22, 24, "rgba(255, 206, 105, 0.12)");
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(libAssets.deskCanvas, dx, dy);
      }
    });

    // Siedzący Głupiec (animowany awatar idle + cień fotela)
    items.push({
      sortY: libFool.y + 20,
      draw: () => {
        const fx = Math.round(libFool.x) - camX;
        const fy = Math.round(libFool.y + 24) - camY;
        drawGroundShadow(ctx, fx, fy - 3, 38, 10);
        drawAvatar(ctx, "foolLibrary", fx, fy, 1.45, { phase: 0.1 });
      }
    });

    // Księgi na pulpitach (dynamiczny wygląd: otwarta tylko bieżąca aktywna, ukończone i zablokowane zamknięte)
    for (const b of libBooks) {
      items.push({
        sortY: b.y + 6,
        draw: () => {
          const bx = Math.round(b.x) - camX;
          const by = Math.round(b.y) - camY;
          const isOpen = isBookActive(b);
          if (isOpen) {
            const haloCol = b.id === "hansel" ? "rgba(217, 134, 52, 0.20)" : "rgba(184, 48, 66, 0.16)";
            drawPixelHalo(ctx, bx, by + 2, 42, haloCol);
            drawPixelHalo(ctx, bx, by - 62, 30, "rgba(242, 185, 110, 0.14)");
          }
          drawGroundShadow(ctx, bx, by + 7, 25, 7);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(isOpen ? b.openCanvas : b.closedCanvas, bx - 36, by - 82);
        }
      });
    }

    // Stały towarzysz Wilk w Bibliotece (animowany kłus 8-kierunkowy za graczem!)
    if (globalState.permanentWolf && libWolfFollower.active) {
      items.push({
        sortY: libWolfFollower.y + 10,
        draw: () => {
          const wx = Math.round(libWolfFollower.x) - camX;
          const wy = Math.round(libWolfFollower.y + 10) - camY;
          drawGroundShadow(ctx, wx, wy - 2, 29, 7);
          drawAvatar(ctx, "wolf", wx, wy, 1.05, {
            dirRow: libWolfFollower.dirRow,
            frameIdx: libWolfFollower.moving ? libWolfFollower.animFrame : AVATAR_SPECS.wolf.idleFrame,
            subtleBob: !libWolfFollower.moving,
            phase: 0.25
          });
        }
      });
    }

    // Gracz (animowany chód 8-kierunkowy)
    items.push({
      sortY: player.y + 10,
      draw: () => drawPlayerWorld(ctx, player.x - camX, player.y + 10 - camY)
    });

    items.sort((a, b) => a.sortY - b.sortY);
    for (const it of items) it.draw();

    // Atmosfera gnijącej Biblioteki: unoszące się zarodniki pleśni, opary wilgoci i ciężka winieta
    ctx.save();
    for (let i = 0; i < 42; i++) {
      const worldX = ((i * 211 + animTime * (5 + (i % 4) * 2)) % LIB_W + LIB_W) % LIB_W;
      const worldY = ((i * 137 + Math.sin(animTime * 0.7 + i) * 26 + 260) % (LIB_H - 290)) + 260;
      const sx = Math.round(worldX - camX);
      const sy = Math.round(worldY - camY);
      if (sx < -8 || sx > VIEW_W + 8 || sy < -8 || sy > VIEW_H + 8) continue;
      const alpha = 0.16 + 0.14 * Math.sin(animTime * 1.6 + i * 1.9);
      ctx.fillStyle = i % 3 === 0 ? `rgba(148, 178, 134, ${alpha.toFixed(3)})` : `rgba(186, 182, 162, ${alpha.toFixed(3)})`;
      const sz = i % 5 === 0 ? 4 : 2;
      ctx.fillRect(sx, sy, sz, sz);
    }

    // Duszna, wilgotna winieta z lekkim przerzedzeniem wokół bohatera
    const px = player.x - camX;
    const py = player.y - 20 - camY;
    const libVig = ctx.createRadialGradient(px, py, 140, px, py, 760);
    libVig.addColorStop(0.0, "rgba(0, 0, 0, 0)");
    libVig.addColorStop(0.58, "rgba(10, 14, 12, 0.24)");
    libVig.addColorStop(1.0, "rgba(6, 7, 10, 0.62)");
    ctx.fillStyle = libVig;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();

    // Podpowiedź [E]
    if (!modalOpen && !cutsceneOpen) {
      const near = findNearestLibraryInteractable();
      if (near) {
        drawInteractPrompt(near.x - camX, near.y - camY);
      }
    }

    if (activeBubble && !modalOpen && !cutsceneOpen) {
      const revealChars = typeState.bubbleRef === activeBubble ? typeState.bubbleShown : 0;
      drawSpeechBubble(activeBubble.x - camX, activeBubble.y - camY, activeBubble.text, activeBubble.speaker, 430, { revealChars });
    }
  }

  function drawInteractPrompt(px, py) {
    const x = Math.round(px);
    const y = Math.round(py);
    rect(x - 16, y - 28, 36, 28, "rgba(0,0,0,0.5)");
    rect(x - 18, y - 30, 36, 28, "#07050c");
    rect(x - 16, y - 28, 32, 24, "#181326");
    ctx.strokeStyle = "#f0c874";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 15, y - 27, 30, 22);
    rect(x - 4, y - 4, 8, 4, "#07050c");
    rect(x - 2, y - 4, 4, 3, "#f0c874");
    ctx.font = '24px "VT323", monospace';
    ctx.fillStyle = "#f7eedb";
    ctx.fillText("E", x - 5, y - 9);
  }

  // ============================================================================
  // SCENA 3: LAS CZERWONEGO KAPTURKA (Naturalny, organiczny las 4480x2816 px)
  // ============================================================================
  // Zamiast kwadratowego labiryntu na siatce — kręte, skośne leśne ścieżki,
  // nieregularne polany oraz organicznie rozłożone (Poisson-Disc) drzewa i krzewy
  // z płynnymi kolizjami kołowymi i sortowaniem głębi (Y-sorting).

  const FOREST_NODES = {
    start:     { x: 460,  y: 440  },
    clearing1: { x: 1180, y: 600  },
    clearing2: { x: 3660, y: 580  },
    clearing3: { x: 1140, y: 2220 },
    center:    { x: 2240, y: 1460 },
    grandma:   { x: 3920, y: 2320 },
    nA: { x: 640,  y: 1200 },
    nB: { x: 2040, y: 400  },
    nC: { x: 2860, y: 740  },
    nD: { x: 1460, y: 1340 },
    nE: { x: 3140, y: 1280 },
    nF: { x: 480,  y: 1900 },
    nG: { x: 2180, y: 2360 },
    nH: { x: 3040, y: 1980 },
    nI: { x: 3740, y: 1460 },
    nJ: { x: 1820, y: 940  },
    nK: { x: 2660, y: 1840 }
  };

  const FOREST_GLADES = [
    { id: "start",     x: 460,  y: 440,  rx: 150, ry: 135, kind: "path" },
    { id: "clearing1", x: 1180, y: 600,  rx: 265, ry: 215, kind: "clearing", zone: "Polana I (Północno-Zachodnia)" },
    { id: "clearing2", x: 3660, y: 580,  rx: 270, ry: 220, kind: "clearing", zone: "Polana II (Północno-Wschodnia)" },
    { id: "clearing3", x: 1140, y: 2220, rx: 265, ry: 220, kind: "clearing", zone: "Polana III (Południowo-Zachodnia)" },
    { id: "center",    x: 2240, y: 1460, rx: 205, ry: 175, kind: "center",   zone: "Środek Lasu" },
    { id: "grandma",   x: 3920, y: 2335, rx: 295, ry: 215, kind: "grandma",  zone: "Najdalszy Punkt — Chatka Babci" },
    { id: "nA", x: 640,  y: 1200, rx: 110, ry: 98,  kind: "nook" },
    { id: "nB", x: 2040, y: 400,  rx: 115, ry: 100, kind: "nook" },
    { id: "nC", x: 2860, y: 740,  rx: 115, ry: 105, kind: "nook" },
    { id: "nD", x: 1460, y: 1340, rx: 118, ry: 105, kind: "nook" },
    { id: "nE", x: 3140, y: 1280, rx: 118, ry: 108, kind: "nook" },
    { id: "nF", x: 480,  y: 1900, rx: 108, ry: 98,  kind: "nook" },
    { id: "nG", x: 2180, y: 2360, rx: 120, ry: 105, kind: "nook" },
    { id: "nH", x: 3040, y: 1980, rx: 118, ry: 108, kind: "nook" },
    { id: "nI", x: 3740, y: 1460, rx: 112, ry: 102, kind: "nook" },
    { id: "nJ", x: 1820, y: 940,  rx: 105, ry: 95,  kind: "nook" },
    { id: "nK", x: 2660, y: 1840, rx: 108, ry: 98,  kind: "nook" }
  ];

  // Kręte ścieżki (start, punkt kontrolny krzywej, koniec, półszerokość — zróżnicowana szerokość i łuki!)
  const FOREST_TRAIL_DEFS = [
    ["start",     [820, 320],   "clearing1", 72],
    ["start",     [340, 860],   "nA",        64],
    ["clearing1", [1580, 340],  "nB",        66],
    ["clearing1", [1220, 1020], "nD",        68],
    ["nA",        [1040, 1180], "nD",        62],
    ["nA",        [360, 1520],  "nF",        64],
    ["nF",        [660, 2240],  "clearing3", 68],
    ["nD",        [1420, 1780], "clearing3", 62],
    ["nB",        [2540, 410],  "nC",        64],
    ["nB",        [1920, 690],  "nJ",        62],
    ["nJ",        [1960, 1280], "center",    68],
    ["nD",        [1840, 1520], "center",    66],
    ["nC",        [3180, 420],  "clearing2", 68],
    ["nC",        [3120, 960],  "nE",        64],
    ["clearing2", [4020, 1020], "nI",        64],
    ["nE",        [3460, 1240], "nI",        62],
    ["center",    [2690, 1220], "nE",        68],
    ["center",    [2380, 1740], "nK",        66],
    ["clearing3", [1660, 2440], "nG",        68],
    ["nG",        [2440, 2140], "nK",        62],
    ["nG",        [2680, 2320], "nH",        64],
    ["nK",        [2890, 1880], "nH",        62],
    ["nE",        [3240, 1680], "nH",        64],
    ["nH",        [3420, 2280], "grandma",   74]
  ];

  // Chatka Babci (stała pozycja w najdalszym punkcie lasu + solidny kolider ścian)
  const FOREST_COTTAGE = { x: 3930, y: 2210 };
  const FOREST_COTTAGE_COLLIDER = {
    x: FOREST_COTTAGE.x - 134,
    y: FOREST_COTTAGE.y - 160,
    w: 280,
    h: 128
  };

  // Szum organiczny 2D (bez migania, nadaje nieregularne krawędzie ścieżek i polan)
  function hash2D(ix, iy) {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function forestNoise2D(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = hash2D(ix, iy);
    const b = hash2D(ix + 1, iy);
    const c = hash2D(ix, iy + 1);
    const d = hash2D(ix + 1, iy + 1);
    const val = a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    return val * 2 - 1; // [-1, 1]
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const len2 = vx * vx + vy * vy;
    if (len2 < 0.0001) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / len2));
    return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t));
  }

  // Próbkowanie krzywych ścieżek na gęste polilinie z szybkim AABB (przyspiesza obliczenia pola odległości ~10x)
  const forestTrails = [];
  const forestTrailSegments = [];
  const forestGraph = {};
  for (const key of Object.keys(FOREST_NODES)) forestGraph[key] = [];
  for (const [fromKey, ctrl, toKey, hw] of FOREST_TRAIL_DEFS) {
    const p0 = FOREST_NODES[fromKey];
    const p2 = FOREST_NODES[toKey];
    const p1 = { x: ctrl[0], y: ctrl[1] };
    const steps = 16;
    const pts = [];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const it = 1 - t;
      const x = it * it * p0.x + 2 * it * t * p1.x + t * t * p2.x;
      const y = it * it * p0.y + 2 * it * t * p1.y + t * t * p2.y;
      pts.push({ x, y });
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    const segs = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const seg = { x1: pts[i].x, y1: pts[i].y, x2: pts[i + 1].x, y2: pts[i + 1].y, hw };
      segs.push(seg);
      forestTrailSegments.push(seg);
    }
    forestTrails.push({ fromKey, toKey, pts, segs, hw, minX, minY, maxX, maxY });
    forestGraph[fromKey].push({ to: toKey, pts });
    forestGraph[toKey].push({ to: fromKey, pts: pts.slice().reverse() });
  }

  // Odległość ze znakiem do przestrzeni przechodniej (< 0 = ścieżka/polana, > 0 = gęsty las)
  function forestSignedDist(x, y) {
    let minD = Infinity;
    for (let i = 0; i < FOREST_GLADES.length; i++) {
      const g = FOREST_GLADES[i];
      const nd = Math.hypot((x - g.x) / g.rx, (y - g.y) / g.ry) - 1;
      const d = nd * Math.min(g.rx, g.ry);
      if (d < minD) minD = d;
    }
    for (let i = 0; i < forestTrails.length; i++) {
      const tr = forestTrails[i];
      // Szybkie odrzucenie całej krzywej, jeśli jej AABB jest dalej niż obecne minD
      const dxBox = x < tr.minX ? tr.minX - x : x > tr.maxX ? x - tr.maxX : 0;
      const dyBox = y < tr.minY ? tr.minY - y : y > tr.maxY ? y - tr.maxY : 0;
      if (dxBox * dxBox + dyBox * dyBox >= (minD + tr.hw) * (minD + tr.hw) && minD + tr.hw > 0) continue;
      const segs = tr.segs;
      for (let j = 0; j < segs.length; j++) {
        const s = segs[j];
        const d = distToSegment(x, y, s.x1, s.y1, s.x2, s.y2) - s.hw;
        if (d < minD) minD = d;
      }
    }
    const wobble =
      forestNoise2D(x * 0.0075, y * 0.0075) * 24 +
      forestNoise2D(x * 0.019, y * 0.019) * 10;
    return minD + wobble;
  }

  // Pre-renderowane, ręcznie pikselowane sprite'y drzew i krzewów (mroczny, gotycki las pixel-art)
  function buildForestSprites() {
    const OUT = "#06050a";

    // Renderuje ręcznie narysowany szablon ASCII na ostry sprite pixel-art z automatycznym obrysem
    function renderAsciiSprite(rows, paletteMap, scale = 3, outline = OUT) {
      const h = rows.length;
      const w = rows[0].length;
      return buildPixelGridSprite(
        w + 2,
        h + 2,
        ({ setPx }) => {
          for (let y = 0; y < h; y++) {
            const line = rows[y];
            for (let x = 0; x < line.length; x++) {
              const ch = line[x];
              if (ch === "." || ch === " ") continue;
              const col = paletteMap[ch];
              if (col) setPx(x + 1, y + 1, col);
            }
          }
        },
        outline,
        scale
      );
    }

    // --- SZABLON 1: KLASYCZNY BAŚNIOWY ŚWIERK (34x48 @ 3x = 102x144 px) ---
    const PINE_ART = [
      "................3.................",
      "...............32.................",
      "...............321................",
      "..............3321................",
      "..............43211...............",
      ".............332210...............",
      "............34322100..............",
      "............3322110...............",
      "...........33221100...............",
      "..........4332211001..............",
      ".........333221100110.............",
      ".........322211000100.............",
      "..........2211000000..............",
      ".........3322111000...............",
      "........433222111001..............",
      ".......34332221100110.............",
      "......3332221110011100............",
      "......2222111000011000............",
      ".......21110000000000.............",
      ".......332221110000...............",
      "......43332221110011..............",
      ".....3433222111001110.............",
      "....333222211100011100............",
      "....2222211100000110000...........",
      ".....22111000000000000............",
      ".....333222111000000..............",
      "....43332222111001110.............",
      "...3433222211100111100............",
      "..333322211110001111000...........",
      "..2222211110000011100000..........",
      "...22111100000000000000...........",
      "...333222211100000000.............",
      "..43332222111100111100............",
      ".3433222211110011111000...........",
      "333322221111000011110000..........",
      "2222221111000000111000000.........",
      ".22111110000000000000000..........",
      "..110000000000000000000...........",
      "....00000000aaaa000000............",
      ".............dcba.................",
      ".............dcba.................",
      ".............dcba.................",
      "............ddcbaa................",
      "............ddcbaa................",
      "............ddcbaa................",
      "...........mddcbaam...............",
      "..........mmddcbaamm..............",
      ".........cbbbaaaaabbc............."
    ];

    // --- SZABLON 2: STARY BAŚNIOWY DĄB (38x46 @ 3x = 114x138 px) ---
    const OAK_ART = [
      "..............333333..................",
      "...........33444333222................",
      ".........33444433332221...............",
      "........3444333322222111..............",
      ".......33433322222211110..............",
      "......3333222222211111000.............",
      ".....33322222211111100000.............",
      "....3322222211111000222110............",
      "...343322221111000333222110...........",
      "..34433322211100334332221110..........",
      "..343332221110033333222211100.........",
      ".33332222111002332222211111000........",
      ".33222221110002222221111110000........",
      ".22222111100002222111110000000........",
      "..22111100000011111100000221100.......",
      ".3332211000332211100000333221100......",
      "344332210034332211000033322211100.....",
      "343332210343322211100233222211100.....",
      "333222110333222211100222222111100.....",
      "232221110232222111100222211111000.....",
      "222211100222211111000122111110000.....",
      ".22111000122111100000111111000000.....",
      "..111000001111000000001110000000......",
      "...0000000000000000000000000000.......",
      "....00000000000000000000000000........",
      "......0000000000000000000000..........",
      ".........000000aaaa000000.............",
      "............aacccbaaa.................",
      ".............dccbbaa..................",
      "..............dccbaa..................",
      "..............dccbaa..................",
      "..............dccbaa..................",
      "..............dcabaa..................",
      "..............dckbaa..................",
      "..............dckbaa..................",
      "..............dccbaa..................",
      ".............ddccbaa..................",
      ".............ddccbaaa.................",
      ".............ddccbaaa.................",
      "............dddccbaaaa................",
      "...........mdddccbaaaam...............",
      "..........mmddccbaaaamm...............",
      ".........ccddccbaaaaabb...............",
      "........ccbbaaaaaaaabbbc..............",
      ".........aa..aaaaaa..aa..............."
    ];

    // --- SZABLON 3: SMUKŁA BRZOZA / DRZEWO JESIENNE (30x46 @ 3x = 90x138 px) ---
    const BIRCH_ART = [
      "...........3333...............",
      "........334443322.............",
      ".......34443332221............",
      "......3343332222110...........",
      ".....333322222111100..........",
      "....3332222211111000..........",
      "....3222221111000000..........",
      "...343322111000332210.........",
      "..34433221100033322110........",
      "..333322211002332221100.......",
      ".33322221100022222111000......",
      ".23222211100022221111000......",
      ".22221111000012211110000......",
      "..2211100000011111000000......",
      ".332211003322111000032210.....",
      "34332210343322110003322110....",
      "333222103332221100022221100...",
      "232221102322211100022211100...",
      "222211002222111000012111000...",
      ".22110001221110000011110000...",
      "..110000011100000000110000....",
      "....00000000000000000000......",
      ".......00000000000000.........",
      "...........00cc00.............",
      "............dcca..............",
      "............dcca..............",
      "............dkca..............",
      "............dcca..............",
      "............dcka..............",
      "............dcca..............",
      "............dcca..............",
      "............dkca..............",
      "............dcca..............",
      "............dcka..............",
      "............dcca..............",
      "............dcca..............",
      "............dkca..............",
      "............dcca..............",
      "...........ddcca..............",
      "...........ddcka..............",
      "...........ddccaa.............",
      "..........dddccaa.............",
      ".........cddccbaac............",
      "........ccbbbaaaabc..........."
    ];

    // --- SZABLON 4: BUJNY LEŚNY KRZEW Z NATURALNYMI KIŚCIAMI OWOCÓW (24x16 @ 3x = 72x48 px) ---
    const BUSH_ART = [
      "........333333..........",
      "......3344433222........",
      ".....344433322211.......",
      "....33332222211110......",
      "..333222221111100032....",
      ".343322211100000333210..",
      "34332221110222233222110.",
      "33322Rr1100222222Rr21100",
      "23222rb1002222111rb11000",
      "222211100022Rr1111110000",
      "222111000011rb1111000000",
      ".2111000001111100000000.",
      "..11000000000000000000..",
      "....0000000000000000....",
      ".......000aaaa000......."
    ];

    // --- SZABLON 5: NATURALNY OMSZAŁY PNIAK ZE SŁOJAMI I KORZENIAMI (20x16 @ 3x = 60x48 px) ---
    const STUMP_ART = [
      ".....33333333.......",
      "...33444444433......",
      "..3443322233443.....",
      "..3332233223332.....",
      "..b3333333333ba.....",
      "...dccbbbbbbba......",
      "...dccbbabbbba......",
      "...dccbbabbbam......",
      "...dccbbabbamm......",
      "..ddccbbabbammm.....",
      "..mddcbbabbammm.....",
      ".mmddcbbabbaagk.....",
      "ccddccbbabbaagkk....",
      "bbccbbabbaaabbss....",
      ".aa..baaaab..as....."
    ];

    const pinePalettes = [
      { "0": "#070b0d", "1": "#0d1619", "2": "#142327", "3": "#1d3238", "4": "#2b464d", a: "#110b0d", b: "#1c1214", c: "#291b1c", d: "#382626", m: "#192924" },
      { "0": "#080912", "1": "#101424", "2": "#182036", "3": "#24304a", "4": "#344463", a: "#110c12", b: "#1c141c", c: "#291d26", d: "#382933", m: "#1a2433" },
      { "0": "#0a0d0b", "1": "#121a15", "2": "#1c2920", "3": "#283a2d", "4": "#374f3d", a: "#120c0b", b: "#1f1512", c: "#2e1f1a", d: "#402b24", m: "#203022" }
    ];

    const oakPalettes = [
      { "0": "#080b0c", "1": "#101718", "2": "#192625", "3": "#243835", "4": "#344f4a", a: "#120c0d", b: "#1f1415", c: "#2e1f1e", d: "#402c29", m: "#1c2e26", k: "#050408" },
      { "0": "#0d080f", "1": "#18101c", "2": "#26192b", "3": "#38253d", "4": "#4d3452", a: "#140d11", b: "#21161b", c: "#302026", d: "#422d33", m: "#252130", k: "#050408" },
      { "0": "#070c10", "1": "#0e1921", "2": "#172833", "3": "#223947", "4": "#304f5e", a: "#120d10", b: "#1e161a", c: "#2c2024", d: "#3d2c30", m: "#192b30", k: "#050408" }
    ];

    const birchPalettes = [
      { "0": "#111317", "1": "#1d2129", "2": "#2c333d", "3": "#3f4957", "4": "#576475", a: "#38353b", b: "#575259", c: "#7d777f", d: "#a69fa8", k: "#151217" },
      { "0": "#1a090d", "1": "#2e1118", "2": "#471a24", "3": "#662633", "4": "#873544", a: "#363138", b: "#544e56", c: "#7a737c", d: "#a199a3", k: "#151217" },
      { "0": "#0c1114", "1": "#162024", "2": "#223238", "3": "#31464d", "4": "#445e66", a: "#3a373d", b: "#59545c", c: "#807a82", d: "#a8a1ab", k: "#17141a" }
    ];

    const bushPalettes = [
      { "0": "#080d0c", "1": "#101c19", "2": "#192c27", "3": "#254038", "4": "#36594d", a: "#1a1212", b: "#470f1b", r: "#821d31", R: "#bf364c" },
      { "0": "#0a0d12", "1": "#131924", "2": "#1d2738", "3": "#2b394f", "4": "#3d506b", a: "#1a1212", b: "#1d2842", r: "#364b75", R: "#6180b5" },
      { "0": "#0c0a0f", "1": "#17131d", "2": "#241d2e", "3": "#342a42", "4": "#483a59", a: "#1a1212", b: "#1c1824", r: "#2d2638", R: "#453a54" }
    ];

    const pines = pinePalettes.map((pal) => ({
      anchorX: 54,
      anchorY: 146,
      canvas: renderAsciiSprite(PINE_ART, pal, 3, OUT)
    }));

    const oaks = oakPalettes.map((pal) => ({
      anchorX: 60,
      anchorY: 138,
      canvas: renderAsciiSprite(OAK_ART, pal, 3, OUT)
    }));

    const birches = birchPalettes.map((pal) => ({
      anchorX: 48,
      anchorY: 134,
      canvas: renderAsciiSprite(BIRCH_ART, pal, 3, OUT)
    }));

    const bushes = bushPalettes.map((pal) => ({
      anchorX: 39,
      anchorY: 47,
      canvas: renderAsciiSprite(BUSH_ART, pal, 3, OUT)
    }));

    // Omszały pniak z naturalnymi korzeniami i krwistym grzybkiem + ciemny głaz leśny
    const stump = {
      anchorX: 30,
      anchorY: 46,
      canvas: renderAsciiSprite(
        STUMP_ART,
        {
          "2": "#382924",
          "3": "#523d35",
          "4": "#6e5449",
          a: "#120c0c",
          b: "#211716",
          c: "#332421",
          d: "#45312c",
          m: "#1d3328",
          g: "#781d2b",
          k: "#b33245",
          s: "#bfb6ab"
        },
        3,
        OUT
      )
    };

    const rock = {
      anchorX: 32,
      anchorY: 40,
      canvas: buildPixelGridSprite(32, 24, ({ setPx, fillR }) => {
        fillR(6, 11, 20, 10, "#1d1f29");
        fillR(9, 7, 14, 12, "#2a2e3b");
        fillR(11, 8, 9, 6, "#3b4052");
        fillR(12, 8, 5, 3, "#50576b");
        fillR(17, 11, 1, 5, "#12141c"); fillR(18, 15, 2, 1, "#12141c");
        fillR(8, 9, 6, 3, "#1b3027"); fillR(9, 9, 4, 2, "#29473a");
        setPx(22, 16, "#1b3027"); setPx(23, 15, "#29473a");
      }, OUT, 2)
    };

    return { pines, oaks, birches, bushes, stump, rock };
  }

  // Generowanie naturalnego rozłożenia drzew (Poisson-Disc + wypełnienie krawędzi krzewami)
  const TREE_CELL = 256;
  const TREE_GRID_COLS = Math.ceil(FOREST_W / TREE_CELL);
  const TREE_GRID_ROWS = Math.ceil(FOREST_H / TREE_CELL);

  function buildOrganicForestWorld() {
    const rng = createRng(0xf02e5726);
    const spritesSet = buildForestSprites();
    const trees = [];
    const grid = Array.from({ length: TREE_GRID_COLS * TREE_GRID_ROWS }, () => []);

    function addTree(tree) {
      trees.push(tree);
      const gx = Math.max(0, Math.min(TREE_GRID_COLS - 1, Math.floor(tree.x / TREE_CELL)));
      const gy = Math.max(0, Math.min(TREE_GRID_ROWS - 1, Math.floor(tree.y / TREE_CELL)));
      grid[gy * TREE_GRID_COLS + gx].push(tree);
    }

    function hasTreeCloserThan(x, y, minDist) {
      const rCells = Math.ceil(minDist / TREE_CELL);
      const gx = Math.floor(x / TREE_CELL);
      const gy = Math.floor(y / TREE_CELL);
      const minD2 = minDist * minDist;
      for (let cy = Math.max(0, gy - rCells); cy <= Math.min(TREE_GRID_ROWS - 1, gy + rCells); cy++) {
        for (let cx = Math.max(0, gx - rCells); cx <= Math.min(TREE_GRID_COLS - 1, gx + rCells); cx++) {
          for (const t of grid[cy * TREE_GRID_COLS + cx]) {
            const dx = t.x - x;
            const dy = t.y - y;
            if (dx * dx + dy * dy < minD2) return true;
          }
        }
      }
      return false;
    }

    function overlapsCottageZone(x, y, pad = 42) {
      return (
        x > FOREST_COTTAGE_COLLIDER.x - pad &&
        x < FOREST_COTTAGE_COLLIDER.x + FOREST_COTTAGE_COLLIDER.w + pad &&
        y > FOREST_COTTAGE_COLLIDER.y - 26 &&
        y < FOREST_COTTAGE_COLLIDER.y + FOREST_COTTAGE_COLLIDER.h + pad + 50
      );
    }

    function pickCanopyTree(x, y, rngLocal) {
      const roll = rngLocal();
      let sprite;
      let baseR;
      if (roll < 0.46) {
        sprite = spritesSet.pines[Math.floor(rngLocal() * spritesSet.pines.length)];
        baseR = 23;
      } else if (roll < 0.84) {
        sprite = spritesSet.oaks[Math.floor(rngLocal() * spritesSet.oaks.length)];
        baseR = 26;
      } else {
        sprite = spritesSet.birches[Math.floor(rngLocal() * spritesSet.birches.length)];
        baseR = 20;
      }
      const scale = 0.84 + rngLocal() * 0.4;
      return {
        x,
        y,
        r: Math.round(baseR * scale),
        scale,
        flip: rngLocal() < 0.5,
        sprite
      };
    }

    // 1. Przebieg główny: próbkowanie Bridsona (Poisson-Disc) — zero siatki, skośne, organiczne rozłożenie!
    const minDist = 66;
    const pCell = minDist / Math.SQRT2;
    const pCols = Math.ceil(FOREST_W / pCell);
    const pRows = Math.ceil(FOREST_H / pCell);
    const pGrid = new Int32Array(pCols * pRows).fill(-1);
    const samples = [];
    const active = [];

    function insertSample(x, y) {
      const idx = samples.length;
      samples.push({ x, y });
      active.push(idx);
      const gx = Math.floor(x / pCell);
      const gy = Math.floor(y / pCell);
      pGrid[gy * pCols + gx] = idx;
    }

    insertSample(100 + rng() * 80, 100 + rng() * 80);
    while (active.length > 0) {
      const aIdx = Math.floor(rng() * active.length);
      const base = samples[active[aIdx]];
      let found = false;
      for (let k = 0; k < 24; k++) {
        const angle = rng() * Math.PI * 2;
        const dist = minDist * (1 + rng());
        const nx = base.x + Math.cos(angle) * dist;
        const ny = base.y + Math.sin(angle) * dist;
        if (nx < 26 || nx >= FOREST_W - 26 || ny < 26 || ny >= FOREST_H - 26) continue;
        const gx = Math.floor(nx / pCell);
        const gy = Math.floor(ny / pCell);
        let ok = true;
        for (let cy = Math.max(0, gy - 2); cy <= Math.min(pRows - 1, gy + 2) && ok; cy++) {
          for (let cx = Math.max(0, gx - 2); cx <= Math.min(pCols - 1, gx + 2); cx++) {
            const sIdx = pGrid[cy * pCols + cx];
            if (sIdx !== -1) {
              const s = samples[sIdx];
              const dx = s.x - nx;
              const dy = s.y - ny;
              if (dx * dx + dy * dy < minDist * minDist) {
                ok = false;
                break;
              }
            }
          }
        }
        if (ok) {
          insertSample(nx, ny);
          found = true;
          break;
        }
      }
      if (!found) {
        active[aIdx] = active[active.length - 1];
        active.pop();
      }
    }

    for (const pt of samples) {
      if (overlapsCottageZone(pt.x, pt.y)) continue;
      const sd = forestSignedDist(pt.x, pt.y);
      if (sd > 10) {
        addTree(pickCanopyTree(pt.x, pt.y, rng));
      }
    }

    // 2. Drugi przebieg przy krawędziach lasu: systematyczne, lecz nieregularnie rozrzucone krzewy,
    //    młode drzewka i pniaki w lukach brzegowych (domykają naturalną ścianę lasu bez efektu siatki)
    const edgeStep = 34;
    for (let gy = 40; gy < FOREST_H - 40; gy += edgeStep) {
      for (let gx = 40; gx < FOREST_W - 40; gx += edgeStep) {
        const x = gx + (rng() - 0.5) * 24;
        const y = gy + (rng() - 0.5) * 24;
        if (x < 32 || x > FOREST_W - 32 || y < 32 || y > FOREST_H - 32) continue;
        if (overlapsCottageZone(x, y, 36)) continue;
        const sd = forestSignedDist(x, y);
        if (sd < 6 || sd > 88) continue;
        if (hasTreeCloserThan(x, y, 33)) continue;

        const roll = rng();
        if (roll < 0.54) {
          const sprite = spritesSet.bushes[Math.floor(rng() * spritesSet.bushes.length)];
          const scale = 0.9 + rng() * 0.35;
          addTree({ x, y, r: Math.round(21 * scale), scale, flip: rng() < 0.5, sprite });
        } else if (roll < 0.86) {
          const t = pickCanopyTree(x, y, rng);
          t.scale *= 0.85;
          t.r = Math.max(20, Math.round(t.r * 0.88));
          addTree(t);
        } else if (roll < 0.94) {
          const scale = 0.92 + rng() * 0.22;
          addTree({ x, y, r: 20, scale, flip: rng() < 0.5, sprite: spritesSet.stump });
        } else {
          const scale = 0.9 + rng() * 0.26;
          addTree({ x, y, r: 20, scale, flip: rng() < 0.5, sprite: spritesSet.rock });
        }
      }
    }

    // 3. Pojedyncze, luźno rozrzucone drzewa / pniaki / krzewy w szerokich miejscach i przy skrajach polan
    //    (nadają naturalną głębię — gracz omija je czasem po skosie zamiast iść po idealnie pustym tunelu)
    const protectedPoints = [
      ...Object.values(FOREST_NODES),
      { x: FOREST_COTTAGE.x, y: FOREST_COTTAGE.y + 42 }
    ];
    function nearProtected(x, y, minR) {
      for (const p of protectedPoints) {
        if (Math.hypot(x - p.x, y - p.y) < minR) return true;
      }
      return false;
    }

    const accentClearings = FOREST_GLADES.filter((g) => g.kind === "clearing");
    for (const g of accentClearings) {
      let placed = 0;
      for (let attempt = 0; attempt < 60 && placed < 3; attempt++) {
        const ang = rng() * Math.PI * 2;
        const rad = 0.56 + rng() * 0.28;
        const ax = g.x + Math.cos(ang) * g.rx * rad;
        const ay = g.y + Math.sin(ang) * g.ry * rad;
        let nearTrail = false;
        for (const s of forestTrailSegments) {
          if (distToSegment(ax, ay, s.x1, s.y1, s.x2, s.y2) < s.hw + 22) {
            nearTrail = true;
            break;
          }
        }
        if (nearTrail || nearProtected(ax, ay, 110) || hasTreeCloserThan(ax, ay, 92)) continue;
        if (placed === 0) {
          addTree({ x: ax, y: ay, r: 17, scale: 1.0, flip: rng() < 0.5, sprite: spritesSet.stump });
        } else if (placed === 1) {
          const t = pickCanopyTree(ax, ay, rng);
          t.scale = 0.85;
          t.r = 19;
          addTree(t);
        } else {
          const sprite = spritesSet.bushes[Math.floor(rng() * spritesSet.bushes.length)];
          addTree({ x: ax, y: ay, r: 18, scale: 0.95, flip: rng() < 0.5, sprite });
        }
        placed++;
      }
    }

    // Kilka pojedynczych drzew wysuniętych niesymetrycznie w szersze rozwidlenia i zakola ścieżek
    for (let attempt = 0; attempt < 420; attempt++) {
      const x = 220 + rng() * (FOREST_W - 440);
      const y = 220 + rng() * (FOREST_H - 440);
      if (overlapsCottageZone(x, y, 70) || nearProtected(x, y, 125)) continue;
      const sd = forestSignedDist(x, y);
      if (sd < -16 || sd > 6) continue;
      // Upewnij się, że nie blokujemy wąskiej ścieżki — wymagamy dużej wolnej przestrzeni obok
      let minCenterDist = Infinity;
      for (const s of forestTrailSegments) {
        const d = distToSegment(x, y, s.x1, s.y1, s.x2, s.y2);
        if (d < minCenterDist) minCenterDist = d;
      }
      if (minCenterDist < 54) continue;
      if (hasTreeCloserThan(x, y, 115)) continue;
      const t = pickCanopyTree(x, y, rng);
      t.scale = 0.8 + rng() * 0.22;
      t.r = 19;
      addTree(t);
    }

    // 4. Pre-render malarskiego, pikselowo teksturowanego podłoża lasu (2240x1408 @ 2x)
    //    Zamiast płaskiego brązowego paska z kropkami: pole odległości + ditherowanie Bayera 4x4,
    //    wielotonowa faktura ubitej ziemi i kolein, mech wnikający w brzegi ścieżki oraz skupiska paproci, korzeni i liści.
    const gw = FOREST_W / 2;
    const gh = FOREST_H / 2;
    const groundCanvas = document.createElement("canvas");
    groundCanvas.width = gw;
    groundCanvas.height = gh;
    const gctx = groundCanvas.getContext("2d");
    gctx.imageSmoothingEnabled = false;

    const DF_STEP = 32;
    const dfCols = Math.ceil(FOREST_W / DF_STEP) + 1;
    const dfRows = Math.ceil(FOREST_H / DF_STEP) + 1;
    const sdGrid = new Float32Array(dfCols * dfRows);
    const clearGrid = new Float32Array(dfCols * dfRows);

    for (let ry = 0; ry < dfRows; ry++) {
      const wy = ry * DF_STEP;
      for (let rx = 0; rx < dfCols; rx++) {
        const wx = rx * DF_STEP;
        const idx = ry * dfCols + rx;
        sdGrid[idx] = forestSignedDist(wx, wy);

        let cm = 0;
        for (const g of FOREST_GLADES) {
          if (g.kind !== "clearing" && g.kind !== "grandma") continue;
          const nd = Math.hypot((wx - g.x) / g.rx, (wy - g.y) / g.ry);
          const v = Math.max(0, Math.min(1, (1.16 - nd) / 0.34));
          if (v > cm) cm = v;
        }
        clearGrid[idx] = cm;
      }
    }

    // Szybka okresowa tablica szumu 256x256 (eliminuje miliony wywołań funkcji szumu na starcie!)
    const LUT_N = 256;
    const noiseLut = new Float32Array(LUT_N * LUT_N);
    for (let ly = 0; ly < LUT_N; ly++) {
      for (let lx = 0; lx < LUT_N; lx++) {
        // Płynny szum cykliczny o okresie 256
        const nx = (lx / LUT_N) * 16;
        const ny = (ly / LUT_N) * 16;
        const ix = Math.floor(nx) & 15;
        const iy = Math.floor(ny) & 15;
        const ix1 = (ix + 1) & 15;
        const iy1 = (iy + 1) & 15;
        const fx = nx - Math.floor(nx);
        const fy = ny - Math.floor(ny);
        const u = fx * fx * (3 - 2 * fx);
        const v = fy * fy * (3 - 2 * fy);
        const a = hash2D(ix, iy);
        const b = hash2D(ix1, iy);
        const c = hash2D(ix, iy1);
        const d = hash2D(ix1, iy1);
        noiseLut[(ly << 8) | lx] = (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
      }
    }

    const bayer4 = [
      0 / 16,  8 / 16,  2 / 16, 10 / 16,
     12 / 16,  4 / 16, 14 / 16,  6 / 16,
      3 / 16, 11 / 16,  1 / 16,  9 / 16,
     15 / 16,  7 / 16, 13 / 16,  5 / 16
    ];

    const dirtRamp = [
      [21, 18, 24], // mokry popiół i cień na skraju ścieżki
      [30, 26, 32], // ciemna ziemia nocna
      [40, 34, 40], // ubity zimny trakt
      [51, 44, 50], // przetarty popielaty środek
      [63, 55, 60]  // blade, suche przetarcia w blasku księżyca
    ];
    const meadowRamp = [
      [13, 19, 21], // głęboki chłód na skraju polany
      [18, 27, 29], // zgaszona trawa nocna
      [24, 36, 36], // główna, zwiędła murawa polany
      [31, 46, 44], // księżycowe prześwity
      [39, 57, 53]  // chłodny blask na mchu
    ];
    const forestFloorRamp = [
      [7, 9, 13],   // otchłanny cień pod koronami
      [10, 14, 19], // martwa ściółka
      [14, 19, 24], // nocny mech
      [19, 26, 31]  // zimne kępy mchu przy ścieżkach
    ];

    function pickRgb(ramp, val, x, y) {
      const s = Math.max(0, Math.min(ramp.length - 1.001, val * (ramp.length - 1)));
      const i = s | 0;
      const b = bayer4[((y & 3) << 2) | (x & 3)];
      return ramp[s - i > b ? Math.min(ramp.length - 1, i + 1) : i];
    }

    if (typeof gctx.createImageData === "function") {
      const img = gctx.createImageData(gw, gh);
      const data = img.data;
      const invStep = 2 / DF_STEP; // 1 px na groundCanvas = 2 px w świecie

      for (let py = 0; py < gh; py++) {
        const fy = py * invStep;
        const y0 = fy | 0;
        const y1 = Math.min(dfRows - 1, y0 + 1);
        const ty = fy - y0;
        const row0 = y0 * dfCols;
        const row1 = y1 * dfCols;

        for (let px = 0; px < gw; px++) {
          const fx = px * invStep;
          const x0 = fx | 0;
          const x1 = Math.min(dfCols - 1, x0 + 1);
          const tx = fx - x0;

          // Dwuliniowa interpolacja pola odległości i maski polan
          const sdTop = sdGrid[row0 + x0] + (sdGrid[row0 + x1] - sdGrid[row0 + x0]) * tx;
          const sdBot = sdGrid[row1 + x0] + (sdGrid[row1 + x1] - sdGrid[row1 + x0]) * tx;
          const sd = sdTop + (sdBot - sdTop) * ty;

          const cmTop = clearGrid[row0 + x0] + (clearGrid[row0 + x1] - clearGrid[row0 + x0]) * tx;
          const cmBot = clearGrid[row1 + x0] + (clearGrid[row1 + x1] - clearGrid[row1 + x0]) * tx;
          const cm = cmTop + (cmBot - cmTop) * ty;

          // Błyskawiczne odczyty 3 oktaw szumu z okresowej tablicy LUT
          const nBroad = noiseLut[(((py >> 1) & 255) << 8) | ((px >> 1) & 255)];
          const nMed = noiseLut[((((py * 2 + 53) & 255) << 8) | ((px * 2 + 117) & 255))];
          const nFine = noiseLut[((((py * 5 + 19) & 255) << 8) | ((px * 5 + 83) & 255))];
          const grain = nBroad * 0.52 + nMed * 0.32 + nFine * 0.16;

          const b = bayer4[((py & 3) << 2) | (px & 3)];
          const warpedSd = sd + nBroad * 14 + nMed * 6;

          let rgb;
          if (cm > 0.18 && warpedSd < 14) {
            const meadowBlend = Math.max(0, Math.min(1, (cm - 0.18) / 0.55 + nBroad * 0.22));
            if (meadowBlend > b) {
              const sunDapple = 0.44 + grain * 0.48 + (cm - 0.45) * 0.25 - Math.max(0, (warpedSd + 22) / 55) * 0.26;
              rgb = pickRgb(meadowRamp, sunDapple, px, py);
            } else {
              const wear = Math.max(0, Math.min(1, (-warpedSd) / 68)) * 0.65 + grain * 0.38;
              rgb = pickRgb(dirtRamp, wear, px, py);
            }
          } else if (warpedSd < 2) {
            // Naturalna leśna ścieżka: nieregularne przetarcia ziemi, wilgotne zagłębienia i mech na poboczach
            const edgeDist = -warpedSd;
            const grassCreep = Math.max(0, 1 - edgeDist / 26) + nBroad * 0.28 + nMed * 0.16;
            if (grassCreep > 0.68 + b * 0.32) {
              const mossTone = 0.45 + grain * 0.45;
              rgb = pickRgb(forestFloorRamp, mossTone, px, py);
            } else {
              const centerWear = Math.min(1, edgeDist / 58) * 0.56;
              const soilTone = 0.2 + centerWear + grain * 0.48;
              rgb = pickRgb(dirtRamp, soilTone, px, py);
            }
          } else {
            const edgeLight = Math.max(0, 1 - warpedSd / 80) * 0.28;
            const floorTone = 0.28 + edgeLight + grain * 0.46;
            rgb = pickRgb(forestFloorRamp, floorTone, px, py);
          }

          const o = (py * gw + px) * 4;
          data[o] = rgb[0];
          data[o + 1] = rgb[1];
          data[o + 2] = rgb[2];
          data[o + 3] = 255;
        }
      }
      gctx.putImageData(img, 0, 0);
    } else {
      gctx.fillStyle = "#121f16";
      gctx.fillRect(0, 0, gw, gh);
    }

    // Kamienna, łagodnie wijąca się ścieżka ogrodowa przed Chatką Babci z kępkami kwiatów i mchu
    const pathStones = [
      [0, -4, 15, 6], [-7, 4, 11, 5], [5, 6, 10, 5], [-3, 14, 13, 6],
      [6, 22, 11, 5], [-8, 25, 10, 5], [-1, 33, 12, 6], [4, 42, 10, 5],
      [-6, 46, 11, 5], [0, 54, 12, 5], [-4, 63, 10, 5], [5, 67, 9, 4],
      [-1, 74, 11, 5]
    ];
    for (let i = 0; i < pathStones.length; i++) {
      const [ox, oy, sw, sh] = pathStones[i];
      const sx = Math.round(FOREST_COTTAGE.x * 0.5 + ox - sw * 0.5);
      const sy = Math.round(FOREST_COTTAGE.y * 0.5 + oy);
      gctx.fillStyle = "#10121a";
      gctx.fillRect(sx - 1, sy - 1, sw + 2, sh + 2);
      gctx.fillStyle = i % 3 === 0 ? "#47434d" : i % 3 === 1 ? "#3a3740" : "#403c45";
      gctx.fillRect(sx, sy, sw, sh);
      gctx.fillStyle = "#5e5966";
      gctx.fillRect(sx + 1, sy, Math.max(2, sw - 2), 1);
      gctx.fillStyle = "#29262e";
      gctx.fillRect(sx + 1, sy + sh - 1, Math.max(2, sw - 2), 1);
    }
    // Drobne rabatki z mrocznymi kwiatkami przy ganku i wzdłuż ścieżki
    const gardenFlowers = [
      [-48, -6, "#b82e43"], [-42, -2, "#cfc6b6"], [-54, 2, "#7c5fa3"],
      [44, -6, "#b82e43"], [50, -1, "#cfc6b6"], [38, 3, "#b82e43"],
      [-18, 24, "#cfc6b6"], [19, 32, "#b82e43"], [-17, 50, "#7c5fa3"], [18, 56, "#cfc6b6"]
    ];
    for (const [fx, fy, fcol] of gardenFlowers) {
      const gx = Math.round(FOREST_COTTAGE.x * 0.5 + fx);
      const gy = Math.round(FOREST_COTTAGE.y * 0.5 + fy);
      gctx.fillStyle = "#172621";
      gctx.fillRect(gx - 2, gy, 5, 3);
      gctx.fillStyle = "#243b32";
      gctx.fillRect(gx - 1, gy - 1, 3, 2);
      gctx.fillStyle = fcol;
      gctx.fillRect(gx, gy - 1, 2, 2);
    }

    // Naturalne skupiska detali na ziemi (zamiast przypadkowych kropek!):
    // 1. Rozłożyste kępy nocnych paproci wzdłuż krawędzi lasu i polan
    function drawFernCluster(cx, cy) {
      gctx.fillStyle = "#0a1012";
      gctx.fillRect(cx - 4, cy + 1, 9, 3);
      gctx.fillStyle = "#142422";
      gctx.fillRect(cx - 4, cy - 1, 9, 2);
      gctx.fillRect(cx - 2, cy - 3, 5, 5);
      gctx.fillStyle = "#203834";
      gctx.fillRect(cx - 3, cy - 1, 3, 1);
      gctx.fillRect(cx + 1, cy - 1, 3, 1);
      gctx.fillRect(cx - 1, cy - 3, 2, 3);
      gctx.fillStyle = "#2e4f47";
      gctx.fillRect(cx - 2, cy - 2, 1, 1);
      gctx.fillRect(cx + 2, cy - 2, 1, 1);
      gctx.fillRect(cx, cy - 3, 1, 1);
    }

    // 2. Wystające, kręte korzenie drzew wnikające z pobocza w ziemię ścieżki
    function drawRootTendril(cx, cy, dirX, dirY) {
      let rx = cx, ry = cy;
      const len = 7 + Math.floor(rng() * 7);
      for (let s = 0; s < len; s++) {
        const thick = s < 3 ? 2 : 1;
        gctx.fillStyle = "#110d12";
        gctx.fillRect(Math.round(rx), Math.round(ry) + 1, thick + 1, thick);
        gctx.fillStyle = s < 4 ? "#2b2022" : "#21191c";
        gctx.fillRect(Math.round(rx), Math.round(ry), thick, thick);
        rx += dirX + (rng() - 0.5) * 0.7;
        ry += dirY + (rng() - 0.5) * 0.7;
      }
    }

    // 3. Naturalne skupiska 3–5 kamyków wtopionych w ziemię ścieżki
    function drawStoneCluster(cx, cy) {
      const cnt = 2 + Math.floor(rng() * 3);
      for (let k = 0; k < cnt; k++) {
        const ox = Math.round(cx + (rng() - 0.5) * 10);
        const oy = Math.round(cy + (rng() - 0.5) * 7);
        const sw = 2 + Math.floor(rng() * 3);
        const sh = 2 + (rng() < 0.35 ? 1 : 0);
        gctx.fillStyle = "#141218";
        gctx.fillRect(ox, oy + 1, sw + 1, sh);
        gctx.fillStyle = k === 0 ? "#45404a" : "#343038";
        gctx.fillRect(ox, oy, sw, sh);
        gctx.fillStyle = "#5c5663";
        gctx.fillRect(ox, oy, Math.max(1, sw - 1), 1);
      }
    }

    // 4. Zawieje opadłych, rdzawych liści przy skraju ścieżek
    function drawLeafDrift(cx, cy) {
      const lCols = ["#421f24", "#54272b", "#382126", "#2e1a1f"];
      const cnt = 5 + Math.floor(rng() * 6);
      for (let k = 0; k < cnt; k++) {
        const lx = Math.round(cx + (rng() - 0.5) * 16);
        const ly = Math.round(cy + (rng() - 0.5) * 10);
        gctx.fillStyle = lCols[Math.floor(rng() * lCols.length)];
        gctx.fillRect(lx, ly, rng() < 0.5 ? 2 : 1, 1);
        if (rng() < 0.4) gctx.fillRect(lx + 1, ly + 1, 1, 1);
      }
    }

    // 5. Kępki bladych i krwistych kwiatów na zwiędłych polanach
    function drawMeadowPatch(cx, cy) {
      const fCols = ["#cfc6b6", "#b83549", "#6a7fa8", "#7d5b91"];
      const col = fCols[Math.floor(rng() * fCols.length)];
      const cnt = 3 + Math.floor(rng() * 4);
      for (let k = 0; k < cnt; k++) {
        const fx = Math.round(cx + (rng() - 0.5) * 14);
        const fy = Math.round(cy + (rng() - 0.5) * 10);
        gctx.fillStyle = "#142422";
        gctx.fillRect(fx, fy + 1, 2, 2);
        gctx.fillStyle = "#243d38";
        gctx.fillRect(fx - 1, fy, 1, 2);
        gctx.fillRect(fx + 2, fy, 1, 2);
        if (k < 3) {
          gctx.fillStyle = col;
          gctx.fillRect(fx, fy, 2, 1);
        }
      }
    }

    // Rozmieszczenie spójnych grup detali wzdłuż krawędzi lasu, ścieżek i na polanach
    for (let i = 0; i < 680; i++) {
      const wx = 120 + rng() * (FOREST_W - 240);
      const wy = 120 + rng() * (FOREST_H - 240);
      const sd = forestSignedDist(wx, wy);
      const gx = Math.round(wx * 0.5);
      const gy = Math.round(wy * 0.5);

      // Krawędź ścieżki i lasu: paprocie, korzenie, skupiska opadłych liści
      if (sd > -26 && sd < 14) {
        const roll = rng();
        if (roll < 0.46) {
          drawFernCluster(gx, gy);
        } else if (roll < 0.78) {
          drawLeafDrift(gx, gy);
        } else {
          // Korzeń skierowany w stronę ścieżki (w dół gradientu sd)
          const ddx = forestSignedDist(wx - 8, wy) - forestSignedDist(wx + 8, wy);
          const ddy = forestSignedDist(wx, wy - 8) - forestSignedDist(wx, wy + 8);
          const dl = Math.hypot(ddx, ddy) || 1;
          drawRootTendril(gx, gy, (ddx / dl) * 1.4, (ddy / dl) * 1.4);
        }
      } else if (sd <= -26) {
        let onClearing = false;
        for (const g of FOREST_GLADES) {
          if ((g.kind === "clearing" || g.kind === "grandma") && Math.hypot((wx - g.x) / g.rx, (wy - g.y) / g.ry) < 0.9) {
            onClearing = true;
            break;
          }
        }
        if (onClearing) {
          if (rng() < 0.72) drawMeadowPatch(gx, gy);
          else drawFernCluster(gx, gy);
        } else {
          const roll = rng();
          if (roll < 0.55) drawStoneCluster(gx, gy);
          else drawLeafDrift(gx, gy);
        }
      }
    }

    return { trees, grid, groundCanvas, spritesSet };
  }

  const forestWorld = buildOrganicForestWorld();
  let forestState = null;

  function queryForestTrees(minX, minY, maxX, maxY) {
    const c0 = Math.max(0, Math.floor(minX / TREE_CELL));
    const c1 = Math.min(TREE_GRID_COLS - 1, Math.floor(maxX / TREE_CELL));
    const r0 = Math.max(0, Math.floor(minY / TREE_CELL));
    const r1 = Math.min(TREE_GRID_ROWS - 1, Math.floor(maxY / TREE_CELL));
    const out = [];
    for (let gy = r0; gy <= r1; gy++) {
      for (let gx = c0; gx <= c1; gx++) {
        const bucket = forestWorld.grid[gy * TREE_GRID_COLS + gx];
        for (let i = 0; i < bucket.length; i++) out.push(bucket[i]);
      }
    }
    return out;
  }

  // Płynne rozwiązywanie kolizji kołowych z pniami drzew, Chatką Babci i granicami lasu
  function resolveForestCircle(pos, radius = 15) {
    pos.x = Math.max(70, Math.min(FOREST_W - 70, pos.x));
    pos.y = Math.max(70, Math.min(FOREST_H - 70, pos.y));

    const nearby = queryForestTrees(pos.x - 90, pos.y - 90, pos.x + 90, pos.y + 90);
    for (let iter = 0; iter < 3; iter++) {
      for (const t of nearby) {
        const dx = pos.x - t.x;
        const dy = pos.y - t.y;
        const minD = radius + t.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2) || 0.001;
          const push = minD - d;
          pos.x += (dx / d) * push;
          pos.y += (dy / d) * push;
        }
      }

      // Kolizja z Chatką Babci (koło vs prostokąt)
      const c = FOREST_COTTAGE_COLLIDER;
      const closestX = Math.max(c.x, Math.min(pos.x, c.x + c.w));
      const closestY = Math.max(c.y, Math.min(pos.y, c.y + c.h));
      const cdx = pos.x - closestX;
      const cdy = pos.y - closestY;
      const cd2 = cdx * cdx + cdy * cdy;
      if (cd2 < radius * radius) {
        if (cd2 > 0.0001) {
          const cd = Math.sqrt(cd2);
          pos.x += (cdx / cd) * (radius - cd);
          pos.y += (cdy / cd) * (radius - cd);
        } else {
          pos.y = c.y + c.h + radius;
        }
      }

      // Gęste poszycie leśne — uniemożliwia przeciśnięcie się głęboko poza ścieżki między pniami
      const sd = forestSignedDist(pos.x, pos.y);
      if (sd > 14) {
        const eps = 6;
        const gx = forestSignedDist(pos.x + eps, pos.y) - forestSignedDist(pos.x - eps, pos.y);
        const gy = forestSignedDist(pos.x, pos.y + eps) - forestSignedDist(pos.x, pos.y - eps);
        const glen = Math.hypot(gx, gy) || 1;
        const push = sd - 14;
        pos.x -= (gx / glen) * push;
        pos.y -= (gy / glen) * push;
      }
    }
  }

  function createForestWanderNpc({ avatarKey, nodeKey, dirRow, invite, speed, pauseMin, pauseMax, allowedNodes }) {
    const pos = FOREST_NODES[nodeKey];
    const spec = AVATAR_SPECS[avatarKey];
    return {
      avatarKey,
      x: pos.x,
      y: pos.y,
      dirRow,
      active: true,
      invite,
      currentNode: nodeKey,
      prevNode: null,
      targetNode: null,
      pathPts: null,
      pathIdx: 0,
      speed,
      pauseMin,
      pauseMax,
      pauseTimer: 0.4 + Math.random() * 1.0,
      allowedNodes,
      moving: false,
      animElapsed: 0,
      animFrame: spec?.idleFrame ?? 0
    };
  }

  function updateForestWanderNpc(npc, dt) {
    if (!npc || !npc.active) return;
    const spec = AVATAR_SPECS[npc.avatarKey];
    const dxP = player.x - npc.x;
    const dyP = player.y - npc.y;
    const distP = Math.hypot(dxP, dyP);

    // Gdy gracz podchodzi blisko, NPC zatrzymuje się i obraca w jego stronę (łatwa interakcja)
    if (distP < 215) {
      npc.dirRow = vectorToDirRow(dxP, dyP, npc.dirRow);
      npc.moving = false;
      npc.animElapsed = 0;
      npc.animFrame = spec?.idleFrame ?? 0;
      npc.pauseTimer = Math.max(npc.pauseTimer, 0.75);
      return;
    }

    if (npc.pauseTimer > 0) {
      npc.pauseTimer -= dt;
      npc.moving = false;
      npc.animElapsed = 0;
      npc.animFrame = spec?.idleFrame ?? 0;
      return;
    }

    // Wybór kolejnej połączonej ścieżki w grafie lasu
    if (!npc.pathPts) {
      const allEdges = (forestGraph[npc.currentNode] || []).filter(
        (e) => !npc.allowedNodes || npc.allowedNodes.has(e.to)
      );
      if (allEdges.length === 0) {
        npc.pauseTimer = 2.0;
        return;
      }
      const nonBack = allEdges.filter((e) => e.to !== npc.prevNode);
      let pool = nonBack.length > 0 ? nonBack : allEdges;

      // Gdy NPC jest bardzo daleko od gracza, z ~48% szansą wybiera kierunek bliższy graczowi,
      // aby łatwiej było na niego naturalnie trafić na rozległych ścieżkach lasu
      if (distP > 920 && pool.length > 1 && Math.random() < 0.48) {
        pool = pool
          .slice()
          .sort((a, b) => {
            const na = FOREST_NODES[a.to];
            const nb = FOREST_NODES[b.to];
            return Math.hypot(na.x - player.x, na.y - player.y) - Math.hypot(nb.x - player.x, nb.y - player.y);
          })
          .slice(0, Math.max(1, Math.ceil(pool.length / 2)));
      }

      const chosen = pool[Math.floor(Math.random() * pool.length)];
      npc.pathPts = chosen.pts;
      npc.pathIdx = 1;
      npc.targetNode = chosen.to;
    }

    // Płynny marsz po punktach krzywej ścieżki z zachowaniem skrótu perspektywicznego osi Y
    const prevX = npc.x;
    const prevY = npc.y;
    let remaining = npc.speed * dt;
    while (remaining > 0 && npc.pathPts && npc.pathIdx < npc.pathPts.length) {
      const wp = npc.pathPts[npc.pathIdx];
      const wx = wp.x - npc.x;
      const wy = wp.y - npc.y;
      const wGroundDist = Math.hypot(wx, wy / PERSP_Y_SCALE);
      if (wGroundDist <= remaining) {
        npc.x = wp.x;
        npc.y = wp.y;
        remaining -= wGroundDist;
        npc.pathIdx++;
      } else {
        const t = remaining / wGroundDist;
        npc.x += wx * t;
        npc.y += wy * t;
        remaining = 0;
      }
    }

    resolveForestCircle(npc, 14);

    if (npc.pathPts && npc.pathIdx >= npc.pathPts.length) {
      npc.prevNode = npc.currentNode;
      npc.currentNode = npc.targetNode;
      npc.targetNode = null;
      npc.pathPts = null;
      npc.pathIdx = 0;
      npc.pauseTimer = npc.pauseMin + Math.random() * (npc.pauseMax - npc.pauseMin);
    }

    const mdx = npc.x - prevX;
    const mdy = npc.y - prevY;
    const mGroundDist = Math.hypot(mdx, mdy / PERSP_Y_SCALE);
    if (mGroundDist > 0.25) {
      npc.dirRow = vectorToDirRow(mdx, mdy / PERSP_Y_SCALE, npc.dirRow);
      if (!npc.moving) {
        npc.moving = true;
        npc.animElapsed = 0;
        npc.animFrame = ((spec?.idleFrame ?? 0) + 1) % (spec?.frames ?? 4);
      } else {
        npc.animElapsed += dt * (spec?.fps ?? 6) * 0.85;
        while (npc.animElapsed >= 1) {
          npc.animElapsed -= 1;
          npc.animFrame = (npc.animFrame + 1) % (spec?.frames ?? 4);
        }
      }
    } else {
      npc.moving = false;
      npc.animElapsed = 0;
      npc.animFrame = spec?.idleFrame ?? 0;
    }
  }

  function enterForest() {
    scene = "forest";
    modalOpen = false;
    activeBubble = null;
    typeState.lastInviteNpc = null;
    setBgmTrack("forest", 2.4);

    // Losowe węzły startowe dla Myśliwego i Wilka na krętych ścieżkach lasu
    const hunterNodeKeys = ["nB", "nA", "nJ", "nC"];
    const wolfNodeKeys = ["nD", "nE", "nK", "nG"];
    const hNodeKey = hunterNodeKeys[Math.floor(Math.random() * hunterNodeKeys.length)];
    const wNodeKey = wolfNodeKeys[Math.floor(Math.random() * wolfNodeKeys.length)];
    const bPos = { x: FOREST_COTTAGE.x, y: FOREST_COTTAGE.y + 42 }; // Babcia przed drzwiami chatki

    const hunterAllowed = new Set(Object.keys(FOREST_NODES).filter((k) => k !== "grandma"));
    const wolfAllowed = new Set(Object.keys(FOREST_NODES).filter((k) => k !== "grandma" && k !== "start"));
    const kapturekAllowed = new Set(["center", "nD", "nJ", "nE", "nK", "nG", "nC", "nB", "clearing1", "clearing3"]);

    // 4 Sałaty rozmieszczone bezpośrednio na krętych ścieżkach lasu
    const lettuceTrailIndices = [1, 9, 12, 6];
    const lettuces = lettuceTrailIndices.map((idx) => {
      const pts = forestTrails[idx].pts;
      const mid = pts[Math.floor(pts.length / 2)];
      return { x: Math.round(mid.x), y: Math.round(mid.y), taken: false };
    });

    // Zając Patrik na KAŻDEJ z 3 organicznych polan — kica swobodnie po polanie i ucieka przed graczem
    const clearingGlades = FOREST_GLADES.filter((g) => g.kind === "clearing");
    const rabbits = clearingGlades.map((g, idx) => ({
      id: `r${idx + 1}`,
      clearing: String(idx + 1),
      cx: g.x,
      cy: g.y,
      rx: g.rx - 44,
      ry: g.ry - 44,
      x: g.x + (idx === 1 ? -20 : 18),
      y: g.y + 10,
      facing: 1,
      dirRow: idx === 1 ? DIR_ROW.down_left : DIR_ROW.down_right,
      moving: false,
      animElapsed: 0,
      animFrame: AVATAR_SPECS.patrik.idleFrame,
      wanderX: null,
      wanderY: null,
      wanderPause: 0.8 + Math.random() * 1.8,
      caught: false
    }));

    forestState = {
      lettuceCount: 0,
      hasRabbit: false,
      hasRifle: false,
      hasBasket: false,
      knowsHunterPlan: false,
      hunterTalked: false,
      hunterAsked: false,
      wolfProbed: false,
      kapturekProbed: false,
      grandmaAsked: false,
      wolfState: "unmet", // "unmet" | "wild" | "threatened" | "friendly" | "slain_by_kapturek"
      kapturekState: "waiting", // "waiting" | "following" | "dead" | "devourer"
      hunter: createForestWanderNpc({
        avatarKey: "hunter",
        nodeKey: hNodeKey,
        dirRow: DIR_ROW.down,
        invite: "Stój, wędrowcze... Ten las nie wybacza pustych dłoni.",
        speed: 108,
        pauseMin: 1.0,
        pauseMax: 2.3,
        allowedNodes: hunterAllowed
      }),
      wolf: createForestWanderNpc({
        avatarKey: "wolf",
        nodeKey: wNodeKey,
        dirRow: DIR_ROW.down_left,
        invite: "Pachniesz popiołem zza krawędzi kartki... Podejdź.",
        speed: 132,
        pauseMin: 0.7,
        pauseMax: 1.7,
        allowedNodes: wolfAllowed
      }),
      kapturek: createForestWanderNpc({
        avatarKey: "kapturek",
        nodeKey: "center",
        dirRow: DIR_ROW.down,
        invite: "Ktoś znów zszedł ze ścieżki... Zatrzymaj się na chwilę.",
        speed: 88,
        pauseMin: 1.4,
        pauseMax: 2.9,
        allowedNodes: kapturekAllowed
      }),
      grandma: { x: bPos.x, y: bPos.y },
      followers: {
        wolf: { active: false, x: 0, y: 0, facing: -1, dirRow: DIR_ROW.left, moving: false, animElapsed: 0, animFrame: AVATAR_SPECS.wolf.idleFrame },
        kapturek: { active: false, x: 0, y: 0, facing: 1, dirRow: DIR_ROW.right, moving: false, animElapsed: 0, animFrame: AVATAR_SPECS.kapturek.idleFrame }
      },
      lettuces,
      rabbits
    };

    const start = FOREST_NODES.start;
    player.x = start.x;
    player.y = start.y;
    player.facing = 1;
    player.dirRow = DIR_ROW.down_right;
    player.moving = false;
    player.animElapsed = 0;
    player.animFrame = AVATAR_SPECS.player.idleFrame;
    resetPlayerTrail(player.x, player.y);
    snapCamera(FOREST_W, FOREST_H);
    updateHud();
  }

  function finishForestTale({
    route,
    endingKey = null,
    orbColor,
    orbLabel,
    title,
    summary,
    wolfSurvivesFriendly = false,
    crippled = false,
    devourer = false,
    corruptionAdd = 0,
    insightAdd = 0,
    souvenirs = [],
    cutscene = null
  }) {
    globalState.completedRedRidingHood = true;
    globalState.lastBookCompleted = "red";
    globalState.lastEndingType = route;
    globalState.lastEndingKey = endingKey;
    globalState.lastEndingSummary = summary;

    if (wolfSurvivesFriendly) globalState.permanentWolf = true;
    if (crippled) globalState.isCrippled = true;
    if (devourer) globalState.kapturekDevourer = true;
    if (corruptionAdd > 0) globalState.corruption += corruptionAdd;
    if (insightAdd > 0) globalState.insight += insightAdd;

    // Zapisz Kulę per księga (zastępuje poprzednią kulę z Księgi I, ale nie blokuje Kuli z Księgi II!)
    const existingRedIdx = globalState.orbs.findIndex((o) => o.bookId === "red");
    const newRedOrb = { bookId: "red", color: orbColor, name: orbLabel };
    if (existingRedIdx >= 0) globalState.orbs[existingRedIdx] = newRedOrb;
    else globalState.orbs.push(newRedOrb);

    // Dodaj zdobyte Pamiątki do Biurka Poświęcenia
    for (const s of souvenirs) {
      if (!globalState.souvenirs.some((x) => x.name === s.name)) {
        globalState.souvenirs.push(s);
      }
    }

    const orbCls = orbColor === "gold" ? "orb-gold" : orbColor === "crimson" ? "orb-crimson" : "orb-blue";
    let extraNote = "";
    if (wolfSurvivesFriendly) extraNote += "\n\n[STAŁY EFEKT] Oswojony Wilk przeżył — od teraz idzie przy Tobie przez Bibliotekę i kolejne księgi.";
    if (devourer) extraNote += "\n\n[STAŁA KARA] Echo Pożeraczki w Wilczej Skórze wsiąkło w podziemia Biblioteki — sprawdź Kratę do Lochu.";
    if (crippled) extraNote += "\n\n[STAŁA KARA] Efekt KULAWY — piętno Paktu Krwi trwale złamało Twój krok (-45% prędkości ruchu).";
    if (souvenirs.length > 0) extraNote += `\n\n[PAMIĄTKI] Zdobyto: ${souvenirs.map((s) => s.name).join(", ")} (możesz je złożyć przy Biurku Poświęcenia).`;

    const showEndingModal = () => {
      playOrbTrophySound(orbColor);
      openModal({
        title,
        orb: { cls: orbCls, label: orbLabel, souvenirs },
        body: summary + extraNote,
        dismissable: false,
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
    };

    if (cutscene) {
      closeModal();
      openSceneCutscene({
        sceneId: cutscene.sceneId,
        badge: cutscene.badge || "ZAKOŃCZENIE KSIĘGI I",
        title: cutscene.title || title,
        caption: cutscene.caption || summary,
        tone: cutscene.tone || (orbColor === "gold" ? "gold" : orbColor === "blue" ? "blue" : "crimson"),
        variant: cutscene.variant || "",
        onContinue: showEndingModal
      });
    } else {
      showEndingModal();
    }
  }

  // Konwersacja: Myśliwy (najpierw pytanie wprowadzające, potem permanentnie znika i odblokowuje akcje)
  function talkToHunter() {
    const fs = forestState;
    fs.hunterTalked = true;
    const canTakeRifle = !fs.hasRifle && fs.wolfState !== "friendly" && fs.wolfState !== "slain_by_kapturek";

    if (!fs.hunterAsked) {
      openModal({
        title: "Myśliwy",
        rightPortrait: "hunter",
        rightName: "Myśliwy",
        body:
          "Mężczyzna stoi nieruchomo w cieniu sosen, oparty o lufę dwururki. Nawet gdy oddycha, z jego ust nie unosi się para.\n\n" +
          "„Kolejny wędrowiec z zapachem starego papieru na płaszczu. Jeśli szukasz dziewczyny w czerwieni, idź do serca labiryntu. Tylko uważaj — w tym borze nie każde mięso wie, że jest zwierzyną.”",
        choices: [
          {
            label: "„Co właściwie tu robisz pośrodku mroku z nabitą strzelbą?”",
            onClick: () => {
              fs.hunterAsked = true;
              openModal({
                title: "Myśliwy — Łowy w Pętli",
                rightPortrait: "hunter",
                rightName: "Myśliwy",
                body:
                  "Myśliwy przesuwa kciukiem po kurku dwururki i uśmiecha się krzywo.\n\n" +
                  "„Pilnuję porządku, Wędrowcze. W tej baśni wszyscy udają ofiary, dopóki nie zapadnie noc. Ktoś musi dopilnować, żeby ścieżka do chatki skończyła się tak, jak powinna... albo żeby w końcu ucichła na dobre. Teraz mów — czego ode mnie chcesz?”",
                choices: [{ label: "Przejdź do wyboru akcji", onClick: talkToHunter }]
              });
            }
          },
          { label: "Odejdź bez słowa", onClick: closeModal }
        ]
      });
      return;
    }

    const choices = [];
    if (!fs.knowsHunterPlan) {
      choices.push({
        label: "Przyjrzyj się jego dłoniom i kolbie strzelby — po co naprawdę tu przyszedłeś?",
        style: "truth",
        onClick: () => {
          fs.knowsHunterPlan = true;
          globalState.insight++;
          updateHud();
          openModal({
            title: "Myśliwy — Pęknięta Maska",
            rightPortrait: "hunter",
            rightName: "Myśliwy",
            body:
              "Zanim zdąży cofnąć rękę, dostrzegasz dwa szczegóły: na wytartej kolbie strzelby wyryto blady, żółty znak, a przy jego pasie zwisa mosiężny klucz do chatki Babci — lepki od starej, sczerniałej krwi.\n\n" +
              "„Masz zbyt bystre oczy jak na kogoś, kto dopiero wyszedł zza kartki. Myślisz, że to Wilk jest tu rzeźnikiem? Stara z końca lasu pamięta zbyt wiele z tego, co było przed tą pętlą. Ktoś musi ją uciszyć.”",
            choices: [
              ...(canTakeRifle
                ? [
                    {
                      label: "Zachowaj chłodny spokój i przyjmij jego Strzelbę",
                      onClick: () => {
                        fs.hasRifle = true;
                        fs.hunter.done = true;
                        fs.hunter.invite = "Zobaczymy się na progu starej chatki — wtedy rozstrzygniemy, kto kogo przeżyje.";
                        updateHud();
                        openModal({
                          title: "Myśliwy — Zimne Żelazo",
                          rightPortrait: "hunter",
                          rightName: "Myśliwy",
                          body:
                            "„Mądrze. Żelazo rozwiązuje spory szybciej niż sumienie. Zobaczymy się na progu starej chatki — wtedy rozstrzygniemy, kto kogo przeżyje.”",
                          choices: [{ label: "Ukryj Strzelbę i odejdź", onClick: closeModal }]
                        });
                      }
                    }
                  ]
                : []),
              {
                label: "Zapytaj o dziwny, żółty znak wyryty na drewnie",
                style: "truth",
                onClick: () =>
                  openModal({
                    title: "Myśliwy — Ślad Reżysera",
                    rightPortrait: "hunter",
                    rightName: "Myśliwy",
                    body:
                      "Myśliwy spluwa w mech. Jego głos po raz pierwszy traci pewność.\n\n" +
                      "„Znalazłem tę broń opartą o drzewo, gdy obudziłem się w tej księdze po raz pierwszy... albo setny. Za każdym razem, kiedy patrzę w ten znak, słyszę brawa zza mgły. Zejdź mi z oczu, zanim zmienię zdanie.”",
                    choices: [
                      {
                        label: "Odejdź, zachowując tę wiedzę (Wgląd +1)",
                        onClick: () => {
                          fs.hunter.done = true;
                          fs.hunter.invite = "Zejdź mi z oczu, zanim zmienię zdanie.";
                          closeModal();
                        }
                      }
                    ]
                  })
              },
              {
                label: "Wycofaj się w milczeniu — wiesz już dość",
                onClick: () => {
                  fs.hunter.done = true;
                  fs.hunter.invite = "Wiesz już dość, wędrowcze. Idź swoją ścieżką.";
                  closeModal();
                }
              }
            ]
          });
        }
      });
    }

    if (canTakeRifle) {
      choices.push({
        label: "Przyjmij od niego Strzelbę bez zadawania pytań",
        onClick: () => {
          fs.hasRifle = true;
          fs.hunter.done = true;
          fs.hunter.invite = "Lufa budzi posłuszeństwo albo szaleństwo. Do zobaczenia pod chatką.";
          updateHud();
          openModal({
            title: "Myśliwy — Dar Przemocy",
            rightPortrait: "hunter",
            rightName: "Myśliwy",
            body:
              "Kolba jest ciężka i niepokojąco ciepła, jakby broń dopiero co wystrzeliła.\n\n" +
              "„Weź ją. Lufa budzi w tym lesie posłuszeństwo — albo szaleństwo. Jedno i drugie działa na moją korzyść. Do zobaczenia pod chatką na końcu mroku.”",
            choices: [{ label: "Ruszaj dalej ze Strzelbą", onClick: closeModal }]
          });
        }
      });
    }

    choices.push({
      label: "Zaproponuj Pakt Krwi — wytnijcie ten las w pień (Droga Upadku)",
      style: "crimson",
      onClick: () =>
        openModal({
          title: "Myśliwy — Pakt Krwi",
          rightPortrait: "hunter",
          rightName: "Myśliwy",
          body:
            "Myśliwy zamiera, po czym na jego ustach pojawia się wąski, okrutny uśmiech. Wyciąga dłoń w rękawicy zszarzałej od prochu.\n\n" +
            "„Chcesz spalić cały ten teatr razem z aktorami? Dobrze. Ale pamiętaj — ten las nie pozwala wyjść z rzezi bez rany, której nie zagoi żadna kolejna księga.”",
          choices: [
            {
              label: "Uściśnij jego dłoń — niech nie zostanie żaden świadek",
              style: "crimson",
              onClick: () =>
                finishForestTale({
                  route: "evil",
                  endingKey: "rzez",
                  orbColor: "crimson",
                  orbLabel: "Karmazynowa Kula (Pieczęć Zdrady)",
                  title: "Droga II — Pakt Krwi (Rzeź w Lesie)",
                  summary:
                    "Wspólnie przeszliście przez ścieżki niczym zaraza. Pierwszy padł Wilk, potem ucichł szept szkarłatnego kaptura, a na końcu płomień pochłonął próg chatki Babci.\n\n" +
                    "Gdy opadł dym, Myśliwy zniknął — zostawiając ci kulę w nodze jako zapłatę za przysługę. Las zamilkł, lecz twój krok został złamany na zawsze.",
                  crippled: true,
                  corruptionAdd: 3,
                  souvenirs: [{ name: "Nabój Myśliwego", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }],
                  cutscene: {
                    sceneId: "ending_kapturek_karmazyn_rzez",
                    badge: "ZAKOŃCZENIE — UPADEK",
                    title: "Pakt Krwi — Popiół na Ścieżkach",
                    caption:
                      "Wspólnie z Myśliwym uciszyłeś cały las. Za plecami dogasa chatka Babci, a przeszywający ból w nodze przypomina, że żaden pakt w tej Bibliotece nie jest darmowy.",
                    tone: "crimson"
                  }
                })
            },
            { label: "Cofnij dłoń — jeszcze nie teraz", onClick: talkToHunter }
          ]
        })
    });

    choices.push({ label: "Odejdź bez słowa", onClick: closeModal });

    openModal({
      title: "Myśliwy",
      rightPortrait: "hunter",
      rightName: "Myśliwy",
      body:
        "Mężczyzna stoi nieruchomo w cieniu sosen, oparty o lufę dwururki. Nawet gdy oddycha, z jego ust nie unosi się para.\n\n" +
        "„Kolejny wędrowiec z zapachem starego papieru na płaszczu. Jeśli szukasz dziewczyny w czerwieni, idź do serca labiryntu. Tylko uważaj — w tym borze nie każde mięso wie, że jest zwierzyną.”",
      choices
    });
  }

  // Konwersacja: Wilk (najpierw pytanie, potem permanentnie znika i pojawiają się opcje akcji)
  function talkToWolf() {
    const fs = forestState;

    if (!fs.wolfProbed) {
      openModal({
        title: "Wilk",
        rightPortrait: "wolf",
        rightName: "Wilk",
        body:
          "Z mroku między korzeniami wyłania się chuda, ogromna sylwetka o futrze posklejanym żywicą i błotem. Zamiast warkotu słyszysz chrapliwy szept.\n\n" +
          "„Czuję ją stąd — stoi w środku labiryntu i niesie w koszyku coś, co wcale nie pachnie chlebem. Mój głód rozrywa mi żebra... Przyniosłeś mi ofiarę, czy tylko kolejne kłamstwo?”",
        choices: [
          {
            label: "„Mówisz jak człowiek. Co tu robisz i czym właściwie jest ten las?”",
            style: "truth",
            onClick: () => {
              fs.wolfProbed = true;
              globalState.insight++;
              updateHud();
              openModal({
                title: "Wilk — Głos Głodu",
                rightPortrait: "wolf",
                rightName: "Wilk",
                body:
                  "Wilk kładzie łeb nisko przy korzeniach. Jego żółte ślepia nie mają w sobie dzikości — raczej stare, ludzkie zmęczenie.\n\n" +
                  "„Ona nie boi się moich kłów, Wędrowcze. W poprzednich kołach uciekała — teraz stoi pośrodku ścieżki i czeka, aż dam jej powód, by zedrzeć ze mnie skórę. Mówi, że kocha tylko to, co może zamknąć w sobie. A człowiek ze strzelbą? On nie poluje na mnie. On przyszedł po staruszkę za mchem.”",
                choices: [{ label: "Przejdź do wyboru akcji (Wgląd +1)", onClick: talkToWolf }]
              });
            }
          },
          { label: "Wycofaj się w ciszy", onClick: closeModal }
        ]
      });
      return;
    }

    const choices = [];

    if (fs.hasRabbit) {
      choices.push({
        label: "Złóż mu w ofierze schwytanego Zająca Patrika",
        style: "truth",
        onClick: () => {
          fs.hasRabbit = false;
          fs.wolfState = "friendly";
          fs.wolf.active = false;
          globalState.corruption += 1;
          activateFollower(fs.followers.wolf, fs.wolf.x, fs.wolf.y, fs.wolf.x < player.x ? 1 : -1, "wolf");
          updateHud();
          closeModal();
          openSceneCutscene({
            sceneId: "poswiecenie_patrika",
            badge: "KONSEKWENCJA — OFIARA",
            title: "Krwawa Przysięga Głodu",
            caption:
              "Puszczasz drżącego Zająca na mech. Zanim zdążysz odwrócić wzrok, głód Wilka znajduje ujście — cichy trzask, szare futerko opadające jak popiół i ciepła czerwień na korzeniach.\n\n" +
              "Gdy bestia podnosi łeb, nie ma już w nim szaleństwa. Podchodzi cicho do twojej nogi i kładzie pysk przy twojej dłoni. Związałeś go ofiarą.",
            tone: "crimson",
            onContinue: () => {
              openModal({
                title: "Wilk — Milczący Strażnik",
                rightPortrait: "wolf",
                rightName: "Wilk",
                body:
                  "„Czysta krew za czysty dług. Nie tknę jej w sercu lasu — i pójdę za tobą aż pod próg chatki. Jeśli wyjdę z tej księgi żywy, pójdę za tobą i dalej.”",
                choices: [{ label: "Ruszaj dalej z Wilkiem", onClick: closeModal }]
              });
            }
          });
        }
      });
    }

    if (fs.hasRifle) {
      choices.push({
        label: "Wyceluj w niego ze Strzelby Myśliwego i zmuś do posłuszeństwa",
        style: "crimson",
        onClick: () => {
          fs.wolfState = "threatened";
          fs.wolf.active = false;
          activateFollower(fs.followers.wolf, fs.wolf.x, fs.wolf.y, fs.wolf.x < player.x ? 1 : -1, "wolf");
          updateHud();
          closeModal();
          openSceneCutscene({
            sceneId: "zastraszenie_wilka",
            badge: "KONSEKWENCJA — STRACH I ŻELAZO",
            title: "Pod Lufą Myśliwego",
            caption:
              "Szczęk odwodzonego kurka i ostrzegawczy błysk lufy rozdzierają ciszę między pniami. Wilk odskakuje w tył z najeżonym grzbietem — zmuszony do uległości, lecz jego ślepia płoną zimną furią.",
            tone: "crimson",
            onContinue: () => {
              openModal({
                title: "Wilk — Ujarzmiony Strachem",
                rightPortrait: "wolf",
                rightName: "Wilk",
                body:
                  "Wilk cofa się o krok, odsłaniając pożółkłe kły; jego grzbiet drży z wściekłości i głodu.\n\n" +
                  "„Żelazo rzeźnika... Pójdę za tobą, skoro mierzysz mi między oczy. Ale strach nie syci żołądka, Wędrowcze. Gdy poczuję zapach czerwieni, nie ręczę ani za nią, ani za siebie.”",
                choices: [{ label: "Prowadź zastraszonego Wilka", onClick: closeModal }]
              });
            }
          });
        }
      });
    }

    choices.push({
      label: "Zostaw go własnemu głodowi i odejdź w gęstwinę",
      onClick: () => {
        fs.wolfState = "wild";
        fs.wolf.done = true;
        fs.wolf.invite = "Głód wciąż rozrywa mi żebra... Jeśli pójdziesz do środka lasu, nie będę czekał.";
        updateHud();
        closeModal();
      }
    });

    openModal({
      title: "Wilk",
      rightPortrait: "wolf",
      rightName: "Wilk",
      body:
        "Z mroku między korzeniami wyłania się chuda, ogromna sylwetka o futrze posklejanym żywicą i błotem. Zamiast warkotu słyszysz chrapliwy szept.\n\n" +
        "„Czuję ją stąd — stoi w środku labiryntu i niesie w koszyku coś, co wcale nie pachnie chlebem. Mój głód rozrywa mi żebra... Przyniosłeś mi ofiarę, czy tylko kolejne kłamstwo?”",
      choices
    });
  }

  // Pomocnik: uruchamia pełnoekranową scenę narodzin Pożeraczki (Kapturek zabija Wilka i zakłada jego futro!)
  function triggerKapturekWolfFurScene() {
    const fs = forestState;
    fs.kapturekState = "devourer";
    fs.wolfState = "slain_by_kapturek";
    fs.hasRifle = false;
    fs.hasBasket = true;
    fs.wolf.active = false;
    fs.kapturek.active = false;
    fs.followers.wolf.active = false;
    activateFollower(fs.followers.kapturek, fs.kapturek.x, fs.kapturek.y, 1, "kapturek");
    globalState.corruption += 2;
    updateHud();

    closeModal();
    openSceneCutscene({
      sceneId: "kapturek_futro_wilka",
      badge: "KONSEKWENCJA — SKÓRA WILKA",
      title: "Narodziny Pożeraczki",
      caption:
        "Huk wystrzału rozrywa mgłę. Wilk pada na kolana z zaskoczeniem w oczach — nie spodziewał się chłodu w jej uśmiechu.\n\n" +
        "Zanim zdążysz drgnąć, Czerwony Kapturek klęka nad drgającym ciałem, rozcina skórę krótkim nożem z koszyka i z niemal nabożną czułością zarzuca krwawe, jeszcze ciepłe wilcze futro na swój szkarłatny płaszcz.",
      tone: "crimson",
      onContinue: () => {
        openModal({
          title: "Czerwony Kapturek — W Wilczej Skórze",
          rightPortrait: "kapturek",
          rightName: "Pożeraczka",
          body:
            "Spod szarego futra spływają na jej policzki ciemne strużki krwi. Oddycha głęboko, z zamkniętymi oczami, jakby właśnie założyła najdroższą suknię.\n\n" +
            "„Teraz już nigdy ode mnie nie ucieknie. Jest ciepły... dokładnie tak, jak obiecywała ta historia. Chodź, mój myśliwy. Babcia czeka na końcu ścieżki — czas sprawdzić, kto w tym lesie naprawdę nosi zęby.”",
          choices: [{ label: "Prowadź Pożeraczkę do Chatki Babci", onClick: closeModal }]
        });
      }
    });
  }

  // Pomocnik: uruchamia pełnoekranową scenę rozszarpania Kapturka przez Wilka
  function triggerWolfKillsKapturekScene(wasThreatened) {
    const fs = forestState;
    fs.kapturekState = "dead";
    fs.kapturek.active = false;
    fs.hasBasket = true;
    globalState.corruption += 1;
    updateHud();

    const detail = wasThreatened
      ? "Zastraszony lufą Wilk nie wytrzymuje napięcia — na widok szkarłatnego kaptura rzuca się naprzód z dzikim skowytem, zanim zdążysz unieść broń."
      : "Wygłodniały cień wyskakuje z paproci bez jednego dźwięku. Czerwony Kapturek nawet nie krzyczy — jej oczy do ostatniej sekundy pozostają szeroko otwarte i dziwnie spokojne.";

    closeModal();
    openSceneCutscene({
      sceneId: "wilk_rozszarpuje_kapturka",
      badge: "KONSEKWENCJA — KREW W SERCU LASU",
      title: "Rozdarty Szkarłat",
      caption: `${detail}\n\nPo krótkiej szamotaninie na ścieżce zostaje tylko strzęp czerwonego materiału i ciężki, wiklinowy koszyk. Musisz zanieść go Babci sam.`,
      tone: "crimson",
      onContinue: () => {
        openModal({
          title: "Czerwony Kapturek — Porzucony Koszyk",
          rightPortrait: "kapturek",
          rightName: "Cisza na Ścieżce",
          body:
            "Podnosisz wiklinowy koszyk. Pod czerwoną chustą, oprócz chleba i butelki ciemnego wina, spoczywa krótki, wyostrzony nóż rzeźnicki.\n\n" +
            "Cokolwiek zamierzała zrobić u Babci, teraz ciężar tego koszyka spoczywa na twoich barkach.",
          choices: [{ label: "Zabierz koszyk i idź pod Chatkę Babci", onClick: closeModal }]
        });
      }
    });
  }

  // Konwersacja: Czerwony Kapturek (środek labiryntu)
  function talkToKapturek() {
    const fs = forestState;

    // 1. Wilk jest dziki lub zastraszony
    if (fs.wolfState === "wild" || fs.wolfState === "threatened") {
      if (fs.hasRifle) {
        openModal({
          title: "Czerwony Kapturek — Chwila Przełomu",
          rightPortrait: "kapturek",
          rightName: "Czerwony Kapturek",
          body:
            "Z gęstwiny wysuwa się drżący z głodu i wściekłości Wilk — za chwilę rzuci się prosto na dziewczynę. Ona jednak nie robi ani kroku wstecz. Jej wzrok prześlizguje się na Strzelbę w twoich dłoniach.\n\n" +
            "„Nie odganiaj go... Daj mi to żelazo, Wędrowcze. Chcę zatrzymać jego ciepło przy sobie na zawsze. Pozwól mi skończyć tę bajkę po swojemu.”",
          choices: [
            {
              label: "Rzuć jej Strzelbę i pozwól rozprawić się z Wilkiem",
              style: "crimson",
              onClick: triggerKapturekWolfFurScene
            },
            {
              label: "Cofnij broń — nie wkładaj żelaza w jej dłonie",
              onClick: () => triggerWolfKillsKapturekScene(fs.wolfState === "threatened")
            }
          ]
        });
        return;
      }

      triggerWolfKillsKapturekScene(fs.wolfState === "threatened");
      return;
    }

    // 2. Wilk oswojony ofiarą z Patrika -> najpierw pytanie, potem opcje akcji
    if (fs.wolfState === "friendly") {
      if (!fs.kapturekProbed) {
        openModal({
          title: "Czerwony Kapturek",
          rightPortrait: "kapturek",
          rightName: "Czerwony Kapturek",
          body:
            "Dziewczyna pochyla się lekko, przyglądając się oswojonemu Wilkowi przy twojej nodze. Na jej bladej twarzy pojawia się cień niepokojącego podziwu.\n\n" +
            "„Na jego pysku wciąż schnie krew małego stworzenia... Nakarmiłeś bestię czyjąś niewinnością, żeby słuchała twojego głosu. Zaprowadzisz nas oboje do Chatki Babci, Wędrowcze?”",
          choices: [
            {
              label: "„Nie boisz się go. Co tu robisz i co właściwie niesiesz w tym koszyku?”",
              style: "truth",
              onClick: () => {
                fs.kapturekProbed = true;
                globalState.insight++;
                updateHud();
                openModal({
                  title: "Czerwony Kapturek — Zapach Żelaza",
                  rightPortrait: "kapturek",
                  rightName: "Czerwony Kapturek",
                  body:
                    "Dziewczyna unosi rąbek czerwonej chusty tylko na sekundę — pod bochenkiem chleba błyska stal noża do skórowania.\n\n" +
                    "„Trochę wina, trochę ziół... i coś na wypadek, gdyby miłość wymagała otwarcia czyjegoś serca dosłownie. Babcia zawsze mówiła, że w tym lesie przeżywa tylko ten, kto pierwszy połknie cudzy głód. Ty go ujarzmiłeś. To... fascynujące.”",
                  choices: [{ label: "Przejdź do wyboru akcji (Wgląd +1)", onClick: talkToKapturek }]
                });
              }
            },
            { label: "„Zaczekaj tutaj chwilę.”", onClick: closeModal }
          ]
        });
        return;
      }

      openModal({
        title: "Czerwony Kapturek",
        rightPortrait: "kapturek",
        rightName: "Czerwony Kapturek",
        body:
          "Dziewczyna poprawia wiklinowy koszyk i spogląda spokojnie na oswojonego Wilka u twego boku.\n\n" +
          "„Wiesz już, co niosę pod chustą. Ruszamy więc w stronę Chatki Babci?”",
        choices: [
          {
            label: "„Chodźmy. Odprowadzimy cię z Wilkiem pod próg Babci.”",
            onClick: () => {
              fs.kapturekState = "following";
              fs.kapturek.active = false;
              fs.hasBasket = true;
              activateFollower(fs.followers.kapturek, fs.kapturek.x, fs.kapturek.y, 1, "kapturek");
              updateHud();
              closeModal();
            }
          },
          { label: "„Zaczekaj jeszcze chwilę.”", onClick: closeModal }
        ]
      });
      return;
    }

    // 3. Wilk jeszcze nie został spotkany -> najpierw pytanie, potem opcje akcji
    if (!fs.kapturekProbed) {
      openModal({
        title: "Czerwony Kapturek",
        rightPortrait: "kapturek",
        rightName: "Czerwony Kapturek",
        body:
          "Pośrodku rozdroża stoi drobna dziewczyna w ciemnoszkarłatnym płaszczu. Jej oczy są zbyt spokojne, a z wiklinowego koszyka sączy się słodkawa woń wina i żelaza.\n\n" +
          "„Słyszę ciężki oddech w krzakach od godziny. Nie mam nic przeciwko temu, by w końcu wyszedł... ale wolałabym nie iść do Babci z pustymi rękami. Pomóż mi zdecydować, jak skończy się ten spacer.”",
        choices: [
          {
            label: "„Stoisz sama pośrodku mroku i wcale nie drżysz. Co tu robisz?”",
            style: "truth",
            onClick: () => {
              fs.kapturekProbed = true;
              openModal({
                title: "Czerwony Kapturek — Grzech Obsesji",
                rightPortrait: "kapturek",
                rightName: "Czerwony Kapturek",
                body:
                  "Jej palce powoli gładzą brzeg szkarłatnego kaptura. Z oddali niesie się ciche stąpanie łap w paprociach.\n\n" +
                  "„Wszyscy mówią, że mam uciekać przed Wilkiem. Ale jak uciekać przed jedyną istotą w tym lesie, która potrafi pragnąć tak mocno, że aż boli? Jeśli ktoś odejdzie, przestaje być mój. Dopiero kiedy go pochłoniesz — albo włożysz na siebie — zostaje na zawsze.”",
                choices: [{ label: "Przejdź do wyboru akcji", onClick: talkToKapturek }]
              });
            }
          },
          { label: "„Zaczekaj tutaj — najpierw zbadam resztę tego lasu.”", onClick: closeModal }
        ]
      });
      return;
    }

    const choices = [];

    if (fs.hasRifle) {
      choices.push({
        label: "Wręcz jej Strzelbę Myśliwego — „Skoro tak go pragniesz, sama zakończ to spotkanie”",
        style: "crimson",
        onClick: triggerKapturekWolfFurScene
      });
    }

    choices.push({
      label: "Weź jej koszyk i ruszaj z nią prosto do Chatki Babci",
      onClick: () => {
        fs.kapturekState = "following";
        fs.kapturek.active = false;
        fs.hasBasket = true;
        activateFollower(fs.followers.kapturek, fs.kapturek.x, fs.kapturek.y, 1, "kapturek");
        updateHud();
        closeModal();
      }
    });
    choices.push({ label: "„Zaczekaj tutaj — najpierw zbadam resztę tego lasu.”", onClick: closeModal });

    openModal({
      title: "Czerwony Kapturek",
      rightPortrait: "kapturek",
      rightName: "Czerwony Kapturek",
      body:
        "Pośrodku rozdroża stoi drobna dziewczyna w ciemnoszkarłatnym płaszczu. Jej oczy są zbyt spokojne, a z wiklinowego koszyka sączy się słodkawa woń wina i żelaza.\n\n" +
        "„Słyszę ciężki oddech w krzakach od godziny. Nie mam nic przeciwko temu, by w końcu wyszedł... ale wolałabym nie iść do Babci z pustymi rękami. Pomóż mi zdecydować, jak skończy się ten spacer.”",
      choices
    });
  }

  // Finał pod Chatką Babci (najdalszy punkt labiryntu)
  function talkToGrandmaFinal() {
    const fs = forestState;

    if (!fs.hasBasket && fs.kapturekState === "waiting") {
      openModal({
        title: "Chatka Babci — Zamknięty Akt",
        rightPortrait: "grandma",
        rightName: "Babcia",
        body:
          "Stara kobieta stoi w półmroku ganku. Nad jej głową, wyryty w futrynie drzwi, majaczy zatarty Żółty Znak.\n\n" +
          "„Pachniesz atramentem i pustą stroną, przybyszu. Moja wnuczka wciąż stoi w sercu lasu z koszykiem, a bestia i łowca krążą między pniami. Nie możesz przeczytać ostatniego rozdziału, zanim nie przejdziesz przez środek opowieści.”",
        choices: [{ label: "Wróć w głąb lasu", onClick: closeModal }]
      });
      return;
    }

    if (!fs.grandmaAsked) {
      openModal({
        title: "Chatka Babci",
        rightPortrait: "grandma",
        rightName: "Babcia",
        body:
          "Stara kobieta stoi w półmroku ganku. Nad jej głową, wyryty w futrynie drzwi, majaczy zatarty Żółty Znak, a w głębi lasu słychać powolne kroki na mokrych liściach.\n\n" +
          "„Dotarłeś aż tutaj, przybyszu. W tym lesie nikt nie przekracza mojego progu bez powodu.”",
        choices: [
          {
            label: "„Babciu... co tu się właściwie dzieje i dlaczego na twoich drzwiach wyryto ten znak?”",
            onClick: () => {
              fs.grandmaAsked = true;
              openModal({
                title: "Babcia — Pamięć Lasu",
                rightPortrait: "grandma",
                rightName: "Babcia",
                body:
                  "Babcia dotyka drżącą dłonią zatartego znaku na framudze. W jej oczach odbija się zimny blask księżyca.\n\n" +
                  "„Czekam tu, odkąd ten bór zamknął się w pętli. Każdy, kto przychodzi pod moje drzwi, niesie ze sobą czyjąś śmierć albo kłamstwo. Teraz to ty zdecydujesz, jak zamknie się ta księga.”",
                choices: [{ label: "Przejdź do wyboru akcji", onClick: talkToGrandmaFinal }]
              });
            }
          },
          { label: "Cofnij się od progu", onClick: closeModal }
        ]
      });
      return;
    }

    const choices = [];
    if (fs.kapturekState === "devourer") {
      choices.push({
        label: "Odstąp od progu i pozwól Pożeraczce wejść do Chatki Babci",
        style: "crimson",
        onClick: () =>
          finishForestTale({
            route: "evil",
            endingKey: "pozeraczka",
            orbColor: "crimson",
            orbLabel: "Karmazynowa Kula (Pieczęć Obsesji)",
            title: "Droga II — Koronacja Pożeraczki",
            summary:
              "Myśliwy opuszcza broń i cofa się w ciemność lasu, widząc potwora w futrze bestii. Kapturek delikatnie dotyka twego ramienia zakrwawioną dłonią i wchodzi za próg chatki.\n\n" +
              "Drzwi zamykają się cicho. Z wnętrza nie dobiega żaden krzyk — jedynie spokojny szept, że teraz cała rodzina jest już w jednym, ciepłym wnętrzu. Grzech Nieczystości rozkwitł w pełni.",
            devourer: true,
            corruptionAdd: 2,
            souvenirs: [
              { name: "Wilcza Skóra Kapturka", modLabel: "+45 do prędkości ruchu (+1 Skaza)", speedAdd: 45, corruptionAdd: 1 },
              { name: "Złamane Okulary Babci", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }
            ],
            cutscene: {
              sceneId: "ending_kapturek_karmazyn_pozeraczka",
              badge: "ZAKOŃCZENIE — OBSESJA",
              title: "Pożeraczka na Progu Chatki",
              caption:
                "W zakrwawionym futrze zabitego Wilka Kapturek przekracza próg Chatki Babci. Granica między ofiarą a bestią zniknęła na zawsze — a jej śmiech wsiąka w karty księgi i w lochy Biblioteki.",
              tone: "crimson"
            }
          })
      });

      if (fs.knowsHunterPlan || globalState.insight >= 1) {
        choices.push({
          label: "Wyjaw kłamstwo Myśliwego i wskaż go Pożeraczce jako prawdziwą zwierzynę",
          style: "truth",
          onClick: () => {
            closeModal();
            openSceneCutscene({
              sceneId: "zdemaskowanie_mysliwego",
              badge: "KONSEKWENCJA — ZDEMASKOWANIE",
              title: "Zakrwawiony Klucz",
              caption:
                "Zrywasz z pasa Myśliwego zakrwawiony klucz i rzucasz go pod stopy Babci. Zanim łowca zdąży przeładować, Pożeraczka rzuca się w mrok jak szkarłatny cień — las wreszcie dostaje krew właściwego rzeźnika.",
              tone: "blue",
              onContinue: () =>
                finishForestTale({
                  route: "truth",
                  endingKey: "prawda_pozeraczki",
                  orbColor: "blue",
                  orbLabel: "Błękitna Kula (Pieczęć Prawdy)",
                  title: "Droga III — Krwawa Prawda",
                  summary:
                    "Myśliwy ginie pod progiem chatki, nim zdążył skrzywdzić Babcię. Pożeraczka znika w gęstwinie w wilczym futrze, zostawiając ci na ścieżce zakrwawiony nabój i cichą obietnicę, że jeszcze się spotkacie.\n\n" +
                    "Babcia zamyka oczy ze łzami ulgi i szepcze, że żółty znak nad drzwiami właśnie pękł.",
                  devourer: true,
                  insightAdd: 1,
                  souvenirs: [
                    { name: "Wilcza Skóra Kapturka", modLabel: "+45 do prędkości ruchu (+1 Skaza)", speedAdd: 45, corruptionAdd: 1 },
                    { name: "Nabój Myśliwego", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }
                  ],
                  cutscene: {
                    sceneId: "ending_kapturek_blekit_prawda",
                    badge: "ZAKOŃCZENIE — PRAWDA",
                    title: "Pęknięcie Zasłony",
                    caption:
                      "Ciało Myśliwego stygnie przed progiem, a Babcia zna już całą prawdę. Na krawędzi księgi pęka cienka żółta linia — jakby ktoś za kulisami stracił na chwilę kontrolę nad tekstem.",
                    tone: "blue"
                  }
                })
            });
          }
        });
      }

      choices.push({
        label: "Rzuć koszyk między nich i zamknij księgę, podtrzymując pozór baśni",
        onClick: () =>
          finishForestTale({
            route: "original",
            endingKey: "krucha_maska",
            orbColor: "gold",
            orbLabel: "Złota Kula (Pieczęć Legendy)",
            title: "Droga I — Krucha Maska Legendy",
            summary:
              "Korzystając z osłupienia Myśliwego i Kapturka, składasz koszyk u stóp Babci i zamykasz akt, zanim na ganku poleje się kolejna krew.\n\n" +
              "Księga przyjmuje Złotą Pieczęć, choć pod powierzchnią papieru wciąż drży gniew nieukończonego polowania.",
            souvenirs: [{ name: "Czerwona Wstążka", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }],
            cutscene: {
              sceneId: "ending_kapturek_zlota_legenda",
              variant: "koszyk",
              badge: "ZAKOŃCZENIE — LEGENDA",
              title: "Maska Baśni",
              caption:
                "Koszyk trafia do rąk Babci, a drzwi chatki zamykają się przed mrokiem lasu. Klasyczna opowieść została ocalona — przynajmniej na zewnątrz.",
              tone: "gold"
            }
          })
      });

      openModal({
        title: "Chatka Babci — Próg Pożeraczki",
        rightPortrait: "hunter",
        rightName: "Myśliwy",
        body:
          "Przed schodkami chatki czeka już Myśliwy. Kiedy jednak z mgły wychodzi obok ciebie Czerwony Kapturek w krwawym futrze Wilka, z jej palców kapie czerwień, a wilcze uszy rzucają długi cień na ganek — twarz łowcy bieleje.\n\n" +
          "„Coś ty z nią zrobił, szaleńcze?! To nie jest już dziewczynka... Odsuń się od niej, póki mam jeszcze jeden nabój!”",
        choices
      });
      return;
    }

    // SCENARIUSZ 1: Kapturek ZJEDZONY (idziemy sami z koszykiem)
    if (fs.kapturekState === "dead") {
      choices.push({
        label: "Wydaj Wilka na strzał Myśliwego, by zamknąć legendę (przeżywa sama Babcia)",
        onClick: () =>
          finishForestTale({
            route: "original",
            endingKey: "gorzka_legenda",
            orbColor: "gold",
            orbLabel: "Złota Kula (Pieczęć Legendy)",
            title: "Droga I — Gorzka Maska Legendy",
            summary:
              "Ustępujesz z linii strzału. Huk kończy życie bestii, a Myśliwy odchodzi w las bez słowa, chowając swój sekret na kolejne koło.\n\n" +
              "Babcia zostaje sama na progu chatki, przyciskając do piersi pusty koszyk i zakrwawioną wstążkę po wnuczce.",
            souvenirs: [
              { name: "Czerwona Wstążka", modLabel: "+30 do prędkości ruchu", speedAdd: 30 },
              { name: "Kieł Wilka", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }
            ],
            cutscene: {
              sceneId: "ending_kapturek_zlota_legenda",
              variant: "strzal",
              badge: "ZAKOŃCZENIE — LEGENDA",
              title: "Samotny Próg",
              caption:
                "Strzał ucina warczenie bestii. Babcia przeżywa samotnie za drzwiami chatki, ściskając koszyk, który nigdy nie miał dotrzeć bez swojej właścicielki.",
              tone: "gold"
            }
          })
      });

      choices.push({
        label: "Odwróć wzrok — oddaj Babcię Myśliwemu, a Wilkowi otwórz drogę w mrok",
        style: "crimson",
        onClick: () =>
          finishForestTale({
            route: "evil",
            endingKey: "wolnosc_wilka",
            orbColor: "crimson",
            orbLabel: "Karmazynowa Kula (Pieczęć Zdrady)",
            title: "Droga II — Wolność Bestii",
            summary:
              "Stajesz z boku, gdy Myśliwy wchodzi do ciepłego wnętrza chatki. W zamian rzucasz Wilkowi wolną ścieżkę — drapieżnik spogląda na ciebie przez sekundę i znika bezgłośnie w nocnym borze.\n\n" +
              "Światło w oknach chatki gaśnie jedno po drugim.",
            corruptionAdd: 2,
            souvenirs: [{ name: "Złamane Okulary Babci", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }],
            cutscene: {
              sceneId: "ending_kapturek_karmazyn_wolnosc_wilka",
              badge: "ZAKOŃCZENIE — ZDRADA",
              title: "Wygasłe Okna",
              caption:
                "Pozwalasz łowcy dokończyć jego dawny rachunek. Za plecami gasną okna chatki Babci, a uwolniony Wilk rozpływa się w ciemności lasu.",
              tone: "crimson"
            }
          })
      });

      if (fs.hasRifle || fs.knowsHunterPlan) {
        choices.push({
          label: "Zdemaskuj Myśliwego i zabij go, zanim przekroczy próg Babci",
          style: "truth",
          onClick: () => {
            closeModal();
            openSceneCutscene({
              sceneId: "zdemaskowanie_mysliwego",
              badge: "KONSEKWENCJA — ZDEMASKOWANIE",
              title: "Prawdziwy Potwór Lasu",
              caption:
                "Ujawniasz zakrwawiony klucz ukryty przy pasie łowcy. Zanim Myśliwy zdąży unieść lufę w stronę staruszki, pada w mokre liście przed schodkami.",
              tone: "blue",
              onContinue: () =>
                finishForestTale({
                  route: "truth",
                  endingKey: "prawda_babci",
                  orbColor: "blue",
                  orbLabel: "Błękitna Kula (Pieczęć Prawdy)",
                  title: "Droga III — Przebicie Zasłony (Ocalenie Babci)",
                  summary:
                    "Nie dałeś się zwieść masce obrońcy. Myśliwy ginie przed progiem, a Babcia — choć opłakuje wnuczkę — bierze twoją dłoń i wyznaje, że żółty znak na drzwiach wiąże ten las z kimś, kto siedzi po drugiej stronie okładki.",
                  insightAdd: 1,
                  souvenirs: [
                    { name: "Nabój Myśliwego", modLabel: "+35 do prędkości ruchu", speedAdd: 35 },
                    { name: "Złamane Okulary Babci", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }
                  ],
                  cutscene: {
                    sceneId: "ending_kapturek_blekit_prawda",
                    badge: "ZAKOŃCZENIE — PRAWDA",
                    title: "Światło na Progu",
                    caption:
                      "Łowca leży martwy w błocie. Babcia ocalała i jako pierwsza nazywa po imieniu kłamstwo, które trzymało las w pętli.",
                    tone: "blue"
                  }
                })
            });
          }
        });
      }

      openModal({
        title: "Chatka Babci — Rachunek Krwi",
        rightPortrait: "hunter",
        rightName: "Myśliwy",
        body:
          "Stajesz przed chatką z pustym, zakrwawionym koszykiem. Z cienia ganku wychodzi Myśliwy ze strzelbą, a w ciemności za twoimi plecami błyszczą ślepia Wilka.\n\n" +
          "„Mała w czerwieni nie dotarła. Szkoda... a może wygodniej dla nas obu. Została stara kobieta za drzwiami i ta bestia za tobą. Jakie zdanie dopiszesz na końcu tej strony?”",
        choices
      });
      return;
    }

    // SCENARIUSZ 2: Kapturek ŻYJE (Wilk oswojony lub ominięty)
    if (fs.wolfState === "friendly") {
      choices.push({
        label: "Poświęć oswojonego Wilka, by powstrzymać Myśliwego i wprowadzić Kapturka do Babci",
        onClick: () =>
          finishForestTale({
            route: "original",
            endingKey: "klasyczna_ofiara",
            orbColor: "gold",
            orbLabel: "Złota Kula (Pieczęć Legendy)",
            title: "Droga I — Cena Klasycznej Legendy",
            summary:
              "Oswojony Wilk nie ucieka — patrzy na ciebie ze spokojnym zrozumieniem i rzuca się na lufę Myśliwego, dając ci czas na wprowadzenie Kapturka za próg.\n\n" +
              "Babcia i wnuczka żyją, ale w trawie pod schodkami stygnie jedyne stworzenie, które ci zaufało.",
            souvenirs: [
              { name: "Futerko Patrika", modLabel: "+35 do prędkości ruchu", speedAdd: 35 },
              { name: "Kieł Wilka", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }
            ],
            cutscene: {
              sceneId: "ending_kapturek_zlota_legenda",
              variant: "strzal",
              badge: "ZAKOŃCZENIE — LEGENDA",
              title: "Ofiara na Progu",
              caption:
                "Wilk przyjmuje strzał przeznaczony dla Kapturka. Drzwi chatki zamykają się za ocalonymi, a baśń odzyskuje swoją klasyczną, gorzką twarz.",
              tone: "gold"
            }
          })
      });

      choices.push({
        label: "Poświęć Kapturka i obróć z Wilkiem ostrze na Myśliwego (Wierność Bestii)",
        style: "truth",
        onClick: () =>
          finishForestTale({
            route: "truth",
            endingKey: "pakt_z_wilkiem",
            orbColor: "blue",
            orbLabel: "Błękitna Kula (Pieczęć Prawdy)",
            title: "Droga III — Przysięga Wilka",
            summary:
              "Odrzucasz obsesję dziewczyny i wybierasz lojalność wobec drapieżnika. Gdy Kapturek pada w zamieszaniu, wściekły Wilk rozszarpuje Myśliwego pod gankiem.\n\n" +
              "Prawda o łowcy wyszła na jaw w krwi, a Wilk położył pysk przy twojej dłoni — zostanie przy tobie we wszystkich kolejnych księgach.",
            wolfSurvivesFriendly: true,
            corruptionAdd: 1,
            souvenirs: [{ name: "Futerko Patrika", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }],
            cutscene: {
              sceneId: "ending_kapturek_pakt_z_wilkiem",
              badge: "ZAKOŃCZENIE — PRAWDA I KREW",
              title: "Wierny Cień",
              caption:
                "Myśliwy nie żyje, a las cichnie. Oswojony Wilk ociera zakrwawiony pysk o mech i rusza za tobą w stronę wyjścia z księgi.",
              tone: "blue"
            }
          })
      });

      if (fs.knowsHunterPlan) {
        choices.push({
          label: "Zdemaskuj zakrwawiony klucz Myśliwego i spuść na niego oswojonego Wilka",
          style: "truth",
          onClick: () => {
            closeModal();
            openSceneCutscene({
              sceneId: "zdemaskowanie_mysliwego",
              badge: "KONSEKWENCJA — PRZEBICIE ZASŁONY",
              title: "Wyrok pod Progiem",
              caption:
                "Na oczach Babci i Kapturka ujawniasz kłamstwo Myśliwego i zakrwawiony klucz przy jego pasie. Wystarczy jedno skinienie — oswojony Wilk zrywa się jak burza, powalając rzeźnika, zanim padnie strzał.",
              tone: "blue",
              onContinue: () =>
                finishForestTale({
                  route: "truth",
                  endingKey: "pelna_prawda",
                  orbColor: "blue",
                  orbLabel: "Błękitna Kula (Pieczęć Prawdy)",
                  title: "Droga III — Pełne Przebicie Zasłony",
                  summary:
                    "Dzięki swojej przenikliwości odwróciłeś scenariusz Głupca. Myśliwy ginie pod progiem, Babcia i Czerwony Kapturek są bezpieczne, a oswojony Wilk żyje i wiąże swój los z twoim na całą dalszą podróż przez Bibliotekę.\n\n" +
                    "Babcia wręcza ci Błękitną Kulę i szepcze: «Nie wierz błaznowi, który każe ci zbierać siedem win. On nie szuka zakończenia dla nas — tylko dla ciebie».",
                  wolfSurvivesFriendly: true,
                  insightAdd: 2,
                  souvenirs: [
                    { name: "Futerko Patrika", modLabel: "+35 do prędkości ruchu", speedAdd: 35 },
                    { name: "Czerwona Wstążka", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }
                  ],
                  cutscene: {
                    sceneId: "ending_kapturek_blekit_prawda",
                    badge: "ZAKOŃCZENIE — PRAWDZIWY FINAŁ",
                    title: "Zasłona Rozdarta",
                    caption:
                      "Myśliwy pada martwy, Babcia i Kapturek patrzą na ciebie z milczącą wdzięcznością, a u twego boku waruje wierny Wilk. Po raz pierwszy w Bibliotece pękło jedno z kłamstw Głupca.",
                    tone: "blue"
                  }
                })
            });
          }
        });
      }
    }

    if (fs.knowsHunterPlan) {
      choices.push({
        label: "Dobij zimnego targu: oddaj Myśliwemu koszyk Kapturka w zamian za życie Babci i śmierć Wilka",
        onClick: () =>
          finishForestTale({
            route: "original",
            endingKey: "uklad_za_koszyk",
            orbColor: "gold",
            orbLabel: "Złota Kula (Pieczęć Legendy)",
            title: "Droga I — Zimny Targ na Progu",
            summary:
              "Szantażujesz Myśliwego wiedzą o jego kluczu i kupujesz spokój Babci całym koszykiem Kapturka. Łowca strzela w gęstwinę, zabijając Wilka, po czym odchodzi z uśmiechem, który mrozi krew.\n\n" +
              "Wszyscy ludzie w lesie przeżyli — lecz obietnica pokoju jest cienka jak pergamin.",
            souvenirs: [{ name: "Nabój Myśliwego", modLabel: "+35 do prędkości ruchu", speedAdd: 35 }],
            cutscene: {
              sceneId: "ending_kapturek_zlota_legenda",
              variant: "strzal",
              badge: "ZAKOŃCZENIE — LEGENDA",
              title: "Ocaleni za Cenę Milczenia",
              caption:
                "Myśliwy zabiera koszyk i znika w cieniu drzew, a Babcia z Kapturkiem zamykają za sobą ciężkie drzwi chatki.",
              tone: "gold"
            }
          })
      });
    }

    if (choices.length === 0) {
      choices.push({
        label: "Złóż koszyk u stóp Babci i domknij pierwszą księgę",
        onClick: () =>
          finishForestTale({
            route: "original",
            endingKey: "ciche_domkniecie",
            orbColor: "gold",
            orbLabel: "Złota Kula (Pieczęć Legendy)",
            title: "Droga I — Ciche Domknięcie",
            summary:
              "Przeprowadziłeś Kapturka bokiem przez labirynt, omijając głód Wilka i ostrze Myśliwego. Babcia przyjmuje koszyk z niepokojem — wie, że niewypowiedziane grzechy lasu wrócą w kolejnym kole.",
            souvenirs: [{ name: "Czerwona Wstążka", modLabel: "+30 do prędkości ruchu", speedAdd: 30 }],
            cutscene: {
              sceneId: "ending_kapturek_zlota_legenda",
              variant: "koszyk",
              badge: "ZAKOŃCZENIE — LEGENDA",
              title: "Cisza Przed Burzą",
              caption:
                "Koszyk spoczywa bezpiecznie w chatce, lecz z ciemności za płotem wciąż słychać powolne kroki łowcy i dalekie wycie.",
              tone: "gold"
            }
          })
      });
    }

    openModal({
      title: "Chatka Babci — Ostatni Akt",
      rightPortrait: "hunter",
      rightName: "Myśliwy",
      body:
        "Kiedy docieracie na polanę przed chatką, drzwi uchylają się ze skrzypieniem, lecz drogę zastępuje wam Myśliwy z uniesioną dwururką. W blasku latarni jego uśmiech nie ma nic wspólnego z ratunkiem.\n\n" +
        "„Piękna procesja. Dziewczynka, obcy z Biblioteki i stara kobieta za drzwiami. Wybierz szybko, komu dziś dopiszemy ostatnie zdanie.”",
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

    if (fs.hunter.active && !fs.hunter.done) {
      const d = Math.hypot(player.x - fs.hunter.x, player.y - fs.hunter.y);
      if (d < bestDist) {
        bestDist = d;
        best = { type: "hunter", target: fs.hunter, x: fs.hunter.x, y: fs.hunter.y - 84 };
      }
    }

    if (fs.wolf.active && !fs.wolf.done) {
      const d = Math.hypot(player.x - fs.wolf.x, player.y - fs.wolf.y);
      if (d < bestDist) {
        bestDist = d;
        best = { type: "wolf", target: fs.wolf, x: fs.wolf.x, y: fs.wolf.y - 64 };
      }
    }

    if (fs.kapturek.active && !fs.kapturek.done) {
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
      activeBubble = { x: player.x, y: player.y - 76, text: "Zrywasz wilgotne liście dzikiej sałaty. Niewinność zawsze daje się skusić czymś prostym.", speaker: "Ekwipunek" };
      updateHud();
      return;
    }

    if (near.type === "rabbit") {
      if (fs.hasRabbit) {
        activeBubble = { x: near.target.x, y: near.target.y - 50, text: "W twoim płaszczu bije już jedno przerażone serce. Wystarczy jedna ofiara.", speaker: "Patrik" };
        return;
      }
      if (fs.lettuceCount <= 0) {
        activeBubble = { x: near.target.x, y: near.target.y - 50, text: "Zając umyka w paprocie — wyczuwa na tobie popiół. Bez dzikiej sałaty nie da ci podejść.", speaker: "Zając Patrik" };
        return;
      }
      fs.lettuceCount--;
      fs.hasRabbit = true;
      near.target.caught = true;
      activeBubble = { x: player.x, y: player.y - 76, text: "Patrik drży w twoich dłoniach, jakby wiedział, komu możesz go oddać...", speaker: "Ekwipunek" };
      updateHud();
      return;
    }

    if (near.type === "hunter") talkToHunter();
    else if (near.type === "wolf") talkToWolf();
    else if (near.type === "kapturek") talkToKapturek();
    else if (near.type === "grandma") talkToGrandmaFinal();
  }

  // Pre-render dużego, baśniowego Domu Babci w poprawnej perspektywie 3/4 3D (dach czterospadowy z opadającą połacią boczną, lukarna, ganek 3D; 196x172 @ 2x = 392x344 px)
  const grandmaCottageCanvas = buildPixelGridSprite(196, 172, ({ setPx, fillR, ditherR }) => {
    const FX0 = 24;   // lewa krawędź frontu
    const FX1 = 148;  // prawa krawędź frontu (szer. 124)
    const FW = FX1 - FX0;
    const MID = 86;   // środek fasady frontowej
    const SIDE_D = 30; // głębokość widocznej prawej ściany 3D (x: 148..178)

    // 1. Wysoki kamienny komin 3D na lewej połaci (jasny front + ciemniejszy prawy bok) + dymek
    fillR(38, 16, 14, 44, "#4c4857");
    fillR(39, 16, 5, 44, "#666173");
    fillR(52, 14, 5, 44, "#312d3b");
    for (let cy = 20; cy < 54; cy += 5) {
      fillR(38, cy, 14, 1, "#2a2733");
      fillR(52, cy - 2, 5, 1, "#1e1b26");
      setPx(cy % 10 === 0 ? 44 : 48, cy + 2, "#2a2733");
    }
    fillR(36, 12, 18, 4, "#6b6578");
    fillR(36, 12, 18, 1, "#948ea6");
    fillR(54, 10, 5, 4, "#474252");
    fillR(40, 9, 11, 3, "#544e61");
    fillR(51, 8, 4, 3, "#363240");
    setPx(38, 17, "#366338"); setPx(39, 18, "#4c824e");
    // Kłębki dymu
    fillR(43, 5, 6, 3, "rgba(220, 224, 238, 0.42)");
    fillR(48, 2, 7, 3, "rgba(220, 224, 238, 0.30)");
    fillR(55, 0, 6, 2, "rgba(220, 224, 238, 0.18)");

    // 2. Drewniany płotek ogrodowy po lewej stronie domu
    fillR(4, 141, 21, 2, "#4a3222");
    fillR(4, 149, 21, 2, "#362317");
    for (let i = 0; i < 4; i++) {
      const px = 4 + i * 5;
      fillR(px, 134, 4, 23, "#5c3f2b");
      fillR(px + 1, 133, 2, 1, "#7d593e");
      fillR(px + 1, 134, 1, 22, "#7d593e");
      fillR(px + 3, 135, 1, 22, "#2e1d13");
    }

    // 3. Prawa cofająca się ściana 3D (mur pruski w półcieniu + cofający się kamienny fundament!)
    for (let dx = 0; dx < SIDE_D; dx++) {
      const lift = Math.round((dx / SIDE_D) * 14); // podnosi się płynnie o 14px ku tyłowi
      const sx = FX1 + dx;
      // Cofający się fundament kamienny
      fillR(sx, 142 - lift, 1, 16, dx % 7 === 0 ? "#24222b" : "#34313d");
      fillR(sx, 143 - lift, 1, 6, dx % 8 < 4 ? "#464252" : "#3b3845");
      // Boczna ściana tynkowana w cieniu
      fillR(sx, 80 - lift, 1, 63, dx < 5 ? "#80715d" : "#91816b");
      // Głęboki cień pod bocznym okapem dachu
      fillR(sx, 80 - lift, 1, 8, "#594d3f");
      // Poziome belki boczne
      fillR(sx, 105 - lift, 1, 4, "#2b1a12");
      fillR(sx, 139 - lift, 1, 4, "#2b1a12");
    }
    // Pionowe słupy na bocznej ścianie
    fillR(FX1 + SIDE_D - 4, 80 - 14, 4, 64, "#2b1a12");
    fillR(FX1 + 14, 80 - 6, 3, 63, "#301d14");
    // Boczne ukośne okienko w ścianie 3D
    for (let dx = 0; dx < 10; dx++) {
      const lift = Math.round((dx / SIDE_D) * 14);
      const wx = FX1 + 9 + dx;
      const wy = 110 - lift;
      fillR(wx, wy, 1, 15, "#24160f");
      if (dx >= 1 && dx <= 8) {
        fillR(wx, wy + 2, 1, 11, dx === 5 ? "#24160f" : "#d9a952");
        if (dx === 2 || dx === 3 || dx === 6 || dx === 7) fillR(wx, wy + 3, 1, 8, "#f5d382");
        setPx(wx, wy + 7, "#24160f");
      }
    }

    // 4. Solidny kamienny fundament frontowy z kępkami mchu
    fillR(FX0, 142, FW, 16, "#3e3b47");
    for (let fx = FX0; fx < FX1 - 2; fx += 11) {
      const bw1 = Math.min(9, FX1 - (fx + 1));
      if (bw1 > 0) {
        fillR(fx + 1, 143, bw1, 6, fx % 22 === 2 ? "#635e6e" : "#54505e");
        fillR(fx + 1, 143, bw1, 1, "#7d788a");
      }
      const bw2 = Math.min(8, FX1 - (fx + 4));
      if (bw2 > 0) {
        fillR(fx + 4, 151, bw2, 6, fx % 22 === 2 ? "#4d4957" : "#5b5666");
        fillR(fx + 4, 151, bw2, 1, "#706b7d");
      }
    }
    fillR(FX0 + 3, 155, 8, 3, "#2d522f"); setPx(FX0 + 5, 155, "#487a4a");
    fillR(FX1 - 14, 155, 8, 3, "#2d522f"); setPx(FX1 - 11, 155, "#487a4a");

    // 5. Szeroka frontowa ściana z muru pruskiego (kremowy tynk + dębowy szkielet)
    fillR(FX0, 80, FW, 63, "#c9b99e");
    ditherR(FX0 + 2, 82, FW - 4, 59, "#c9b99e", "#baa98d");
    fillR(FX0, 80, FW, 8, "#82735f"); // głęboki cień okapu
    fillR(FX0, 88, FW, 2, "#a3937c");
    fillR(FX0, 139, FW, 3, "#a1917a");

    const drawBeamV = (bx, by, bh) => {
      fillR(bx, by, 5, bh, "#3d261a");
      fillR(bx + 1, by, 2, bh, "#593b29");
      fillR(bx + 4, by, 1, bh, "#24150e");
    };
    const drawBeamH = (bx, by, bw) => {
      fillR(bx, by, bw, 4, "#3d261a");
      fillR(bx, by, bw, 1, "#5e3e2c");
      fillR(bx, by + 3, bw, 1, "#24150e");
    };
    drawBeamV(FX0, 80, 63);
    drawBeamV(FX1 - 4, 80, 63);
    drawBeamV(64, 80, 63);
    drawBeamV(104, 80, 63);
    drawBeamH(FX0, 105, FW);
    drawBeamH(FX0, 138, FW);
    // Skośne zastrzały w narożnikach muru pruskiego
    for (let i = 0; i < 11; i++) {
      fillR(FX0 + 4 + i, 86 + i, 2, 2, "#3d261a");
      fillR(FX1 - 6 - i, 86 + i, 2, 2, "#3d261a");
    }

    // 6. POPRAWNY GEOMETRYCZNIE DACH CZTEROSPADOWY 3D (kalenica pozioma u góry, prawa połać OPADA skośnie w dół ku okapowi!)
    const RIDGE_Y = 20;
    const EAVES_Y = 81;
    const RIDGE_L = 52;
    const RIDGE_R = 132;
    const EAVES_L = 12;
    const EAVES_FR = 156; // przedni prawy narożnik okapu
    const EAVES_BR_X = 186; // tylny prawy narożnik okapu (niżej niż kalenica!)
    const EAVES_BR_Y = 67;  // dokładnie nad tylną krawędzią prawej ściany (80 - 14 = 66)

    // 6a. Prawa, zacieniona połać opadająca w dół od prawego końca kalenicy (132, 20) do okapu (186, 67) -> (156, 81)
    for (let ry = RIDGE_Y; ry <= EAVES_Y; ry++) {
      const tFront = (ry - RIDGE_Y) / (EAVES_Y - RIDGE_Y);
      const hipX = Math.round(RIDGE_R + tFront * (EAVES_FR - RIDGE_R));
      let rightEdgeX;
      if (ry <= EAVES_BR_Y) {
        const tBack = (ry - RIDGE_Y) / (EAVES_BR_Y - RIDGE_Y);
        rightEdgeX = Math.round(RIDGE_R + tBack * (EAVES_BR_X - RIDGE_R));
      } else {
        const tEave = (ry - EAVES_BR_Y) / (EAVES_Y - EAVES_BR_Y);
        rightEdgeX = Math.round(EAVES_BR_X - tEave * (EAVES_BR_X - EAVES_FR));
      }
      const wSide = rightEdgeX - hipX;
      if (wSide > 0) {
        const rowBand = Math.floor((ry - RIDGE_Y) / 5);
        const isSeam = (ry - RIDGE_Y) % 5 === 4;
        const baseSide = isSeam ? "#290b10" : ry < 44 ? "#571d27" : "#42151d";
        fillR(hipX, ry, wSide, 1, baseSide);
        const shift = (rowBand % 2) * 3;
        for (let sx = hipX + shift; sx < rightEdgeX - 1; sx += 6) {
          setPx(sx, ry, "#290b10");
        }
        // Ciemna krawędź zewnętrznego okapu
        fillR(rightEdgeX - 1, ry, 2, 1, "#240a0f");
      }
    }

    // 6b. Frontowa, oświetlona połać dachu z łuskowymi dachówkami
    for (let ry = RIDGE_Y; ry <= EAVES_Y; ry++) {
      const t = (ry - RIDGE_Y) / (EAVES_Y - RIDGE_Y);
      const flare = t > 0.78 ? Math.pow((t - 0.78) / 0.22, 2) * 4 : 0;
      const leftEdge = Math.round(RIDGE_L - t * (RIDGE_L - EAVES_L) - flare);
      const hipX = Math.round(RIDGE_R + t * (EAVES_FR - RIDGE_R));
      const wRow = hipX - leftEdge;
      const rowBand = Math.floor((ry - RIDGE_Y) / 5);
      const baseCol = ry < 38 ? "#8f3745" : ry < 60 ? "#782b37" : "#61202b";
      fillR(leftEdge, ry, wRow, 1, baseCol);
      if ((ry - RIDGE_Y) % 5 === 4) {
        fillR(leftEdge, ry, wRow, 1, "#3d131a");
      } else if ((ry - RIDGE_Y) % 5 === 0) {
        fillR(leftEdge + 2, ry, Math.max(2, wRow - 4), 1, "#ab4656");
      }
      const shift = (rowBand % 2) * 3;
      for (let sx = leftEdge + shift; sx < hipX - 1; sx += 6) {
        setPx(sx, ry, "#45161e");
      }
      // Wyraźny gąsior grzbietowy na załamaniu dachu między frontem a prawą połacią!
      fillR(hipX - 1, ry, 3, 1, "#4d1922");
      setPx(hipX, ry, "#85313f");
    }

    // Kalenica pozioma u szczytu z rzeźbionymi sterczynami
    fillR(RIDGE_L - 1, RIDGE_Y - 2, RIDGE_R - RIDGE_L + 3, 3, "#9e3e4d");
    fillR(RIDGE_L, RIDGE_Y - 2, RIDGE_R - RIDGE_L + 1, 1, "#c75969");
    fillR(RIDGE_L - 1, RIDGE_Y - 6, 3, 5, "#5c3d2b"); setPx(RIDGE_L, RIDGE_Y - 7, "#8c6146");
    fillR(RIDGE_R, RIDGE_Y - 6, 3, 5, "#5c3d2b"); setPx(RIDGE_R + 1, RIDGE_Y - 7, "#8c6146");
    // Kępki leśnego mchu na dachu
    fillR(40, 52, 8, 4, "#2f5732"); setPx(43, 53, "#4a824d");
    fillR(120, 44, 8, 4, "#2f5732"); setPx(123, 45, "#4a824d");
    // Belka okapowa z przodu
    fillR(8, EAVES_Y - 1, EAVES_FR - 6, 4, "#3b161c");
    fillR(10, EAVES_Y - 1, EAVES_FR - 10, 1, "#702b36");

    // 7. Duża, wystająca lukarna (szczyt frontowy) nad wejściem z podwójnym oknem na poddaszu!
    for (let gy = 28; gy <= 80; gy++) {
      const halfG = Math.round(((gy - 28) / 52) * 28);
      // Cień rzucany przez lukarnę na dach po prawej stronie
      fillR(MID + halfG + 4, gy + 2, 4, 2, "#381118");
      // Prawy bok daszku lukarny (3D!)
      fillR(MID + halfG, gy, 5, 2, "#361217");
      fillR(MID - halfG - 4, gy, 4, 2, "#3d261a");
      fillR(MID - halfG - 3, gy, 2, 1, "#6e4934");
      if (halfG > 1) {
        fillR(MID - halfG, gy, halfG * 2, 1, gy < 38 ? "#b8a78c" : "#d4c5aa");
      }
    }
    fillR(MID - 1, 21, 2, 8, "#5c3d2b"); setPx(MID - 1, 20, "#8c6146");
    drawBeamH(MID - 28, 79, 56);
    // Pionowe belkowanie szczytu lukarny
    fillR(MID - 14, 58, 3, 21, "#3d261a");
    fillR(MID + 11, 58, 3, 21, "#3d261a");
    // Szerokie, ciepłe łukowe okno na poddaszu
    fillR(MID - 9, 49, 18, 19, "#362117");
    fillR(MID - 7, 46, 14, 4, "#362117");
    fillR(MID - 7, 51, 14, 15, "#f2c668");
    fillR(MID - 5, 48, 10, 18, "#ffe49c");
    setPx(MID - 5, 51, "#fff8db"); setPx(MID - 4, 51, "#fff8db");
    fillR(MID - 1, 47, 2, 20, "#362117");
    fillR(MID - 8, 57, 16, 2, "#362117");
    fillR(MID - 11, 68, 22, 3, "#573928");

    // 8. Pnący bluszcz z czerwonymi różami na lewej ścianie
    fillR(FX0, 92, 7, 48, "#244726");
    fillR(FX0 + 3, 98, 7, 34, "#336336");
    fillR(FX0 - 2, 110, 5, 22, "#2a522c");
    setPx(FX0 + 1, 96, "#4c8a4f"); setPx(FX0 + 5, 104, "#4c8a4f"); setPx(FX0 + 2, 122, "#4c8a4f");
    fillR(FX0 + 1, 100, 2, 2, "#d93b4e"); setPx(FX0 + 1, 100, "#ff7a8a");
    fillR(FX0 + 5, 114, 2, 2, "#d93b4e"); setPx(FX0 + 5, 114, "#ff7a8a");
    fillR(FX0 + 1, 128, 2, 2, "#d93b4e"); setPx(FX0 + 1, 128, "#ff7a8a");

    // 9. Przestronny zadaszony ganek 3D z łukowymi drzwiami, latarnią i schodkami 3D
    fillR(MID - 22, 100, 44, 3, "#786956");
    fillR(MID - 23, 92, 46, 3, "#732834");
    fillR(MID - 25, 95, 50, 4, "#591d27");
    fillR(MID - 25, 98, 50, 2, "#361217");
    fillR(MID - 23, 92, 46, 1, "#a64252");
    fillR(MID + 23, 91, 6, 8, "#361217"); // prawy bok 3D daszku ganku
    // Słupki ganku
    fillR(MID - 21, 100, 4, 49, "#4a3021"); fillR(MID - 20, 100, 1, 49, "#6e4934");
    fillR(MID + 18, 100, 4, 49, "#3d261a"); fillR(MID + 19, 100, 1, 49, "#593b29");

    // Głęboko osadzone drzwi łukowe
    fillR(MID - 14, 104, 28, 46, "#1c100b");
    fillR(MID - 12, 102, 24, 4, "#1c100b");
    fillR(MID - 12, 106, 24, 43, "#452a1d");
    fillR(MID - 10, 104, 20, 4, "#452a1d");
    fillR(MID - 6, 105, 1, 44, "#291810");
    fillR(MID, 104, 1, 45, "#291810");
    fillR(MID + 6, 105, 1, 44, "#291810");
    fillR(MID - 10, 106, 2, 42, "#593827");
    fillR(MID - 4, 110, 8, 8, "#241610");
    fillR(MID - 3, 111, 6, 6, "#f5cc70");
    fillR(MID - 1, 111, 2, 6, "#241610");
    fillR(MID - 12, 117, 8, 2, "#2b2e38"); fillR(MID - 12, 136, 8, 2, "#2b2e38");
    fillR(MID + 7, 128, 3, 3, "#d9b366"); setPx(MID + 8, 128, "#fff2bd");

    // Wisząca mosiężna latarnia na lewym słupku ganku
    fillR(MID - 27, 103, 6, 2, "#2b2933");
    fillR(MID - 26, 105, 5, 7, "#f7cf74");
    fillR(MID - 25, 106, 3, 5, "#fff5c7");
    fillR(MID - 27, 112, 7, 1, "#383442");

    // 3D kamienne schodki przed drzwiami
    fillR(MID - 24, 149, 48, 3, "#8f867b");
    fillR(MID - 24, 152, 48, 3, "#544e47");
    fillR(MID - 28, 155, 56, 4, "#7d756b");
    fillR(MID - 28, 159, 56, 3, "#453f39");

    // 10. Duże, ciepłe okna frontowe z okiennicami, zasłonkami i kwiatami
    const drawWindow = (wx, wy, ww, wh) => {
      fillR(wx - 6, wy, 6, wh, "#233d28");
      fillR(wx - 5, wy + 2, 4, wh - 4, "#34593b");
      setPx(wx - 3, wy + 6, "#233d28"); setPx(wx - 3, wy + 12, "#233d28");
      fillR(wx + ww, wy, 6, wh, "#233d28");
      fillR(wx + ww + 1, wy + 2, 4, wh - 4, "#34593b");
      setPx(wx + ww + 3, wy + 6, "#233d28"); setPx(wx + ww + 3, wy + 12, "#233d28");
      fillR(wx, wy, ww, wh, "#2e1d15");
      fillR(wx + 2, wy + 2, ww - 4, wh - 4, "#f0c265");
      fillR(wx + 4, wy + 4, ww - 8, wh - 8, "#ffe49c");
      fillR(wx + 5, wy + 5, 5, 5, "#fff8db");
      fillR(wx + 2, wy + 2, 4, 6, "#8f2c3c");
      fillR(wx + ww - 6, wy + 2, 4, 6, "#8f2c3c");
      fillR(wx + Math.floor(ww / 2) - 1, wy + 2, 2, wh - 4, "#2e1d15");
      fillR(wx + 2, wy + Math.floor(wh / 2) - 1, ww - 4, 2, "#2e1d15");
      fillR(wx - 1, wy + wh + 5, ww + 3, 2, "#877763");
      fillR(wx - 2, wy + wh, ww + 4, 5, "#5c3d2e");
      fillR(wx - 1, wy + wh + 1, ww + 2, 2, "#78533f");
      fillR(wx - 1, wy + wh - 2, ww + 2, 3, "#2d5932");
      fillR(wx + 1, wy + wh - 3, ww - 2, 2, "#3f7845");
      setPx(wx + 2, wy + wh - 3, "#e84a5f"); setPx(wx + 3, wy + wh - 2, "#ff7a8a");
      setPx(wx + 9, wy + wh - 4, "#fff0bd"); setPx(wx + 10, wy + wh - 3, "#f0c265");
      setPx(wx + ww - 5, wy + wh - 3, "#e84a5f"); setPx(wx + ww - 4, wy + wh - 2, "#ff7a8a");
    };
    drawWindow(36, 108, 19, 20);
    drawWindow(116, 108, 19, 20);

    // 11. Stos drewna opałowego pod daszkiem i 3D beczka na deszczówkę przy bocznej ścianie!
    fillR(155, 130, 17, 17, "#2b1a12");
    fillR(154, 128, 19, 2, "#5c3d2b");
    for (let ly = 132; ly <= 143; ly += 4) {
      for (let lx = 156; lx <= 167; lx += 4) {
        fillR(lx, ly, 3, 3, "#8a6244");
        setPx(lx + 1, ly + 1, "#ba8e68");
      }
    }
    fillR(174, 127, 12, 18, "#543624");
    fillR(175, 126, 10, 19, "#6e4830");
    fillR(176, 128, 3, 16, "#8a5d40");
    fillR(174, 131, 12, 2, "#30333d");
    fillR(174, 139, 12, 2, "#30333d");
    fillR(176, 126, 8, 3, "#3c5a73");
    fillR(177, 127, 6, 1, "#6ea1c7");
  }, "#0a0812", 2);

  function drawGrandmaCottage(cx, cy) {
    // Miękki cień 3D dużego Domu Babci (front + prawa ściana boczna) i ciepłe aureole wokół okien i latarni
    rect(cx - 148, cy - 30, 276, 28, "rgba(0,0,0,0.42)");
    rect(cx + 114, cy - 54, 78, 42, "rgba(0,0,0,0.34)");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(grandmaCottageCanvas, cx - 172, cy - 332);
    // Ciepłe światło okien frontowych, okienka na poddaszu, okienka bocznego i latarni
    drawPixelHalo(ctx, cx - 80, cy - 96, 38, "rgba(255, 214, 120, 0.12)");
    drawPixelHalo(ctx, cx + 80, cy - 96, 38, "rgba(255, 214, 120, 0.12)");
    drawPixelHalo(ctx, cx, cy - 214, 26, "rgba(255, 214, 120, 0.10)");
    drawPixelHalo(ctx, cx + 148, cy - 104, 20, "rgba(255, 214, 120, 0.09)");
    drawPixelHalo(ctx, cx - 48, cy - 116, 22, "rgba(255, 224, 140, 0.16)");
  }

  // ============================================================================
  // MGLISTA POŚWIATA I MGŁA WOJNY W LESIE (przerzedza się wokół gracza)
  // ============================================================================
  function buildForestFogTile() {
    const N = 256;
    const c = document.createElement("canvas");
    c.width = N;
    c.height = N;
    const g = c.getContext("2d");
    const img = g.createImageData(N, N);
    const data = img.data;

    // Płynny szum cykliczny (bez szwów przy powtarzaniu kafelka)
    function periodicNoise(px, py, period) {
      const fx = (px / N) * period;
      const fy = (py / N) * period;
      const ix = Math.floor(fx) % period;
      const iy = Math.floor(fy) % period;
      const ix1 = (ix + 1) % period;
      const iy1 = (iy + 1) % period;
      const tx = fx - Math.floor(fx);
      const ty = fy - Math.floor(fy);
      const u = tx * tx * (3 - 2 * tx);
      const v = ty * ty * (3 - 2 * ty);
      const a = hash2D(ix + period * 13, iy + period * 29);
      const b = hash2D(ix1 + period * 13, iy + period * 29);
      const c1 = hash2D(ix + period * 13, iy1 + period * 29);
      const d = hash2D(ix1 + period * 13, iy1 + period * 29);
      return a + (b - a) * u + (c1 - a) * v + (a - b - c1 + d) * u * v;
    }

    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const n1 = periodicNoise(x, y, 4);
        const n2 = periodicNoise(x, y, 8);
        const n3 = periodicNoise(x, y, 16);
        const density = n1 * 0.56 + n2 * 0.30 + n3 * 0.14;
        // Kwantyzacja do 6 stopni dla spójnego, mrocznego klimatu pixel-art
        const q = Math.max(0, Math.min(1, (density - 0.34) / 0.52));
        const stepped = Math.floor(q * 6) / 6;
        const o = (y * N + x) * 4;
        // Chłodna, księżycowo-popielata poświata mgły
        data[o] = 158;
        data[o + 1] = 172;
        data[o + 2] = 204;
        data[o + 3] = Math.round(stepped * 118);
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  const forestFogTile = buildForestFogTile();
  const fogOverlayCanvas = document.createElement("canvas");
  fogOverlayCanvas.width = VIEW_W / 2; // 640x360 @ 2x — ostra, pikselowa mgła
  fogOverlayCanvas.height = VIEW_H / 2;
  const fogCtx = fogOverlayCanvas.getContext("2d");

  function renderForestFog(camX, camY) {
    const fw = fogOverlayCanvas.width;
    const fh = fogOverlayCanvas.height;
    const isDevourer = forestState && forestState.kapturekState === "devourer";

    fogCtx.save();
    fogCtx.globalCompositeOperation = "source-over";
    fogCtx.clearRect(0, 0, fw, fh);

    // 1. Gęsta, mroczna zasłona spowijająca oddalone części lasu
    fogCtx.fillStyle = isDevourer ? "rgba(14, 5, 11, 0.88)" : "rgba(7, 6, 14, 0.87)";
    fogCtx.fillRect(0, 0, fw, fh);

    // 2. Dwie przesuwające się warstwy mglistej poświaty zakotwiczone w przestrzeni świata
    const tileN = forestFogTile.width;
    const drawFogLayer = (scrollX, scrollY, alpha, scale) => {
      const step = tileN * scale;
      const ox = -((((camX * 0.5 + scrollX) % step) + step) % step);
      const oy = -((((camY * 0.5 + scrollY) % step) + step) % step);
      fogCtx.globalAlpha = alpha;
      for (let y = oy; y < fh; y += step) {
        for (let x = ox; x < fw; x += step) {
          fogCtx.drawImage(forestFogTile, Math.round(x), Math.round(y), step, step);
        }
      }
    };
    fogCtx.imageSmoothingEnabled = false;
    drawFogLayer(animTime * 9, animTime * 3.5, 0.44, 1);
    drawFogLayer(-animTime * 6 + 90, animTime * 5 + 40, 0.28, 1.5);
    fogCtx.globalAlpha = 1;

    // 3. Przerzedzenie mgły wokół gracza (płynne, żywe prześwitywanie)
    const px = (player.x - camX) * 0.5;
    const py = (player.y - 22 - camY) * 0.5;
    const breathe = Math.sin(animTime * 1.45) * 4;
    const clearInner = 82 + breathe;   // 164 px pełnej widoczności
    const clearMid = 158 + breathe;    // 316 px przerzedzającej się mgły
    const clearOuter = 232 + breathe;  // 464 px skraj widzialności sylwetek

    fogCtx.globalCompositeOperation = "destination-out";
    const playerCut = fogCtx.createRadialGradient(px, py, clearInner * 0.35, px, py, clearOuter);
    playerCut.addColorStop(0.0, "rgba(0, 0, 0, 1.0)");
    playerCut.addColorStop(0.42, "rgba(0, 0, 0, 0.96)");
    playerCut.addColorStop(0.72, "rgba(0, 0, 0, 0.52)");
    playerCut.addColorStop(0.90, "rgba(0, 0, 0, 0.16)");
    playerCut.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
    fogCtx.fillStyle = playerCut;
    fogCtx.fillRect(0, 0, fw, fh);

    // Delikatne rozproszenie mgły wokół ciepłych okien Chatki Babci, gdy jest w pobliżu ekranu
    const cx = (FOREST_COTTAGE.x - camX) * 0.5;
    const cy = (FOREST_COTTAGE.y - 88 - camY) * 0.5;
    if (cx > -160 && cx < fw + 160 && cy > -160 && cy < fh + 160) {
      const cottageCut = fogCtx.createRadialGradient(cx, cy, 18, cx, cy, 138);
      cottageCut.addColorStop(0.0, "rgba(0, 0, 0, 0.68)");
      cottageCut.addColorStop(0.55, "rgba(0, 0, 0, 0.30)");
      cottageCut.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
      fogCtx.fillStyle = cottageCut;
      fogCtx.fillRect(0, 0, fw, fh);
    }

    fogCtx.restore();

    // 4. Nałożenie warstwy mgły na scenę lasu (ostre piksele 2x)
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(fogOverlayCanvas, 0, 0, VIEW_W, VIEW_H);

    // 5. Subtelna, eteryczna mglista poświata na granicy przerzedzenia wokół gracza
    const worldPx = player.x - camX;
    const worldPy = player.y - 22 - camY;
    const rimGrad = ctx.createRadialGradient(
      worldPx,
      worldPy,
      clearInner * 1.4,
      worldPx,
      worldPy,
      clearOuter * 2.1
    );
    if (isDevourer) {
      rimGrad.addColorStop(0.0, "rgba(0, 0, 0, 0)");
      rimGrad.addColorStop(0.45, "rgba(180, 72, 92, 0.09)");
      rimGrad.addColorStop(0.75, "rgba(120, 62, 96, 0.14)");
      rimGrad.addColorStop(1.0, "rgba(12, 6, 16, 0.22)");
    } else {
      rimGrad.addColorStop(0.0, "rgba(0, 0, 0, 0)");
      rimGrad.addColorStop(0.45, "rgba(148, 170, 214, 0.08)");
      rimGrad.addColorStop(0.75, "rgba(116, 136, 178, 0.13)");
      rimGrad.addColorStop(1.0, "rgba(8, 7, 16, 0.22)");
    }
    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Drobna ciepła poświata latarni Chatki Babci przebijająca przez mgłę
    const worldCx = FOREST_COTTAGE.x - camX;
    const worldCy = FOREST_COTTAGE.y - 90 - camY;
    if (worldCx > -260 && worldCx < VIEW_W + 260 && worldCy > -260 && worldCy < VIEW_H + 260) {
      const warmGrad = ctx.createRadialGradient(worldCx, worldCy, 10, worldCx, worldCy, 230);
      warmGrad.addColorStop(0.0, "rgba(255, 200, 108, 0.16)");
      warmGrad.addColorStop(0.55, "rgba(235, 165, 82, 0.06)");
      warmGrad.addColorStop(1.0, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = warmGrad;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    ctx.restore();
  }

  function renderForest() {
    const camX = Math.round(camera.x);
    const camY = Math.round(camera.y);

    // 1. Organiczne podłoże lasu (ścieżki, polany, mech, kwiatki — pre-render 2x pixel-art)
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      forestWorld.groundCanvas,
      camX * 0.5,
      camY * 0.5,
      VIEW_W * 0.5,
      VIEW_H * 0.5,
      0,
      0,
      VIEW_W,
      VIEW_H
    );

    const fs = forestState;

    // 2. Dzika Sałata przy ścieżkach (grafika z assets/items/dzika_salata.png + miękki cień)
    for (const l of fs.lettuces) {
      if (l.taken) continue;
      const lx = Math.round(l.x) - camX;
      const ly = Math.round(l.y) - camY;
      drawPixelHalo(ctx, lx, ly - 4, 20, "rgba(116, 198, 122, 0.14)");
      drawGroundShadow(ctx, lx, ly + 4, 15, 5);
      drawItemWorld(ctx, "lettuce", lx, ly - 6, 32);
    }

    // 3. Y-sorting wszystkich obiektów (drzewa, krzewy, Chatka Babci, NPC, towarzysze, gracz)
    const actors = [];

    // Widoczne drzewa i krzewy w obrębie kamery (z miękkim cieniem u podstawy i marginesem na wysokie korony)
    const visibleTrees = queryForestTrees(camX - 160, camY - 120, camX + VIEW_W + 160, camY + VIEW_H + 220);
    for (const t of visibleTrees) {
      actors.push({
        sortY: t.y + 4,
        draw: () => {
          const sp = t.sprite;
          const dw = Math.round(sp.canvas.width * t.scale);
          const dh = Math.round(sp.canvas.height * t.scale);
          const ax = Math.round(sp.anchorX * t.scale);
          const ay = Math.round(sp.anchorY * t.scale);
          const sx = Math.round(t.x) - camX;
          const sy = Math.round(t.y) - camY;
          const shW = Math.round(t.r * 2.5);
          const shH = Math.max(10, Math.round(t.r * 0.68));
          rect(sx - shW / 2, sy - shH / 2 + 2, shW, shH, "rgba(0, 0, 0, 0.36)");
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.translate(sx, sy);
          if (t.flip) ctx.scale(-1, 1);
          ctx.drawImage(sp.canvas, -ax, -ay, dw, dh);
          ctx.restore();
        }
      });
    }

    // Chatka Babci (Y-sortowana z otoczeniem)
    actors.push({
      sortY: FOREST_COTTAGE.y - 24,
      draw: () => drawGrandmaCottage(Math.round(FOREST_COTTAGE.x) - camX, Math.round(FOREST_COTTAGE.y) - camY)
    });

    // Babcia przed chatką (animowany awatar idle, odwraca się w stronę gracza)
    actors.push({
      sortY: fs.grandma.y,
      draw: () =>
        drawGrandmaWorld(
          ctx,
          fs.grandma.x - camX,
          fs.grandma.y - camY,
          player.x < fs.grandma.x - 16
        )
    });

    // Zające Patrik na 3 polanach (animowane 8-kierunkowe skoki)
    for (let rIdx = 0; rIdx < fs.rabbits.length; rIdx++) {
      const r = fs.rabbits[rIdx];
      if (r.caught) continue;
      actors.push({
        sortY: r.y,
        draw: () => {
          const rx = Math.round(r.x) - camX;
          const ry = Math.round(r.y) - camY;
          const shScale = r.animFrame === 1 ? 0.74 : r.animFrame === 2 ? 0.88 : 1.0;
          drawGroundShadow(ctx, rx, ry - 1, Math.round(16 * shScale), Math.max(3, Math.round(5 * shScale)));
          drawAvatar(ctx, "patrik", rx, ry, 0.9, {
            dirRow: r.dirRow,
            frameIdx: r.animFrame,
            subtleBob: !r.moving && r.animFrame === 0,
            phase: rIdx * 0.3
          });
        }
      });
    }

    if (fs.hunter.active) {
      actors.push({
        sortY: fs.hunter.y,
        draw: () => {
          const hx = Math.round(fs.hunter.x) - camX;
          const hy = Math.round(fs.hunter.y) - camY;
          drawGroundShadow(ctx, hx, hy - 1, 23, 6);
          drawAvatar(ctx, "hunter", hx, hy, 1.25, {
            dirRow: fs.hunter.dirRow,
            frameIdx: fs.hunter.moving ? fs.hunter.animFrame : AVATAR_SPECS.hunter.idleFrame,
            subtleBob: !fs.hunter.moving,
            phase: 0.15
          });
        }
      });
    }

    if (fs.wolf.active) {
      actors.push({
        sortY: fs.wolf.y,
        draw: () => {
          const wx = Math.round(fs.wolf.x) - camX;
          const wy = Math.round(fs.wolf.y) - camY;
          drawGroundShadow(ctx, wx, wy - 2, 29, 7);
          drawAvatar(ctx, "wolf", wx, wy, 1.05, {
            dirRow: fs.wolf.dirRow,
            frameIdx: fs.wolf.moving ? fs.wolf.animFrame : AVATAR_SPECS.wolf.idleFrame,
            subtleBob: !fs.wolf.moving,
            phase: 0.4
          });
        }
      });
    }

    if (fs.kapturek.active) {
      actors.push({
        sortY: fs.kapturek.y,
        draw: () => {
          const kx = Math.round(fs.kapturek.x) - camX;
          const ky = Math.round(fs.kapturek.y) - camY;
          drawGroundShadow(ctx, kx, ky - 1, 17, 5);
          drawAvatar(ctx, "kapturek", kx, ky, 1.25, {
            dirRow: fs.kapturek.dirRow,
            frameIdx: fs.kapturek.moving ? fs.kapturek.animFrame : AVATAR_SPECS.kapturek.idleFrame,
            subtleBob: !fs.kapturek.moving,
            phase: 0.55
          });
        }
      });
    }

    // Towarzyszący Wilk (animowany 8-kierunkowy kłus za graczem!)
    if (fs.followers.wolf.active) {
      const wf = fs.followers.wolf;
      actors.push({
        sortY: wf.y + 6,
        draw: () => {
          const wx = Math.round(wf.x) - camX;
          const wy = Math.round(wf.y + 6) - camY;
          drawGroundShadow(ctx, wx, wy - 2, 29, 7);
          drawAvatar(ctx, "wolf", wx, wy, 1.05, {
            dirRow: wf.dirRow,
            frameIdx: wf.moving ? wf.animFrame : AVATAR_SPECS.wolf.idleFrame,
            subtleBob: !wf.moving,
            phase: 0.25
          });
        }
      });
    }

    // Towarzyszący Czerwony Kapturek (lub Pożeraczka w Wilczej Skórze!)
    if (fs.followers.kapturek.active) {
      const kf = fs.followers.kapturek;
      const isDevourer = fs.kapturekState === "devourer";
      actors.push({
        sortY: kf.y + 6,
        draw: () => {
          const kx = Math.round(kf.x) - camX;
          const ky = Math.round(kf.y + 6) - camY;
          const kKey = isDevourer ? "kapturekWolf" : "kapturek";
          drawGroundShadow(ctx, kx, ky - 1, 17, 5);
          drawAvatar(ctx, kKey, kx, ky, 1.25, {
            dirRow: kf.dirRow,
            frameIdx: kf.moving ? kf.animFrame : AVATAR_SPECS[kKey].idleFrame,
            subtleBob: !kf.moving,
            phase: 0.5
          });
        }
      });
    }

    // Gracz (animowany chód 8-kierunkowy)
    actors.push({
      sortY: player.y + 8,
      draw: () => drawPlayerWorld(ctx, player.x - camX, player.y + 8 - camY)
    });

    actors.sort((a, b) => a.sortY - b.sortY);
    for (const a of actors) a.draw();

    // Mglista poświata i mroczna zasłona spowijająca dalsze części lasu (przerzedza się wokół gracza)
    renderForestFog(camX, camY);

    // Automatyczne dymki zachęty przy przechodzeniu obok postaci
    if (!modalOpen && !cutsceneOpen) {
      const inviteList = [
        fs.hunter.active ? { x: fs.hunter.x, y: fs.hunter.y - 84, text: fs.hunter.invite, name: "Myśliwy" } : null,
        fs.wolf.active ? { x: fs.wolf.x, y: fs.wolf.y - 62, text: fs.wolf.invite, name: "Wilk" } : null,
        fs.kapturek.active ? { x: fs.kapturek.x, y: fs.kapturek.y - 80, text: fs.kapturek.invite, name: "Czerwony Kapturek" } : null
      ].filter(Boolean);

      let showedInvite = false;
      let shownInviteName = null;
      for (const inv of inviteList) {
        if (Math.hypot(player.x - inv.x, player.y - (inv.y + 70)) < 190) {
          drawSpeechBubble(inv.x - camX, inv.y - camY, inv.text, inv.name, 360);
          showedInvite = true;
          shownInviteName = inv.name;
          break;
        }
      }
      if (shownInviteName && shownInviteName !== typeState.lastInviteNpc) {
        playVoiceGreeting(shownInviteName);
      }
      typeState.lastInviteNpc = shownInviteName;

      const near = findNearestForestInteractable();
      if (near) {
        drawInteractPrompt(near.x - camX, near.y - camY);
      }

      if (!showedInvite && activeBubble) {
        const revealChars = typeState.bubbleRef === activeBubble ? typeState.bubbleShown : 0;
        drawSpeechBubble(activeBubble.x - camX, activeBubble.y - camY, activeBubble.text, activeBubble.speaker, 430, { revealChars });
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
    player.x += dx;
    player.y += dy;
    resolveForestCircle(player, 15);
  }

  function snapCamera(worldW, worldH) {
    camera.x = Math.max(0, Math.min(worldW - VIEW_W, player.x - VIEW_W / 2));
    camera.y = Math.max(0, Math.min(worldH - VIEW_H, player.y - VIEW_H / 2));
  }

  function updateCamera(dt, worldW, worldH) {
    const targetX = Math.max(0, Math.min(worldW - VIEW_W, player.x - VIEW_W / 2));
    const targetY = Math.max(0, Math.min(worldH - VIEW_H, player.y - VIEW_H / 2));
    const alpha = 1 - Math.exp(-CAM_SMOOTH * dt);
    camera.x += (targetX - camera.x) * alpha;
    camera.y += (targetY - camera.y) * alpha;
    if (Math.abs(targetX - camera.x) < 0.25) camera.x = targetX;
    if (Math.abs(targetY - camera.y) < 0.25) camera.y = targetY;
  }

  function renderHudSlotHtml({ icon, label, count = null, cls = "" }) {
    const countHtml = count !== null && count > 1 ? `<span class="inv-slot-count">x${count}</span>` : count === 1 ? `<span class="inv-slot-count">1</span>` : "";
    return `<div class="inv-slot ${cls}" title="${label}"><img src="${icon}" alt="${label}" />${countHtml}<span class="inv-slot-tip">${label}${count ? ` (x${count})` : ""}</span></div>`;
  }

  function renderHudChipHtml({ icon, text, cls = "" }) {
    const imgHtml = icon ? `<img class="hud-chip-icon" src="${icon}" alt="" />` : "";
    return `<span class="hud-status-chip ${cls}">${imgHtml}<span>${text}</span></span>`;
  }

  function updateHud() {
    if (scene === "library") {
      let wing = "Nawa Główna";
      if (player.x < 540 && player.y > 760) wing = "Skrzydło Zachodnie — Zaułek Szkarłatu";
      else if (player.x < 940) wing = "Skrzydło Zachodnie";
      else if (player.x > 1940) wing = "Skrzydło Wschodnie";
      else if (player.y > 800) wing = "Archiwum Południowe";
      hudLocationEl.textContent = `Biblioteka — ${wing}`;

      const found = libBooks.filter((b) => b.discovered).length;
      const souvenirsHtml =
        globalState.souvenirs.length > 0
          ? `<div class="hud-inv-slots">${globalState.souvenirs
              .map((s) => renderHudSlotHtml({ icon: getSouvenirIcon(s.name), label: `Pamiątka: ${s.name}`, cls: "inv-slot-souvenir" }))
              .join("")}</div>`
          : "";
      hudRightEl.innerHTML =
        `<div class="hud-inv-wrap">` +
        `<span class="hud-book-counter"><img src="${itemIcons.book}" alt="" /><span>Księgi: ${found} / ${libBooks.length}</span></span>` +
        souvenirsHtml +
        `</div>`;

      const statusChips = [];
      if (globalState.permanentWolf) {
        statusChips.push(renderHudChipHtml({ icon: AVATAR_SPECS.wolf.icon, text: "Towarzysz: Wilk", cls: "chip-good" }));
      }
      if (globalState.isCrippled) {
        statusChips.push(renderHudChipHtml({ icon: itemIcons.crippled, text: "Kulawy", cls: "chip-danger" }));
      }
      if (globalState.corruption > 0) {
        statusChips.push(renderHudChipHtml({ icon: itemIcons.sinMark, text: `Skaza: ${globalState.corruption}`, cls: "chip-sin" }));
      }
      if (globalState.insight > 0) {
        statusChips.push(renderHudChipHtml({ icon: itemIcons.insightEye, text: `Wgląd: ${globalState.insight}`, cls: "chip-truth" }));
      }
      if (globalState.speedBonus > 0) {
        statusChips.push(renderHudChipHtml({ icon: itemIcons.speed, text: `Ruch +${globalState.speedBonus}`, cls: "chip-truth" }));
      }
      if (statusChips.length > 0) {
        hudStatusEl.innerHTML = statusChips.join("");
        hudStatusEl.classList.remove("hidden");
      } else {
        hudStatusEl.classList.add("hidden");
      }

      if (globalState.orbs.length > 0) {
        hudOrbsEl.classList.remove("hidden");
        hudOrbsEl.innerHTML =
          `<span class="hud-inv-title">Kule (${globalState.orbs.length}/7)</span>` +
          globalState.orbs
            .map((o) => {
              const icon = o.color === "gold" ? itemIcons.orbGold : o.color === "crimson" ? itemIcons.orbCrimson : itemIcons.orbBlue;
              return `<span class="orb-slot" title="${o.name}"><img src="${icon}" alt="${o.name}" /><span class="inv-slot-tip">${o.name}</span></span>`;
            })
            .join("");
      } else {
        hudOrbsEl.classList.add("hidden");
      }
      return;
    }

    if (scene === "forest" && forestState) {
      let zone = "Leśne Ścieżki";
      for (const g of FOREST_GLADES) {
        if (!g.zone) continue;
        if (Math.hypot((player.x - g.x) / g.rx, (player.y - g.y) / g.ry) <= 1.05) {
          zone = g.zone;
          break;
        }
      }
      hudLocationEl.textContent = `Księga I: Czerwony Kapturek — ${zone}`;

      const invSlots = [];
      if (forestState.lettuceCount > 0) {
        invSlots.push(renderHudSlotHtml({ icon: itemIcons.lettuce, label: "Dzika Sałata", count: forestState.lettuceCount }));
      }
      if (forestState.hasRabbit) {
        invSlots.push(renderHudSlotHtml({ icon: AVATAR_SPECS.patrik.icon, label: "Zając Patrik" }));
      }
      if (forestState.hasRifle) {
        invSlots.push(renderHudSlotHtml({ icon: itemIcons.rifle, label: "Strzelba Myśliwego" }));
      }
      if (forestState.hasBasket) {
        invSlots.push(renderHudSlotHtml({ icon: itemIcons.basket, label: "Koszyk Kapturka" }));
      }

      if (invSlots.length > 0) {
        hudRightEl.innerHTML = `<div class="hud-inv-wrap"><span class="hud-inv-title">Ekwipunek</span><div class="hud-inv-slots">${invSlots.join("")}</div></div>`;
      } else {
        hudRightEl.innerHTML = `<div class="hud-inv-wrap"><span class="hud-inv-title">Ekwipunek</span><div class="hud-inv-slots"><div class="inv-slot inv-slot-empty"><span class="inv-empty-label">—</span></div></div></div>`;
      }

      const statusChips = [];
      if (forestState.wolfState === "friendly") {
        statusChips.push(renderHudChipHtml({ icon: AVATAR_SPECS.wolf.icon, text: "Wilk: Oswojony", cls: "chip-good" }));
      }
      if (forestState.wolfState === "threatened") {
        statusChips.push(renderHudChipHtml({ icon: AVATAR_SPECS.wolf.icon, text: "Wilk: Zastraszony", cls: "chip-danger" }));
      }
      if (forestState.kapturekState === "devourer") {
        statusChips.push(renderHudChipHtml({ icon: AVATAR_SPECS.kapturekWolf.icon, text: "Kapturek: Pożeraczka", cls: "chip-sin" }));
      }
      if (forestState.knowsHunterPlan) {
        statusChips.push(renderHudChipHtml({ icon: itemIcons.hunterPlan, text: "Znasz plan Myśliwego", cls: "chip-truth" }));
      }
      if (globalState.insight > 0) {
        statusChips.push(renderHudChipHtml({ icon: itemIcons.insightEye, text: `Wgląd: ${globalState.insight}`, cls: "chip-truth" }));
      }
      if (globalState.corruption > 0) {
        statusChips.push(renderHudChipHtml({ icon: itemIcons.sinMark, text: `Skaza: ${globalState.corruption}`, cls: "chip-sin" }));
      }
      if (globalState.isCrippled) {
        statusChips.push(renderHudChipHtml({ icon: itemIcons.crippled, text: "Kulawy", cls: "chip-danger" }));
      }
      if (statusChips.length > 0) {
        hudStatusEl.innerHTML = statusChips.join("");
        hudStatusEl.classList.remove("hidden");
      } else {
        hudStatusEl.classList.add("hidden");
      }
      hudOrbsEl.classList.add("hidden");
      return;
    }

    if (scene === "book2" && book2Module) {
      const data = book2Module.getHudData();
      if (!data) return;
      hudLocationEl.textContent = data.location;
      if (data.invSlots.length > 0) {
        hudRightEl.innerHTML = `<div class="hud-inv-wrap"><span class="hud-inv-title">Ekwipunek</span><div class="hud-inv-slots">${data.invSlots
          .map((s) => renderHudSlotHtml(s))
          .join("")}</div></div>`;
      } else {
        hudRightEl.innerHTML = `<div class="hud-inv-wrap"><span class="hud-inv-title">Ekwipunek</span><div class="hud-inv-slots"><div class="inv-slot inv-slot-empty"><span class="inv-empty-label">—</span></div></div></div>`;
      }
      if (data.statusChips.length > 0) {
        hudStatusEl.innerHTML = data.statusChips.map((c) => renderHudChipHtml(c)).join("");
        hudStatusEl.classList.remove("hidden");
      } else {
        hudStatusEl.classList.add("hidden");
      }
      hudOrbsEl.classList.add("hidden");
    }
  }

  function update(dt) {
    animTime += dt;
    if (scene === "prologue" || modalOpen || cutsceneOpen) return;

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
      player.dirRow = vectorToDirRow(vx, vy, player.dirRow);

      const spd = getPlayerSpeed();
      const prevX = player.x;
      const prevY = player.y;
      const stepX = vx * spd * dt;
      const stepY = vy * spd * PERSP_Y_SCALE * dt;
      if (scene === "library") {
        moveInLibrary(stepX, stepY);
      } else if (scene === "forest") {
        moveInForest(stepX, stepY);
      } else if (scene === "book2" && book2Module) {
        book2Module.movePlayer(stepX, stepY);
      }

      const movedDist = Math.hypot(player.x - prevX, (player.y - prevY) / PERSP_Y_SCALE);
      if (movedDist > 0.2) {
        const pSpec = AVATAR_SPECS.player;
        const speedRatio = Math.max(0.7, Math.min(1.45, spd / player.baseSpeed));
        if (!player.moving) {
          player.moving = true;
          player.animElapsed = 0;
          player.animFrame = 0;
        } else {
          player.animElapsed += dt * pSpec.fps * speedRatio;
          while (player.animElapsed >= 1) {
            player.animElapsed -= 1;
            player.animFrame = (player.animFrame + 1) % pSpec.frames;
          }
        }
      } else {
        player.moving = false;
        player.animElapsed = 0;
        player.animFrame = AVATAR_SPECS.player.idleFrame;
      }

      recordPlayerTrail();

      if (activeBubble && Math.hypot(player.x - activeBubble.x, player.y - activeBubble.y) > 210) {
        activeBubble = null;
      }
      updateHud();
    } else {
      player.moving = false;
      player.animElapsed = 0;
      player.animFrame = AVATAR_SPECS.player.idleFrame;
    }

    // Płynna kamera z lekkim opóźnieniem oraz ruch towarzyszy po śladzie bohatera
    if (scene === "library") {
      updateCamera(dt, LIB_W, LIB_H);
      if (globalState.permanentWolf && libWolfFollower.active) {
        updateFollower(libWolfFollower, 76, dt, [], null, "wolf");
      }
    } else if (scene === "forest" && forestState) {
      updateCamera(dt, FOREST_W, FOREST_H);
      const activeFollowers = [];
      if (forestState.followers.wolf.active) {
        activeFollowers.push({ follower: forestState.followers.wolf, key: "wolf" });
      }
      if (forestState.followers.kapturek.active) {
        activeFollowers.push({ follower: forestState.followers.kapturek, key: "kapturek" });
      }
      const followerObjs = activeFollowers.map((item) => item.follower);
      for (let i = 0; i < activeFollowers.length; i++) {
        const slotDist = 74 + i * 66;
        updateFollower(
          activeFollowers[i].follower,
          slotDist,
          dt,
          followerObjs,
          typeof resolveForestCircle === "function" ? resolveForestCircle : null,
          activeFollowers[i].key
        );
      }

      // Losowe przemieszczanie się NPC po ścieżkach lasu (zatrzymują się, gdy gracz podejdzie blisko)
      updateForestWanderNpc(forestState.hunter, dt);
      updateForestWanderNpc(forestState.wolf, dt);
      updateForestWanderNpc(forestState.kapturek, dt);
    } else if (scene === "book2" && book2Module) {
      updateCamera(dt, book2Module.B2_W, book2Module.B2_H);
      book2Module.update(dt);
    }

    // Zające Patrik na 3 organicznych polanach (swobodnie kicają po polanie, a przy graczu uciekają / spowalniają na sałatę)
    if (scene === "forest" && forestState) {
      const hasBait = forestState.lettuceCount > 0;
      const fleeSpeed = hasBait ? 64 : 156;
      const fleeRadius = hasBait ? 145 : 240;
      const hopFps = hasBait ? 5.2 : 8.2;
      for (const r of forestState.rabbits) {
        if (r.caught) continue;
        const dx = r.x - player.x;
        const dy = r.y - player.y;
        const dist = Math.hypot(dx, dy);
        let moved = false;

        if (dist > (hasBait ? 52 : 1) && dist < fleeRadius) {
          r.wanderX = null;
          r.wanderY = null;
          const prevX = r.x;
          const prevY = r.y;
          const hopFactor = r.animFrame === 1 ? 1.35 : r.animFrame === 2 ? 1.15 : 0.72;
          const gFleeDist = Math.hypot(dx, dy / PERSP_Y_SCALE) || 1;
          const mx = (dx / gFleeDist) * fleeSpeed * hopFactor * dt;
          const my = (dy / gFleeDist) * fleeSpeed * hopFactor * dt;
          r.x += mx;
          r.y += my;

          // Utrzymaj Zająca w organicznym obrysie jego polany
          const ex = (r.x - r.cx) / r.rx;
          const ey = (r.y - r.cy) / r.ry;
          const ed = Math.hypot(ex, ey);
          if (ed > 1) {
            r.x = r.cx + (ex / ed) * r.rx;
            r.y = r.cy + (ey / ed) * r.ry;
          }
          resolveForestCircle(r, 13);

          const adx = r.x - prevX;
          const ady = r.y - prevY;
          if (Math.hypot(adx, ady / PERSP_Y_SCALE) > 0.25) {
            moved = true;
            if (Math.abs(adx) > 0.2) r.facing = adx >= 0 ? 1 : -1;
            r.dirRow = vectorToDirRow(adx, ady / PERSP_Y_SCALE, r.dirRow);
          }
        } else if (dist >= fleeRadius) {
          // Swobodne, losowe kicanie po własnej polanie, gdy gracz jest daleko
          if (r.wanderPause > 0) {
            r.wanderPause -= dt;
          } else {
            if (r.wanderX === null || r.wanderY === null) {
              const ang = Math.random() * Math.PI * 2;
              const rad = Math.sqrt(Math.random()) * 0.78;
              r.wanderX = r.cx + Math.cos(ang) * r.rx * rad;
              r.wanderY = r.cy + Math.sin(ang) * r.ry * rad;
            }
            const wdx = r.wanderX - r.x;
            const wdy = r.wanderY - r.y;
            const wgDist = Math.hypot(wdx, wdy / PERSP_Y_SCALE);
            if (wgDist < 14) {
              r.wanderX = null;
              r.wanderY = null;
              r.wanderPause = 1.3 + Math.random() * 2.2;
            } else {
              const prevX = r.x;
              const prevY = r.y;
              const t = Math.min(1, (58 * dt) / wgDist);
              r.x += wdx * t;
              r.y += wdy * t;
              resolveForestCircle(r, 13);
              const adx = r.x - prevX;
              const ady = r.y - prevY;
              if (Math.hypot(adx, ady / PERSP_Y_SCALE) > 0.2) {
                moved = true;
                if (Math.abs(adx) > 0.2) r.facing = adx >= 0 ? 1 : -1;
                r.dirRow = vectorToDirRow(adx, ady / PERSP_Y_SCALE, r.dirRow);
              } else {
                r.wanderX = null;
                r.wanderY = null;
                r.wanderPause = 1.0;
              }
            }
          }
        }

        if (moved) {
          if (!r.moving) {
            r.moving = true;
            r.animElapsed = 0;
            r.animFrame = 1; // natychmiastowe wybicie w skok
          } else {
            r.animElapsed += dt * hopFps;
            while (r.animElapsed >= 1) {
              r.animElapsed -= 1;
              r.animFrame = (r.animFrame + 1) % AVATAR_SPECS.patrik.frames;
            }
          }
        } else {
          r.moving = false;
          // Dokończ ewentualny skok, aby Zając nigdy nie zastygał w powietrzu
          if (r.animFrame !== 0) {
            r.animElapsed += dt * 8;
            while (r.animElapsed >= 1 && r.animFrame !== 0) {
              r.animElapsed -= 1;
              r.animFrame = (r.animFrame + 1) % AVATAR_SPECS.patrik.frames;
            }
          } else {
            r.animElapsed = 0;
          }
        }
      }
    }
  }

  // ============================================================================
  // INICJALIZACJA MODUŁU KSIĘGI II (Jaś i Małgosia — js/book2_hansel.js)
  // ============================================================================
  const book2Module = window.Book2Hansel
    ? window.Book2Hansel.createBook2Module({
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
        updateFollower: (f, dist, dt, key) => updateFollower(f, dist, dt, [], null, key),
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
        setActiveBubble: (b) => {
          activeBubble = b;
        },
        getActiveBubble: () => activeBubble,
        getTypeState: () => typeState,
        isModalOpen: () => modalOpen,
        isCutsceneOpen: () => cutsceneOpen,
        getAnimTime: () => animTime
      })
    : null;

  function enterBook2Scene() {
    if (!book2Module) return;
    scene = "book2";
    modalOpen = false;
    prologueHintEl.classList.add("hidden");
    hudEl.classList.remove("hidden");
    controlsHintEl.classList.remove("hidden");
    book2Module.enterBook2();
  }

  function render() {
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (scene === "prologue") renderPrologue();
    else if (scene === "library") renderLibrary();
    else if (scene === "forest") renderForest();
    else if (scene === "book2" && book2Module) book2Module.render();
    if (modalOpen && modalPortraitKey) {
      renderModalPortraits();
    }
  }

  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    updateBgm(dt);
    updateTypewriters(dt);
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
