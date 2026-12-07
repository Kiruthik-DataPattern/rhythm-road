'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const REDUCE_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
canvas.width = W * DPR;
canvas.height = H * DPR;
ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

const STEP = 1 / 60;
const LANES = [350, 480, 610];
const LANE_W = 120;
const ROAD_L = 290;
const ROAD_R = 670;
const PLAYER_Y = 430;
const SPAWN_Y = 56;
const TRAVEL = 2.0;

const COLORS = {
  bg: '#121524',
  sky: '#191d30',
  building: '#242a44',
  window: '#f0c05a',
  road: '#22263b',
  roadLine: '#6b7391',
  kerb: '#3c4462',
  cream: '#efe8d8',
  muted: '#8a92ad',
  ink: '#111321',
  player: '#6fd3b3',
  playerDark: '#2f7963',
  hazard: '#e2604a',
  hazardDark: '#9b3b2d',
  gold: '#f0c05a'
};

const LEVELS = [
  {
    name: 'Two-Step',
    hint: 'Watch the beat dots. Switch one lane at a time into the open gap before the barrier reaches you.',
    interval: 1.55,
    leadIn: 3.2,
    hearts: 3,
    gaps: [1, 0, 2, 0, 1, 2, 0, 1, 2, 1, 0, 2, 1, 0, 2, 1],
    shifts: {},
    echoes: []
  },
  {
    name: 'Crossfade',
    hint: 'Some gaps slide to a new lane late in the approach. Paired rows demand two quick switches.',
    interval: 1.25,
    leadIn: 3.0,
    hearts: 3,
    gaps: [0, 2, 1, 2, 0, 1, 2, 0, 1, 0, 2, 1, 0, 2, 1, 2, 0, 1, 2, 0],
    shifts: {
      3: { to: 0 },
      7: { to: 2 },
      12: { to: 2 },
      17: { to: 0 }
    },
    echoes: [
      { index: 5, offset: 0.6, gap: 0 },
      { index: 10, offset: 0.6, gap: 0 },
      { index: 15, offset: 0.6, gap: 1 }
    ]
  }
];

const BUILDINGS = [
  { x: 18, w: 64, h: 170 },
  { x: 86, w: 44, h: 120 },
  { x: 134, w: 72, h: 210 },
  { x: 210, w: 48, h: 150 },
  { x: 704, w: 58, h: 190 },
  { x: 766, w: 74, h: 140 },
  { x: 844, w: 44, h: 220 },
  { x: 892, w: 56, h: 160 }
];

const dom = {
  level: document.getElementById('level'),
  rows: document.getElementById('rows'),
  time: document.getElementById('time'),
  score: document.getElementById('score'),
  best: document.getElementById('best'),
  groove: document.getElementById('groove'),
  objective: document.getElementById('objective'),
  beat: document.getElementById('beat'),
  message: document.getElementById('message'),
  restart: document.getElementById('restart')
};

const input = { left: false, right: false };

let levelIndex = 0;
let level = null;
let rows = [];
let resolvedCount = 0;
let endTime = 0;
let hearts = 3;
let elapsed = 0;
let score = 0;
let bestScore = 0;
let combo = 0;
let maxCombo = 0;
let runState = 'play';
let banner = { text: '', timer: 0 };
let popup = { text: '', timer: 0, color: COLORS.cream };
let hitFlash = 0;
let switchFlash = 0;
let shake = 0;
let player = { lane: 1, x: LANES[1], lastSwitchAt: -99 };
let beatIndex = -1;
let lastTime = 0;
let accumulator = 0;
let paused = false;
let muted = false;
let audio = null;

