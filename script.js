const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

let gameState = "welcome"; // "welcome" | "howToPlay" | "playing" | "levelComplete" | "gameOver"
let mousePos = { x: 0, y: 0 };
let hoveredButton = null;

const LEVEL_TIME_LIMIT = 60;
const LEVEL_2_TIME_LIMIT = 60;
const LEVEL_2_MAX_COLLECTIONS = 18;
const LEVEL_1_WORDS_GOAL = 3;
const LEVEL_2_WORDS_GOAL = 5;

function getWordsGoal() {
  return currentLevel >= 2 ? LEVEL_2_WORDS_GOAL : LEVEL_1_WORDS_GOAL;
}
let currentLevel = 1;
let timeLeft = LEVEL_TIME_LIMIT;
let collectionsLeft = Infinity;
let wordsCompleted = 0;
let lastFrameTime = 0;
let celebrationConfetti = [];
let level2Switches = [];
let level2GateOpen = false;

const keys = {};

let isMuted = false;
let audioCtx = null;

function ensureAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playTone(freq, duration, type = "sine", delay = 0, volume = 0.14) {
  if (isMuted) return;
  ensureAudioContext();
  if (!audioCtx) return;

  const now = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.start(now);
  osc.stop(now + duration);
}

function playSound(effect) {
  if (isMuted) return;
  if (effect === "collect") {
    playTone(523.25, 0.12, "triangle", 0, 0.14);
    playTone(659.25, 0.14, "triangle", 0.05, 0.12);
  } else if (effect === "correct") {
    playTone(523.25, 0.15, "sine", 0, 0.15);
    playTone(659.25, 0.15, "sine", 0.08, 0.15);
    playTone(783.99, 0.25, "sine", 0.16, 0.16);
  } else if (effect === "celebrate") {
    playTone(523.25, 0.18, "triangle", 0, 0.16);
    playTone(659.25, 0.18, "triangle", 0.1, 0.16);
    playTone(783.99, 0.18, "triangle", 0.2, 0.16);
    playTone(1046.5, 0.4, "triangle", 0.3, 0.18);
  }
}

const muteButton = {
  x: WIDTH - 112,
  y: HEIGHT - 42,
  w: 96,
  h: 30
};

const pauseButton = {
  x: 16,
  y: HEIGHT - 42,
  w: 88,
  h: 30
};

const player = {
  x: WIDTH / 2,
  y: HEIGHT - 85,
  radius: 26,
  speed: 4.5,
  facing: 1
};

const MAX_GAME_LETTERS = 10;
const TARGET_WORDS_BY_LEVEL = {
  1: ["CAT", "DOG", "SUN", "BAT", "HAT", "PEN", "BOX", "CUP"],
  2: ["STAR", "FROG", "TREE", "BOOK", "APPLE", "TIGER", "PLANT", "SMILE"]
};
let gameLetters = [];
let collectedLetters = [];
let collectionEffects = [];
let currentTargetWord = "CAT";
let wordSlots = [];
let placementHistory = [];
let collectedTileRects = [];
let slotRects = [];
let score = 0;
let feedbackMessage = { text: "", color: "#ffffff", timer: 0 };
const undoButton = { x: 255, y: 19, w: 72, h: 36, label: "Undo" };

function createGameLetter() {
  const isLevel2 = currentLevel >= 2;
  return {
    letter: LETTERS[Math.floor(Math.random() * LETTERS.length)],
    x: (isLevel2 ? 70 : 50) + Math.random() * (WIDTH - (isLevel2 ? 140 : 100)),
    y: (isLevel2 ? 115 : 65) + Math.random() * (HEIGHT - (isLevel2 ? 195 : 150)),
    radius: 20,
    color: TILE_COLORS[Math.floor(Math.random() * TILE_COLORS.length)],
    phase: Math.random() * Math.PI * 2,
    vx: (Math.random() - 0.5) * (isLevel2 ? 0.95 : 0.7),
    vy: (Math.random() - 0.5) * (isLevel2 ? 0.95 : 0.7)
  };
}

function initGameLetters(level = 1) {
  currentLevel = level;
  gameLetters = Array.from({ length: MAX_GAME_LETTERS }, createGameLetter);
  collectedLetters = [];
  collectionEffects = [];
  placementHistory = [];
  if (level === 1) score = 0;
  wordsCompleted = 0;
  timeLeft = currentLevel >= 2 ? LEVEL_2_TIME_LIMIT : LEVEL_TIME_LIMIT;
  collectionsLeft = currentLevel >= 2 ? LEVEL_2_MAX_COLLECTIONS : Infinity;
  lastFrameTime = performance.now();
  feedbackMessage = {
    text: `Level ${currentLevel}: Complete ${getWordsGoal()} words in ${timeLeft}s!`,
    color: "#38bdf8",
    timer: 110
  };
  const pool = TARGET_WORDS_BY_LEVEL[currentLevel] || TARGET_WORDS_BY_LEVEL[1];
  currentTargetWord = pool[Math.floor(Math.random() * pool.length)];
  wordSlots = Array(currentTargetWord.length).fill(null);

  level2GateOpen = false;
  level2Switches =
    currentLevel >= 2
      ? [
          { x: 110, y: HEIGHT - 110, radius: 18, active: false, type: "path", label: "Gate" },
          { x: WIDTH - 110, y: HEIGHT - 110, radius: 18, active: false, type: "letters", label: "Letters" }
        ]
      : [];
}

function nextTargetWord() {
  const pool = TARGET_WORDS_BY_LEVEL[currentLevel] || TARGET_WORDS_BY_LEVEL[1];
  const candidates = pool.filter((w) => w !== currentTargetWord);
  currentTargetWord = candidates[Math.floor(Math.random() * candidates.length)];
  wordSlots = Array(currentTargetWord.length).fill(null);
  placementHistory = [];
}

