const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

function drawBackground() {
  const width = canvas.width;
  const height = canvas.height;

  // Colourful sky gradient
  const skyGradient = ctx.createLinearGradient(0, 0, 0, height);
  skyGradient.addColorStop(0, "#4f46e5");
  skyGradient.addColorStop(0.55, "#06b6d4");
  skyGradient.addColorStop(1, "#fef08a");

  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, width, height);

  // Soft decorative hills at the bottom
  ctx.fillStyle = "#10b981";
  ctx.beginPath();
  ctx.moveTo(0, height - 90);
  ctx.quadraticCurveTo(width * 0.25, height - 150, width * 0.5, height - 95);
  ctx.quadraticCurveTo(width * 0.75, height - 45, width, height - 105);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#059669";
  ctx.beginPath();
  ctx.moveTo(0, height - 55);
  ctx.quadraticCurveTo(width * 0.3, height - 20, width * 0.6, height - 60);
  ctx.quadraticCurveTo(width * 0.85, height - 90, width, height - 50);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();
}

drawBackground();