try {
  bestScore = Number(localStorage.getItem('rhythmRoadBest') || 0) || 0;
} catch (error) {
  bestScore = 0;
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function formatTime(seconds) {
  const whole = Math.max(0, seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole - minutes * 60;
  return String(minutes).padStart(2, '0') + ':' + rest.toFixed(1).padStart(4, '0');
}

function padScore(value) {
  return String(Math.max(0, Math.floor(value))).padStart(4, '0');
}

function buildRows(index) {
  const config = LEVELS[index];
  const built = [];
  for (let i = 0; i < config.gaps.length; i++) {
    const shift = config.shifts[i] || null;
    built.push({
      arrive: config.leadIn + i * config.interval,
      gap: config.gaps[i],
      shiftTo: shift ? shift.to : null,
      shifted: false,
      resolved: false
    });
  }
  for (const echo of config.echoes) {
    built.push({
      arrive: config.leadIn + echo.index * config.interval + echo.offset,
      gap: echo.gap,
      shiftTo: null,
      shifted: false,
      resolved: false
    });
  }
  built.sort((a, b) => a.arrive - b.arrive);
  return built;
}

function loadLevel(index) {
  levelIndex = index;
  level = LEVELS[index];
  rows = buildRows(index);
  resolvedCount = 0;
  endTime = rows[rows.length - 1].arrive + 1.1;
  hearts = level.hearts;
  elapsed = 0;
  combo = 0;
  maxCombo = 0;
  runState = 'play';
  banner = { text: level.name, timer: 2 };
  popup = { text: '', timer: 0, color: COLORS.cream };
  hitFlash = 0;
  switchFlash = 0;
  shake = 0;
  beatIndex = -1;
  player = { lane: 1, x: LANES[1], lastSwitchAt: -99 };

  dom.objective.textContent = index === 0
    ? 'Ride out sixteen rows. Move into the open lane before each barrier reaches you.'
    : 'Twenty rows, sliding gaps and paired barriers. Keep your groove through both.';
  setMessage(level.hint);
  syncHud();
}

function restartLevel() {
  loadLevel(levelIndex);
}

function startRun() {
  score = 0;
  loadLevel(0);
}

function syncHud() {
  dom.level.textContent = (levelIndex + 1) + ' / 2';
  dom.rows.textContent = resolvedCount + ' / ' + rows.length;
  dom.time.textContent = formatTime(elapsed);
  dom.score.textContent = padScore(score);
  dom.best.textContent = 'BEST ' + padScore(bestScore);

  let bars = '';
  for (let i = 0; i < 3; i++) {
    bars += '<i class="' + (i >= hearts ? 'empty' : '') + '"></i>';
  }
  dom.groove.innerHTML = bars;

  const beatNumber = Math.max(0, beatIndex % 4) + 1;
  const upcoming = nextRow();
  const gapLabel = upcoming ? ['LEFT', 'CENTRE', 'RIGHT'][upcoming.gap] : 'CLEAR';
  dom.beat.textContent = 'Beat ' + beatNumber + ' of 4 · combo x' + combo + ' / best x' + maxCombo + ' · gap ' + gapLabel;
}

function setMessage(text) {
  dom.message.textContent = text;
  dom.message.classList.toggle('alert', /miss|lost|hit|failed|reset|crash/i.test(text));
}

function nextRow() {
  let upcoming = null;
  for (const row of rows) {
    if (row.resolved) continue;
    if (!upcoming || row.arrive < upcoming.arrive) upcoming = row;
  }
  return upcoming;
}

function saveBest() {
  if (score > bestScore) {
    bestScore = Math.floor(score);
    try { localStorage.setItem('rhythmRoadBest', String(bestScore)); } catch (error) { /* storage may be unavailable */ }
  }
}

function switchLane(direction) {
  if (runState !== 'play') return;
  setLane(clamp(player.lane + direction, 0, 2));
}

function setLane(lane) {
  if (runState !== 'play') return;
  if (lane === player.lane) return;
  player.lane = lane;
  player.lastSwitchAt = elapsed;
  switchFlash = 0.22;
  playTone('switch');
}

function resolveRow(row) {
  row.resolved = true;
  resolvedCount += 1;

  if (player.lane === row.gap) {
    const perfect = elapsed - player.lastSwitchAt <= 0.3;
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    const gain = (perfect ? 150 : 100) + Math.min(combo, 8) * 10;
    score += gain;
    popup = {
      text: (perfect ? 'PERFECT' : 'GOOD') + ' +' + gain,
      timer: 0.8,
      color: perfect ? COLORS.gold : COLORS.player
    };
    if (combo === 5 || combo === 10 || combo === 15) {
      popup = { text: 'COMBO x' + combo, timer: 1, color: COLORS.gold };
    }
    playTone(perfect ? 'perfect' : 'good');
  } else {
    hearts -= 1;
    combo = 0;
    hitFlash = 0.4;
    shake = 0.28;
    popup = { text: 'MISS', timer: 0.9, color: COLORS.hazard };
    playTone('hit');
    if (hearts <= 0) {
      hearts = 0;
      failRun();
    }
  }
}

function completeLevel() {
  if (levelIndex === 0) {
    score += 500;
    saveBest();
    loadLevel(1);
    setMessage('Two-step cleared. Crossfade adds sliding gaps and paired rows.');
    banner = { text: 'Crossfade', timer: 2.2 };
  } else {
    score += 1000 + maxCombo * 25;
    saveBest();
    runState = 'win';
    setMessage('Run complete. Every row read, every gap taken. Press R to ride again.');
    playTone('win');
    syncHud();
  }
}

function failRun() {
  if (runState !== 'play') return;
  runState = 'fail';
  saveBest();
  setMessage('Groove lost. Three misses end the run. Press R to retry.');
  playTone('hit');
  syncHud();
}

function update(dt) {
  banner.timer = Math.max(0, banner.timer - dt);
  popup.timer = Math.max(0, popup.timer - dt);
  hitFlash = Math.max(0, hitFlash - dt);
  switchFlash = Math.max(0, switchFlash - dt);
  shake = Math.max(0, shake - dt * 2);

  if (runState === 'play') {
    elapsed += dt;

    if (REDUCE_MOTION) {
      player.x = LANES[player.lane];
    } else {
      player.x += (LANES[player.lane] - player.x) * Math.min(1, dt * 16);
    }

    const halfBeat = level.interval / 2;
    const index = Math.floor(elapsed / halfBeat);
    if (index !== beatIndex) {
      beatIndex = index;
      playTone('tick');
    }

    for (const row of rows) {
      if (row.resolved) continue;
      const eta = row.arrive - elapsed;
      if (row.shiftTo !== null && !row.shifted && eta <= 0.8) {
        row.shifted = true;
        row.gap = row.shiftTo;
        playTone('switch');
      }
      if (elapsed >= row.arrive) resolveRow(row);
    }

    if (runState === 'play' && elapsed >= endTime) completeLevel();
  }

  syncHud();
}

function drawBackground() {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = COLORS.sky;
  ctx.fillRect(0, 0, W, 250);

  for (const building of BUILDINGS) {
    const top = 250 - building.h;
    ctx.fillStyle = COLORS.building;
    ctx.fillRect(building.x, top, building.w, building.h);
    for (let wy = top + 14; wy < 238; wy += 20) {
      for (let wx = building.x + 8; wx < building.x + building.w - 8; wx += 16) {
        if ((wx + wy) % 3 !== 0) {
          ctx.fillStyle = (wx * 7 + wy * 3) % 5 === 0 ? COLORS.window : '#3a4164';
          ctx.fillRect(wx, wy, 4, 6);
        }
      }
    }
  }

  ctx.fillStyle = '#171b2c';
  ctx.fillRect(0, 250, ROAD_L - 8, H - 250);
  ctx.fillRect(ROAD_R + 8, 250, W - ROAD_R - 8, H - 250);

  for (const side of [{ x: 268, arm: 1 }, { x: 692, arm: -1 }]) {
    for (let y = 300; y < H; y += 150) {
      ctx.fillStyle = COLORS.kerb;
      ctx.fillRect(side.x, y, 5, 58);
      const armX = side.arm > 0 ? side.x + 5 : side.x - 12;
      ctx.fillRect(armX, y, 12, 4);
      ctx.fillStyle = COLORS.window;
      ctx.fillRect(side.arm > 0 ? side.x + 15 : side.x - 12, y - 2, 6, 4);
    }
  }

  ctx.fillStyle = COLORS.road;
  ctx.fillRect(ROAD_L, 0, ROAD_R - ROAD_L, H);

  ctx.fillStyle = COLORS.kerb;
  ctx.fillRect(ROAD_L - 8, 0, 8, H);
  ctx.fillRect(ROAD_R, 0, 8, H);
}

function drawRoadMarkings() {
  const scroll = REDUCE_MOTION ? 0 : (elapsed * 190) % 48;
  ctx.fillStyle = COLORS.muted;
  for (let y = -48 + scroll; y < H; y += 48) {
    ctx.fillRect(ROAD_L - 6, y, 4, 24);
    ctx.fillRect(ROAD_R + 2, y, 4, 24);
  }

  ctx.fillStyle = COLORS.roadLine;
  for (let y = -48 + scroll; y < H; y += 48) {
    ctx.fillRect(410 - 2, y, 4, 26);
    ctx.fillRect(550 - 2, y, 4, 26);
  }

  ctx.fillStyle = COLORS.cream;
  for (let y = -48 + scroll; y < H; y += 48) {
    ctx.fillRect(ROAD_L - 14, y, 6, 22);
    ctx.fillRect(ROAD_R + 8, y, 6, 22);
  }
}

function drawBeatBar() {
  const progress = rows.length ? resolvedCount / rows.length : 0;
  ctx.fillStyle = '#2b3150';
  ctx.fillRect(ROAD_L, 6, ROAD_R - ROAD_L, 4);
  ctx.fillStyle = COLORS.player;
  ctx.fillRect(ROAD_L, 6, (ROAD_R - ROAD_L) * progress, 4);

  ctx.fillStyle = COLORS.muted;
  ctx.font = '9px Consolas, monospace';
  ctx.fillText('BEAT', 340, 32);

  const active = beatIndex % 4;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i === active ? COLORS.gold : '#39405f';
    ctx.fillRect(396 + i * 26, 22, 10, 10);
  }
}

function drawChevron(x, y, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 6);
  ctx.lineTo(x, y + 5);
  ctx.lineTo(x + 10, y - 6);
  ctx.stroke();
}

