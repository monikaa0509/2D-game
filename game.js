(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const WIDTH = 960;
  const HEIGHT = 600;
  const CENTER_X = 480;
  const CENTER_Y = 323;
  const ORBIT_RADIUS = 174;
  const TAU = Math.PI * 2;

  const gameState = {
    mode: "title",
    level: 1,
    elapsedTime: 0,
    tidePhase: "ebb",
    tideProgress: 0,
    levelTime: 0,
    stability: 0.72,
    playerAngle: -Math.PI / 2,
    targetAngle: -Math.PI / 2,
    visualTime: 0,
    leftHeld: false,
    rightHeld: false
  };

  const stars = Array.from({ length: 54 }, (_, index) => {
    const x = (index * 173 + 71) % WIDTH;
    const y = (index * 97 + 39) % HEIGHT;
    const radius = 0.6 + ((index * 13) % 10) / 10;
    return { x, y, radius, phase: index * 0.61 };
  });

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const angleDifference = (from, to) =>
    Math.atan2(Math.sin(to - from), Math.cos(to - from));

  function startGame() {
    gameState.mode = "playing";
    gameState.level = 1;
    gameState.elapsedTime = 0;
    gameState.levelTime = 0;
    gameState.tidePhase = "ebb";
    gameState.tideProgress = 0;
    gameState.stability = 0.72;
    gameState.playerAngle = -Math.PI / 2;
    gameState.targetAngle = -Math.PI / 2;
    gameState.leftHeld = false;
    gameState.rightHeld = false;
    canvas.focus();
  }

  function update(dt) {
    gameState.visualTime += dt;
    if (gameState.mode !== "playing") return;

    gameState.elapsedTime += dt;
    gameState.levelTime += dt;

    const tideLength = gameState.level === 1 ? 6.5 : 5.25;
    const tideCycle = gameState.levelTime / tideLength;
    const cycleNumber = Math.floor(tideCycle);
    gameState.tideProgress = tideCycle - cycleNumber;
    gameState.tidePhase = cycleNumber % 2 === 0 ? "ebb" : "flood";

    const direction = gameState.tidePhase === "ebb" ? 1 : -1;
    const targetSpeed = gameState.level === 1 ? 0.56 : 0.72;
    const playerSpeed = gameState.level === 1 ? 2.05 : 2.4;
    gameState.targetAngle += direction * targetSpeed * dt;

    if (gameState.leftHeld !== gameState.rightHeld) {
      gameState.playerAngle += (gameState.rightHeld ? 1 : -1) * playerSpeed * dt;
    }

    const error = Math.abs(angleDifference(gameState.playerAngle, gameState.targetAngle));
    const tolerance = gameState.level === 1 ? 0.22 : 0.17;
    if (error <= tolerance) {
      gameState.stability += 0.13 * dt;
    } else if (error > 0.72) {
      gameState.stability -= 0.22 * dt;
    } else {
      gameState.stability -= 0.025 * dt;
    }
    gameState.stability = clamp(gameState.stability, 0, 1);

    if (gameState.stability <= 0) {
      gameState.mode = "lose";
    } else if (gameState.levelTime >= (gameState.level === 1 ? 13 : 16)) {
      if (gameState.level === 1) {
        gameState.level = 2;
        gameState.levelTime = 0;
        gameState.stability = clamp(gameState.stability + 0.16, 0, 1);
      } else {
        gameState.mode = "win";
      }
    }
  }

  function roundedRect(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
  }

  function drawText(text, x, y, size, color, weight = 400, align = "left") {
    ctx.font = `${weight} ${size}px "Segoe UI", sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }

  function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    gradient.addColorStop(0, "#0b1723");
    gradient.addColorStop(1, "#080f18");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const glow = ctx.createRadialGradient(CENTER_X, CENTER_Y, 10, CENTER_X, CENTER_Y, 420);
    glow.addColorStop(0, "rgba(42, 61, 73, 0.28)");
    glow.addColorStop(1, "rgba(9, 17, 27, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 70, WIDTH, HEIGHT - 70);

    for (const star of stars) {
      const alpha = 0.2 + 0.35 * (0.5 + 0.5 * Math.sin(gameState.visualTime + star.phase));
      ctx.fillStyle = `rgba(194, 205, 209, ${alpha})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, TAU);
      ctx.fill();
    }

    ctx.strokeStyle = "rgba(190, 157, 99, 0.22)";
    ctx.lineWidth = 1;
    ctx.strokeRect(18.5, 18.5, WIDTH - 37, HEIGHT - 37);
  }

  function drawHeader() {
    ctx.fillStyle = "rgba(5, 11, 18, 0.72)";
    ctx.fillRect(0, 0, WIDTH, 70);
    ctx.strokeStyle = "rgba(196, 163, 105, 0.32)";
    ctx.beginPath();
    ctx.moveTo(24, 69.5);
    ctx.lineTo(WIDTH - 24, 69.5);
    ctx.stroke();

    ctx.fillStyle = "#c3a46b";
    ctx.fillRect(31, 23, 2, 25);
    drawText("ORRERY  /  PANTOGRAPH", 45, 30, 13, "#e1d5bc", 600);
    drawText("TIDAL ALIGNMENT INSTRUMENT", 45, 49, 9, "#71818b", 500);

    const status = gameState.mode === "playing"
      ? "IN MOTION"
      : gameState.mode === "title" ? "STANDBY" : gameState.mode.toUpperCase();
    roundedRect(376, 21, 112, 29, 14);
    ctx.fillStyle = "rgba(190, 157, 99, 0.1)";
    ctx.fill();
    ctx.strokeStyle = "rgba(190, 157, 99, 0.33)";
    ctx.stroke();
    drawText(status, 432, 36, 10, "#d4bc8e", 600, "center");

    drawText(gameState.mode === "title" ? "LEVEL  —" : `LEVEL  0${gameState.level}`, 696, 36, 11, "#a9b2b4", 500);
    drawText(formatTime(gameState.elapsedTime), 927, 36, 13, "#e0d6c2", 500, "right");
  }

  function formatTime(time) {
    const seconds = Math.floor(time);
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function drawOrbit() {
    ctx.save();
    ctx.translate(CENTER_X, CENTER_Y);

    for (const radius of [ORBIT_RADIUS, 145, 104, 53]) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.strokeStyle = radius === ORBIT_RADIUS
        ? "rgba(197, 164, 106, 0.4)"
        : "rgba(171, 191, 195, 0.12)";
      ctx.lineWidth = radius === ORBIT_RADIUS ? 1.3 : 1;
      ctx.setLineDash(radius === ORBIT_RADIUS ? [] : [2, 8]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    for (let index = 0; index < 48; index += 1) {
      const angle = (index / 48) * TAU;
      const major = index % 4 === 0;
      const inner = ORBIT_RADIUS - (major ? 10 : 5);
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      ctx.lineTo(Math.cos(angle) * ORBIT_RADIUS, Math.sin(angle) * ORBIT_RADIUS);
      ctx.strokeStyle = major ? "rgba(208, 178, 122, 0.72)" : "rgba(208, 178, 122, 0.34)";
      ctx.lineWidth = major ? 1.2 : 0.8;
      ctx.stroke();
    }

    const targetX = Math.cos(gameState.targetAngle) * ORBIT_RADIUS;
    const targetY = Math.sin(gameState.targetAngle) * ORBIT_RADIUS;
    const playerX = Math.cos(gameState.playerAngle) * ORBIT_RADIUS;
    const playerY = Math.sin(gameState.playerAngle) * ORBIT_RADIUS;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(targetX, targetY);
    ctx.strokeStyle = "rgba(221, 185, 120, 0.38)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 7]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.moveTo(-Math.cos(gameState.playerAngle) * 33, -Math.sin(gameState.playerAngle) * 33);
    ctx.lineTo(playerX, playerY);
    ctx.strokeStyle = "#74c4cb";
    ctx.lineWidth = 3;
    ctx.shadowColor = "rgba(116, 196, 203, 0.55)";
    ctx.shadowBlur = 13;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.beginPath();
    ctx.moveTo(targetX, targetY);
    ctx.lineTo(targetX * 0.78, targetY * 0.78);
    ctx.strokeStyle = "#e2bf7c";
    ctx.lineWidth = 3;
    ctx.stroke();

    drawJoint(targetX, targetY, "#e2bf7c", 6);
    drawJoint(playerX, playerY, "#83d4d8", 5);

    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, TAU);
    ctx.fillStyle = "#10202a";
    ctx.fill();
    ctx.strokeStyle = "rgba(207, 174, 116, 0.8)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, TAU);
    ctx.strokeStyle = "rgba(207, 174, 116, 0.38)";
    ctx.stroke();
    ctx.fillStyle = "#c9ab70";
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, TAU);
    ctx.fill();

    ctx.restore();

    drawText("REFERENCE", CENTER_X + Math.cos(gameState.targetAngle) * 211, CENTER_Y + Math.sin(gameState.targetAngle) * 211, 9, "#c5a66e", 600, "center");
    drawText("FOLLOWER", CENTER_X + Math.cos(gameState.playerAngle) * 206, CENTER_Y + Math.sin(gameState.playerAngle) * 206, 9, "#86c7cd", 600, "center");
  }

  function drawJoint(x, y, color, radius) {
    ctx.beginPath();
    ctx.arc(x, y, radius + 3, 0, TAU);
    ctx.fillStyle = "rgba(8, 16, 23, 0.95)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawSideReadouts() {
    drawText("TIDAL DRIVE", 82, 231, 10, "#75858d", 600);
    drawText(gameState.tidePhase.toUpperCase(), 82, 253, 16, "#d1b47c", 500);
    roundedRect(82, 272, 118, 3, 2);
    ctx.fillStyle = "rgba(207, 174, 116, 0.18)";
    ctx.fill();
    roundedRect(82, 272, 118 * gameState.tideProgress, 3, 2);
    ctx.fillStyle = "#c7a76b";
    ctx.fill();
    drawText("CYCLE", 82, 292, 9, "#657680", 500);

    drawText("LINK TENSION", 760, 231, 10, "#75858d", 600);
    drawText(`${Math.round(gameState.stability * 100)}%`, 760, 253, 17, "#a9d2ce", 500);
    roundedRect(760, 272, 118, 3, 2);
    ctx.fillStyle = "rgba(116, 196, 203, 0.15)";
    ctx.fill();
    roundedRect(760, 272, 118 * gameState.stability, 3, 2);
    ctx.fillStyle = gameState.stability < 0.28 ? "#c97d68" : "#6cb8b8";
    ctx.fill();
    drawText("ALIGNMENT", 760, 292, 9, "#657680", 500);
  }

  function drawFooter() {
    ctx.strokeStyle = "rgba(189, 161, 111, 0.22)";
    ctx.beginPath();
    ctx.moveTo(70, 518);
    ctx.lineTo(890, 518);
    ctx.stroke();
    drawText("A / D  OR  ← / →", 480, 542, 10, "#c2ad83", 600, "center");
    drawText("ROTATE THE BLUE LINK  ·  FOLLOW THE GOLD REFERENCE", 480, 562, 9, "#6f7e86", 500, "center");
  }

  function drawOverlay() {
    if (gameState.mode === "playing") return;

    ctx.fillStyle = "rgba(4, 10, 16, 0.67)";
    ctx.fillRect(0, 70, WIDTH, HEIGHT - 70);

    const panelX = 256;
    const panelY = 137;
    const panelWidth = 448;
    const panelHeight = 344;
    roundedRect(panelX, panelY, panelWidth, panelHeight, 9);
    ctx.fillStyle = "rgba(11, 22, 31, 0.97)";
    ctx.fill();
    ctx.strokeStyle = "rgba(194, 163, 108, 0.48)";
    ctx.lineWidth = 1;
    ctx.stroke();

    const isTitle = gameState.mode === "title";
    const heading = isTitle ? "ORRERY" : gameState.mode === "win" ? "HARMONIZED" : "LINK SEVERED";
    drawText(heading, WIDTH / 2, 196, 29, "#e3d5b6", 500, "center");
    drawText(isTitle ? "PANTOGRAPH" : "PANTOGRAPH", WIDTH / 2, 228, 12, "#c4a76f", 600, "center");

    const description = isTitle
      ? ["A small instrument for keeping two celestial arms", "in step with the turning tide."]
      : gameState.mode === "win"
        ? ["The two links have held their course", "through both tidal passages."]
        : ["The links drifted too far apart.", "Try again and follow the moving reference."];
    drawText(description[0], WIDTH / 2, 277, 13, "#aab6b8", 400, "center");
    drawText(description[1], WIDTH / 2, 298, 13, "#aab6b8", 400, "center");

    const buttonX = 357;
    const buttonY = 351;
    const buttonWidth = 246;
    const buttonHeight = 49;
    roundedRect(buttonX, buttonY, buttonWidth, buttonHeight, 5);
    ctx.fillStyle = "rgba(193, 160, 99, 0.15)";
    ctx.fill();
    ctx.strokeStyle = "rgba(213, 181, 123, 0.65)";
    ctx.stroke();
    drawText(isTitle ? "ENGAGE INSTRUMENT" : "PLAY AGAIN", WIDTH / 2, buttonY + buttonHeight / 2, 11, "#e0c78f", 600, "center");
    drawText(isTitle ? "ARROW KEYS OR A / D TO ROTATE" : "PRESS ENTER OR SELECT ABOVE", WIDTH / 2, 433, 9, "#74858c", 500, "center");
  }

  function render() {
    drawBackground();
    drawHeader();
    drawOrbit();
    drawSideReadouts();
    drawFooter();
    drawOverlay();
  }

  let previousTime = 0;
  function frame(timestamp) {
    if (previousTime === 0) previousTime = timestamp;
    const rawDt = (timestamp - previousTime) / 1000;
    const dt = Math.min(rawDt, 0.05);
    previousTime = timestamp;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  function activate() {
    if (gameState.mode !== "playing") startGame();
  }

  canvas.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "arrowleft" || key === "arrowright" || key === " ") event.preventDefault();
    if (key === "arrowleft" || key === "a") gameState.leftHeld = true;
    if (key === "arrowright" || key === "d") gameState.rightHeld = true;
    if (key === "enter" || key === " ") activate();
  });

  canvas.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    if (key === "arrowleft" || key === "a") gameState.leftHeld = false;
    if (key === "arrowright" || key === "d") gameState.rightHeld = false;
  });

  canvas.addEventListener("blur", () => {
    gameState.leftHeld = false;
    gameState.rightHeld = false;
  });

  canvas.addEventListener("pointerdown", (event) => {
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * WIDTH / bounds.width;
    const y = (event.clientY - bounds.top) * HEIGHT / bounds.height;
    if (gameState.mode !== "playing" && x >= 357 && x <= 603 && y >= 351 && y <= 400) {
      activate();
    }
    canvas.focus();
  });

  canvas.focus();
  requestAnimationFrame(frame);
})();