function checkWordCompletion() {
  if (wordSlots.includes(null)) return;

  const arranged = wordSlots.join("");
  if (arranged === currentTargetWord) {
    score += 100;
    wordsCompleted += 1;

    if (wordsCompleted >= getWordsGoal()) {
      playSound("celebrate");
      celebrationConfetti = Array.from({ length: 45 }, () => ({
        x: Math.random() * WIDTH,
        y: Math.random() * -HEIGHT,
        size: 6 + Math.random() * 6,
        speedY: 1.5 + Math.random() * 2.5,
        speedX: (Math.random() - 0.5) * 1.4,
        color: TILE_COLORS[Math.floor(Math.random() * TILE_COLORS.length)],
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.1
      }));
      gameState = "levelComplete";
      return;
    }

    playSound("correct");
    feedbackMessage = {
      text: `Awesome! "${currentTargetWord}" +100 pts`,
      color: "#4ade80",
      timer: 90
    };
    nextTargetWord();
  } else {
    feedbackMessage = {
      text: "Oops! Try again!",
      color: "#fb7185",
      timer: 80
    };
    // Return placed letters to collectedLetters for a quick retry
    for (const letter of wordSlots) {
      if (letter) collectedLetters.push(letter);
    }
    wordSlots = Array(currentTargetWord.length).fill(null);
    placementHistory = [];
  }
}

function placeCollectedLetter(collectedIndex) {
  const emptySlotIndex = wordSlots.indexOf(null);
  if (emptySlotIndex === -1) return;
  if (collectedIndex < 0 || collectedIndex >= collectedLetters.length) return;

  const [letter] = collectedLetters.splice(collectedIndex, 1);
  wordSlots[emptySlotIndex] = letter;
  placementHistory.push({ slotIndex: emptySlotIndex, letter });

  checkWordCompletion();
}

function removeLetterFromSlot(slotIndex) {
  const letter = wordSlots[slotIndex];
  if (!letter) return;

  wordSlots[slotIndex] = null;
  collectedLetters.push(letter);

  for (let i = placementHistory.length - 1; i >= 0; i--) {
    if (placementHistory[i].slotIndex === slotIndex) {
      placementHistory.splice(i, 1);
      break;
    }
  }
}

function undoLastPlacement() {
  if (placementHistory.length === 0) return;
  const last = placementHistory.pop();
  if (wordSlots[last.slotIndex] !== null) {
    collectedLetters.push(wordSlots[last.slotIndex]);
    wordSlots[last.slotIndex] = null;
  }
}

// Floating alphabet tiles for the welcome screen
const TILE_COLORS = [
  "#f43f5e",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#06b6d4",
  "#8b5cf6",
  "#ec4899"
];

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const floatingLetters = Array.from({ length: 18 }, (_, i) => ({
  letter: LETTERS[Math.floor(Math.random() * LETTERS.length)],
  x: Math.random() * (WIDTH - 60) + 30,
  y: Math.random() * (HEIGHT - 60) + 30,
  size: 34 + Math.random() * 14,
  speedY: 0.35 + Math.random() * 0.45,
  driftX: (Math.random() - 0.5) * 0.4,
  angle: (Math.random() - 0.5) * 0.4,
  spin: (Math.random() - 0.5) * 0.008,
  color: TILE_COLORS[i % TILE_COLORS.length],
  phase: Math.random() * Math.PI * 2
}));

const buttons = {
  start: {
    x: WIDTH / 2 - 120,
    y: 285,
    w: 240,
    h: 56,
    label: "Start Game",
    colorTop: "#22c55e",
    colorBottom: "#16a34a",
    shadow: "#15803d"
  },
  howToPlay: {
    x: WIDTH / 2 - 120,
    y: 360,
    w: 240,
    h: 52,
    label: "How to Play",
    colorTop: "#f97316",
    colorBottom: "#ea580c",
    shadow: "#c2410c"
  },
  back: {
    x: WIDTH / 2 - 95,
    y: 395,
    w: 190,
    h: 48,
    label: "Back",
    colorTop: "#8b5cf6",
    colorBottom: "#7c3aed",
    shadow: "#5b21b6"
  },
  playAgain: {
    x: WIDTH / 2 - 110,
    y: 340,
    w: 220,
    h: 52,
    label: "Play Again",
    colorTop: "#22c55e",
    colorBottom: "#16a34a",
    shadow: "#15803d"
  },
  nextLevel: {
    x: WIDTH / 2 - 110,
    y: 340,
    w: 220,
    h: 52,
    label: "Next Level",
    colorTop: "#38bdf8",
    colorBottom: "#0284c7",
    shadow: "#0369a1"
  },
  resume: {
    x: WIDTH / 2 - 110,
    y: 230,
    w: 220,
    h: 52,
    label: "Resume",
    colorTop: "#22c55e",
    colorBottom: "#16a34a",
    shadow: "#15803d"
  },
  restart: {
    x: WIDTH / 2 - 110,
    y: 300,
    w: 220,
    h: 52,
    label: "Restart",
    colorTop: "#f97316",
    colorBottom: "#ea580c",
    shadow: "#c2410c"
  },
  retry: {
    x: WIDTH / 2 - 110,
    y: 340,
    w: 220,
    h: 52,
    label: "Retry Level",
    colorTop: "#38bdf8",
    colorBottom: "#0284c7",
    shadow: "#0369a1"
  }
};

function drawRoundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

const clouds = [
  { x: 90, y: 78, scale: 1.0, speed: 0.22 },
  { x: 330, y: 52, scale: 0.8, speed: 0.16 },
  { x: 580, y: 95, scale: 1.15, speed: 0.26 },
  { x: 760, y: 65, scale: 0.72, speed: 0.14 }
];