function drawRows() {
  for (const row of rows) {
    if (row.resolved) continue;
    const eta = row.arrive - elapsed;
    if (eta > TRAVEL || eta < -0.2) continue;
    const progress = 1 - eta / TRAVEL;
    const y = SPAWN_Y + progress * (PLAYER_Y - SPAWN_Y);

    if (row.shiftTo !== null && !row.shifted) {
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(LANES[row.shiftTo] - LANE_W / 2 + 8, y - 15, LANE_W - 16, 30);
      ctx.setLineDash([]);
    }

    for (let lane = 0; lane < 3; lane++) {
      if (lane === row.gap) continue;
      const x = LANES[lane] - LANE_W / 2 + 8;
      const w = LANE_W - 16;
      ctx.fillStyle = COLORS.hazardDark;
      ctx.fillRect(x, y - 10, w, 24);
      ctx.fillStyle = COLORS.hazard;
      ctx.fillRect(x, y - 10, w, 20);
      ctx.fillStyle = COLORS.cream;
      for (let stripe = x + 6; stripe < x + w - 4; stripe += 18) {
        ctx.fillRect(stripe, y - 8, 6, 16);
      }
      ctx.fillStyle = COLORS.cream;
      ctx.fillRect(x, y + 8, w, 2);
    }

    drawChevron(LANES[row.gap], y + 30, eta < 0.6 ? COLORS.gold : COLORS.player);
  }
}

