(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  // CONFIG
  const WIDTH = 960;
  const HEIGHT = 600;
  const CENTER_X = 480;
  const CENTER_Y = 323;
  const BLUEPRINT_CENTER_X = 185;
  const BLUEPRINT_CENTER_Y = 300;
  const WALL_CENTER_X = 635;
  const WALL_CENTER_Y = 300;
  const BLUEPRINT_PANEL = { x: 38, y: 94, width: 296, height: 410 };
  const WALL_PANEL = { x: 348, y: 94, width: 574, height: 410 };
  const WALL_SURFACE = { x: 364, y: 139, width: 542, height: 321 };
  const ORBIT_RADIUS = 105;
  const PRIMARY_ARM_LENGTH = 40;
  const SECONDARY_ARM_LENGTH = 22;
  const MAX_LINKAGE_REACH = PRIMARY_ARM_LENGTH + SECONDARY_ARM_LENGTH;
  const TARGET_PATH_SIZE = 3.4;
  const CONFIG = Object.freeze({
    frameDeltaLimit: 0.05,
    runTimeLimit: 90,
    traceLifetimeSeconds: 3,
    wallTrailFadeSeconds: 1.2,
    level1: {
      duration: 45, alignmentCalloutAt: 4, practiceWindow: 2,
      pathTolerancePixels: 20, coverageGoal: 65,
      targetAngularSpeed: 0.32, primaryAngularSpeed: 2.6, secondaryAngularSpeed: 2,
      stabilityErrorThreshold: 0.22, initialStability: 0.72,
      tide: { interval: 16, warning: 2, maxTorque: 0.38, damping: 1.6, maxDrift: 0.3 }
    },
    level2: {
      pathTolerancePixels: 12, coverageGoal: 90, laneCoverageGoal: 80,
      targetAngularSpeed: 0.78, primaryAngularSpeed: 3.2, secondaryAngularSpeed: 2.2,
      stabilityErrorThreshold: 0.17, initialStability: 0.84, transitionStabilityBonus: 0.1,
      tide: { interval: 4, warning: 1.1, maxTorque: 1.55, damping: 1.55, maxDrift: 1.2 },
      retrogradePlanets: [
        {
          anchor: { x: -30, y: -20 }, armLength: 23,
          baseAngle: 0.25, sweepAngle: 2.65, phaseOffset: 1,
          forwardDuration: 2.1, forwardDwell: 1.1,
          retrogradeDuration: 2.1, retrogradeDwell: 1.4,
          pivotRadius: 3.2, gearRadius: 4.8
        },
        {
          anchor: { x: 30, y: 17 }, armLength: 21,
          baseAngle: 2.7, sweepAngle: -2.65, phaseOffset: 0.4,
          forwardDuration: 1.9, forwardDwell: 1.1,
          retrogradeDuration: 1.9, retrogradeDwell: 1.4,
          pivotRadius: 3.2, gearRadius: 4.8
        }
      ]
    },
    controls: { fineMultiplier: 0.32, boostMultiplier: 1.9, retrogradeSlipMultiplier: 0.48, pointerAngularSpeed: 3.6 },
    hazards: {
      maxOffTrackError: 64, maxCollisions: 4,
      pins: [{ x: -14, y: -9, radius: 4 }, { x: 14, y: -9, radius: 4 }, { x: 0, y: 15, radius: 4 }],
      retrograde: { sampleAngleStep: 0.04, pivotClearance: 3.5, gearClearance: 3.5, armClearance: 4.5 }
    },
    penalties: {
      stabilityErrorThreshold: 0.72, stabilityRecovery: 0.13,
      stabilityMinorLoss: 0.025, stabilityMajorLoss: 0.2,
      retrogradeStabilityLoss: 0.08, retrogradeIntegrityLoss: 0.18,
      retrogradePrimaryImpulse: 0.16, retrogradeSecondaryImpulse: 0.24,
      retrogradeDriftImpulse: 0.55, retrogradeSlipSeconds: 0.72, retrogradeCooldownSeconds: 0.85,
      pinIntegrityLoss: 0.14, wallIntegrityLoss: 0.18,
      pinContactDrainPerSecond: 0.14, wallContactDrainPerSecond: 0.26,
      offTrackBaseDrainPerSecond: 0.03, offTrackSeverityDrainPerSecond: 0.09,
      offTrackSeverityDistance: 60,
      integrityRecoveryPerSecond: 0.025
    }
  });
  const START_BUTTON = { x: 357, y: 359, width: 246, height: 49 };
  const TITLE_LEVEL_ONE_BUTTON = { x: 276, y: 359, width: 195, height: 49 };
  const TITLE_LEVEL_TWO_BUTTON = { x: 489, y: 359, width: 195, height: 49 };
  const TAU = Math.PI * 2;

  // STATE
  const gameState = {
    mode: "title",
    level: 1,
    elapsedTime: 0,
    endReason: null,
    finalStats: null,
    collisionCount: 0,
    tidePhase: "ebb",
    tideProgress: 0,
    tideDuration: CONFIG.level1.tide.interval,
    tideTimeRemaining: CONFIG.level1.tide.interval,
    tideWarning: false,
    retrogradeWarning: false,
    retrogradeWarningTime: 0,
    currentDirection: 1,
    currentStrength: 0,
    currentTorque: 0,
    levelTime: 0,
    stability: CONFIG.level1.initialStability,
    playerAngle: -Math.PI / 2,
    targetAngle: -Math.PI / 2,
    secondaryAngle: Math.PI,
    secondaryAngularVelocity: 0,
    scaleFactor: 2.4,
    projectionOffset: { x: 0, y: 0 },
    coverage: 0,
    laneCoverage: { A: 0, B: 0 },
    laneCheckpointHits: { A: [], B: [] },
    activeLane: "A",
    integrity: 1,
    offTrackError: 0,
    pinCollision: false,
    wallCollision: false,
    retrogradeCollision: false,
    retrogradeFlash: 0,
    retrogradeSlip: 0,
    collisionFlash: 0,
    screenShakeTime: 0,
    screenShakeDuration: 0.24,
    screenShakeMagnitude: 0,
    hitStopRemaining: 0,
    visualIntegrity: 1,
    accuracySparkCooldown: 0,
    sparkParticles: [],
    retrogradeAngles: [],
    retrogradeContacts: [],
    retrogradeCooldowns: [],
    coveredCheckpointCount: 0,
    checkpointHits: [],
    pinContacts: [],
    visualTime: 0,
    tutorialStep: 0,
    tutorialStepStartedAt: 0,
    leftHeld: false,
    rightHeld: false,
    upHeld: false,
    downHeld: false,
    fineHeld: false,
    boostHeld: false,
    clutchHeld: false,
    pointerSteering: false,
    pointerAngle: -Math.PI / 2,
    pointerId: null
  };
  const tracePoints = [];
  const targetPath = Array.from({ length: 361 }, (_, index) => {
    const angle = (index / 360) * TAU;
    const sine = Math.sin(angle);
    return {
      x: TARGET_PATH_SIZE * 16 * sine * sine * sine,
      y: -TARGET_PATH_SIZE * (
        13 * Math.cos(angle) -
        5 * Math.cos(2 * angle) -
        2 * Math.cos(3 * angle) -
        Math.cos(4 * angle)
      )
    };
  });
  const targetCheckpoints = targetPath.filter((_, index) => index < 360 && index % 3 === 0);
  const laneTargetPaths = {
    A: targetPath.slice(0, 181),
    B: targetPath.slice(180)
  };
  const laneCheckpoints = {
    A: targetCheckpoints.slice(0, targetCheckpoints.length / 2),
    B: targetCheckpoints.slice(targetCheckpoints.length / 2)
  };
  const obstaclePins = CONFIG.hazards.pins;
  const retrogradePlanets = CONFIG.level2.retrogradePlanets;
  gameState.checkpointHits = Array(targetCheckpoints.length).fill(false);
  gameState.laneCheckpointHits = {
    A: Array(laneCheckpoints.A.length).fill(false),
    B: Array(laneCheckpoints.B.length).fill(false)
  };
  gameState.pinContacts = Array(obstaclePins.length).fill(false);
  gameState.retrogradeAngles = getRetrogradeArmStates(0).map((planet) => planet.angle);
  gameState.retrogradeContacts = Array(retrogradePlanets.length).fill(false);
  gameState.retrogradeCooldowns = Array(retrogradePlanets.length).fill(0);

  const stars = Array.from({ length: 54 }, (_, index) => {
    const x = (index * 173 + 71) % WIDTH;
    const y = (index * 97 + 39) % HEIGHT;
    const radius = 0.6 + ((index * 13) % 10) / 10;
    return { x, y, radius, phase: index * 0.61 };
  });

  // INPUT
  const pressedKeys = new Set();

  function clearControls() {
    pressedKeys.clear();
    gameState.leftHeld = false;
    gameState.rightHeld = false;
    gameState.upHeld = false;
    gameState.downHeld = false;
    gameState.fineHeld = false;
    gameState.boostHeld = false;
    gameState.clutchHeld = false;
    gameState.pointerSteering = false;
    gameState.pointerId = null;
    gameState.pointerAngle = gameState.playerAngle;
  }

  function syncKeyboardControls() {
    gameState.leftHeld = pressedKeys.has("a") || pressedKeys.has("arrowleft");
    gameState.rightHeld = pressedKeys.has("d") || pressedKeys.has("arrowright");
    gameState.upHeld = pressedKeys.has("w") || pressedKeys.has("arrowup");
    gameState.downHeld = pressedKeys.has("s") || pressedKeys.has("arrowdown");
    gameState.fineHeld = pressedKeys.has("q");
    gameState.boostHeld = pressedKeys.has("e");
    gameState.clutchHeld = pressedKeys.has(" ");
  }

  function activate() {
    if (gameState.mode === "win" && gameState.level === 1) {
      advanceToLevelTwo();
    } else if (gameState.mode !== "playing") {
      startGame(gameState.level);
    }
  }

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key.startsWith("arrow") || key === " ") event.preventDefault();
    if (event.repeat && (key === "enter" || key === " " || key === "n")) return;
    if (key === "2" && gameState.mode === "win" && gameState.level === 1) {
      if (!event.repeat) advanceToLevelTwo();
      return;
    }
    if (key === "1" || key === "2") {
      if (!event.repeat) startGame(Number(key));
      return;
    }
    if (key === "r") {
      if (!event.repeat) startGame(gameState.level);
      return;
    }
    if (gameState.mode !== "playing") {
      if (
        key === "enter" ||
        key === " " ||
        (key === "n" && gameState.mode === "win" && gameState.level === 1)
      ) {
        activate();
      }
      return;
    }

    if (key === "tab") {
      event.preventDefault();
      if (gameState.level > 1 && !event.repeat) {
        gameState.activeLane = gameState.activeLane === "A" ? "B" : "A";
      }
      return;
    }
    if (
      key === "arrowleft" || key === "a" ||
      key === "arrowright" || key === "d" ||
      key === "arrowup" || key === "w" ||
      key === "arrowdown" || key === "s" ||
      key === "q" || key === "e" || key === " "
    ) {
      pressedKeys.add(key);
      syncKeyboardControls();
    }
  });

  window.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    if (key.startsWith("arrow") || key === " ") event.preventDefault();
    pressedKeys.delete(key);
    syncKeyboardControls();
  });

  canvas.addEventListener("blur", clearControls);
  window.addEventListener("blur", clearControls);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearControls();
  });

  function updatePointerAngle(event) {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = (event.clientX - bounds.left) * WIDTH / bounds.width;
    const y = (event.clientY - bounds.top) * HEIGHT / bounds.height;
    const offsetX = x - BLUEPRINT_CENTER_X;
    const offsetY = y - BLUEPRINT_CENTER_Y;
    if (offsetX * offsetX + offsetY * offsetY < 12 * 12) return;
    gameState.pointerAngle = Math.atan2(offsetY, offsetX);
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType !== "touch") return;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = (event.clientX - bounds.left) * WIDTH / bounds.width;
    const y = (event.clientY - bounds.top) * HEIGHT / bounds.height;
    if (
      gameState.mode === "playing" &&
      gameState.level > 1 &&
      x >= 360 && x <= 520 &&
      y >= 470 && y <= 500
    ) {
      gameState.activeLane = x < 442 ? "A" : "B";
      event.preventDefault();
    } else if (
      gameState.mode === "title" &&
      pointIsInsideButton(x, y, TITLE_LEVEL_TWO_BUTTON)
    ) {
      startGame(2);
    } else if (
      (gameState.mode === "title" &&
        pointIsInsideButton(x, y, TITLE_LEVEL_ONE_BUTTON)) ||
      (gameState.mode !== "playing" &&
        gameState.mode !== "title" &&
        pointIsInsideButton(x, y, START_BUTTON))
    ) {
      activate();
    } else if (
      gameState.mode === "playing" &&
      x >= BLUEPRINT_PANEL.x && x <= BLUEPRINT_PANEL.x + BLUEPRINT_PANEL.width &&
      y >= BLUEPRINT_PANEL.y && y <= BLUEPRINT_PANEL.y + BLUEPRINT_PANEL.height
    ) {
      gameState.pointerSteering = true;
      gameState.pointerId = event.pointerId;
      updatePointerAngle(event);
      if (typeof canvas.setPointerCapture === "function") {
        canvas.setPointerCapture(event.pointerId);
      }
      event.preventDefault();
    }
    canvas.focus();
  });

  canvas.addEventListener("pointermove", (event) => {
    if (gameState.pointerSteering && event.pointerId === gameState.pointerId) {
      updatePointerAngle(event);
    }
  });

  function stopPointerSteering(event) {
    if (event.pointerId !== gameState.pointerId) return;
    gameState.pointerSteering = false;
    gameState.pointerId = null;
  }

  canvas.addEventListener("pointerup", stopPointerSteering);
  canvas.addEventListener("pointercancel", stopPointerSteering);
  canvas.addEventListener("lostpointercapture", stopPointerSteering);

  // KINEMATICS
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const getWallPadding = (scaleFactor = gameState.scaleFactor) =>
    Math.max(6, 3.5 * scaleFactor + 2);
  const isOutsideWall = (point, padding) =>
    point.x < WALL_SURFACE.x + padding ||
    point.x > WALL_SURFACE.x + WALL_SURFACE.width - padding ||
    point.y < WALL_SURFACE.y + padding ||
    point.y > WALL_SURFACE.y + WALL_SURFACE.height - padding;
  const clampProjectionPoint = (point, padding) => ({
    x: clamp(point.x, WALL_SURFACE.x + padding, WALL_SURFACE.x + WALL_SURFACE.width - padding),
    y: clamp(point.y, WALL_SURFACE.y + padding, WALL_SURFACE.y + WALL_SURFACE.height - padding)
  });
  function findMaximumSafeProjectionScale() {
    let low = 0;
    let high = 16;
    const availableWidth = Math.min(
      WALL_CENTER_X - WALL_SURFACE.x,
      WALL_SURFACE.x + WALL_SURFACE.width - WALL_CENTER_X
    );
    const availableHeight = Math.min(
      WALL_CENTER_Y - WALL_SURFACE.y,
      WALL_SURFACE.y + WALL_SURFACE.height - WALL_CENTER_Y
    );
    for (let iteration = 0; iteration < 32; iteration += 1) {
      const scale = (low + high) / 2;
      const extent = MAX_LINKAGE_REACH * scale + getWallPadding(scale);
      if (extent <= availableWidth && extent <= availableHeight) low = scale;
      else high = scale;
    }
    return low;
  }
  const MAX_SAFE_PROJECTION_SCALE = findMaximumSafeProjectionScale();
  const angleDifference = (from, to) =>
    Math.atan2(Math.sin(to - from), Math.cos(to - from));

  function approachAngle(current, target, maximumStep) {
    const difference = angleDifference(current, target);
    return current + clamp(difference, -maximumStep, maximumStep);
  }

  function getRetrogradeArmStates(time) {
    return retrogradePlanets.map((planet) => {
      const period = planet.forwardDuration + planet.forwardDwell +
        planet.retrogradeDuration + planet.retrogradeDwell;
      const cycleTime = (time + planet.phaseOffset) % period;
      let angle;
      let phase;
      let progress;
      let dwellEndpoint = null;
      let phaseRemaining;

      if (cycleTime < planet.forwardDuration) {
        phase = "forward";
        progress = cycleTime / planet.forwardDuration;
        phaseRemaining = planet.forwardDuration - cycleTime;
        const eased = progress * progress * (3 - 2 * progress);
        angle = planet.baseAngle + planet.sweepAngle * eased;
      } else if (cycleTime < planet.forwardDuration + planet.forwardDwell) {
        phase = "dwell";
        dwellEndpoint = "outer";
        const dwellTime = cycleTime - planet.forwardDuration;
        phaseRemaining = planet.forwardDwell - dwellTime;
        angle = planet.baseAngle + planet.sweepAngle;
      } else if (cycleTime < planet.forwardDuration + planet.forwardDwell + planet.retrogradeDuration) {
        phase = "retrograde";
        const retrogradeTime = cycleTime - planet.forwardDuration - planet.forwardDwell;
        progress = retrogradeTime / planet.retrogradeDuration;
        phaseRemaining = planet.retrogradeDuration - retrogradeTime;
        const eased = progress * progress * (3 - 2 * progress);
        angle = planet.baseAngle + planet.sweepAngle * (1 - eased);
      } else {
        phase = "dwell";
        dwellEndpoint = "base";
        const dwellTime = cycleTime - planet.forwardDuration - planet.forwardDwell -
          planet.retrogradeDuration;
        phaseRemaining = planet.retrogradeDwell - dwellTime;
        angle = planet.baseAngle;
      }

      return {
        ...planet,
        angle,
        phase,
        phaseRemaining,
        telegraph: phase === "dwell" && dwellEndpoint === "outer",
        tip: {
          x: planet.anchor.x + Math.cos(angle) * planet.armLength,
          y: planet.anchor.y + Math.sin(angle) * planet.armLength
        }
      };
    });
  }

  function computeLinkageJointPositions({
    originX,
    originY,
    primaryAngle,
    secondaryRelativeAngle,
    primaryLength,
    secondaryLength
  }) {
    if (
      ![originX, originY, primaryAngle, secondaryRelativeAngle, primaryLength, secondaryLength]
        .every(Number.isFinite)
    ) {
      throw new RangeError("Linkage positions require finite coordinates, angles, and lengths.");
    }
    const x1 = originX + Math.cos(primaryAngle) * primaryLength;
    const y1 = originY + Math.sin(primaryAngle) * primaryLength;
    // The secondary joint angle is relative, so add it to get its world-space bearing.
    const endAngle = primaryAngle + secondaryRelativeAngle;
    const x2 = x1 + Math.cos(endAngle) * secondaryLength;
    const y2 = y1 + Math.sin(endAngle) * secondaryLength;

    return {
      hub: { x: originX, y: originY },
      primaryTip: { x: x1, y: y1 },
      endEffector: { x: x2, y: y2 },
      x1,
      y1,
      x2,
      y2
    };
  }

  function mapMiniatureToProjection(
    localX,
    localY,
    scaleFactor = gameState.scaleFactor,
    offset = gameState.projectionOffset
  ) {
    if (!Number.isFinite(localX) || !Number.isFinite(localY) ||
        !Number.isFinite(scaleFactor) || scaleFactor <= 0 ||
        !offset || !Number.isFinite(offset.x) || !Number.isFinite(offset.y)) {
      throw new RangeError("Projection coordinates, scale, and offset must be finite; scale must be positive.");
    }

    // Convert the miniature nib into wall space around its center, preserving the configured offset.
    return {
      x: WALL_CENTER_X + offset.x + localX * scaleFactor,
      y: WALL_CENTER_Y + offset.y + localY * scaleFactor
    };
  }

  function setProjectionSettings({ scaleFactor, offsetX = 0, offsetY = 0 }) {
    if (!Number.isFinite(scaleFactor) || scaleFactor <= 0 ||
        !Number.isFinite(offsetX) || !Number.isFinite(offsetY)) {
      throw new RangeError("Projection scale must be positive and offsets must be finite.");
    }
    const safeScale = clamp(scaleFactor, 0.1, MAX_SAFE_PROJECTION_SCALE);
    const padding = getWallPadding(safeScale);
    const maxOffsetX = Math.max(
      0,
      Math.min(
        WALL_CENTER_X - WALL_SURFACE.x,
        WALL_SURFACE.x + WALL_SURFACE.width - WALL_CENTER_X
      ) - padding - MAX_LINKAGE_REACH * safeScale
    );
    const maxOffsetY = Math.max(
      0,
      Math.min(
        WALL_CENTER_Y - WALL_SURFACE.y,
        WALL_SURFACE.y + WALL_SURFACE.height - WALL_CENTER_Y
      ) - padding - MAX_LINKAGE_REACH * safeScale
    );
    gameState.scaleFactor = safeScale;
    gameState.projectionOffset = {
      x: clamp(offsetX, -maxOffsetX, maxOffsetX),
      y: clamp(offsetY, -maxOffsetY, maxOffsetY)
    };
  }

  window.OrreryPantograph = Object.freeze({
    computeLinkageJointPositions,
    mapMiniatureToProjection,
    setProjectionSettings,
    getValidationState: () => ({
      level: gameState.level,
      coverage: gameState.coverage,
      laneCoverage: { ...gameState.laneCoverage },
      activeLane: gameState.activeLane,
      integrity: gameState.integrity,
      offTrackError: gameState.offTrackError,
      pinCollision: gameState.pinCollision,
      wallCollision: gameState.wallCollision,
      retrogradeCollision: gameState.retrogradeCollision,
      retrogradeSlip: gameState.retrogradeSlip,
      coveredCheckpoints: gameState.level === 1
        ? gameState.coveredCheckpointCount
        : gameState.laneCheckpointHits[gameState.activeLane].filter(Boolean).length,
      totalCheckpoints: gameState.level === 1
        ? targetCheckpoints.length
        : laneCheckpoints[gameState.activeLane].length
    }),
    getTideState: () => ({
      phase: gameState.tidePhase,
      direction: gameState.currentDirection,
      strength: gameState.currentStrength,
      torque: gameState.currentTorque,
      secondsToReversal: gameState.tideTimeRemaining,
      warning: gameState.tideWarning,
      angularVelocity: gameState.secondaryAngularVelocity
    }),
    getProjectionSettings: () => ({
      scaleFactor: gameState.scaleFactor,
      offset: { ...gameState.projectionOffset }
    })
  });

  // TIDE
  function updateTideState(tideConfig) {
    const tideLength = tideConfig.interval;
    const tideCycle = gameState.levelTime / tideLength;
    const cycleNumber = Math.floor(tideCycle);
    const progress = tideCycle - cycleNumber;
    gameState.tideProgress = progress;
    gameState.tideDuration = tideLength;
    gameState.tidePhase = cycleNumber % 2 === 0 ? "ebb" : "flood";
    gameState.currentDirection = gameState.tidePhase === "ebb" ? 1 : -1;
    gameState.tideTimeRemaining = Math.max(0, tideLength * (1 - progress));
    gameState.tideWarning = gameState.tideTimeRemaining <= tideConfig.warning;
    const warningFade = gameState.tideWarning
      ? clamp(gameState.tideTimeRemaining / tideConfig.warning, 0, 1)
      : 1;
    gameState.currentStrength = clamp(
      Math.sin(Math.PI * progress) * warningFade,
      0,
      1
    );
    gameState.currentTorque = gameState.currentDirection *
      tideConfig.maxTorque * gameState.currentStrength;
  }

  // LEVELS
  const getLevelConfig = () => gameState.level === 1 ? CONFIG.level1 : CONFIG.level2;
  const getPathTolerance = () => getLevelConfig().pathTolerancePixels;
  const getCoverageGoal = () => getLevelConfig().coverageGoal;

  function startGame(level = 1) {
    if (level !== 1 && level !== 2) {
      throw new RangeError("Level must be 1 or 2.");
    }
    gameState.mode = "playing";
    gameState.level = level;
    gameState.elapsedTime = 0;
    gameState.endReason = null;
    gameState.finalStats = null;
    gameState.collisionCount = 0;
    gameState.levelTime = 0;
    gameState.tidePhase = "ebb";
    gameState.tideProgress = 0;
    gameState.tideDuration = level === 1
      ? CONFIG.level1.tide.interval
      : CONFIG.level2.tide.interval;
    gameState.tideTimeRemaining = gameState.tideDuration;
    gameState.tideWarning = false;
    gameState.retrogradeWarning = false;
    gameState.retrogradeWarningTime = 0;
    gameState.currentDirection = 1;
    gameState.currentStrength = 0;
    gameState.currentTorque = 0;
    gameState.stability = getLevelConfig().initialStability;
    gameState.playerAngle = -Math.PI / 2;
    gameState.targetAngle = -Math.PI / 2;
    gameState.secondaryAngle = Math.PI;
    gameState.secondaryAngularVelocity = 0;
    gameState.coverage = 0;
    gameState.laneCoverage = { A: 0, B: 0 };
    gameState.laneCheckpointHits.A.fill(false);
    gameState.laneCheckpointHits.B.fill(false);
    gameState.activeLane = "A";
    gameState.integrity = 1;
    gameState.offTrackError = 0;
    gameState.pinCollision = false;
    gameState.wallCollision = false;
    gameState.retrogradeCollision = false;
    gameState.retrogradeFlash = 0;
    gameState.retrogradeSlip = 0;
    gameState.collisionFlash = 0;
    gameState.screenShakeTime = 0;
    gameState.screenShakeMagnitude = 0;
    gameState.hitStopRemaining = 0;
    gameState.coveredCheckpointCount = 0;
    gameState.checkpointHits.fill(false);
    gameState.pinContacts.fill(false);
    gameState.screenShakeDuration = 0.24;
    gameState.visualIntegrity = 1;
    gameState.accuracySparkCooldown = 0;
    gameState.sparkParticles.length = 0;
    gameState.visualTime = 0;
    gameState.tutorialStep = 0;
    gameState.tutorialStepStartedAt = 0;
    gameState.retrogradeAngles = getRetrogradeArmStates(0).map((planet) => planet.angle);
    gameState.retrogradeContacts.fill(false);
    gameState.retrogradeCooldowns.fill(0);
    gameState.pointerAngle = gameState.playerAngle;
    clearControls();
    tracePoints.length = 0;
    canvas.focus();
  }

  function finishRun(mode, reason) {
    if (gameState.mode !== "playing" || (mode !== "win" && mode !== "lose")) return;
    gameState.mode = mode;
    gameState.endReason = reason;
    gameState.finalStats = {
      coverage: gameState.coverage,
      laneCoverage: { ...gameState.laneCoverage },
      elapsedTime: gameState.elapsedTime,
      collisions: gameState.collisionCount,
      integrity: gameState.integrity,
      offTrackError: gameState.offTrackError,
      level: gameState.level
    };
    clearControls();
  }

  function update(dt) {
    gameState.visualTime += dt;
    updateVisualEffects(dt);
    if (gameState.mode !== "playing") {
      if (gameState.mode === "title") {
        gameState.playerAngle += 0.12 * dt;
        gameState.secondaryAngle += 0.18 * dt;
      }
      return;
    }

    if (gameState.hitStopRemaining > 0) {
      gameState.hitStopRemaining = Math.max(0, gameState.hitStopRemaining - dt);
      return;
    }

    const previousPlayerAngle = gameState.playerAngle;
    const previousSecondaryAngle = gameState.secondaryAngle;
    gameState.retrogradeSlip = Math.max(0, gameState.retrogradeSlip - dt);
    gameState.retrogradeCooldowns = gameState.retrogradeCooldowns.map(
      (cooldown) => Math.max(0, cooldown - dt)
    );

    gameState.elapsedTime += dt;
    gameState.levelTime += dt;

    const levelConfig = getLevelConfig();
    const tideConfig = levelConfig.tide;
    updateTideState(tideConfig);

    if (gameState.level === 1) {
      const previousTutorialStep = gameState.tutorialStep;
      if (
        gameState.tutorialStep === 0 &&
        gameState.levelTime >= CONFIG.level1.alignmentCalloutAt
      ) {
        gameState.tutorialStep = 1;
      } else if (gameState.tutorialStep === 1 && gameState.tideWarning) {
        gameState.tutorialStep = 2;
      } else if (
        gameState.tutorialStep === 2 &&
        gameState.tidePhase === "flood" &&
        gameState.tideProgress >= 0.25
      ) {
        gameState.tutorialStep = 3;
      }
      if (gameState.tutorialStep !== previousTutorialStep) {
        gameState.tutorialStepStartedAt = gameState.levelTime;
      }
    }

    const direction = gameState.currentDirection;
    const targetSpeed = levelConfig.targetAngularSpeed;
    const slipMultiplier = gameState.retrogradeSlip > 0
      ? CONFIG.controls.retrogradeSlipMultiplier
      : 1;
    const precisionMultiplier = (
      gameState.fineHeld
        ? CONFIG.controls.fineMultiplier
        : gameState.boostHeld ? CONFIG.controls.boostMultiplier : 1
    ) * slipMultiplier;
    if (!gameState.clutchHeld) {
      gameState.targetAngle += direction * targetSpeed * dt;
      gameState.secondaryAngularVelocity += (
        gameState.currentTorque - tideConfig.damping * gameState.secondaryAngularVelocity
      ) * dt;
      const maxTideDrift = tideConfig.maxDrift;
      gameState.secondaryAngularVelocity = clamp(gameState.secondaryAngularVelocity, -maxTideDrift, maxTideDrift);
      gameState.secondaryAngle += gameState.secondaryAngularVelocity * dt;
    } else {
      gameState.secondaryAngularVelocity = 0;
    }

    const primaryInput = Number(gameState.rightHeld) - Number(gameState.leftHeld);
    const secondaryInput = Number(gameState.downHeld) - Number(gameState.upHeld);
    if (gameState.pointerSteering) {
      gameState.playerAngle = approachAngle(
        gameState.playerAngle,
        gameState.pointerAngle,
        CONFIG.controls.pointerAngularSpeed * precisionMultiplier * dt
      );
    } else if (primaryInput !== 0) {
      gameState.playerAngle += primaryInput *
        levelConfig.primaryAngularSpeed * precisionMultiplier * dt;
    }
    if (secondaryInput !== 0) {
      gameState.secondaryAngle += secondaryInput *
        levelConfig.secondaryAngularSpeed * precisionMultiplier * dt;
    }

    if (gameState.level > 1) {
      const retrogradeArms = getRetrogradeArmStates(gameState.levelTime);
      const warningArms = retrogradeArms.filter((planet) => planet.telegraph);
      gameState.retrogradeWarning = warningArms.length > 0;
      gameState.retrogradeWarningTime = warningArms.length > 0
        ? Math.min(...warningArms.map((planet) => planet.phaseRemaining))
        : 0;
      updateRetrogradeCollisions(
        previousPlayerAngle,
        previousSecondaryAngle,
        getPlayerLinkagePositions(0, 0),
        retrogradeArms
      );
    } else {
      gameState.retrogradeCollision = false;
      gameState.retrogradeWarning = false;
      gameState.retrogradeWarningTime = 0;
    }

    const error = Math.abs(angleDifference(gameState.playerAngle, gameState.targetAngle));
    const tolerance = levelConfig.stabilityErrorThreshold;
    if (gameState.level > 1 && gameState.stability > 0) {
      if (error <= tolerance) {
        gameState.stability += CONFIG.penalties.stabilityRecovery * dt;
      } else if (error > CONFIG.penalties.stabilityErrorThreshold) {
        gameState.stability -= CONFIG.penalties.stabilityMajorLoss * dt;
      } else {
        gameState.stability -= CONFIG.penalties.stabilityMinorLoss * dt;
      }
      gameState.stability = clamp(gameState.stability, 0, 1);
    }

    const linkage = getPlayerLinkagePositions(0, 0);
    for (const point of tracePoints) point.age += dt;
    while (
      tracePoints.length > 0 &&
      tracePoints[0].age >= CONFIG.traceLifetimeSeconds
    ) {
      tracePoints.shift();
    }
    tracePoints.push({ x: linkage.x2, y: linkage.y2, age: 0 });
    if (tracePoints.length > 180) tracePoints.shift();
    updatePathValidation(dt, linkage, previousPlayerAngle, previousSecondaryAngle);

    if (gameState.integrity <= 0) {
      finishRun("lose", "integrity");
    } else if (gameState.stability <= 0) {
      finishRun("lose", "stability");
    } else if (gameState.level > 1 &&
      gameState.offTrackError >= CONFIG.hazards.maxOffTrackError) {
      finishRun("lose", "error");
    } else if (gameState.collisionCount > CONFIG.hazards.maxCollisions) {
      finishRun("lose", "hazards");
    } else if (
      gameState.level === 1 &&
      gameState.tutorialStep === 3 &&
      gameState.levelTime - gameState.tutorialStepStartedAt >=
        CONFIG.level1.practiceWindow &&
      gameState.coverage >= CONFIG.level1.coverageGoal &&
      gameState.offTrackError <= CONFIG.level1.pathTolerancePixels
    ) {
      finishRun("win", "coverage");
    } else if (
      gameState.level > 1 &&
      gameState.coverage >= CONFIG.level2.coverageGoal &&
      gameState.laneCoverage.A >= CONFIG.level2.laneCoverageGoal &&
      gameState.laneCoverage.B >= CONFIG.level2.laneCoverageGoal &&
      gameState.offTrackError <= getPathTolerance() &&
      gameState.elapsedTime <= CONFIG.runTimeLimit
    ) {
      finishRun("win", "coverage");
    } else if (gameState.elapsedTime >= CONFIG.runTimeLimit) {
      const lanesIncomplete = gameState.level > 1 && (
        gameState.laneCoverage.A < CONFIG.level2.laneCoverageGoal ||
        gameState.laneCoverage.B < CONFIG.level2.laneCoverageGoal
      );
      const reason = gameState.coverage < CONFIG.level2.coverageGoal || lanesIncomplete
        ? "coverage"
        : "accuracy";
      finishRun("lose", reason);
    } else if (gameState.level === 1 && gameState.levelTime >= CONFIG.level1.duration) {
      finishRun("lose", "time");
    }
  }

  function advanceToLevelTwo() {
    if (
      gameState.level !== 1 ||
      (gameState.mode !== "playing" && gameState.mode !== "win")
    ) return;
    gameState.mode = "playing";
    gameState.level = 2;
    gameState.endReason = null;
    gameState.finalStats = null;
    gameState.levelTime = 0;
    gameState.coverage = 0;
    gameState.coveredCheckpointCount = 0;
    gameState.checkpointHits.fill(false);
    gameState.laneCoverage = { A: 0, B: 0 };
    gameState.laneCheckpointHits.A.fill(false);
    gameState.laneCheckpointHits.B.fill(false);
    gameState.activeLane = "A";
    tracePoints.length = 0;
    gameState.tidePhase = "ebb";
    gameState.tideProgress = 0;
    gameState.tideDuration = CONFIG.level2.tide.interval;
    gameState.tideTimeRemaining = CONFIG.level2.tide.interval;
    gameState.tideWarning = false;
    gameState.retrogradeWarning = false;
    gameState.retrogradeWarningTime = 0;
    gameState.currentDirection = 1;
    gameState.currentStrength = 0;
    gameState.currentTorque = 0;
    gameState.secondaryAngularVelocity = 0;
    gameState.stability = clamp(
      gameState.stability + CONFIG.level2.transitionStabilityBonus,
      0,
      1
    );
    gameState.retrogradeFlash = 0;
    gameState.retrogradeSlip = 0;
    gameState.collisionFlash = 0;
    gameState.screenShakeTime = 0;
    gameState.screenShakeMagnitude = 0;
    gameState.hitStopRemaining = 0;
    gameState.sparkParticles.length = 0;
    gameState.tutorialStep = 0;
    gameState.tutorialStepStartedAt = 0;
    gameState.retrogradeAngles = getRetrogradeArmStates(gameState.levelTime)
      .map((planet) => planet.angle);
    gameState.retrogradeContacts.fill(false);
    gameState.retrogradeCooldowns.fill(0);
    gameState.pinContacts.fill(false);
    gameState.retrogradeCollision = false;
    gameState.pinCollision = false;
    gameState.wallCollision = false;
    clearControls();
  }

  // COLLISIONS
  function updateVisualEffects(dt) {
    gameState.retrogradeFlash = Math.max(0, gameState.retrogradeFlash - dt);
    gameState.collisionFlash = Math.max(0, gameState.collisionFlash - dt);
    gameState.screenShakeTime = Math.max(0, gameState.screenShakeTime - dt);
    if (gameState.screenShakeTime === 0) gameState.screenShakeMagnitude = 0;
    gameState.accuracySparkCooldown = Math.max(0, gameState.accuracySparkCooldown - dt);
    gameState.visualIntegrity += (gameState.integrity - gameState.visualIntegrity) *
      (1 - Math.exp(-dt * 5));

    for (const spark of gameState.sparkParticles) {
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vy += 14 * dt;
      spark.life -= dt;
    }
    gameState.sparkParticles = gameState.sparkParticles.filter((spark) => spark.life > 0);
  }

  function spawnSparkBurst(x, y, impact = false) {
    const particleCount = impact ? 8 : 5;
    for (let index = 0; index < particleCount; index += 1) {
      const angle = (index / particleCount) * TAU + gameState.visualTime * 0.7;
      const speed = (impact ? 32 : 20) + (index % 3) * 5;
      const life = (impact ? 0.3 : 0.22) + (index % 3) * 0.035;
      gameState.sparkParticles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        radius: impact ? 1.7 : 1.25,
        color: impact
          ? index % 2 === 0 ? "#ff9278" : "#f0c17c"
          : index % 2 === 0 ? "#9ce9e8" : "#e8ce8e"
      });
    }
    if (gameState.sparkParticles.length > 96) {
      gameState.sparkParticles.splice(0, gameState.sparkParticles.length - 96);
    }
  }

  function triggerCollisionFeedback(x, y, strong) {
    const alreadyShaking = gameState.screenShakeTime > 0;
    const duration = strong ? 0.24 : 0.17;
    gameState.collisionFlash = Math.max(gameState.collisionFlash, strong ? 0.48 : 0.34);
    gameState.screenShakeDuration = Math.max(alreadyShaking ? gameState.screenShakeTime : 0, duration);
    gameState.screenShakeTime = Math.max(gameState.screenShakeTime, duration);
    gameState.screenShakeMagnitude = Math.max(alreadyShaking ? gameState.screenShakeMagnitude : 0, strong ? 3.2 : 1.8);
    gameState.hitStopRemaining = Math.max(gameState.hitStopRemaining, strong ? 0.06 : 0.035);
    gameState.accuracySparkCooldown = Math.max(gameState.accuracySparkCooldown, 0.12);
    spawnSparkBurst(x, y, true);
  }

  function pointToSegmentDistanceSquared(point, start, end) {
    const segmentX = end.x - start.x;
    const segmentY = end.y - start.y;
    const lengthSquared = segmentX * segmentX + segmentY * segmentY;
    const projection = lengthSquared === 0
      ? 0
      : clamp(((point.x - start.x) * segmentX + (point.y - start.y) * segmentY) / lengthSquared, 0, 1);
    const nearestX = start.x + segmentX * projection;
    const nearestY = start.y + segmentY * projection;
    const deltaX = point.x - nearestX;
    const deltaY = point.y - nearestY;
    return deltaX * deltaX + deltaY * deltaY;
  }

  function orientation(a, b, c) {
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  }

  function segmentsIntersect(a, b, c, d) {
    const abC = orientation(a, b, c);
    const abD = orientation(a, b, d);
    const cdA = orientation(c, d, a);
    const cdB = orientation(c, d, b);
    const epsilon = 1e-9;
    if (((abC > epsilon && abD < -epsilon) || (abC < -epsilon && abD > epsilon)) &&
        ((cdA > epsilon && cdB < -epsilon) || (cdA < -epsilon && cdB > epsilon))) {
      return true;
    }
    return (
      Math.abs(abC) <= epsilon && pointToSegmentDistanceSquared(c, a, b) <= epsilon ||
      Math.abs(abD) <= epsilon && pointToSegmentDistanceSquared(d, a, b) <= epsilon ||
      Math.abs(cdA) <= epsilon && pointToSegmentDistanceSquared(a, c, d) <= epsilon ||
      Math.abs(cdB) <= epsilon && pointToSegmentDistanceSquared(b, c, d) <= epsilon
    );
  }

  function segmentsWithinDistance(a, b, c, d, distance) {
    if (segmentsIntersect(a, b, c, d)) return true;
    const distanceSquared = distance * distance;
    return Math.min(
      pointToSegmentDistanceSquared(a, c, d),
      pointToSegmentDistanceSquared(b, c, d),
      pointToSegmentDistanceSquared(c, a, b),
      pointToSegmentDistanceSquared(d, a, b)
    ) <= distanceSquared;
  }

  function updateRetrogradeCollisions(previousPlayerAngle, previousSecondaryAngle, linkage, planets) {
    let anyContact = false;

    for (let index = 0; index < planets.length; index += 1) {
      const planet = planets[index];
      const previousAngle = gameState.retrogradeAngles[index] ?? planet.angle;
      const angleDelta = planet.angle - previousAngle;
      const playerAngleDelta = angleDifference(previousPlayerAngle, gameState.playerAngle);
      const secondaryAngleDelta = angleDifference(previousSecondaryAngle, gameState.secondaryAngle);
      const samples = Math.max(
        2,
        Math.ceil(Math.max(
          Math.abs(angleDelta),
          Math.abs(playerAngleDelta),
          Math.abs(secondaryAngleDelta)
        ) / CONFIG.hazards.retrograde.sampleAngleStep)
      );
      let contact = false;

      // Check intermediate poses of both mechanisms so fast sweeps cannot tunnel through a link.
      for (let sample = 0; sample <= samples && !contact; sample += 1) {
        const progress = sample / samples;
        const playerAtSample = computeLinkageJointPositions({
          originX: 0,
          originY: 0,
          primaryAngle: previousPlayerAngle + playerAngleDelta * progress,
          secondaryRelativeAngle: previousSecondaryAngle + secondaryAngleDelta * progress,
          primaryLength: PRIMARY_ARM_LENGTH,
          secondaryLength: SECONDARY_ARM_LENGTH
        });
        const playerSegments = [
          [{ x: 0, y: 0 }, { x: playerAtSample.x1, y: playerAtSample.y1 }],
          [{ x: playerAtSample.x1, y: playerAtSample.y1 }, { x: playerAtSample.x2, y: playerAtSample.y2 }]
        ];
        const angle = previousAngle + angleDelta * progress;
        const tip = {
          x: planet.anchor.x + Math.cos(angle) * planet.armLength,
          y: planet.anchor.y + Math.sin(angle) * planet.armLength
        };
        for (const [start, end] of playerSegments) {
          const pivotReach = planet.pivotRadius + CONFIG.hazards.retrograde.pivotClearance;
          const gearReach = planet.gearRadius + CONFIG.hazards.retrograde.gearClearance;
          if (
            pointToSegmentDistanceSquared(planet.anchor, start, end) <= pivotReach * pivotReach ||
            pointToSegmentDistanceSquared(tip, start, end) <= gearReach * gearReach ||
            segmentsWithinDistance(
              start,
              end,
              planet.anchor,
              tip,
              CONFIG.hazards.retrograde.armClearance
            )
          ) {
            contact = true;
            break;
          }
        }
      }

      if (contact && !gameState.retrogradeContacts[index] && gameState.retrogradeCooldowns[index] <= 0) {
        const armX = planet.tip.x - planet.anchor.x;
        const armY = planet.tip.y - planet.anchor.y;
        const nibX = linkage.x2 - planet.anchor.x;
        const nibY = linkage.y2 - planet.anchor.y;
        const cross = armX * nibY - armY * nibX;
        const impulseDirection = Math.sign(cross) || (index === 0 ? 1 : -1);
        gameState.integrity -= CONFIG.penalties.retrogradeIntegrityLoss;
        gameState.stability -= CONFIG.penalties.retrogradeStabilityLoss;
        gameState.collisionCount += 1;
        gameState.playerAngle += impulseDirection *
          CONFIG.penalties.retrogradePrimaryImpulse;
        gameState.secondaryAngle -= impulseDirection *
          CONFIG.penalties.retrogradeSecondaryImpulse;
        gameState.secondaryAngularVelocity = clamp(
          gameState.secondaryAngularVelocity +
            impulseDirection * CONFIG.penalties.retrogradeDriftImpulse,
          -getLevelConfig().tide.maxDrift,
          getLevelConfig().tide.maxDrift
        );
        gameState.retrogradeSlip = CONFIG.penalties.retrogradeSlipSeconds;
        gameState.retrogradeFlash = 0.62;
        gameState.retrogradeCooldowns[index] = CONFIG.penalties.retrogradeCooldownSeconds;
        triggerCollisionFeedback(linkage.x2, linkage.y2, true);
      }

      gameState.retrogradeContacts[index] = contact;
      gameState.retrogradeAngles[index] = planet.angle;
      anyContact = anyContact || contact;
    }

    gameState.retrogradeCollision = anyContact;
    gameState.stability = clamp(gameState.stability, 0, 1);
  }

  function distanceToTargetPath(x, y) {
    let minimumSquaredDistance = Infinity;
    for (let index = 0; index < targetPath.length - 1; index += 1) {
      const start = targetPath[index];
      const end = targetPath[index + 1];
      const segmentX = end.x - start.x;
      const segmentY = end.y - start.y;
      const lengthSquared = segmentX * segmentX + segmentY * segmentY;
      const projection = lengthSquared === 0
        ? 0
        : clamp(((x - start.x) * segmentX + (y - start.y) * segmentY) / lengthSquared, 0, 1);
      const nearestX = start.x + segmentX * projection;
      const nearestY = start.y + segmentY * projection;
      const deltaX = x - nearestX;
      const deltaY = y - nearestY;
      minimumSquaredDistance = Math.min(
        minimumSquaredDistance,
        deltaX * deltaX + deltaY * deltaY
      );
    }
    return Math.sqrt(minimumSquaredDistance);
  }

  function getNibSweep(previousPlayerAngle, previousSecondaryAngle, linkage) {
    const playerDelta = angleDifference(previousPlayerAngle, gameState.playerAngle);
    const secondaryDelta = angleDifference(previousSecondaryAngle, gameState.secondaryAngle);
    const sampleCount = Math.max(
      1,
      Math.ceil(Math.max(Math.abs(playerDelta), Math.abs(secondaryDelta)) /
        CONFIG.hazards.retrograde.sampleAngleStep)
    );
    const samples = [];
    for (let index = 0; index <= sampleCount; index += 1) {
      const progress = index / sampleCount;
      const pose = computeLinkageJointPositions({
        originX: 0,
        originY: 0,
        primaryAngle: previousPlayerAngle + playerDelta * progress,
        secondaryRelativeAngle: previousSecondaryAngle + secondaryDelta * progress,
        primaryLength: PRIMARY_ARM_LENGTH,
        secondaryLength: SECONDARY_ARM_LENGTH
      });
      samples.push({ x: pose.x2, y: pose.y2 });
    }
    if (samples.length > 0) {
      samples[samples.length - 1] = { x: linkage.x2, y: linkage.y2 };
    }
    return samples;
  }

  function sweptPathWithinDistanceSquared(point, samples, distanceSquared) {
    for (let index = 1; index < samples.length; index += 1) {
      if (pointToSegmentDistanceSquared(point, samples[index - 1], samples[index]) <= distanceSquared) {
        return true;
      }
    }
    return samples.length === 1 &&
      pointToSegmentDistanceSquared(point, samples[0], samples[0]) <= distanceSquared;
  }

  function updatePathValidation(dt, linkage, previousPlayerAngle, previousSecondaryAngle) {
    const localTolerance = getPathTolerance() / gameState.scaleFactor;
    const toleranceSquared = localTolerance * localTolerance;
    const nibSweep = getNibSweep(previousPlayerAngle, previousSecondaryAngle, linkage);
    if (gameState.level === 1) {
      for (let index = 0; index < targetCheckpoints.length; index += 1) {
        if (gameState.checkpointHits[index]) continue;
        const checkpoint = targetCheckpoints[index];
        if (sweptPathWithinDistanceSquared(checkpoint, nibSweep, toleranceSquared)) {
          gameState.checkpointHits[index] = true;
          gameState.coveredCheckpointCount += 1;
        }
      }
      gameState.coverage = (gameState.coveredCheckpointCount / targetCheckpoints.length) * 100;
    } else {
      const lane = gameState.activeLane;
      const checkpoints = laneCheckpoints[lane];
      const hits = gameState.laneCheckpointHits[lane];
      for (let index = 0; index < checkpoints.length; index += 1) {
        if (hits[index]) continue;
        const checkpoint = checkpoints[index];
        if (sweptPathWithinDistanceSquared(checkpoint, nibSweep, toleranceSquared)) hits[index] = true;
      }
      gameState.laneCoverage[lane] = (hits.filter(Boolean).length / checkpoints.length) * 100;
      gameState.coverage = (gameState.laneCoverage.A + gameState.laneCoverage.B) / 2;
    }
    gameState.offTrackError = distanceToTargetPath(linkage.x2, linkage.y2) * gameState.scaleFactor;

    let pinCollision = false;
    let newPinContacts = 0;
    if (gameState.level > 1) {
      for (let index = 0; index < obstaclePins.length; index += 1) {
        const pin = obstaclePins[index];
        const contact = sweptPathWithinDistanceSquared(
          pin,
          nibSweep,
          pin.radius * pin.radius
        );
        if (contact && !gameState.pinContacts[index]) {
          gameState.integrity -= CONFIG.penalties.pinIntegrityLoss;
          newPinContacts += 1;
        }
        gameState.pinContacts[index] = contact;
        pinCollision = pinCollision || contact;
      }
    } else {
      gameState.pinContacts.fill(false);
    }
    gameState.pinCollision = pinCollision;

    const wallPadding = getWallPadding();
    const wallCollision = nibSweep.some((point) =>
      isOutsideWall(mapMiniatureToProjection(point.x, point.y), wallPadding)
    );
    const newWallContact = wallCollision && !gameState.wallCollision;
    if (newWallContact) {
      gameState.integrity -= CONFIG.penalties.wallIntegrityLoss;
      gameState.collisionCount += 1;
    }
    gameState.wallCollision = wallCollision;
    if (newPinContacts > 0) gameState.collisionCount += newPinContacts;
    if (newPinContacts > 0 || newWallContact) {
      triggerCollisionFeedback(linkage.x2, linkage.y2, false);
    }

    if (pinCollision) {
      gameState.integrity -= CONFIG.penalties.pinContactDrainPerSecond * dt;
    }
    if (wallCollision) {
      gameState.integrity -= CONFIG.penalties.wallContactDrainPerSecond * dt;
    }
    if (gameState.offTrackError > getPathTolerance()) {
      if (gameState.level > 1) {
        const severity = clamp(
          (gameState.offTrackError - getPathTolerance()) /
            CONFIG.penalties.offTrackSeverityDistance,
          0,
          1
        );
        gameState.integrity -= (
          CONFIG.penalties.offTrackBaseDrainPerSecond +
          severity * CONFIG.penalties.offTrackSeverityDrainPerSecond
        ) * dt;
      }
    } else if (!pinCollision && !wallCollision && gameState.integrity > 0) {
      gameState.integrity += CONFIG.penalties.integrityRecoveryPerSecond * dt;
    }
    gameState.integrity = clamp(gameState.integrity, 0, 1);
    if (
      gameState.offTrackError <= getPathTolerance() &&
      gameState.accuracySparkCooldown <= 0
    ) {
      spawnSparkBurst(linkage.x2, linkage.y2);
      gameState.accuracySparkCooldown = 0.22;
    }
  }

  // RENDER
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

  function drawNumericText(text, x, y, size, color, weight = 400, align = "left") {
    ctx.font = `${weight} ${size}px "Consolas", "Courier New", monospace`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }

  function drawHudPanel(x, y, width, height, borderColor = "rgba(196, 163, 105, 0.4)") {
    roundedRect(x, y, width, height, 5);
    ctx.fillStyle = "rgba(5, 12, 19, 0.78)";
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.stroke();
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
    ctx.fillStyle = "rgba(5, 11, 18, 0.8)";
    ctx.fillRect(0, 0, WIDTH, 70);
    ctx.strokeStyle = "rgba(196, 163, 105, 0.48)";
    ctx.beginPath();
    ctx.moveTo(24, 69.5);
    ctx.lineTo(WIDTH - 24, 69.5);
    ctx.stroke();

    ctx.fillStyle = "#c3a46b";
    ctx.fillRect(31, 23, 2, 25);
    drawText("ORRERY  /  PANTOGRAPH", 45, 30, 13, "#e1d5bc", 600);
    drawText("TIDAL ALIGNMENT INSTRUMENT", 45, 49, 9, "#71818b", 500);
    if (gameState.mode === "title") return;

    drawHudPanel(253, 13, 105, 44, "rgba(214, 180, 119, 0.55)");
    drawHudPanel(369, 8, 157, 55, "rgba(118, 208, 202, 0.4)");
    drawHudPanel(532, 8, 284, 55, "rgba(214, 185, 121, 0.4)");
    drawHudPanel(832, 8, 100, 55, "rgba(214, 180, 119, 0.4)");
    drawText(
      gameState.mode === "title"
        ? "LEVEL SELECT"
        : `LEVEL 0${gameState.level}`,
      305,
      27,
      10,
      "#e4d4b1",
      700,
      "center"
    );
    drawText(
      gameState.mode === "title"
        ? "TUTORIAL  /  CHALLENGE"
        : gameState.level === 1 ? "TUTORIAL ROOM" : `ACTIVE LANE ${gameState.activeLane}`,
      305,
      44,
      7,
      "#99a8a6",
      600,
      "center"
    );

    const tideColor = gameState.tideWarning
      ? "#ffae7d"
      : gameState.tidePhase === "ebb" ? "#76d0ca" : "#e1b66f";
    const tideDirection = gameState.tidePhase === "ebb" ? "EBB → FLOOD" : "FLOOD → EBB";
    drawText("TIDE CURRENT", 378, 17, 8, "#829498", 600);
    drawText(tideDirection, 378, 32, 9, tideColor, 700);
    drawNumericText(`${gameState.tideTimeRemaining.toFixed(1)}s`, 515, 32, 10, tideColor, 700, "right");
    roundedRect(378, 43, 137, 4, 2);
    ctx.fillStyle = "rgba(159, 177, 170, 0.16)";
    ctx.fill();
    roundedRect(
      378,
      43,
      137 * clamp(gameState.tideTimeRemaining / gameState.tideDuration, 0, 1),
      4,
      2
    );
    ctx.fillStyle = tideColor;
    ctx.fill();
    drawNumericText(
      `${gameState.level === 1 ? "DRIFT" : "FORCE"} ${Math.round(gameState.currentStrength * 100)}%`,
      378,
      57,
      7,
      "#9baba9",
      600
    );

    const retrogradeColor = gameState.collisionFlash > 0
      ? "#ff7969"
      : gameState.retrogradeWarning
        ? "#ffb16f"
        : gameState.level === 1 ? "#82c8b6" : "#d6b979";
    const retrogradeStatus = gameState.level === 1
      ? "SAFE ROOM · ARMS OFF"
      : gameState.retrogradeFlash > 0
        ? "PLANET STRIKE · SLIP"
        : gameState.collisionFlash > 0
          ? "IMPACT · RECOVER"
          : gameState.retrogradeCollision
            ? "GEAR CONTACT"
            : gameState.retrogradeWarning
              ? `REVERSAL IN ${gameState.retrogradeWarningTime.toFixed(1)}s`
              : "PLANETARY ARMS ACTIVE";
    ctx.beginPath();
    ctx.arc(542, 35, 4, 0, TAU);
    ctx.fillStyle = retrogradeColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(542, 35, 6.5, 0, TAU);
    ctx.strokeStyle = `${retrogradeColor}66`;
    ctx.lineWidth = 1;
    ctx.stroke();
    drawText("RETROGRADE", 555, 19, 8, "#829498", 600);
    if (gameState.retrogradeWarning) {
      drawNumericText(retrogradeStatus, 555, 36, 9, retrogradeColor, 700);
    } else {
      drawText(retrogradeStatus, 555, 36, 9, retrogradeColor, 700);
    }
    drawText(
      gameState.level === 1
        ? "NO PLANETARY COLLISION HAZARDS"
        : gameState.retrogradeWarning
          ? "CLEAR THE SWEEP ARC"
          : "FORWARD · DWELL · RETROGRADE",
      555,
      52,
      7,
      "#99a8a6",
      500
    );

    drawText("RUN TIME", 918, 18, 7, "#829498", 600, "right");
    drawNumericText(formatTime(gameState.elapsedTime), 918, 37, 15, "#e6d8bb", 600, "right");
    drawText(`OF ${formatTime(CONFIG.runTimeLimit)}`, 918, 53, 7, "#99a8a6", 500, "right");
  }

  function drawLevelCallout() {
    if (gameState.mode !== "playing") return;
    if (gameState.level === 2) {
      if (!gameState.tideWarning && !gameState.retrogradeWarning) return;

      const tideDestination = gameState.tidePhase === "ebb" ? "FLOOD" : "EBB";
      const tideCountdown = gameState.tideTimeRemaining.toFixed(1);
      const retrogradeCountdown = gameState.retrogradeWarningTime.toFixed(1);
      const dualWarning = gameState.tideWarning && gameState.retrogradeWarning;
      const message = dualWarning
        ? `DUAL WARNING · TIDE FLIPS TO ${tideDestination} IN ${tideCountdown}s · PLANETARY ARMS REVERSE IN ${retrogradeCountdown}s`
        : gameState.retrogradeWarning
          ? `PLANETARY REVERSAL IN ${retrogradeCountdown}s · OUTER DWELL ENDS; CLEAR THE SWEEP ARC`
          : `TIDE FLIPS TO ${tideDestination} IN ${tideCountdown}s · COUNTER-STEER OR BRIEFLY CLUTCH`;
      const accent = dualWarning ? "#ff9278" : gameState.retrogradeWarning ? "#e89b79" : "#d9b477";
      roundedRect(38, 73, 884, 17, 8);
      ctx.fillStyle = "rgba(7, 16, 23, 0.94)";
      ctx.fill();
      ctx.strokeStyle = `${accent}66`;
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(49, 77, 2, 9);
      drawText("LEVEL 02 / HAZARD TELEGRAPH", 59, 81.5, 7, accent, 600);
      drawText(message, 205, 81.5, 8, "#d5c2a5", 500);
      return;
    }
    if (gameState.level !== 1) return;

    const messages = [
      "ALIGN · W/S trims the secondary arm. Place the cyan nib on the dashed miniature path.",
      `TRACE · Use A/D to steer; follow the miniature path and watch the wall trace move ×${gameState.scaleFactor.toFixed(1)}.`,
      gameState.tidePhase === "ebb"
        ? "TIDE SHIFT · EBB reverses soon. Counter-trim with W/S or briefly hold SPACE."
        : "TIDE SHIFT · FLOOD is settling in. Counter-trim against the reversed drift.",
      `PRACTICE · Keep tracing as EBB/FLOOD drift alternates. Clear Level 01 at ${CONFIG.level1.coverageGoal}% within ${CONFIG.level1.pathTolerancePixels} px.`
    ];
    const accent = gameState.tutorialStep === 2 ? "#d9b477" : "#82c8c5";
    roundedRect(38, 73, 884, 17, 8);
    ctx.fillStyle = "rgba(7, 16, 23, 0.94)";
    ctx.fill();
    ctx.strokeStyle = "rgba(130, 200, 197, 0.3)";
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(49, 77, 2, 9);
    drawText(`0${gameState.tutorialStep + 1} / 04`, 59, 81.5, 7, accent, 600);
    drawText(messages[gameState.tutorialStep], 82, 81.5, 8, "#b5c2bf", 500);
  }

  function formatTime(time) {
    const seconds = Math.floor(time);
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function drawPlayfieldPanels() {
    for (const [panel, gridColor] of [
      [BLUEPRINT_PANEL, "rgba(93, 157, 166, 0.13)"],
      [WALL_PANEL, "rgba(125, 154, 157, 0.11)"]
    ]) {
      ctx.fillStyle = "rgba(7, 16, 23, 0.72)";
      ctx.fillRect(panel.x, panel.y, panel.width, panel.height);
      drawGrid(panel, 20, gridColor);
      ctx.strokeStyle = "rgba(195, 161, 99, 0.34)";
      ctx.lineWidth = 1;
      ctx.strokeRect(panel.x + 0.5, panel.y + 0.5, panel.width - 1, panel.height - 1);
    }

    drawText("MINIATURE BLUEPRINT", 52, 108, 11, "#d4c29a", 600);
    drawText(
      gameState.level === 1
        ? "TARGET PATH  /  MINIATURE SCALE 1:1"
        : "SPLIT TARGET  /  LANE A · LANE B",
      52,
      126,
      8,
      "#728c91",
      500
    );
    drawText("GIANT WALL", 365, 108, 11, "#d4c29a", 600);
    drawText(
      gameState.level === 1
        ? `STYLUS OUTPUT  /  MINIATURE MOVEMENT × ${gameState.scaleFactor.toFixed(1)}`
        : "DUAL TARGET  /  BOTH LANES 80% · AVERAGE 90% TO WIN",
      365,
      126,
      8,
      "#728c91",
      500
    );
    drawText(`${gameState.scaleFactor.toFixed(1)}×`, 895, 108, 13, "#d9b977", 600, "right");
    drawText("MAGNIFICATION", 895, 126, 8, "#728c91", 500, "right");
  }

  function drawGrid(panel, spacing, color) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(panel.x, panel.y, panel.width, panel.height);
    ctx.clip();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    for (let x = panel.x; x <= panel.x + panel.width; x += spacing) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, panel.y);
      ctx.lineTo(x + 0.5, panel.y + panel.height);
      ctx.stroke();
    }
    for (let y = panel.y; y <= panel.y + panel.height; y += spacing) {
      ctx.beginPath();
      ctx.moveTo(panel.x, y + 0.5);
      ctx.lineTo(panel.x + panel.width, y + 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTargetPaths(mapPoint, projected = false) {
    if (gameState.level === 1) {
      ctx.beginPath();
      targetPath.forEach((point, index) => {
        const mapped = mapPoint(point.x, point.y);
        if (index === 0) ctx.moveTo(mapped.x, mapped.y);
        else ctx.lineTo(mapped.x, mapped.y);
      });
      ctx.closePath();
      ctx.setLineDash(projected ? [7, 6] : [3, 4]);
      ctx.strokeStyle = projected
        ? "rgba(231, 186, 105, 0.82)"
        : "rgba(230, 190, 119, 0.76)";
      ctx.lineWidth = projected ? 2 : 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
      return;
    }

    const lanes = gameState.activeLane === "A" ? ["B", "A"] : ["A", "B"];
    for (const lane of lanes) {
      const active = lane === gameState.activeLane;
      const points = laneTargetPaths[lane];
      ctx.beginPath();
      points.forEach((point, index) => {
        const mapped = mapPoint(point.x, point.y);
        if (index === 0) ctx.moveTo(mapped.x, mapped.y);
        else ctx.lineTo(mapped.x, mapped.y);
      });
      ctx.setLineDash(projected ? [7, 6] : [3, 4]);
      ctx.strokeStyle = lane === "A"
        ? `rgba(105, 221, 214, ${active ? 0.96 : 0.4})`
        : `rgba(233, 183, 110, ${active ? 0.96 : 0.4})`;
      ctx.lineWidth = projected
        ? active ? 2.5 : 1.6
        : active ? 1.8 : 1.1;
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  function drawLaneLabels(mapPoint, scale) {
    if (gameState.level === 1) return;
    for (const lane of ["A", "B"]) {
      const point = laneTargetPaths[lane][60];
      const mapped = mapPoint(point.x, point.y);
      const direction = lane === "A" ? 1 : -1;
      drawText(
        lane,
        mapped.x + direction * 5 * scale,
        mapped.y - 7 * scale,
        8 * scale,
        lane === "A" ? "#7ce0d7" : "#ecc17d",
        700,
        "center"
      );
    }
  }

  function drawEngravedMarkings() {
    const markings = [
      { angle: 0, label: "000°" },
      { angle: Math.PI / 2, label: "090°" },
      { angle: Math.PI, label: "180°" },
      { angle: Math.PI * 1.5, label: "270°" }
    ];
    for (const marking of markings) {
      const cosine = Math.cos(marking.angle);
      const sine = Math.sin(marking.angle);
      ctx.beginPath();
      ctx.moveTo(cosine * 109, sine * 109);
      ctx.lineTo(cosine * 113, sine * 113);
      ctx.strokeStyle = "rgba(225, 194, 136, 0.68)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
      drawText(
        marking.label,
        cosine * 120,
        sine * 120,
        5.5,
        "rgba(218, 190, 139, 0.68)",
        600,
        "center"
      );
    }
  }

  function drawOrbit() {
    ctx.save();
    ctx.translate(BLUEPRINT_CENTER_X, BLUEPRINT_CENTER_Y);

    const tutorialMode = gameState.level === 1;
    const guideRings = tutorialMode
      ? [ORBIT_RADIUS, 72]
      : [ORBIT_RADIUS, 88, 72, 55, 38, 21];
    for (const radius of guideRings) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.strokeStyle = radius === ORBIT_RADIUS
        ? "rgba(197, 164, 106, 0.4)"
        : "rgba(190, 151, 87, 0.2)";
      ctx.lineWidth = radius === ORBIT_RADIUS ? 1.4 : 1;
      ctx.setLineDash(radius === ORBIT_RADIUS || radius === 88 ? [] : [2, 8]);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    drawEngravedMarkings();

    for (let degree = 0; degree < 360; degree += tutorialMode ? 15 : 1) {
      const angle = (degree * Math.PI) / 180;
      const major = degree % 30 === 0;
      const medium = !tutorialMode && degree % 10 === 0;
      const inner = ORBIT_RADIUS - (major ? 15 : medium ? 9 : 4);
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      ctx.lineTo(Math.cos(angle) * ORBIT_RADIUS, Math.sin(angle) * ORBIT_RADIUS);
      ctx.strokeStyle = major
        ? "rgba(225, 190, 125, 0.9)"
        : medium ? "rgba(208, 173, 111, 0.62)" : "rgba(190, 151, 87, 0.34)";
      ctx.lineWidth = major ? 1.35 : medium ? 1 : 0.65;
      ctx.stroke();
    }

    drawTideTelegraphRings();

    drawTargetPaths((x, y) => ({ x, y }));
    drawLaneLabels((x, y) => ({ x, y }), 1);

    if (!tutorialMode) {
      drawRetrogradeSystem((x, y) => ({ x, y }), 1, true);
      obstaclePins.forEach((pin, index) => {
        drawObstaclePin(pin.x, pin.y, pin.radius, gameState.pinContacts[index]);
      });
    }

    const targetX = Math.cos(gameState.targetAngle) * ORBIT_RADIUS;
    const targetY = Math.sin(gameState.targetAngle) * ORBIT_RADIUS;
    const linkage = getPlayerLinkagePositions(0, 0);
    const { primaryTip, endEffector } = linkage;
    const secondaryWorldAngle = gameState.playerAngle + gameState.secondaryAngle;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(targetX, targetY);
    ctx.strokeStyle = "rgba(221, 185, 120, 0.38)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 7]);
    ctx.stroke();
    ctx.setLineDash([]);

    drawTrace();
    drawArm(0, 0, primaryTip.x, primaryTip.y, 8);
    drawArm(primaryTip.x, primaryTip.y, endEffector.x, endEffector.y, 7);

    drawJoint(targetX, targetY, "#e2bf7c", 6);
    drawJoint(primaryTip.x, primaryTip.y, "#e1bd77", 6);
    drawStylus(endEffector.x, endEffector.y, secondaryWorldAngle);
    drawJoint(0, 0, "#e6c27e", 9);
    drawSparkParticles((x, y) => ({ x, y }), 1);

    ctx.restore();
  }

  function drawProjectionWall() {
    ctx.save();
    ctx.beginPath();
    ctx.rect(WALL_SURFACE.x, WALL_SURFACE.y, WALL_SURFACE.width, WALL_SURFACE.height);
    ctx.clip();

    ctx.fillStyle = "rgba(18, 31, 37, 0.46)";
    ctx.fillRect(WALL_SURFACE.x, WALL_SURFACE.y, WALL_SURFACE.width, WALL_SURFACE.height);

    drawTargetPaths(mapMiniatureToProjection, true);
    drawLaneLabels(mapMiniatureToProjection, gameState.scaleFactor);

    drawProjectedTrace();
    if (gameState.level > 1) {
      drawRetrogradeSystem((x, y) => mapMiniatureToProjection(x, y), gameState.scaleFactor, false);
      obstaclePins.forEach((pin, index) => {
        const projectedPin = mapMiniatureToProjection(pin.x, pin.y);
        drawObstaclePin(
          projectedPin.x,
          projectedPin.y,
          pin.radius * gameState.scaleFactor,
          gameState.pinContacts[index]
        );
      });
    }

    const linkage = getPlayerLinkagePositions(0, 0);
    const hub = mapMiniatureToProjection(0, 0);
    const primaryTip = mapMiniatureToProjection(linkage.x1, linkage.y1);
    const endEffector = clampProjectionPoint(
      mapMiniatureToProjection(linkage.x2, linkage.y2),
      getWallPadding()
    );
    const secondaryWorldAngle = gameState.playerAngle + gameState.secondaryAngle;
    drawArm(hub.x, hub.y, primaryTip.x, primaryTip.y, 5);
    drawArm(primaryTip.x, primaryTip.y, endEffector.x, endEffector.y, 4);
    drawJoint(primaryTip.x, primaryTip.y, "#e1bd77", 5);
    drawJoint(hub.x, hub.y, "#e6c27e", 7);
    drawStylus(endEffector.x, endEffector.y, secondaryWorldAngle, gameState.scaleFactor);
    drawSparkParticles((x, y) => mapMiniatureToProjection(x, y), gameState.scaleFactor);
    ctx.restore();
  }

  function drawRetrogradeSystem(mapPoint, scale, showPhaseLabels) {
    const time = gameState.mode === "title" || gameState.level === 1
      ? gameState.visualTime
      : gameState.levelTime;
    const planets = getRetrogradeArmStates(time);
    for (let index = 0; index < planets.length; index += 1) {
      const planet = planets[index];
      const anchor = mapPoint(planet.anchor.x, planet.anchor.y);
      const tip = mapPoint(planet.tip.x, planet.tip.y);
      const phaseColor = gameState.collisionFlash > 0
        ? "#ff684f"
        : planet.telegraph
          ? "#ffb169"
          : planet.phase === "forward"
            ? "#d8b56e"
            : planet.phase === "retrograde" ? "#df806a" : "#c1c2ad";
      const radius = planet.armLength * scale;

      ctx.beginPath();
      ctx.arc(
        anchor.x,
        anchor.y,
        radius,
        planet.baseAngle,
        planet.baseAngle + planet.sweepAngle,
        planet.sweepAngle < 0
      );
      ctx.setLineDash([2.5 * scale, 4 * scale]);
      ctx.strokeStyle = planet.telegraph
        ? "rgba(255, 177, 105, 0.8)"
        : planet.phase === "dwell"
          ? "rgba(191, 193, 174, 0.2)"
          : "rgba(218, 151, 105, 0.42)";
      ctx.lineWidth = Math.max(0.8, scale);
      ctx.stroke();
      ctx.setLineDash([]);

      drawRetrogradeArm(anchor, tip, phaseColor, scale);
      drawPlanetGear(anchor.x, anchor.y, planet.pivotRadius * scale, 0, phaseColor, scale, false);
      drawPlanetGear(
        tip.x,
        tip.y,
        planet.gearRadius * scale,
        planet.angle,
        phaseColor,
        scale,
        planet.telegraph
      );

      if (showPhaseLabels) {
        const label = planet.telegraph
          ? "REV SOON"
          : planet.phase === "forward"
            ? "FWD"
            : planet.phase === "retrograde" ? "RETRO" : "DWELL";
        drawText(label, tip.x, tip.y - planet.gearRadius - 7, 6, phaseColor, 600, "center");
      }
    }
  }

  function drawRetrogradeArm(anchor, tip, color, scale) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.strokeStyle = "rgba(7, 13, 18, 0.95)";
    ctx.lineWidth = 4.5 * scale;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5 * scale;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.strokeStyle = "rgba(255, 228, 174, 0.65)";
    ctx.lineWidth = Math.max(0.7, 0.8 * scale);
    ctx.stroke();
    ctx.restore();
  }

  function drawPlanetGear(x, y, radius, angle, color, scale, telegraph) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (telegraph) {
      const pulse = 0.42 + 0.48 * (0.5 + 0.5 * Math.sin(gameState.visualTime * 13));
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.9, 0, TAU);
      ctx.strokeStyle = `rgba(255, 177, 105, ${pulse})`;
      ctx.lineWidth = Math.max(0.8, scale);
      ctx.shadowColor = "#ffb169";
      ctx.shadowBlur = 5 * scale;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.beginPath();
    for (let index = 0; index < 32; index += 1) {
      const tooth = index % 4 === 0 || index % 4 === 1;
      const edgeRadius = radius * (tooth ? 1.16 : 0.9);
      const edgeAngle = (index / 32) * TAU;
      const pointX = Math.cos(edgeAngle) * edgeRadius;
      const pointY = Math.sin(edgeAngle) * edgeRadius;
      if (index === 0) ctx.moveTo(pointX, pointY);
      else ctx.lineTo(pointX, pointY);
    }
    ctx.closePath();
    ctx.fillStyle = "#111b20";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.8, scale);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.52, 0, TAU);
    ctx.strokeStyle = "rgba(232, 201, 145, 0.7)";
    ctx.lineWidth = Math.max(0.6, 0.8 * scale);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.2, radius * 0.2), 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function drawTideTelegraphRings() {
    if (!gameState.tideWarning) return;
    const pulse = 0.45 + 0.45 * (0.5 + 0.5 * Math.sin(gameState.visualTime * 12));
    const color = gameState.tidePhase === "ebb"
      ? `rgba(136, 224, 216, ${pulse})`
      : `rgba(237, 186, 113, ${pulse})`;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 5;
    for (let index = 0; index < 2; index += 1) {
      ctx.beginPath();
      ctx.arc(0, 0, ORBIT_RADIUS + 7 + index * 8 + pulse * (index === 0 ? 2 : -2), 0, TAU);
      ctx.lineWidth = index === 0 ? 1.5 : 1;
      ctx.setLineDash(index === 0 ? [] : [3, 5]);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawSparkParticles(mapPoint, scale) {
    for (const spark of gameState.sparkParticles) {
      const point = mapPoint(spark.x, spark.y);
      ctx.save();
      ctx.globalAlpha = clamp(spark.life / spark.maxLife, 0, 1);
      ctx.shadowColor = spark.color;
      ctx.shadowBlur = 5 * scale;
      ctx.fillStyle = spark.color;
      ctx.beginPath();
      ctx.arc(point.x, point.y, spark.radius * scale, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawJoint(x, y, color, radius) {
    ctx.save();
    color = mixHexColors(color, "#b95750", clamp((0.82 - gameState.visualIntegrity) / 0.82, 0, 1) * 0.72);
    ctx.beginPath();
    ctx.arc(x, y, radius + 3, 0, TAU);
    ctx.fillStyle = "#0a151d";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, radius + 1, 0, TAU);
    ctx.strokeStyle = "rgba(236, 199, 129, 0.86)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, radius - 1, 0, TAU);
    const metal = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, radius);
    metal.addColorStop(0, "#ead093");
    metal.addColorStop(0.45, color);
    metal.addColorStop(1, "#654a28");
    ctx.fillStyle = metal;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.5, radius * 0.24), 0, TAU);
    ctx.fillStyle = "#17242a";
    ctx.fill();
    ctx.restore();
  }

  function mixHexColors(from, to, amount) {
    const channels = [1, 3, 5].map((offset) => {
      const start = parseInt(from.slice(offset, offset + 2), 16);
      const end = parseInt(to.slice(offset, offset + 2), 16);
      return Math.round(start + (end - start) * amount);
    });
    return `rgb(${channels[0]}, ${channels[1]}, ${channels[2]})`;
  }

  function drawObstaclePin(x, y, radius, active) {
    ctx.save();
    const pinColor = active ? "#ff755f" : "#c27a58";
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fillStyle = "rgba(26, 13, 14, 0.92)";
    ctx.fill();
    ctx.strokeStyle = pinColor;
    ctx.lineWidth = active ? 2 : 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - radius * 0.55, y - radius * 0.55);
    ctx.lineTo(x + radius * 0.55, y + radius * 0.55);
    ctx.moveTo(x + radius * 0.55, y - radius * 0.55);
    ctx.lineTo(x - radius * 0.55, y + radius * 0.55);
    ctx.strokeStyle = active ? "#ffb19e" : "#dfa174";
    ctx.lineWidth = Math.max(1, radius * 0.22);
    ctx.stroke();
    ctx.restore();
  }

  function getPlayerLinkagePositions(originX = BLUEPRINT_CENTER_X, originY = BLUEPRINT_CENTER_Y) {
    return computeLinkageJointPositions({
      originX,
      originY,
      primaryAngle: gameState.playerAngle,
      secondaryRelativeAngle: gameState.secondaryAngle,
      primaryLength: PRIMARY_ARM_LENGTH,
      secondaryLength: SECONDARY_ARM_LENGTH
    });
  }

  function drawArm(x1, y1, x2, y2, width) {
    ctx.lineCap = "round";
    const stress = clamp((0.82 - gameState.visualIntegrity) / 0.82, 0, 1);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = "#392c1b";
    ctx.lineWidth = width + 4;
    ctx.stroke();

    const brass = ctx.createLinearGradient(x1, y1, x2, y2);
    brass.addColorStop(0, mixHexColors("#80623a", "#78494a", stress));
    brass.addColorStop(0.48, mixHexColors("#e0bd78", "#d66f61", stress));
    brass.addColorStop(1, mixHexColors("#967445", "#71434b", stress));
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = brass;
    ctx.lineWidth = width;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = "rgba(255, 232, 177, 0.7)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.lineCap = "butt";
  }

  function drawStylus(x, y, angle, scale = 1) {
    const shaftLength = 19 * scale;
    const baseX = x - Math.cos(angle) * shaftLength;
    const baseY = y - Math.sin(angle) * shaftLength;
    ctx.save();
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.lineTo(x, y);
    ctx.strokeStyle = "#5d4729";
    ctx.lineWidth = 5 * scale;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(baseX + Math.cos(angle) * 3, baseY + Math.sin(angle) * 3);
    ctx.lineTo(x - Math.cos(angle) * 3, y - Math.sin(angle) * 3);
    ctx.strokeStyle = "#e3c27e";
    ctx.lineWidth = 2 * scale;
    ctx.stroke();
    ctx.shadowColor = "rgba(105, 220, 226, 0.9)";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(x, y, 3.5 * scale, 0, TAU);
    ctx.fillStyle = "#9ce9e8";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineCap = "butt";
    ctx.restore();
  }

  function drawTrace() {
    if (tracePoints.length < 2) return;
    for (let index = 1; index < tracePoints.length; index += 1) {
      const age = index / tracePoints.length;
      const previous = tracePoints[index - 1];
      const current = tracePoints[index];
      ctx.beginPath();
      ctx.moveTo(previous.x, previous.y);
      ctx.lineTo(current.x, current.y);
      ctx.strokeStyle = `rgba(106, 212, 216, ${age * 0.42})`;
      ctx.lineWidth = 1 + age * 1.2;
      ctx.stroke();
    }
  }

  function drawProjectedTrace() {
    if (tracePoints.length < 2) return;
    for (let index = 1; index < tracePoints.length; index += 1) {
      const previous = mapMiniatureToProjection(tracePoints[index - 1].x, tracePoints[index - 1].y);
      const current = mapMiniatureToProjection(tracePoints[index].x, tracePoints[index].y);
      ctx.beginPath();
      ctx.moveTo(previous.x, previous.y);
      ctx.lineTo(current.x, current.y);
      const fade = Math.exp(-tracePoints[index].age / CONFIG.wallTrailFadeSeconds);
      ctx.strokeStyle = `rgba(104, 226, 224, ${0.42 * fade})`;
      ctx.lineWidth = 1 + fade * 1.4;
      ctx.stroke();
    }
  }

  function drawSideReadouts() {
    if (gameState.mode === "title") return;

    drawHudPanel(28, 509, 904, 42, "rgba(196, 163, 105, 0.48)");
    drawHudPanel(35, 514, 308, 32, "rgba(116, 196, 203, 0.35)");
    drawHudPanel(358, 514, 242, 32, "rgba(207, 174, 116, 0.35)");
    drawHudPanel(616, 514, 308, 32, "rgba(201, 107, 86, 0.35)");
    ctx.beginPath();
    ctx.moveTo(350, 516);
    ctx.lineTo(350, 544);
    ctx.moveTo(608, 516);
    ctx.lineTo(608, 544);
    ctx.strokeStyle = "rgba(190, 157, 99, 0.2)";
    ctx.stroke();

    drawText("COVERAGE", 45, 519, 9, "#a8c9c5", 700);
    if (gameState.level === 1) {
      const coverageGoal = getCoverageGoal();
      drawNumericText(`${Math.round(gameState.coverage)}%  /  ${coverageGoal}% GOAL`, 330, 519, 9, "#d8e0cf", 600, "right");
      roundedRect(45, 535, 285, 5, 2);
      ctx.fillStyle = "rgba(116, 196, 203, 0.16)";
      ctx.fill();
      ctx.strokeStyle = "rgba(116, 196, 203, 0.42)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
      roundedRect(45, 535, 285 * clamp(gameState.coverage / coverageGoal, 0, 1), 5, 2);
      ctx.fillStyle = "#6fc9c8";
      ctx.fill();
    } else {
      drawNumericText(`AVG ${Math.round(gameState.coverage)}%  /  ${CONFIG.level2.coverageGoal}% GOAL`, 330, 519, 9, "#d8e0cf", 600, "right");
      for (const [lane, x, color] of [["A", 45, "#79d9d4"], ["B", 193, "#e6b56e"]]) {
        const laneCoverage = gameState.laneCoverage[lane];
        const lanePrefix = gameState.activeLane === lane ? "ACTIVE " : "";
        drawNumericText(`${lanePrefix}${lane} ${Math.round(laneCoverage)}%`, x, 530, 8, color, 600);
        roundedRect(x, 538, 137, 3, 2);
        ctx.fillStyle = "rgba(159, 177, 170, 0.15)";
        ctx.fill();
        ctx.strokeStyle = "rgba(159, 177, 170, 0.4)";
        ctx.lineWidth = 0.7;
        ctx.stroke();
        roundedRect(x, 538, 137 * clamp(laneCoverage / 100, 0, 1), 3, 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + 137 * CONFIG.level2.laneCoverageGoal / 100, 537);
        ctx.lineTo(x + 137 * CONFIG.level2.laneCoverageGoal / 100, 542);
        ctx.strokeStyle = "rgba(238, 232, 211, 0.72)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    const integrityColor = gameState.integrity < 0.3 ? "#ed786b" : "#d5bd88";
    drawText("INTEGRITY", 370, 519, 9, integrityColor, 700);
    drawNumericText(`${Math.round(gameState.integrity * 100)}%`, 590, 519, 10, integrityColor, 700, "right");
    roundedRect(370, 535, 220, 5, 2);
    ctx.fillStyle = "rgba(207, 174, 116, 0.16)";
    ctx.fill();
    ctx.strokeStyle = "rgba(207, 174, 116, 0.42)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    roundedRect(
      370,
      535,
      220 * gameState.integrity,
      5,
      2
    );
    ctx.fillStyle = integrityColor;
    ctx.fill();

    const errorLimit = CONFIG.hazards.maxOffTrackError;
    const errorColor = gameState.offTrackError > getPathTolerance() ? "#ed8c72" : "#c98b70";
    drawText("TRACE ERROR", 625, 519, 9, errorColor, 700);
    drawNumericText(`${Math.round(gameState.offTrackError)} PX`, 917, 519, 10, errorColor, 700, "right");
    roundedRect(625, 535, 292, 5, 2);
    ctx.fillStyle = "rgba(201, 107, 86, 0.16)";
    ctx.fill();
    ctx.strokeStyle = "rgba(201, 107, 86, 0.42)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    roundedRect(625, 535, 292 * clamp(gameState.offTrackError / errorLimit, 0, 1), 5, 2);
    ctx.fillStyle = errorColor;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(625 + 292 * getPathTolerance() / errorLimit, 533);
    ctx.lineTo(625 + 292 * getPathTolerance() / errorLimit, 542);
    ctx.strokeStyle = "#e5d7b7";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function getActiveControlHint() {
    if (gameState.mode === "title") return "1 / 2 · SELECT LEVEL";
    if (gameState.mode !== "playing") {
      return gameState.mode === "win" && gameState.level === 1
        ? "N / 2 · NEXT LEVEL"
        : "R · RESTART";
    }
    if (gameState.collisionFlash > 0) return "IMPACT · REALIGN";
    if (gameState.tideWarning && gameState.retrogradeWarning) return "DUAL WARNING · CLEAR GEAR";
    if (gameState.retrogradeWarning) return "REVERSAL · CLEAR SWEEP";
    if (gameState.tideWarning) return "TIDE FLIP · COUNTER-STEER";
    if (gameState.pointerSteering) return "POINTER STEER";
    const activeControls = [];
    if (gameState.leftHeld || gameState.rightHeld) {
      const direction = gameState.leftHeld === gameState.rightHeld
        ? "NEUTRAL"
        : gameState.leftHeld ? "CCW" : "CW";
      activeControls.push(`A/D ${direction}`);
    }
    if (gameState.upHeld || gameState.downHeld) {
      const direction = gameState.upHeld === gameState.downHeld
        ? "NEUTRAL"
        : gameState.upHeld ? "CCW" : "CW";
      activeControls.push(`W/S ${direction}`);
    }
    if (gameState.fineHeld) activeControls.push("Q FINE");
    else if (gameState.boostHeld) activeControls.push("E BOOST");
    if (gameState.clutchHeld) activeControls.push("SPACE CLUTCH");
    if (activeControls.length > 0) return activeControls.join(" · ");
    return "A/D STEER · W/S TRIM";
  }

  function drawFooter() {
    if (gameState.mode === "title") return;

    const hintColor = gameState.collisionFlash > 0
      ? "#ff9a7d"
      : gameState.tideWarning || gameState.retrogradeWarning ? "#f0bd7e" : "#9de0cf";
    drawHudPanel(658, 556, 262, 24, `${hintColor}88`);
    ctx.fillStyle = hintColor;
    ctx.fillRect(668, 563, 2, 10);
    drawText(getActiveControlHint(), 789, 568, 8, hintColor, 600, "center");
  }

  function drawImpactFeedback() {
    if (gameState.collisionFlash <= 0) return;
    const pulse = 0.45 + 0.35 * Math.sin(gameState.visualTime * 28);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 91, 70, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(
      BLUEPRINT_PANEL.x + 1,
      BLUEPRINT_PANEL.y + 1,
      BLUEPRINT_PANEL.width - 2,
      BLUEPRINT_PANEL.height - 2
    );
    ctx.strokeRect(
      WALL_PANEL.x + 1,
      WALL_PANEL.y + 1,
      WALL_PANEL.width - 2,
      WALL_PANEL.height - 2
    );
    ctx.restore();
  }

  function drawOverlayButton(button, label, fontSize = 11, primary = false) {
    roundedRect(button.x, button.y, button.width, button.height, 5);
    ctx.fillStyle = primary
      ? "rgba(193, 160, 99, 0.3)"
      : "rgba(193, 160, 99, 0.15)";
    ctx.fill();
    ctx.strokeStyle = primary
      ? "rgba(235, 204, 143, 0.95)"
      : "rgba(213, 181, 123, 0.65)";
    ctx.stroke();
    drawText(
      label,
      button.x + button.width / 2,
      button.y + button.height / 2,
      fontSize,
      primary ? "#f2dfb5" : "#e0c78f",
      primary ? 700 : 600,
      "center"
    );
  }

  function pointIsInsideButton(x, y, button) {
    return x >= button.x && x <= button.x + button.width &&
      y >= button.y && y <= button.y + button.height;
  }

  function drawOverlay() {
    if (gameState.mode === "playing") return;

    const isTitle = gameState.mode === "title";
    ctx.fillStyle = isTitle
      ? "rgba(4, 10, 16, 0.42)"
      : "rgba(4, 10, 16, 0.67)";
    ctx.fillRect(0, 70, WIDTH, HEIGHT - 70);

    const panelX = 256;
    const panelY = 137;
    const panelWidth = 448;
    const panelHeight = 344;
    roundedRect(panelX, panelY, panelWidth, panelHeight, 9);
    ctx.fillStyle = isTitle
      ? "rgba(9, 19, 28, 0.94)"
      : "rgba(11, 22, 31, 0.97)";
    ctx.fill();
    ctx.strokeStyle = "rgba(194, 163, 108, 0.48)";
    ctx.lineWidth = 1;
    ctx.stroke();

    const isWin = gameState.mode === "win";
    const isLevelOneWin = isWin && gameState.finalStats.level === 1;
    if (!isTitle) {
      const badgeWidth = 118;
      const badgeX = (WIDTH - badgeWidth) / 2;
      const badgeColor = isWin ? "#9ce0cf" : "#f0a08a";
      roundedRect(badgeX, 150, badgeWidth, 18, 8);
      ctx.fillStyle = isWin
        ? "rgba(59, 137, 119, 0.2)"
        : "rgba(154, 63, 54, 0.2)";
      ctx.fill();
      ctx.strokeStyle = isWin
        ? "rgba(117, 209, 183, 0.8)"
        : "rgba(234, 126, 103, 0.82)";
      ctx.lineWidth = 1;
      ctx.stroke();
      drawText(
        `${isWin ? "WIN" : "LOSS"}  ·  LEVEL 0${gameState.finalStats.level}`,
        WIDTH / 2,
        159,
        7,
        badgeColor,
        700,
        "center"
      );
    }
    const heading = isTitle
      ? "ORRERY PANTOGRAPH"
      : isLevelOneWin ? "LEVEL 1 COMPLETE" : isWin ? "TRACE COMPLETE" : "RUN ENDED";
    drawText(heading, WIDTH / 2, 190, isTitle ? 25 : 26, "#e3d5b6", 600, "center");
    drawText(
      isTitle
        ? "TIDAL ALIGNMENT · SCALE-DRIVEN TRACING"
        : `PANTOGRAPH  /  LEVEL 0${gameState.finalStats.level}`,
      WIDTH / 2,
      216,
      isTitle ? 8 : 12,
      "#c4a76f",
      600,
      "center"
    );

    if (isTitle) {
      drawText("OBJECTIVE", WIDTH / 2, 244, 8, "#82c8c5", 700, "center");
      drawText(
        "Trace the miniature blueprint as the wall draws a magnified copy.",
        WIDTH / 2,
        262,
        10,
        "#d5d1c3",
        500,
        "center"
      );
      drawText(
        "Keep the nib on-path; Level 2 adds dual lanes, tides, and reversing gears.",
        WIDTH / 2,
        280,
        9,
        "#aab6b8",
        400,
        "center"
      );
      ctx.strokeStyle = "rgba(194, 163, 108, 0.22)";
      ctx.beginPath();
      ctx.moveTo(302, 296);
      ctx.lineTo(658, 296);
      ctx.stroke();
      drawText("CONTROLS", WIDTH / 2, 310, 8, "#c4a76f", 700, "center");
      drawText(
        "A/D or ←/→ steer  ·  W/S or ↑/↓ trim",
        WIDTH / 2,
        325,
        9,
        "#c5ceca",
        500,
        "center"
      );
      drawText(
        "Q fine  ·  E boost  ·  Space clutch  ·  drag blueprint to steer",
        WIDTH / 2,
        340,
        8,
        "#9eacad",
        500,
        "center"
      );
    } else {
      const reasonLabels = {
        coverage: "COVERAGE TARGET NOT REACHED",
        integrity: "PANTOGRAPH INTEGRITY DEPLETED",
        stability: "TRACE STABILITY DEPLETED",
        error: "OFF-TRACK ERROR LIMIT REACHED",
        hazards: "CRITICAL COLLISION LIMIT EXCEEDED",
        time: "TUTORIAL TIME LIMIT EXPIRED",
        accuracy: "TRACE ERROR TOO HIGH AT TIME LIMIT"
      };
      const stats = gameState.finalStats;
      const reasonLabel = isWin
        ? stats.level === 1 ? "TUTORIAL TARGET COMPLETE" : "BOTH LANES COMPLETE"
        : gameState.endReason === "coverage" && stats.level > 1
          ? "DUAL-LANE COVERAGE NOT REACHED"
          : reasonLabels[gameState.endReason] || "RUN COMPLETE";
      drawText(reasonLabel, WIDTH / 2, 270, 11, isWin ? "#9de0cf" : "#e69a83", 600, "center");
      ctx.strokeStyle = "rgba(194, 163, 108, 0.2)";
      ctx.beginPath();
      ctx.moveTo(302, 291);
      ctx.lineTo(658, 291);
      ctx.stroke();

      const columns = [
        { x: 350, label: "COVERAGE", value: `${Math.round(stats.coverage)}%` },
        { x: 480, label: `TIME / ${formatTime(CONFIG.runTimeLimit)}`, value: formatTime(stats.elapsedTime) },
        { x: 610, label: "COLLISIONS", value: `${stats.collisions} / ${CONFIG.hazards.maxCollisions}` }
      ];
      for (const column of columns) {
        drawText(column.label, column.x, 314, 8, "#849399", 600, "center");
        drawText(column.value, column.x, 337, 16, "#e4d8bf", 500, "center");
      }
      const detail = stats.level > 1
        ? `LANE A ${Math.round(stats.laneCoverage.A)}%  ·  LANE B ${Math.round(stats.laneCoverage.B)}%  ·  INTEGRITY ${Math.round(clamp(stats.integrity, 0, 1) * 100)}%  ·  ERROR ${Math.round(stats.offTrackError)} PX`
        : `INTEGRITY ${Math.round(clamp(stats.integrity, 0, 1) * 100)}%  ·  TRACE ERROR ${Math.round(stats.offTrackError)} PX`;
      drawText(detail, WIDTH / 2, 350, 8, "#aab6b8", 500, "center");
    }

    if (isTitle) {
      drawOverlayButton(TITLE_LEVEL_ONE_BUTTON, "START LEVEL 1", 10, true);
      drawOverlayButton(TITLE_LEVEL_TWO_BUTTON, "LEVEL 2 · CHALLENGE", 9);
    } else {
      const buttonLabel = isLevelOneWin
        ? "NEXT LEVEL: LEVEL 2"
        : `RESTART LEVEL ${gameState.level}`;
      drawOverlayButton(START_BUTTON, buttonLabel);
    }
    drawText(
      isTitle
        ? "CLICK START  ·  ENTER / 1 STARTS LEVEL 1  ·  2 DIRECT-STARTS LEVEL 2"
        : isLevelOneWin
          ? "PRESS N OR 2 TO CONTINUE  ·  R RESTARTS LEVEL 1  ·  1 RETESTS LEVEL 1"
          : `PRESS R TO RESTART LEVEL ${gameState.level}  ·  PRESS 1/2 TO SWITCH LEVELS`,
      WIDTH / 2,
      433,
      8,
      "#74858c",
      500,
      "center"
    );
  }

  function render() {
    drawBackground();
    drawHeader();
    drawLevelCallout();
    ctx.save();
    if (gameState.screenShakeTime > 0) {
      const amount = gameState.screenShakeMagnitude *
        (gameState.screenShakeTime / gameState.screenShakeDuration);
      ctx.translate(
        Math.sin(gameState.visualTime * 83) * amount,
        Math.cos(gameState.visualTime * 67) * amount * 0.62
      );
    }
    drawPlayfieldPanels();
    drawOrbit();
    drawProjectionWall();
    drawImpactFeedback();
    ctx.restore();
    drawSideReadouts();
    drawFooter();
    drawOverlay();
  }

  // LOOP
  function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect();
    if (
      !Number.isFinite(bounds.width) ||
      !Number.isFinite(bounds.height) ||
      bounds.width <= 0 ||
      bounds.height <= 0
    ) return;
    const rawDeviceScale = window.devicePixelRatio;
    const deviceScale = Number.isFinite(rawDeviceScale)
      ? Math.max(1, rawDeviceScale)
      : 1;
    const backingWidth = Math.round(bounds.width * deviceScale);
    const backingHeight = Math.round(bounds.height * deviceScale);
    if (canvas.width !== backingWidth) canvas.width = backingWidth;
    if (canvas.height !== backingHeight) canvas.height = backingHeight;
    ctx.setTransform(
      canvas.width / WIDTH,
      0,
      0,
      canvas.height / HEIGHT,
      0,
      0
    );
  }

  window.addEventListener("resize", resizeCanvas);

  let previousTime = 0;
  function frame(timestamp) {
    if (!Number.isFinite(timestamp)) {
      requestAnimationFrame(frame);
      return;
    }
    const rawDt = previousTime === 0
      ? 0
      : Math.max(0, (timestamp - previousTime) / 1000);
    const dt = Math.min(rawDt, CONFIG.frameDeltaLimit);
    previousTime = timestamp;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  resizeCanvas();
  canvas.focus();
  requestAnimationFrame(frame);
})();
