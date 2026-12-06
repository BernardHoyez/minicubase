(() => {
  "use strict";

  // ─── Config ───────────────────────────────────────────────
  const NUM_TRACKS = 8;
  const NUM_STEPS = 16;
  const PATTERN_KEYS = ["A", "B", "C", "D"];

  const TRACK_DEFS = [
    { name: "Kick",     type: "kick",     color: "#4ade80" },
    { name: "Snare",    type: "snare",    color: "#f87171" },
    { name: "Hi-hat",   type: "hihat",    color: "#fbbf24" },
    { name: "Clap",     type: "clap",     color: "#fb923c" },
    { name: "Bass",     type: "bass",     color: "#60a5fa" },
    { name: "Lead",     type: "lead",     color: "#a78bfa" },
    { name: "Pad",      type: "pad",      color: "#34d399" },
    { name: "Perc",     type: "perc",     color: "#e879f9" },
  ];

  // ─── State ────────────────────────────────────────────────
  let audioCtx = null;
  let isPlaying = false;
  let currentStep = 0;
  let nextNoteTime = 0;
  let timerID = null;
  let tempo = 120;
  let patternIndex = 0;

  // patterns[pattern][track][step] = 0 | 1
  let patterns = PATTERN_KEYS.map(() =>
    Array.from({ length: NUM_TRACKS }, () => Array(NUM_STEPS).fill(0))
  );

  // mute / solo
  let muted = Array(NUM_TRACKS).fill(false);
  let soloed = Array(NUM_TRACKS).fill(false);

  // ─── DOM ──────────────────────────────────────────────────
  const gridEl = document.getElementById("grid");
  const trackLabelsEl = document.querySelector(".track-labels");
  const stepHeadersEl = document.querySelector(".step-headers");
  const btnPlay = document.getElementById("btn-play");
  const btnStop = document.getElementById("btn-stop");
  const tempoInput = document.getElementById("tempo");
  const barEl = document.getElementById("bar");
  const beatEl = document.getElementById("beat");
  const statusEl = document.getElementById("status");
  const patternSlotsEl = document.getElementById("pattern-slots");
  const btnClear = document.getElementById("btn-clear");
  const btnSave = document.getElementById("btn-save");
  const btnInstall = document.getElementById("btn-install");

  let cells = []; // [track][step] → DOM element

  // ─── Init UI ──────────────────────────────────────────────
  function buildUI() {
    // Step headers
    for (let s = 0; s < NUM_STEPS; s++) {
      const h = document.createElement("div");
      h.className = "step-header" + (s % 4 === 0 ? " beat" : "");
      h.textContent = s + 1;
      stepHeadersEl.appendChild(h);
    }

    // Tracks
    TRACK_DEFS.forEach((def, t) => {
      // Label
      const label = document.createElement("div");
      label.className = "track-label";
      label.innerHTML = `
        <span class="track-name" title="${def.name}">${def.name}</span>
        <div class="track-controls">
          <button class="track-btn mute" data-track="${t}" title="Mute">M</button>
          <button class="track-btn solo" data-track="${t}" title="Solo">S</button>
        </div>
      `;
      trackLabelsEl.appendChild(label);

      // Row
      const row = document.createElement("div");
      row.className = "track-row";
      cells[t] = [];
      for (let s = 0; s < NUM_STEPS; s++) {
        const cell = document.createElement("div");
        cell.className = "cell" + (s % 4 === 0 ? " beat-start" : "");
        cell.dataset.track = t;
        cell.dataset.step = s;
        cell.addEventListener("click", () => toggleStep(t, s));
        row.appendChild(cell);
        cells[t][s] = cell;
      }
      gridEl.appendChild(row);
    });

    // Pattern slots
    PATTERN_KEYS.forEach((key, i) => {
      const slot = document.createElement("button");
      slot.className = "pattern-slot" + (i === 0 ? " active" : "");
      slot.textContent = key;
      slot.dataset.index = i;
      slot.addEventListener("click", () => selectPattern(i));
      patternSlotsEl.appendChild(slot);
    });

    // Mute / Solo listeners
    trackLabelsEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".track-btn");
      if (!btn) return;
      const t = +btn.dataset.track;
      if (btn.classList.contains("mute")) {
        muted[t] = !muted[t];
        btn.classList.toggle("active", muted[t]);
      } else if (btn.classList.contains("solo")) {
        soloed[t] = !soloed[t];
        btn.classList.toggle("active", soloed[t]);
      }
    });
  }

  function renderGrid() {
    const pat = patterns[patternIndex];
    for (let t = 0; t < NUM_TRACKS; t++) {
      for (let s = 0; s < NUM_STEPS; s++) {
        cells[t][s].classList.toggle("on", !!pat[t][s]);
      }
    }
  }

  function toggleStep(track, step) {
    patterns[patternIndex][track][step] = patterns[patternIndex][track][step] ? 0 : 1;
    cells[track][step].classList.toggle("on");
    saveToStorage();
  }

  function selectPattern(index) {
    patternIndex = index;
    document.querySelectorAll(".pattern-slot").forEach((el, i) => {
      el.classList.toggle("active", i === index);
    });
    renderGrid();
    status(`Pattern ${PATTERN_KEYS[index]}`);
  }

  // ─── Audio ────────────────────────────────────────────────
  function ensureAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playSound(type, time) {
    const ctx = audioCtx;
    const now = time;

    switch (type) {
      case "kick": {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(40, now + 0.12);
        gain.gain.setValueAtTime(1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.26);
        break;
      }
      case "snare": {
        const noise = ctx.createBufferSource();
        const bufferSize = ctx.sampleRate * 0.2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        noise.buffer = buffer;

        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = "highpass";
        noiseFilter.frequency.value = 1000;

        const noiseGain = ctx.createGain();
        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(ctx.destination);
        noiseGain.gain.setValueAtTime(0.7, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        noise.start(now);
        noise.stop(now + 0.2);

        // body
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(180, now);
        osc.connect(oscGain);
        oscGain.connect(ctx.destination);
        oscGain.gain.setValueAtTime(0.4, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.12);
        break;
      }
      case "hihat": {
        const noise = ctx.createBufferSource();
        const bufferSize = ctx.sampleRate * 0.08;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        noise.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = 7000;

        const gain = ctx.createGain();
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0.35, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        noise.start(now);
        noise.stop(now + 0.07);
        break;
      }
      case "clap": {
        const noise = ctx.createBufferSource();
        const bufferSize = ctx.sampleRate * 0.15;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        noise.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 1500;
        filter.Q.value = 0.8;

        const gain = ctx.createGain();
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0.6, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        noise.start(now);
        noise.stop(now + 0.13);
        break;
      }
      case "bass": {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(55, now); // A1
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(400, now);
        filter.frequency.exponentialRampToValueAtTime(120, now + 0.3);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0.45, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.36);
        break;
      }
      case "lead": {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(220, now); // A3
        osc.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.21);
        break;
      }
      case "pad": {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc1.type = "sine";
        osc2.type = "sine";
        osc1.frequency.setValueAtTime(110, now);
        osc2.frequency.setValueAtTime(110 * 1.5, now); // fifth
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.linearRampToValueAtTime(0.001, now + 0.6);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.61);
        osc2.stop(now + 0.61);
        break;
      }
      case "perc": {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(800, now);
        osc.frequency.exponentialRampToValueAtTime(200, now + 0.08);
        osc.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.11);
        break;
      }
    }
  }

  // ─── Scheduler ────────────────────────────────────────────
  const LOOKAHEAD = 25; // ms
  const SCHEDULE_AHEAD = 0.1; // s

  function scheduleNote(stepNumber, time) {
    const pat = patterns[patternIndex];
    const hasSolo = soloed.some(Boolean);

    for (let t = 0; t < NUM_TRACKS; t++) {
      if (!pat[t][stepNumber]) continue;
      if (muted[t]) continue;
      if (hasSolo && !soloed[t]) continue;
      playSound(TRACK_DEFS[t].type, time);
    }
  }

  function nextNote() {
    const secondsPerBeat = 60.0 / tempo;
    const secondsPerStep = secondsPerBeat / 4; // 16th notes

    nextNoteTime += secondsPerStep;

    // highlight
    const prev = (currentStep - 1 + NUM_STEPS) % NUM_STEPS;
    for (let t = 0; t < NUM_TRACKS; t++) {
      cells[t][prev].classList.remove("playing");
      cells[t][currentStep].classList.add("playing");
    }

    // position display
    const bar = Math.floor(currentStep / 4) + 1;
    const beat = (currentStep % 4) + 1;
    barEl.textContent = bar;
    beatEl.textContent = beat;

    currentStep = (currentStep + 1) % NUM_STEPS;
  }

  function scheduler() {
    while (nextNoteTime < audioCtx.currentTime + SCHEDULE_AHEAD) {
      scheduleNote(currentStep, nextNoteTime);
      nextNote();
    }
    timerID = setTimeout(scheduler, LOOKAHEAD);
  }

  function play() {
    ensureAudio();
    if (isPlaying) return;
    isPlaying = true;
    currentStep = 0;
    nextNoteTime = audioCtx.currentTime + 0.05;
    btnPlay.classList.add("playing");
    btnPlay.querySelector(".icon-play").classList.add("hidden");
    btnPlay.querySelector(".icon-pause").classList.remove("hidden");
    status("Lecture…");
    scheduler();
  }

  function pause() {
    isPlaying = false;
    clearTimeout(timerID);
    btnPlay.classList.remove("playing");
    btnPlay.querySelector(".icon-play").classList.remove("hidden");
    btnPlay.querySelector(".icon-pause").classList.add("hidden");
    // clear playing highlight
    document.querySelectorAll(".cell.playing").forEach((c) => c.classList.remove("playing"));
    status("Pause");
  }

  function stop() {
    pause();
    currentStep = 0;
    barEl.textContent = "1";
    beatEl.textContent = "1";
    status("Stop");
  }

  function togglePlay() {
    if (isPlaying) pause();
    else play();
  }

  // ─── Persistence ──────────────────────────────────────────
  const STORAGE_KEY = "minicubase-patterns-v1";

  function saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        patterns,
        tempo,
        patternIndex
      }));
    } catch (e) { /* ignore */ }
  }

  function loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.patterns) patterns = data.patterns;
      if (data.tempo) {
        tempo = data.tempo;
        tempoInput.value = tempo;
      }
      if (typeof data.patternIndex === "number") {
        patternIndex = data.patternIndex;
      }
    } catch (e) { /* ignore */ }
  }

  // ─── Default pattern (simple beat) ────────────────────────
  function loadDefaultPattern() {
    // Kick on 1 & 9
    patterns[0][0][0] = 1;
    patterns[0][0][8] = 1;
    // Snare on 5 & 13
    patterns[0][1][4] = 1;
    patterns[0][1][12] = 1;
    // Hi-hat every other
    for (let s = 0; s < 16; s += 2) patterns[0][2][s] = 1;
    // Clap on 5 & 13
    patterns[0][3][4] = 1;
    patterns[0][3][12] = 1;
  }

  // ─── Status helper ────────────────────────────────────────
  function status(msg) {
    statusEl.textContent = msg;
  }

  // ─── MIDI Export ──────────────────────────────────────────
  // Mapping : drums sur canal 10 (GM), mélodiques sur canaux 1-4
  const MIDI_MAP = [
    { note: 36, channel: 9, name: "Kick" },   // C1  Acoustic Bass Drum
    { note: 38, channel: 9, name: "Snare" },  // D1  Acoustic Snare
    { note: 42, channel: 9, name: "Hi-hat" }, // F#1 Closed Hi-Hat
    { note: 39, channel: 9, name: "Clap" },   // D#1 Hand Clap
    { note: 36, channel: 0, name: "Bass" },   // C2  (mélodique)
    { note: 60, channel: 1, name: "Lead" },   // C4
    { note: 48, channel: 2, name: "Pad" },    // C3
    { note: 37, channel: 9, name: "Perc" },   // C#1 Side Stick
  ];

  function writeVarLen(value) {
    // MIDI variable-length quantity
    const bytes = [];
    let buffer = value & 0x7f;
    while ((value >>= 7)) {
      buffer <<= 8;
      buffer |= ((value & 0x7f) | 0x80);
    }
    while (true) {
      bytes.push(buffer & 0xff);
      if (buffer & 0x80) buffer >>= 8;
      else break;
    }
    return bytes;
  }

  function createMidiFile() {
    const pat = patterns[patternIndex];
    const ticksPerBeat = 480;
    const ticksPerStep = ticksPerBeat / 4; // 16th notes
    const noteDuration = ticksPerStep * 0.9; // légèrement plus court que le pas

    // Collect events: { tick, type, channel, note, velocity }
    const events = [];

    // Tempo meta event at tick 0
    // microseconds per quarter note = 60_000_000 / bpm
    const usPerQuarter = Math.round(60000000 / tempo);
    events.push({
      tick: 0,
      meta: true,
      data: [0xff, 0x51, 0x03, (usPerQuarter >> 16) & 0xff, (usPerQuarter >> 8) & 0xff, usPerQuarter & 0xff]
    });

    // Time signature 4/4
    events.push({
      tick: 0,
      meta: true,
      data: [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08]
    });

    // Track name
    const trackName = `minicubase Pattern ${PATTERN_KEYS[patternIndex]}`;
    const nameBytes = Array.from(new TextEncoder().encode(trackName));
    events.push({
      tick: 0,
      meta: true,
      data: [0xff, 0x03, nameBytes.length, ...nameBytes]
    });

    for (let t = 0; t < NUM_TRACKS; t++) {
      const map = MIDI_MAP[t];
      for (let s = 0; s < NUM_STEPS; s++) {
        if (!pat[t][s]) continue;
        const tick = s * ticksPerStep;
        // Note On
        events.push({
          tick,
          meta: false,
          status: 0x90 | map.channel,
          note: map.note,
          velocity: 100
        });
        // Note Off
        events.push({
          tick: tick + noteDuration,
          meta: false,
          status: 0x80 | map.channel,
          note: map.note,
          velocity: 0
        });
      }
    }

    // Sort by tick, then Note Off before Note On at same tick
    events.sort((a, b) => {
      if (a.tick !== b.tick) return a.tick - b.tick;
      if (a.meta && !b.meta) return -1;
      if (!a.meta && b.meta) return 1;
      // Note Off (0x8x) before Note On (0x9x)
      const aOff = !a.meta && (a.status & 0xf0) === 0x80;
      const bOff = !b.meta && (b.status & 0xf0) === 0x80;
      if (aOff && !bOff) return -1;
      if (!aOff && bOff) return 1;
      return 0;
    });

    // Build track data with delta times
    const trackData = [];
    let lastTick = 0;

    for (const ev of events) {
      const delta = ev.tick - lastTick;
      lastTick = ev.tick;
      trackData.push(...writeVarLen(delta));

      if (ev.meta) {
        trackData.push(...ev.data);
      } else {
        trackData.push(ev.status, ev.note, ev.velocity);
      }
    }

    // End of track
    trackData.push(...writeVarLen(0));
    trackData.push(0xff, 0x2f, 0x00);

    // MIDI header (MThd)
    const header = [
      0x4d, 0x54, 0x68, 0x64, // "MThd"
      0x00, 0x00, 0x00, 0x06, // length 6
      0x00, 0x00,             // format 0
      0x00, 0x01,             // 1 track
      (ticksPerBeat >> 8) & 0xff, ticksPerBeat & 0xff
    ];

    // Track chunk (MTrk)
    const trackLen = trackData.length;
    const trackHeader = [
      0x4d, 0x54, 0x72, 0x6b, // "MTrk"
      (trackLen >> 24) & 0xff,
      (trackLen >> 16) & 0xff,
      (trackLen >> 8) & 0xff,
      trackLen & 0xff
    ];

    return new Uint8Array([...header, ...trackHeader, ...trackData]);
  }

  function exportMidi() {
    const data = createMidiFile();
    const blob = new Blob([data], { type: "audio/midi" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `minicubase-pattern-${PATTERN_KEYS[patternIndex]}-${tempo}bpm.mid`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    status(`MIDI exporté — Pattern ${PATTERN_KEYS[patternIndex]}`);
  }

  // ─── MIDI Import ──────────────────────────────────────────
  function readVarLen(view, offset) {
    let value = 0;
    let bytes = 0;
    while (true) {
      const b = view.getUint8(offset + bytes);
      value = (value << 7) | (b & 0x7f);
      bytes++;
      if ((b & 0x80) === 0) break;
      if (bytes > 4) throw new Error("Variable length trop long");
    }
    return { value, bytes };
  }

  function parseMidi(buffer) {
    const view = new DataView(buffer);
    let offset = 0;

    // Header
    if (view.getUint32(offset) !== 0x4d546864) throw new Error("Fichier MIDI invalide (pas de MThd)");
    offset += 4;
    const headerLen = view.getUint32(offset); offset += 4;
    const format = view.getUint16(offset); offset += 2;
    const numTracks = view.getUint16(offset); offset += 2;
    const division = view.getUint16(offset); offset += 2;

    // Skip remaining header bytes if any
    offset = 8 + 6 + (headerLen - 6);

    if (division & 0x8000) {
      throw new Error("Format SMPTE non supporté");
    }
    const ticksPerBeat = division;

    const notes = []; // { tick, note, channel, velocity }
    let tempoBpm = null;

    for (let t = 0; t < numTracks; t++) {
      if (offset + 8 > view.byteLength) break;
      if (view.getUint32(offset) !== 0x4d54726b) throw new Error("Chunk MTrk manquant");
      offset += 4;
      const trackLen = view.getUint32(offset); offset += 4;
      const trackEnd = offset + trackLen;

      let tick = 0;
      let runningStatus = 0;

      while (offset < trackEnd) {
        const delta = readVarLen(view, offset);
        offset += delta.bytes;
        tick += delta.value;

        let status = view.getUint8(offset);
        if (status & 0x80) {
          runningStatus = status;
          offset++;
        } else {
          status = runningStatus;
        }

        const eventType = status & 0xf0;
        const channel = status & 0x0f;

        if (status === 0xff) {
          // Meta event
          const metaType = view.getUint8(offset); offset++;
          const lenInfo = readVarLen(view, offset);
          offset += lenInfo.bytes;
          if (metaType === 0x51 && lenInfo.value === 3) {
            // Tempo
            const us = (view.getUint8(offset) << 16) | (view.getUint8(offset + 1) << 8) | view.getUint8(offset + 2);
            tempoBpm = Math.round(60000000 / us);
          }
          offset += lenInfo.value;
        } else if (status === 0xf0 || status === 0xf7) {
          // SysEx
          const lenInfo = readVarLen(view, offset);
          offset += lenInfo.bytes + lenInfo.value;
        } else if (eventType === 0x90 || eventType === 0x80) {
          // Note On / Note Off
          const note = view.getUint8(offset); offset++;
          const velocity = view.getUint8(offset); offset++;
          if (eventType === 0x90 && velocity > 0) {
            notes.push({ tick, note, channel, velocity });
          }
        } else if (eventType === 0xa0 || eventType === 0xb0 || eventType === 0xe0) {
          offset += 2; // two data bytes
        } else if (eventType === 0xc0 || eventType === 0xd0) {
          offset += 1; // one data byte
        } else {
          // Unknown / skip carefully
          break;
        }
      }
      offset = trackEnd;
    }

    return { notes, ticksPerBeat, tempoBpm, format };
  }

  // Reverse mapping: try to match note+channel to a track
  function findTrackForNote(note, channel) {
    // Exact match first
    for (let i = 0; i < MIDI_MAP.length; i++) {
      if (MIDI_MAP[i].note === note && MIDI_MAP[i].channel === channel) return i;
    }
    // Channel 9 (drums) → match by note only
    if (channel === 9) {
      for (let i = 0; i < MIDI_MAP.length; i++) {
        if (MIDI_MAP[i].channel === 9 && MIDI_MAP[i].note === note) return i;
      }
      // Fallback drum map
      const drumFallback = {
        35: 0, 36: 0,           // Kick
        38: 1, 40: 1,           // Snare
        42: 2, 44: 2, 46: 2,    // Hi-hat
        39: 3, 37: 7,           // Clap / Perc
        41: 7, 43: 7, 45: 7, 47: 7
      };
      if (drumFallback[note] !== undefined) return drumFallback[note];
    }
    // Melodic: map by pitch range
    if (note < 48) return 4; // Bass
    if (note < 60) return 6; // Pad
    return 5; // Lead
  }

  function importMidiFromBuffer(buffer) {
    const { notes, ticksPerBeat, tempoBpm } = parseMidi(buffer);

    if (notes.length === 0) {
      status("Aucune note trouvée dans le fichier MIDI");
      return;
    }

    // Update tempo if present
    if (tempoBpm && tempoBpm >= 40 && tempoBpm <= 240) {
      tempo = tempoBpm;
      tempoInput.value = tempo;
    }

    // Clear current pattern
    const newPat = Array.from({ length: NUM_TRACKS }, () => Array(NUM_STEPS).fill(0));

    // Quantize notes to 16 steps (one bar)
    // We take the first bar (ticks 0 → ticksPerBeat * 4)
    const ticksPerStep = ticksPerBeat / 4;
    const barTicks = ticksPerBeat * 4;

    for (const n of notes) {
      if (n.tick >= barTicks) continue; // only first bar
      const step = Math.round(n.tick / ticksPerStep) % NUM_STEPS;
      const track = findTrackForNote(n.note, n.channel);
      if (track >= 0 && track < NUM_TRACKS) {
        newPat[track][step] = 1;
      }
    }

    patterns[patternIndex] = newPat;
    renderGrid();
    saveToStorage();
    status(`MIDI importé — ${notes.length} notes → Pattern ${PATTERN_KEYS[patternIndex]}`);
  }

  function handleMidiFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        importMidiFromBuffer(e.target.result);
      } catch (err) {
        console.error(err);
        status("Erreur d'import MIDI : " + (err.message || "fichier invalide"));
      }
    };
    reader.onerror = () => status("Impossible de lire le fichier");
    reader.readAsArrayBuffer(file);
  }

  // ─── Events ───────────────────────────────────────────────
  const btnExportMidi = document.getElementById("btn-export-midi");
  const btnImportMidi = document.getElementById("btn-import-midi");
  const midiFileInput = document.getElementById("midi-file-input");

  btnPlay.addEventListener("click", togglePlay);
  btnStop.addEventListener("click", stop);

  tempoInput.addEventListener("change", () => {
    let v = parseInt(tempoInput.value, 10);
    if (isNaN(v)) v = 120;
    v = Math.max(40, Math.min(240, v));
    tempo = v;
    tempoInput.value = v;
    saveToStorage();
  });

  btnClear.addEventListener("click", () => {
    if (!confirm("Effacer le pattern actuel ?")) return;
    patterns[patternIndex] = Array.from({ length: NUM_TRACKS }, () => Array(NUM_STEPS).fill(0));
    renderGrid();
    saveToStorage();
    status("Pattern effacé");
  });

  btnSave.addEventListener("click", () => {
    saveToStorage();
    status("Pattern sauvegardé");
  });

  btnExportMidi.addEventListener("click", exportMidi);

  btnImportMidi.addEventListener("click", () => midiFileInput.click());
  midiFileInput.addEventListener("change", () => {
    const file = midiFileInput.files[0];
    handleMidiFile(file);
    midiFileInput.value = ""; // reset for re-import same file
  });

  // Drag & drop support
  document.body.addEventListener("dragover", (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  });
  document.body.addEventListener("drop", (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && (file.name.endsWith(".mid") || file.name.endsWith(".midi") || file.type.includes("midi"))) {
      handleMidiFile(file);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (e.code === "Space") {
      e.preventDefault();
      togglePlay();
    } else if (e.code === "KeyS" && !e.metaKey && !e.ctrlKey) {
      stop();
    }
  });

  // PWA install
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    btnInstall.classList.remove("hidden");
  });

  btnInstall.addEventListener("click", async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      btnInstall.classList.add("hidden");
    }
    deferredPrompt = null;
  });

  // Service worker
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }

  // ─── Boot ─────────────────────────────────────────────────
  buildUI();
  loadFromStorage();
  if (patterns[0].every(row => row.every(v => v === 0))) {
    loadDefaultPattern();
  }
  selectPattern(patternIndex);
  renderGrid();
  status("Prêt — Espace = Play/Pause · Importer / Exporter MIDI");
})();