function drawPlayer() {
  const x = player.x;
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(x - 26, PLAYER_Y - 12, 7, 18);
  ctx.fillRect(x + 19, PLAYER_Y - 12, 7, 18);

  ctx.fillStyle = COLORS.playerDark;
  ctx.fillRect(x - 22, PLAYER_Y - 22, 44, 44);
  ctx.fillStyle = COLORS.player;
  ctx.fillRect(x - 18, PLAYER_Y - 18, 36, 36);

  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(x - 13, PLAYER_Y - 12, 26, 12);
  ctx.fillStyle = COLORS.playerDark;
  ctx.fillRect(x - 10, PLAYER_Y - 9, 20, 6);

  ctx.fillStyle = COLORS.cream;
  ctx.fillRect(x - 15, PLAYER_Y - 26, 8, 4);
  ctx.fillRect(x + 7, PLAYER_Y - 26, 8, 4);

  ctx.fillStyle = COLORS.playerDark;
  ctx.fillRect(x - 26, PLAYER_Y - 16, 4, 8);
  ctx.fillRect(x + 22, PLAYER_Y - 16, 4, 8);

  ctx.fillStyle = COLORS.cream;
  ctx.fillRect(x - 2, PLAYER_Y - 19, 4, 8);

  ctx.fillStyle = COLORS.hazard;
  ctx.fillRect(x - 16, PLAYER_Y + 18, 7, 3);
  ctx.fillRect(x + 9, PLAYER_Y + 18, 7, 3);

  if (switchFlash > 0) {
    ctx.globalAlpha = clamp(switchFlash * 4, 0, 1);
    ctx.fillStyle = COLORS.player;
    ctx.fillRect(x - 22, PLAYER_Y + 24, 44, 3);
    ctx.globalAlpha = 1;
  }
}

