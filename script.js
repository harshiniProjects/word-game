const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

let gameState = "welcome"; // "welcome" | "howToPlay" | "playing"
let mousePos = { x: 0, y: 0 };
let hoveredButton = null;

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

function drawBackground() {
  const skyGradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  skyGradient.addColorStop(0, "#4f46e5");
  skyGradient.addColorStop(0.55, "#06b6d4");
  skyGradient.addColorStop(1, "#fef08a");

  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Soft decorative hills
  ctx.fillStyle = "#10b981";
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT - 90);
  ctx.quadraticCurveTo(WIDTH * 0.25, HEIGHT - 150, WIDTH * 0.5, HEIGHT - 95);
  ctx.quadraticCurveTo(WIDTH * 0.75, HEIGHT - 45, WIDTH, HEIGHT - 105);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#059669";
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT - 55);
  ctx.quadraticCurveTo(WIDTH * 0.3, HEIGHT - 20, WIDTH * 0.6, HEIGHT - 60);
  ctx.quadraticCurveTo(WIDTH * 0.85, HEIGHT - 90, WIDTH, HEIGHT - 50);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();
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

function drawPlayingPlaceholder() {
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
  drawRoundedRect(WIDTH / 2 - 220, HEIGHT / 2 - 70, 440, 140, 18);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 28px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Game Starting...", WIDTH / 2, HEIGHT / 2 - 15);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Gameplay will be added in the next phase.", WIDTH / 2, HEIGHT / 2 + 25);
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

  if (gameState === "welcome") {
    if (isInsideButton(mousePos, buttons.start)) hoveredButton = "start";
    else if (isInsideButton(mousePos, buttons.howToPlay)) hoveredButton = "howToPlay";
  } else if (gameState === "howToPlay") {
    if (isInsideButton(mousePos, buttons.back)) hoveredButton = "back";
  }

  canvas.style.cursor = hoveredButton ? "pointer" : "default";
});

canvas.addEventListener("click", (event) => {
  const pos = getCanvasMousePos(event);

  if (gameState === "welcome") {
    if (isInsideButton(pos, buttons.start)) {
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
  }
});

window.addEventListener("keydown", (event) => {
  if (gameState === "howToPlay") {
    if (event.key === "Escape" || event.key === "Backspace" || event.key === "Enter") {
      gameState = "welcome";
      hoveredButton = null;
      canvas.style.cursor = "default";
    }
  } else if (gameState === "welcome") {
    if (event.key === "Enter") {
      gameState = "playing";
      hoveredButton = null;
      canvas.style.cursor = "default";
    } else if (event.key.toLowerCase() === "h") {
      gameState = "howToPlay";
      hoveredButton = null;
      canvas.style.cursor = "default";
    }
  }
});

function gameLoop(time) {
  drawBackground();
  updateAndDrawFloatingLetters(time);

  if (gameState === "welcome") {
    drawWelcomeScreen(time);
  } else if (gameState === "howToPlay") {
    drawHowToPlayScreen();
  } else if (gameState === "playing") {
    drawPlayingPlaceholder();
  }

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