const trees = [
  { x: 75, y: 390, scale: 0.95, canopyColor: "#16a34a" },
  { x: 165, y: 405, scale: 0.75, canopyColor: "#22c55e" },
  { x: 645, y: 400, scale: 0.85, canopyColor: "#15803d" },
  { x: 735, y: 388, scale: 1.05, canopyColor: "#22c55e" }
];

const flowers = [
  { x: 55, y: 462, color: "#f43f5e", phase: 0.2 },
  { x: 130, y: 474, color: "#facc15", phase: 1.1 },
  { x: 225, y: 468, color: "#ec4899", phase: 2.0 },
  { x: 315, y: 478, color: "#fb923c", phase: 0.7 },
  { x: 460, y: 472, color: "#a855f7", phase: 1.8 },
  { x: 555, y: 466, color: "#f43f5e", phase: 2.6 },
  { x: 660, y: 476, color: "#facc15", phase: 0.9 },
  { x: 748, y: 464, color: "#38bdf8", phase: 1.5 }
];

function drawCloud(cloud) {
  ctx.save();
  ctx.translate(cloud.x, cloud.y);
  ctx.scale(cloud.scale, cloud.scale);
  ctx.fillStyle = "rgba(255, 255, 255, 0.88)";

  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.arc(24, -8, 26, 0, Math.PI * 2);
  ctx.arc(52, -2, 22, 0, Math.PI * 2);
  ctx.arc(26, 8, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTree(tree, sway) {
  ctx.save();
  ctx.translate(tree.x, tree.y);
  ctx.scale(tree.scale, tree.scale);

  // Trunk
  ctx.fillStyle = "#78350f";
  drawRoundedRect(-9, -45, 18, 52, 5);
  ctx.fill();

  // Layered canopy
  ctx.translate(sway * 1.5, 0);
  ctx.fillStyle = tree.canopyColor;
  ctx.beginPath();
  ctx.arc(0, -68, 34, 0, Math.PI * 2);
  ctx.arc(-22, -52, 24, 0, Math.PI * 2);
  ctx.arc(22, -52, 24, 0, Math.PI * 2);
  ctx.fill();

  // Soft highlight
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.beginPath();
  ctx.arc(-8, -76, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFlower(flower, time) {
  const sway = Math.sin(time * 0.003 + flower.phase) * 2.5;
  ctx.save();
  ctx.translate(flower.x, flower.y);

  // Stem
  ctx.strokeStyle = "#15803d";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.quadraticCurveTo(sway * 0.5, 6, sway, 0);
  ctx.stroke();

  // Petals
  ctx.translate(sway, 0);
  ctx.fillStyle = flower.color;
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * 5.5, Math.sin(angle) * 5.5, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const level2Stars = Array.from({ length: 36 }, () => ({
  x: Math.random() * WIDTH,
  y: Math.random() * (HEIGHT * 0.55),
  radius: 1 + Math.random() * 1.8,
  phase: Math.random() * Math.PI * 2
}));

const level2Fireflies = Array.from({ length: 14 }, () => ({
  x: Math.random() * WIDTH,
  y: HEIGHT - 150 + Math.random() * 110,
  vx: (Math.random() - 0.5) * 0.5,
  vy: (Math.random() - 0.5) * 0.4,
  phase: Math.random() * Math.PI * 2
}));

function drawLevel2Background(time = 0) {
  // Twilight / starry sunset sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  skyGrad.addColorStop(0, "#1e1b4b");
  skyGrad.addColorStop(0.5, "#4c1d95");
  skyGrad.addColorStop(1, "#be185d");

  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Twinkling stars
  for (const star of level2Stars) {
    const alpha = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.002 + star.phase));
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing crescent moon
  ctx.save();
  ctx.fillStyle = "rgba(253, 224, 71, 0.2)";
  ctx.beginPath();
  ctx.arc(115, 88, 46, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(115, 88, 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#311b6b";
  ctx.beginPath();
  ctx.arc(127, 80, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Distant twilight hills
  ctx.fillStyle = "#312e81";
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT - 125);
  ctx.quadraticCurveTo(WIDTH * 0.3, HEIGHT - 185, WIDTH * 0.6, HEIGHT - 120);
  ctx.quadraticCurveTo(WIDTH * 0.85, HEIGHT - 75, WIDTH, HEIGHT - 135);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Foreground night meadow
  ctx.fillStyle = "#0f766e";
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT - 75);
  ctx.quadraticCurveTo(WIDTH * 0.25, HEIGHT - 45, WIDTH * 0.55, HEIGHT - 82);
  ctx.quadraticCurveTo(WIDTH * 0.82, HEIGHT - 110, WIDTH, HEIGHT - 70);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#115e59";
  ctx.fillRect(0, HEIGHT - 46, WIDTH, 46);

  // Glowing fireflies
  for (const f of level2Fireflies) {
    f.x += f.vx;
    f.y += f.vy;
    if (f.x < 10 || f.x > WIDTH - 10) f.vx *= -1;
    if (f.y < HEIGHT - 170 || f.y > HEIGHT - 30) f.vy *= -1;

    const glow = 0.45 + 0.55 * Math.abs(Math.sin(time * 0.004 + f.phase));
    ctx.fillStyle = `rgba(253, 224, 71, ${glow.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBackground(time = 0) {
  if (currentLevel >= 2 && gameState !== "welcome" && gameState !== "howToPlay") {
    drawLevel2Background(time);
    return;
  }
  const skyGradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  skyGradient.addColorStop(0, "#38bdf8");
  skyGradient.addColorStop(0.55, "#7dd3fc");
  skyGradient.addColorStop(1, "#fef9c3");

  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Glowing sun
  const sunPulse = Math.sin(time * 0.002) * 3;
  ctx.save();
  ctx.fillStyle = "rgba(253, 224, 71, 0.28)";
  ctx.beginPath();
  ctx.arc(695, 82, 54 + sunPulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  ctx.arc(695, 82, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Drifting clouds
  for (const cloud of clouds) {
    cloud.x += cloud.speed;
    if (cloud.x > WIDTH + 90) {
      cloud.x = -90;
    }
    drawCloud(cloud);
  }

  // Distant rolling hills
  ctx.fillStyle = "#34d399";
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT - 115);
  ctx.quadraticCurveTo(WIDTH * 0.25, HEIGHT - 175, WIDTH * 0.5, HEIGHT - 120);
  ctx.quadraticCurveTo(WIDTH * 0.78, HEIGHT - 70, WIDTH, HEIGHT - 130);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Midground grass hill
  ctx.fillStyle = "#10b981";
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT - 82);
  ctx.quadraticCurveTo(WIDTH * 0.3, HEIGHT - 45, WIDTH * 0.62, HEIGHT - 88);
  ctx.quadraticCurveTo(WIDTH * 0.85, HEIGHT - 115, WIDTH, HEIGHT - 78);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Trees
  const treeSway = Math.sin(time * 0.0018);
  for (const tree of trees) {
    drawTree(tree, treeSway);
  }

  // Foreground grass strip
  ctx.fillStyle = "#059669";
  ctx.fillRect(0, HEIGHT - 48, WIDTH, 48);

  // Swaying grass blades
  ctx.strokeStyle = "#22c55e";
  ctx.lineWidth = 2;
  for (let x = 8; x < WIDTH; x += 18) {
    const bladeSway = Math.sin(time * 0.003 + x * 0.05) * 3;
    ctx.beginPath();
    ctx.moveTo(x, HEIGHT - 46);
    ctx.quadraticCurveTo(x + bladeSway * 0.5, HEIGHT - 54, x + bladeSway, HEIGHT - 60);
    ctx.stroke();
  }

  // Flowers
  for (const flower of flowers) {
    drawFlower(flower, time);
  }
}

function updateAndDrawFloatingLetters(time) {
  for (const item of floatingLetters) {
    item.y -= item.speedY;
    item.x += item.driftX + Math.sin(time * 0.002 + item.phase) * 0.25;
    item.angle += item.spin;

    if (item.y < -50) {
      item.y = HEIGHT + 40;
      item.x = Math.random() * (WIDTH - 60) + 30;
    }
    if (item.x < -40) item.x = WIDTH + 30;
    if (item.x > WIDTH + 40) item.x = -30;

    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.angle);
    ctx.globalAlpha = 0.82;

    const half = item.size / 2;
    ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
    drawRoundedRect(-half + 3, -half + 4, item.size, item.size, 8);
    ctx.fill();

    ctx.fillStyle = item.color;
    drawRoundedRect(-half, -half, item.size, item.size, 8);
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${Math.round(item.size * 0.55)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(item.letter, 0, 1);

    ctx.restore();
  }
}

function drawButton(btn, isHovered) {
  const offsetY = isHovered ? -2 : 0;

  ctx.save();
  // Button bottom shadow
  ctx.fillStyle = btn.shadow;
  drawRoundedRect(btn.x, btn.y + 5, btn.w, btn.h, 14);
  ctx.fill();

  // Button face gradient
  const grad = ctx.createLinearGradient(0, btn.y + offsetY, 0, btn.y + btn.h + offsetY);
  grad.addColorStop(0, btn.colorTop);
  grad.addColorStop(1, btn.colorBottom);
  ctx.fillStyle = grad;
  drawRoundedRect(btn.x, btn.y + offsetY, btn.w, btn.h, 14);
  ctx.fill();

  ctx.strokeStyle = isHovered ? "#ffffff" : "rgba(255, 255, 255, 0.55)";
  ctx.lineWidth = isHovered ? 3 : 2;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + offsetY);
  ctx.restore();
}

function drawWelcomeScreen(time) {
  // Semi-transparent backdrop card for title
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
  drawRoundedRect(WIDTH / 2 - 260, 75, 520, 165, 22);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Title
  const bounce = Math.sin(time * 0.003) * 4;
  ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
  ctx.font = "900 56px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("WORD BUILDER", WIDTH / 2 + 3, 143 + bounce);

  const titleGrad = ctx.createLinearGradient(WIDTH / 2 - 200, 0, WIDTH / 2 + 200, 0);
  titleGrad.addColorStop(0, "#fde047");
  titleGrad.addColorStop(0.5, "#ffffff");
  titleGrad.addColorStop(1, "#fbcfe8");
  ctx.fillStyle = titleGrad;
  ctx.fillText("WORD BUILDER", WIDTH / 2, 140 + bounce);

  // Subtitle
  ctx.fillStyle = "#e0f2fe";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText("Catch letters, form words, and beat the clock!", WIDTH / 2, 198);
  ctx.restore();

  drawButton(buttons.start, hoveredButton === "start");
  drawButton(buttons.howToPlay, hoveredButton === "howToPlay");
}

function drawCelebrationConfetti() {
  for (const c of celebrationConfetti) {
    c.y += c.speedY;
    c.x += c.speedX;
    c.angle += c.spin;

    if (c.y > HEIGHT + 20) {
      c.y = -20;
      c.x = Math.random() * WIDTH;
    }

    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
    ctx.restore();
  }
}

function drawEndScreen(isWin) {
  if (isWin) {
    drawCelebrationConfetti();
  }

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  drawRoundedRect(140, 80, WIDTH - 280, HEIGHT - 160, 22);
  ctx.fill();

  ctx.strokeStyle = isWin ? "#4ade80" : "#fb7185";
  ctx.lineWidth = 3;
  ctx.stroke();

  const isFinalVictory = isWin && currentLevel >= 2;
  ctx.fillStyle = isWin ? "#fde047" : "#fb7185";
  ctx.font = "800 32px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(
    isFinalVictory
      ? "Victory! All Levels Complete!"
      : isWin
        ? `Congratulations! Level ${currentLevel} Complete!`
        : "Game Over! Time's Up!",
    WIDTH / 2,
    145
  );

  ctx.fillStyle = "#f8fafc";
  ctx.font = "600 20px system-ui, sans-serif";
  ctx.fillText(
    `Words Completed: ${wordsCompleted} / ${getWordsGoal()}`,
    WIDTH / 2,
    205
  );
  ctx.fillText(`Final Score: ${score}`, WIDTH / 2, 245);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "15px system-ui, sans-serif";
  ctx.fillText(
    isFinalVictory
      ? "You mastered every word challenge!"
      : isWin
        ? "Awesome word building! Ready for the next challenge?"
        : "Keep practicing—you've got this!",
    WIDTH / 2,
    292
  );
  ctx.restore();

  if (isFinalVictory) {
    drawButton(buttons.playAgain, hoveredButton === "playAgain");
  } else if (isWin) {
    drawButton(buttons.nextLevel, hoveredButton === "nextLevel");
  } else {
    drawButton(buttons.retry, hoveredButton === "retry");
  }
}

function drawHowToPlayScreen() {
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
  drawRoundedRect(70, 38, WIDTH - 140, HEIGHT - 76, 22);
  ctx.fill();

  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = "#fde047";
  ctx.font = "800 32px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("How to Play", WIDTH / 2, 82);

  const sections = [
    {
      title: "Player Movement",
      color: "#38bdf8",
      text: "Move your character left and right using Left/Right Arrow keys or A / D."
    },
    {
      title: "Letter Collection",
      color: "#4ade80",
      text: "Catch falling alphabet tiles to collect letters into your word tray."
    },
    {
      title: "Word Building",
      color: "#f472b6",
      text: "Arrange collected letters into valid words and press Enter to score!"
    },
    {
      title: "Keyboard Controls",
      color: "#fb923c",
      text: "A/D or Arrows: Move  |  Enter: Submit  |  Backspace: Clear  |  Esc: Back"
    }
  ];

  sections.forEach((sec, index) => {
    const y = 122 + index * 64;
    ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
    drawRoundedRect(105, y, WIDTH - 210, 52, 10);
    ctx.fill();

    ctx.fillStyle = sec.color;
    ctx.font = "bold 16px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(sec.title, 125, y + 20);

    ctx.fillStyle = "#f1f5f9";
    ctx.font = "500 15px system-ui, sans-serif";
    ctx.fillText(sec.text, 125, y + 40);
  });
  ctx.restore();

  drawButton(buttons.back, hoveredButton === "back");
}

function drawPauseButton() {
  if (gameState !== "playing") return;
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  drawRoundedRect(pauseButton.x, pauseButton.y, pauseButton.w, pauseButton.h, 8);
  ctx.fill();

  ctx.strokeStyle = hoveredButton === "pause" ? "#ffffff" : "rgba(255, 255, 255, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Pause (P)", pauseButton.x + pauseButton.w / 2, pauseButton.y + pauseButton.h / 2 + 1);
  ctx.restore();
}

function drawPauseScreen() {
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
  drawRoundedRect(180, 110, WIDTH - 360, HEIGHT - 220, 22);
  ctx.fill();

  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = "#fde047";
  ctx.font = "800 34px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Game Paused", WIDTH / 2, 175);
  ctx.restore();

  drawButton(buttons.resume, hoveredButton === "resume");
  drawButton(buttons.restart, hoveredButton === "restart");
}

function drawMuteButton() {
  ctx.save();
  ctx.fillStyle = isMuted ? "rgba(244, 63, 94, 0.85)" : "rgba(15, 23, 42, 0.72)";
  drawRoundedRect(muteButton.x, muteButton.y, muteButton.w, muteButton.h, 8);
  ctx.fill();

  ctx.strokeStyle = hoveredButton === "mute" ? "#ffffff" : "rgba(255, 255, 255, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(isMuted ? "Sound: OFF" : "Sound: ON", muteButton.x + muteButton.w / 2, muteButton.y + muteButton.h / 2 + 1);
  ctx.restore();
}

function updatePlayer() {
  let dx = 0;
  let dy = 0;

  if (keys["ArrowLeft"] || keys["a"] || keys["A"]) {
    dx -= 1;
    player.facing = -1;
  }
  if (keys["ArrowRight"] || keys["d"] || keys["D"]) {
    dx += 1;
    player.facing = 1;
  }
  if (keys["ArrowUp"] || keys["w"] || keys["W"]) {
    dy -= 1;
  }
  if (keys["ArrowDown"] || keys["s"] || keys["S"]) {
    dy += 1;
  }

  // Normalize diagonal movement
  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }

  player.x += dx * player.speed;
  player.y += dy * player.speed;

  // Keep player inside the game canvas
  const marginX = player.radius + 6;
  const marginTop = player.radius + 16;
  const marginBottom = player.radius + 12;

  player.x = Math.max(marginX, Math.min(WIDTH - marginX, player.x));
  player.y = Math.max(marginTop, Math.min(HEIGHT - marginBottom, player.y));

  // Level 2 closed path barrier (vertical gate at x = 400, y from 120 to 340)
  if (currentLevel >= 2 && !level2GateOpen) {
    const gateX = WIDTH / 2;
    if (player.y > 120 && player.y < 340 && Math.abs(player.x - gateX) < player.radius + 8) {
      if (player.x < gateX) {
        player.x = gateX - (player.radius + 8);
      } else {
        player.x = gateX + (player.radius + 8);
      }
    }
  }
}

function updateAndDrawLevel2Switches(time) {
  if (currentLevel < 2) return;

  // Draw path barrier if gate is closed
  if (!level2GateOpen) {
    ctx.save();
    const pulse = 0.6 + 0.4 * Math.sin(time * 0.006);
    ctx.fillStyle = `rgba(244, 63, 94, ${pulse.toFixed(2)})`;
    drawRoundedRect(WIDTH / 2 - 6, 120, 12, 220, 6);
    ctx.fill();
    ctx.strokeStyle = "#fda4af";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Update & draw switches
  for (const sw of level2Switches) {
    const dist = Math.hypot(player.x - sw.x, player.y - sw.y);
    if (!sw.active && dist < player.radius + sw.radius) {
      sw.active = true;
      if (sw.type === "path") {
        level2GateOpen = true;
        feedbackMessage = { text: "Path Opened!", color: "#4ade80", timer: 70 };
      } else if (sw.type === "letters") {
        // Spawn needed target letters to boost availability
        for (const ch of currentTargetWord) {
          const bonus = createGameLetter();
          bonus.letter = ch;
          gameLetters.push(bonus);
        }
        feedbackMessage = { text: "Bonus Target Letters Unlocked!", color: "#38bdf8", timer: 70 };
      }
    }

    ctx.save();
    ctx.translate(sw.x, sw.y);
    ctx.fillStyle = sw.active ? "#22c55e" : "#f59e0b";
    ctx.beginPath();
    ctx.arc(0, 0, sw.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sw.active ? "ON" : sw.label, 0, 1);
    ctx.restore();
  }
}

function spawnCollectionEffect(x, y, letter, color) {
  const particles = Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
    const speed = 1.8 + Math.random() * 2.6;
    return {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 3 + Math.random() * 3,
      color: i % 2 === 0 ? color : "#fde047"
    };
  });

  collectionEffects.push({
    x,
    y,
    letter,
    color,
    life: 1,
    particles
  });
}

function updateAndDrawGameLetters(time) {
  for (let i = gameLetters.length - 1; i >= 0; i--) {
    const item = gameLetters[i];
    item.x += item.vx;
    item.y += item.vy + Math.sin(time * 0.004 + item.phase) * 0.35;

    if (item.x < 40 || item.x > WIDTH - 40) item.vx *= -1;
    if (item.y < 60 || item.y > HEIGHT - 65) item.vy *= -1;

    // Check collision with player
    const dx = player.x - item.x;
    const dy = player.y - item.y;
    const dist = Math.hypot(dx, dy);

    if (dist < player.radius + item.radius) {
      if (currentLevel >= 2 && collectionsLeft <= 0) {
        feedbackMessage = { text: "No letter picks left!", color: "#fb7185", timer: 70 };
        continue;
      }

      collectedLetters.push(item.letter);
      if (currentLevel >= 2) {
        collectionsLeft -= 1;
      }
      playSound("collect");
      spawnCollectionEffect(item.x, item.y, item.letter, item.color);
      gameLetters.splice(i, 1);
      gameLetters.push(createGameLetter());
      continue;
    }

    // Draw floating letter tile with gentle pulse & tilt
    const pulse = 1 + Math.sin(time * 0.005 + item.phase) * 0.07;
    const tilt = Math.sin(time * 0.003 + item.phase) * 0.1;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(tilt);
    ctx.scale(pulse, pulse);

    const size = item.radius * 2;
    ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
    drawRoundedRect(-item.radius + 2, -item.radius + 4, size, size, 10);
    ctx.fill();

    ctx.fillStyle = item.color;
    drawRoundedRect(-item.radius, -item.radius, size, size, 10);
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(item.letter, 0, 1);
    ctx.restore();
  }
}

function updateAndDrawCollectionEffects() {
  for (let i = collectionEffects.length - 1; i >= 0; i--) {
    const fx = collectionEffects[i];
    fx.life -= 0.03;

    if (fx.life <= 0) {
      collectionEffects.splice(i, 1);
      continue;
    }

    ctx.save();
    ctx.globalAlpha = fx.life;

    // Sparkle particles
    for (const p of fx.particles) {
      p.x += p.vx;
      p.y += p.vy;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * fx.life, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating +Letter pop-up
    const floatY = fx.y - (1 - fx.life) * 32;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = fx.color;
    ctx.lineWidth = 3;
    ctx.font = "900 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeText(`+${fx.letter}`, fx.x, floatY);
    ctx.fillText(`+${fx.letter}`, fx.x, floatY);

    ctx.restore();
  }
}

function drawTargetWordPanel() {
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  drawRoundedRect(16, 10, WIDTH - 32, 54, 14);
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Target word, Score, Level & Timer
  ctx.fillStyle = "#fde047";
  ctx.font = "bold 16px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`Level ${currentLevel}  |  Target: ${currentTargetWord}`, 32, 27);

  ctx.fillStyle = "#4ade80";
  ctx.font = "bold 14px system-ui, sans-serif";
  ctx.fillText(`Score: ${score}  |  Words: ${wordsCompleted}/${getWordsGoal()}`, 32, 48);

  const timeColor = timeLeft <= 10 ? "#fb7185" : "#38bdf8";
  ctx.fillStyle = timeColor;
  ctx.font = "bold 16px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`Time: ${Math.ceil(timeLeft)}s`, 430, currentLevel >= 2 ? 27 : 37);

  if (currentLevel >= 2) {
    ctx.fillStyle = collectionsLeft <= 4 ? "#fb7185" : "#facc15";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.fillText(`Picks Left: ${collectionsLeft}`, 430, 48);
  }

  // Undo button
  const canUndo = placementHistory.length > 0;
  ctx.fillStyle = canUndo ? "#f97316" : "rgba(255, 255, 255, 0.12)";
  drawRoundedRect(undoButton.x, undoButton.y, undoButton.w, undoButton.h, 8);
  ctx.fill();
  ctx.strokeStyle = canUndo ? "#ffffff" : "rgba(255, 255, 255, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = canUndo ? "#ffffff" : "rgba(255, 255, 255, 0.4)";
  ctx.font = "bold 14px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(undoButton.label, undoButton.x + undoButton.w / 2, undoButton.y + undoButton.h / 2 + 1);

  // Empty/filled slots for arranging the required letters
  const slotSize = 36;
  const gap = 10;
  const totalSlotsWidth =
    wordSlots.length * slotSize + (wordSlots.length - 1) * gap;
  const startX = WIDTH - 32 - totalSlotsWidth;
  const slotY = 19;

  slotRects = [];
  wordSlots.forEach((letter, index) => {
    const sx = startX + index * (slotSize + gap);
    slotRects.push({ x: sx, y: slotY, w: slotSize, h: slotSize, index });

    ctx.fillStyle = letter ? "#22c55e" : "rgba(255, 255, 255, 0.12)";
    drawRoundedRect(sx, slotY, slotSize, slotSize, 8);
    ctx.fill();

    ctx.strokeStyle = letter ? "#ffffff" : "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = letter ? "#ffffff" : "rgba(255, 255, 255, 0.35)";
    ctx.font = "bold 20px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(letter || "_", sx + slotSize / 2, slotY + slotSize / 2 + 1);
  });

  ctx.restore();
}

function drawFeedbackMessage() {
  if (feedbackMessage.timer <= 0) return;
  feedbackMessage.timer -= 1;

  ctx.save();
  ctx.globalAlpha = Math.min(1, feedbackMessage.timer / 20);
  ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
  drawRoundedRect(WIDTH / 2 - 170, 118, 340, 44, 12);
  ctx.fill();

  ctx.strokeStyle = feedbackMessage.color;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = feedbackMessage.color;
  ctx.font = "bold 18px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(feedbackMessage.text, WIDTH / 2, 140);
  ctx.restore();
}

function drawCollectedTray() {
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
  drawRoundedRect(16, 70, WIDTH - 32, 38, 10);
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#38bdf8";
  ctx.font = "bold 14px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("Collected:", 30, 89);

  collectedTileRects = [];
  if (collectedLetters.length === 0) {
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("Touch letters to collect, then click them here to place!", 112, 89);
  } else {
    const startIdx = Math.max(0, collectedLetters.length - 16);
    let tileX = 112;
    const tileY = 75;
    const tileSize = 28;

    for (let i = startIdx; i < collectedLetters.length; i++) {
      const letter = collectedLetters[i];
      collectedTileRects.push({ x: tileX, y: tileY, w: tileSize, h: tileSize, index: i });

      ctx.fillStyle = "#0ea5e9";
      drawRoundedRect(tileX, tileY, tileSize, tileSize, 6);
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(letter, tileX + tileSize / 2, tileY + tileSize / 2 + 1);

      tileX += tileSize + 8;
    }
  }
  ctx.restore();
}

function drawPlayer(time) {
  const bob = Math.sin(time * 0.008) * 2.5;
  const px = player.x;
  const py = player.y + bob;

  ctx.save();
  ctx.translate(px, py);

  // Soft shadow on ground/below character
  ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
  ctx.beginPath();
  ctx.ellipse(0, player.radius + 4 - bob, 22, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cute round body
  const bodyGrad = ctx.createRadialGradient(-6, -8, 4, 0, 0, player.radius);
  bodyGrad.addColorStop(0, "#fde047");
  bodyGrad.addColorStop(1, "#f59e0b");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#b45309";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Little ears/antennae
  ctx.fillStyle = "#fb923c";
  ctx.beginPath();
  ctx.arc(-16, -20, 7, 0, Math.PI * 2);
  ctx.arc(16, -20, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eyes (shifted slightly in facing direction)
  const eyeOffsetX = player.facing * 3;
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.arc(-8 + eyeOffsetX, -4, 3.8, 0, Math.PI * 2);
  ctx.arc(8 + eyeOffsetX, -4, 3.8, 0, Math.PI * 2);
  ctx.fill();

  // Eye sparkles
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-9 + eyeOffsetX, -5.5, 1.4, 0, Math.PI * 2);
  ctx.arc(7 + eyeOffsetX, -5.5, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks
  ctx.fillStyle = "rgba(244, 63, 94, 0.45)";
  ctx.beginPath();
  ctx.ellipse(-14 + eyeOffsetX, 3, 4.5, 2.8, 0, 0, Math.PI * 2);
  ctx.ellipse(14 + eyeOffsetX, 3, 4.5, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Happy smile
  ctx.strokeStyle = "#78350f";
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(eyeOffsetX, 2, 7, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  ctx.restore();
}

function isInsideButton(pos, btn) {
  return (
    pos.x >= btn.x &&
    pos.x <= btn.x + btn.w &&
    pos.y >= btn.y &&
    pos.y <= btn.y + btn.h
  );
}

function getCanvasMousePos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * HEIGHT
  };
}

canvas.addEventListener("mousemove", (event) => {
  mousePos = getCanvasMousePos(event);
  hoveredButton = null;

  if (isInsideButton(mousePos, muteButton)) {
    hoveredButton = "mute";
  } else if (gameState === "welcome") {
    if (isInsideButton(mousePos, buttons.start)) hoveredButton = "start";
    else if (isInsideButton(mousePos, buttons.howToPlay)) hoveredButton = "howToPlay";
  } else if (gameState === "howToPlay") {
    if (isInsideButton(mousePos, buttons.back)) hoveredButton = "back";
  } else if (gameState === "playing") {
    if (isInsideButton(mousePos, pauseButton)) hoveredButton = "pause";
  } else if (gameState === "paused") {
    if (isInsideButton(mousePos, buttons.resume)) hoveredButton = "resume";
    else if (isInsideButton(mousePos, buttons.restart)) hoveredButton = "restart";
  } else if (gameState === "levelComplete") {
    if (currentLevel >= 2 && isInsideButton(mousePos, buttons.playAgain)) hoveredButton = "playAgain";
    else if (currentLevel < 2 && isInsideButton(mousePos, buttons.nextLevel)) hoveredButton = "nextLevel";
  } else if (gameState === "gameOver") {
    if (isInsideButton(mousePos, buttons.retry)) hoveredButton = "retry";
  }

  canvas.style.cursor = hoveredButton ? "pointer" : "default";
});

canvas.addEventListener("click", (event) => {
  const pos = getCanvasMousePos(event);
  ensureAudioContext();

  if (isInsideButton(pos, muteButton)) {
    isMuted = !isMuted;
    return;
  }

  if (isInsideButton(mousePos, muteButton)) {
    hoveredButton = "mute";
  } else if (gameState === "welcome") {
    if (isInsideButton(pos, buttons.start)) {
      initGameLetters();
      gameState = "playing";
      hoveredButton = null;
      canvas.style.cursor = "default";
    } else if (isInsideButton(pos, buttons.howToPlay)) {
      gameState = "howToPlay";
      hoveredButton = null;
      canvas.style.cursor = "default";
    }
  } else if (gameState === "howToPlay") {
    if (isInsideButton(pos, buttons.back)) {
      gameState = "welcome";
      hoveredButton = null;
      canvas.style.cursor = "default";
    }
  } else if (gameState === "playing") {
    if (isInsideButton(pos, pauseButton)) {
      gameState = "paused";
      hoveredButton = null;
      return;
    }

    if (isInsideButton(pos, undoButton)) {
      undoLastPlacement();
      return;
    }

    for (const rect of collectedTileRects) {
      if (isInsideButton(pos, rect)) {
        placeCollectedLetter(rect.index);
        return;
      }
    }

    for (const rect of slotRects) {
      if (isInsideButton(pos, rect)) {
        removeLetterFromSlot(rect.index);
        return;
      }
    }
  } else if (gameState === "paused") {
    if (isInsideButton(pos, buttons.resume)) {
      lastFrameTime = performance.now();
      gameState = "playing";
      hoveredButton = null;
      canvas.style.cursor = "default";
    } else if (isInsideButton(pos, buttons.restart)) {
      initGameLetters(1);
      gameState = "playing";
      hoveredButton = null;
      canvas.style.cursor = "default";
    }
  } else if (gameState === "levelComplete") {
    if (currentLevel >= 2 && isInsideButton(pos, buttons.playAgain)) {
      initGameLetters(1);
      gameState = "playing";
      hoveredButton = null;
      canvas.style.cursor = "default";
    } else if (currentLevel < 2 && isInsideButton(pos, buttons.nextLevel)) {
      initGameLetters(currentLevel + 1);
      gameState = "playing";
      hoveredButton = null;
      canvas.style.cursor = "default";
    }
  } else if (gameState === "gameOver") {
    if (isInsideButton(pos, buttons.retry)) {
      initGameLetters(currentLevel);
      gameState = "playing";
      hoveredButton = null;
      canvas.style.cursor = "default";
    }
  }
});

window.addEventListener("keydown", (event) => {
  keys[event.key] = true;

  if (gameState === "howToPlay") {
    if (event.key === "Escape" || event.key === "Backspace" || event.key === "Enter") {
      gameState = "welcome";
      hoveredButton = null;
      canvas.style.cursor = "default";
    }
  } else if (gameState === "welcome") {
    if (event.key === "Enter") {
      initGameLetters();
      gameState = "playing";
      hoveredButton = null;
      canvas.style.cursor = "default";
    } else if (event.key.toLowerCase() === "h") {
      gameState = "howToPlay";
      hoveredButton = null;
      canvas.style.cursor = "default";
    }
  } else if (gameState === "playing") {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
    } else if (event.key === "Backspace") {
      event.preventDefault();
      undoLastPlacement();
    } else if (event.key.toLowerCase() === "p" || event.key === "Escape") {
      gameState = "paused";
    }
  } else if (gameState === "paused") {
    if (event.key.toLowerCase() === "p" || event.key === "Escape") {
      lastFrameTime = performance.now();
      gameState = "playing";
    }
  }
});

window.addEventListener("keyup", (event) => {
  keys[event.key] = false;
});

function gameLoop(time) {
  drawBackground(time);

  if (isInsideButton(mousePos, muteButton)) {
    hoveredButton = "mute";
  } else if (gameState === "welcome") {
    updateAndDrawFloatingLetters(time);
    drawWelcomeScreen(time);
  } else if (gameState === "howToPlay") {
    updateAndDrawFloatingLetters(time);
    drawHowToPlayScreen();
  } else if (gameState === "playing") {
    const dt = (time - lastFrameTime) / 1000;
    lastFrameTime = time;
    timeLeft = Math.max(0, timeLeft - dt);

    if (timeLeft <= 0) {
      gameState = "gameOver";
    } else {
      updatePlayer();
      updateAndDrawLevel2Switches(time);
      updateAndDrawGameLetters(time);
      drawPlayer(time);
      updateAndDrawCollectionEffects();
      drawTargetWordPanel();
      drawCollectedTray();
      drawFeedbackMessage();
    }
  } else if (gameState === "paused") {
    drawPauseScreen();
  } else if (gameState === "levelComplete") {
    drawEndScreen(true);
  } else if (gameState === "gameOver") {
    drawEndScreen(false);
  }

  drawPauseButton();
  drawMuteButton();
  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