function drawPopup() {
  if (popup.timer <= 0) return;
  ctx.globalAlpha = clamp(popup.timer * 2, 0, 1);
  ctx.fillStyle = popup.color;
  ctx.font = '700 16px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(popup.text, W / 2, 340);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

function drawLaneStrip() {
  const upcoming = nextRow();
  const y = H - 24;
  ctx.fillStyle = COLORS.muted;
  ctx.font = '9px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('NEXT GAP', W / 2, y - 8);
  for (let lane = 0; lane < 3; lane++) {
    const active = upcoming && upcoming.gap === lane && runState === 'play';
    ctx.fillStyle = active ? COLORS.player : '#2b3150';
    ctx.fillRect(LANES[lane] - 26, y, 52, 9);
  }
  ctx.textAlign = 'left';
}

function drawBanner() {
  if (banner.timer <= 0) return;
  ctx.globalAlpha = clamp(banner.timer, 0, 1);
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(W / 2 - 200, 178, 400, 58);
  ctx.fillStyle = COLORS.player;
  ctx.fillRect(W / 2 - 200, 178, 400, 3);
  ctx.fillStyle = COLORS.cream;
  ctx.font = '600 22px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(banner.text, W / 2, 214);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

function drawOverlay() {
  if (runState === 'play') return;
  ctx.fillStyle = 'rgba(17, 19, 33, 0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = runState === 'win' ? COLORS.player : COLORS.hazard;
  ctx.font = '700 34px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(runState === 'win' ? 'Road Cleared' : 'Groove Lost', W / 2, 242);
  ctx.fillStyle = COLORS.cream;
  ctx.font = '13px Consolas, monospace';
  ctx.fillText(runState === 'win'
    ? 'Score ' + padScore(score) + '  |  Best combo x' + maxCombo + '  |  Best ' + padScore(bestScore)
    : 'Rows cleared: ' + resolvedCount + ' of ' + rows.length, W / 2, 278);
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('Press R to restart', W / 2, 308);
  ctx.textAlign = 'left';
}

function drawHitFlash() {
  if (hitFlash <= 0) return;
  ctx.strokeStyle = COLORS.hazard;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);
}

function draw() {
  ctx.save();
  if (shake > 0 && !REDUCE_MOTION) {
    ctx.translate((Math.random() - 0.5) * shake * 18, (Math.random() - 0.5) * shake * 18);
  }
  drawBackground();
  drawRoadMarkings();
  drawRows();
  drawPlayer();
  drawLaneStrip();
  drawBeatBar();
  drawPopup();
  drawBanner();
  drawHitFlash();
  drawOverlay();
  ctx.restore();
}

function ensureAudio() {
  if (!audio) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor) audio = new AudioCtor();
  }
  if (audio && audio.state === 'suspended') audio.resume();
}

function playTone(kind) {
  if (!audio || muted) return;
  const presets = {
    tick: [880, 0.03, 'square', 0.012],
    switch: [520, 0.05, 'triangle', 0.03],
    good: [640, 0.08, 'triangle', 0.035],
    perfect: [980, 0.1, 'triangle', 0.04],
    hit: [120, 0.18, 'sawtooth', 0.04],
    win: [720, 0.2, 'triangle', 0.05]
  };
  const preset = presets[kind];
  if (!preset) return;
  const [frequency, duration, type, volume] = preset;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, audio.currentTime);
  gain.gain.setValueAtTime(volume, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + duration);
}

function frame(now) {
  if (!lastTime) lastTime = now;
  let delta = (now - lastTime) / 1000;
  lastTime = now;
  if (delta > 0.1) delta = 0.1;
  if (paused) accumulator = 0;
  else accumulator += delta;
  while (!paused && accumulator >= STEP) {
    update(STEP);
    accumulator -= STEP;
  }
  draw();
  requestAnimationFrame(frame);
}

const KEY_MAP = {
  ArrowLeft: -1,
  KeyA: -1,
  ArrowRight: 1,
  KeyD: 1
};

window.addEventListener('keydown', (event) => {
  ensureAudio();
  if (event.code === 'KeyR') {
    event.preventDefault();
    restartLevel();
    return;
  }
  if (event.code === 'KeyM') {
    event.preventDefault();
    muted = !muted;
    setMessage(muted ? 'Metronome muted. The beat dots still carry the timing.' : 'Metronome on.');
    return;
  }
  if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
    event.preventDefault();
    if (!event.repeat) setLane(Number(event.code.slice(-1)) - 1);
    return;
  }
  const direction = KEY_MAP[event.code];
  if (direction && !event.repeat) {
    event.preventDefault();
    switchLane(direction);
  }
});

window.addEventListener('keyup', (event) => {
  if (KEY_MAP[event.code]) event.preventDefault();
});

window.addEventListener('blur', () => {
  paused = true;
});

window.addEventListener('focus', () => {
  paused = false;
});

if (document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    paused = !!document.hidden;
  });
}

for (const button of document.querySelectorAll('[data-key]')) {
  const action = button.dataset.key;
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    ensureAudio();
    if (action === 'left') switchLane(-1);
    if (action === 'right') switchLane(1);
  });
}

dom.restart.addEventListener('click', restartLevel);

startRun();
requestAnimationFrame(frame);
