/* ==========================================================================
   G0515: Cryo Planimeter - Core Game Engine & UI Controller
   HTML5 Canvas 2D puzzle game with exact territory capture, Frost Fractures,
   Frost-Valve switches, and periodic EMP switch-locking mechanics.
   ========================================================================== */

(function (global) {
  'use strict';

  const SESSION_KEY = 'cryo_planimeter_session_v1';

  const CELL_TYPE = {
    WALL: 'wall',
    SAFE: 'safe',
    UNCLAIMED: 'unclaimed',
    FRACTURE: 'fracture',
    CORE: 'core',
    VALVE: 'valve',
    GATE: 'gate'
  };

  // ==================== DOM REFERENCES ====================
  const dom = {
    bgCanvas: document.getElementById('bgCanvas'),
    screens: {
      menu: document.getElementById('screenMenu'),
      levels: document.getElementById('screenLevels'),
      instructions: document.getElementById('screenInstructions'),
      settings: document.getElementById('screenSettings'),
      game: document.getElementById('screenGame')
    },
    overlays: {
      pause: document.getElementById('overlayPause'),
      levelComplete: document.getElementById('overlayLevelComplete'),
      gameOver: document.getElementById('overlayGameOver'),
      victory: document.getElementById('overlayVictory')
    },
    // Menu & Selection
    btnPlay: document.getElementById('btnPlay'),
    btnLevelSelect: document.getElementById('btnLevelSelect'),
    btnInstructions: document.getElementById('btnInstructions'),
    btnSettings: document.getElementById('btnSettings'),
    btnLevelsBack: document.getElementById('btnLevelsBack'),
    btnInstructionsBack: document.getElementById('btnInstructionsBack'),
    btnSettingsBack: document.getElementById('btnSettingsBack'),
    levelGrid: document.getElementById('levelGrid'),
    sessionProgressSummary: document.getElementById('sessionProgressSummary'),
    chkUnlockAllQuick: document.getElementById('chkUnlockAllQuick'),
    // Settings
    optSound: document.getElementById('optSound'),
    optMobileControls: document.getElementById('optMobileControls'),
    optPreview: document.getElementById('optPreview'),
    optUnlockAll: document.getElementById('optUnlockAll'),
    btnResetProgress: document.getElementById('btnResetProgress'),
    // HUD
    hudLevel: document.getElementById('hudLevel'),
    hudScore: document.getElementById('hudScore'),
    hudTerritory: document.getElementById('hudTerritory'),
    hudLives: document.getElementById('hudLives'),
    hudTimer: document.getElementById('hudTimer'),
    hudEmp: document.getElementById('hudEmp'),
    hudObjective: document.getElementById('hudObjective'),
    hudSectorPills: document.getElementById('hudSectorPills'),
    tutorialBanner: document.getElementById('tutorialBanner'),
    tutStepTag: document.getElementById('tutStepTag'),
    tutMessage: document.getElementById('tutMessage'),
    empLegendBox: document.getElementById('empLegendBox'),
    stageToast: document.getElementById('stageToast'),
    // HUD buttons
    btnHudUndo: document.getElementById('btnHudUndo'),
    btnHudMute: document.getElementById('btnHudMute'),
    btnHudRestart: document.getElementById('btnHudRestart'),
    btnHudPause: document.getElementById('btnHudPause'),
    // Canvas & Mobile
    gameCanvas: document.getElementById('gameCanvas'),
    canvasFrame: document.querySelector('.canvas-frame'),
    mobileControls: document.getElementById('mobileControls'),
    btnMobActivate: document.getElementById('btnMobActivate'),
    btnMobUndo: document.getElementById('btnMobUndo'),
    // Overlays
    btnResume: document.getElementById('btnResume'),
    btnPauseRestart: document.getElementById('btnPauseRestart'),
    btnPauseLevels: document.getElementById('btnPauseLevels'),
    btnPauseMenu: document.getElementById('btnPauseMenu'),
    completeTitle: document.getElementById('completeTitle'),
    completeMessage: document.getElementById('completeMessage'),
    brkBase: document.getElementById('brkBase'),
    brkTime: document.getElementById('brkTime'),
    brkLives: document.getElementById('brkLives'),
    brkTotal: document.getElementById('brkTotal'),
    btnNextLevel: document.getElementById('btnNextLevel'),
    btnCompleteReplay: document.getElementById('btnCompleteReplay'),
    btnCompleteLevels: document.getElementById('btnCompleteLevels'),
    gameOverReason: document.getElementById('gameOverReason'),
    goScore: document.getElementById('goScore'),
    goCaptured: document.getElementById('goCaptured'),
    btnGameOverRestart: document.getElementById('btnGameOverRestart'),
    btnGameOverLevels: document.getElementById('btnGameOverLevels'),
    btnGameOverMenu: document.getElementById('btnGameOverMenu'),
    victoryBreakdown: document.getElementById('victoryBreakdown'),
    btnVictoryPlayAgain: document.getElementById('btnVictoryPlayAgain'),
    btnVictoryLevels: document.getElementById('btnVictoryLevels'),
    btnVictoryMenu: document.getElementById('btnVictoryMenu')
  };

  // ==================== PERSISTENT SESSION STATE ====================
  const defaultSession = () => ({
    unlockedUpTo: 1,
    completed: {}, // { 1: true, 2: true, 3: true }
    bestScores: {}, // { 1: 1450, ... }
    settings: {
      sound: true,
      mobileControls: window.innerWidth <= 768 || ('ontouchstart' in window && window.innerWidth <= 1024),
      preview: true,
      unlockAll: false
    }
  });

  function loadSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return defaultSession();
      const parsed = JSON.parse(raw);
      const base = defaultSession();
      return {
        unlockedUpTo: parsed.unlockedUpTo || 1,
        completed: parsed.completed || {},
        bestScores: parsed.bestScores || {},
        settings: { ...base.settings, ...(parsed.settings || {}) }
      };
    } catch (_) {
      return defaultSession();
    }
  }

  function saveSession() {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (_) {
      // Ignore storage quota / privacy errors
    }
  }

  let session = loadSession();

  // ==================== GAME RUNTIME STATE ====================
  const state = {
    activeScreen: 'menu',
    playState: 'idle', // 'idle' | 'playing' | 'paused' | 'levelComplete' | 'gameOver' | 'victory'
    levelIdx: 0,
    levelDef: null,
    rows: 0,
    cols: 0,
    cellSize: 44,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    grid: [],
    sectors: [], // [{ sector, char, coreChar, corePos, label, target, captured, color }]
    player: {
      r: 0,
      c: 0,
      renderR: 0,
      renderC: 0,
      lastSafeR: 0,
      lastSafeC: 0,
      stepsMoved: 0
    },
    trail: [], // [{ r, c, sector }]
    valves: {}, // { 1: { id, r, c, active, lockedRemaining, lockTotal } }
    lastUsedValveId: null,
    emp: {
      enabled: false,
      phase: 'cooldown', // 'cooldown' | 'warning'
      timer: 0,
      warningBeepTimer: 0,
      pulseWave: null // { r, c, radius, maxRadius, alpha }
    },
    score: 0,
    lives: 3,
    timeLeft: 0,
    undoStack: [],
    moveQueue: [],
    pendingValveActivate: null,
    previewCache: { trailKey: '', enclosed: [] },
    tutorialStep: 1,
    hasCapturedOnce: false,
    particles: [],
    screenShake: 0,
    toastTimer: 0,
    heldDir: null,
    keyRepeatTimer: 0,
    animTime: 0
  };

  // ==================== AMBIENT BACKGROUND CANVAS ====================
  const bgCtx = dom.bgCanvas.getContext('2d');
  const bgMotes = [];

  function initBgMotes() {
    dom.bgCanvas.width = window.innerWidth;
    dom.bgCanvas.height = window.innerHeight;
    bgMotes.length = 0;
    const count = Math.min(60, Math.floor((window.innerWidth * window.innerHeight) / 26000));
    for (let i = 0; i < count; i++) {
      bgMotes.push({
        x: Math.random() * dom.bgCanvas.width,
        y: Math.random() * dom.bgCanvas.height,
        r: 1 + Math.random() * 2.2,
        vy: 10 + Math.random() * 22,
        vx: (Math.random() - 0.5) * 10,
        alpha: 0.12 + Math.random() * 0.35
      });
    }
  }

  function updateBgMotes(dt) {
    const w = dom.bgCanvas.width;
    const h = dom.bgCanvas.height;
    bgCtx.clearRect(0, 0, w, h);
    for (const m of bgMotes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y > h + 4) {
        m.y = -4;
        m.x = Math.random() * w;
      }
      if (m.x < -4) m.x = w + 4;
      if (m.x > w + 4) m.x = -4;
      bgCtx.fillStyle = `rgba(186, 230, 253, ${m.alpha})`;
      bgCtx.beginPath();
      bgCtx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      bgCtx.fill();
    }
  }

  // ==================== SCREEN & OVERLAY NAVIGATION ====================
  function showScreen(name) {
    state.activeScreen = name;
    Object.keys(dom.screens).forEach((k) => {
      dom.screens[k].classList.toggle('active', k === name);
    });
    hideAllOverlays();
    if (name === 'levels') renderLevelSelect();
    if (name === 'settings') syncSettingsUI();
    if (name === 'game') resizeGameCanvas();
  }

  function hideAllOverlays() {
    Object.values(dom.overlays).forEach((el) => el.classList.add('hidden'));
  }

  function showOverlay(name) {
    hideAllOverlays();
    if (dom.overlays[name]) {
      dom.overlays[name].classList.remove('hidden');
    }
  }

  function showToast(msg, duration = 2.4) {
    dom.stageToast.textContent = msg;
    dom.stageToast.classList.remove('hidden');
    state.toastTimer = duration;
  }

  // ==================== SETTINGS & LEVEL SELECT UI ====================
  function syncSettingsUI() {
    dom.optSound.checked = session.settings.sound;
    dom.optMobileControls.checked = session.settings.mobileControls;
    dom.optPreview.checked = session.settings.preview;
    dom.optUnlockAll.checked = session.settings.unlockAll;
    dom.chkUnlockAllQuick.checked = session.settings.unlockAll;
    global.CryoAudio.setEnabled(session.settings.sound);
    dom.btnHudMute.textContent = session.settings.sound ? 'SFX On' : 'SFX Off';
    dom.mobileControls.classList.toggle('hidden', !session.settings.mobileControls);
  }

  function renderLevelSelect() {
    dom.levelGrid.innerHTML = '';
    const levels = global.CRYO_LEVELS;
    const completedCount = levels.filter((l) => session.completed[l.id]).length;
    dom.sessionProgressSummary.textContent = `Session Progress: ${completedCount} / ${levels.length} Stages Cleared`;
    dom.chkUnlockAllQuick.checked = session.settings.unlockAll;

    levels.forEach((lvl, idx) => {
      const unlocked = session.settings.unlockAll || lvl.id <= session.unlockedUpTo;
      const completed = Boolean(session.completed[lvl.id]);
      const best = session.bestScores[lvl.id] || 0;
      const totalTarget = lvl.targets.reduce((acc, t) => acc + t.target, 0);

      const card = document.createElement('div');
      card.className = `level-card${unlocked ? '' : ' locked'}${completed ? ' completed' : ''}`;
      card.innerHTML = `
        <div>
          <div class="level-top">
            <span class="level-num">${lvl.code}${completed ? ' // CLEARED' : ''}</span>
            <span class="diff-badge ${lvl.diffClass}">${lvl.difficulty}</span>
          </div>
          <h3>${lvl.name}</h3>
          <p>${lvl.description}</p>
        </div>
        <div>
          <div class="level-meta">
            <span>Targets: ${lvl.targets.length} (${totalTarget} cells)</span>
            <span>Best: ${best}</span>
          </div>
          <button class="btn ${unlocked ? 'btn-primary' : 'btn-ghost'} btn-sm" style="width:100%; margin-top:10px;" ${unlocked ? '' : 'disabled'}>
            ${unlocked ? (completed ? 'Replay Stage' : 'Launch Stage') : 'Locked (Clear Previous)'}
          </button>
        </div>
      `;

      const btn = card.querySelector('button');
      if (unlocked) {
        btn.addEventListener('click', () => {
          global.CryoAudio.uiClick();
          startLevel(idx);
        });
      }
      dom.levelGrid.appendChild(card);
    });
  }

  // ==================== LEVEL INITIALIZATION ====================
  function startLevel(idx) {
    const levels = global.CRYO_LEVELS;
    if (idx < 0 || idx >= levels.length) idx = 0;

    state.levelIdx = idx;
    const def = levels[idx];
    state.levelDef = def;
    state.rows = def.map.length;
    state.cols = def.map[0].length;
    state.grid = [];
    state.valves = {};
    state.trail = [];
    state.undoStack = [];
    state.moveQueue = [];
    state.pendingValveActivate = null;
    state.particles = [];
    state.screenShake = 0;
    state.lastUsedValveId = null;
    state.previewCache = { trailKey: '', enclosed: [] };
    state.score = 0;
    state.lives = def.lives;
    state.timeLeft = def.timeLimit;
    state.tutorialStep = 1;
    state.hasCapturedOnce = false;
    state.heldDir = null;
    state.playState = 'playing';

    // Clone sector target state
    state.sectors = def.targets.map((t) => ({
      ...t,
      corePos: null,
      captured: 0
    }));

    // Build grid cells
    for (let r = 0; r < state.rows; r++) {
      const rowArr = [];
      for (let c = 0; c < state.cols; c++) {
        const ch = def.map[r][c];
        const cell = {
          r,
          c,
          raw: ch,
          type: CELL_TYPE.WALL,
          sector: null,
          valveId: null,
          gateValveId: null,
          fractureSeed: ((r * 31 + c * 17) % 100) / 100
        };

        if (ch === '#') {
          cell.type = CELL_TYPE.WALL;
        } else if (ch === 'S') {
          cell.type = CELL_TYPE.SAFE;
        } else if (ch === 'X') {
          cell.type = CELL_TYPE.FRACTURE;
        } else if (ch === '1' || ch === '2' || ch === '3') {
          const id = Number(ch);
          cell.type = CELL_TYPE.VALVE;
          cell.valveId = id;
          state.valves[id] = {
            id,
            r,
            c,
            active: Boolean(def.valveInitialState[id]),
            lockedRemaining: 0,
            lockTotal: def.emp.lockDuration || 1
          };
        } else if (def.gateValveMap[ch]) {
          cell.type = CELL_TYPE.GATE;
          cell.gateValveId = def.gateValveMap[ch];
        } else {
          // Check sector unclaimed or core
          const sectorMatch = state.sectors.find((s) => s.char === ch || s.coreChar === ch);
          if (sectorMatch) {
            cell.sector = sectorMatch.sector;
            if (ch === sectorMatch.coreChar) {
              cell.type = CELL_TYPE.CORE;
              sectorMatch.corePos = { r, c };
            } else {
              cell.type = CELL_TYPE.UNCLAIMED;
            }
          }
        }
        rowArr.push(cell);
      }
      state.grid.push(rowArr);
    }

    // Spawn player
    state.player = {
      r: def.spawn.r,
      c: def.spawn.c,
      renderR: def.spawn.r,
      renderC: def.spawn.c,
      lastSafeR: def.spawn.r,
      lastSafeC: def.spawn.c,
      stepsMoved: 0
    };

    // EMP state
    state.emp = {
      enabled: def.emp.enabled,
      phase: 'cooldown',
      timer: def.emp.enabled ? def.emp.interval : 0,
      warningBeepTimer: 0,
      pulseWave: null
    };

    dom.empLegendBox.classList.toggle('hidden', !def.emp.enabled);
    dom.tutorialBanner.classList.toggle('hidden', !def.hasTutorial);
    dom.stageToast.classList.add('hidden');

    showScreen('game');
    syncSettingsUI();
    updateTutorialBanner();
    updateHUD();
    resizeGameCanvas();
    showToast(`${def.code}: ${def.name}`, 2.0);
  }

  // ==================== CELL WALKABILITY & GATE HELPERS ====================
  function isGateOpen(cell) {
    if (cell.type !== CELL_TYPE.GATE) return false;
    const v = state.valves[cell.gateValveId];
    return Boolean(v && v.active);
  }

  function isSafeTile(cell) {
    return (
      cell.type === CELL_TYPE.SAFE ||
      cell.type === CELL_TYPE.VALVE ||
      (cell.type === CELL_TYPE.GATE && isGateOpen(cell))
    );
  }

  function isPassable(cell) {
    if (!cell) return false;
    if (cell.type === CELL_TYPE.WALL || cell.type === CELL_TYPE.CORE) return false;
    if (cell.type === CELL_TYPE.GATE && !isGateOpen(cell)) return false;
    return true;
  }

  function inBounds(r, c) {
    return r >= 0 && r < state.rows && c >= 0 && c < state.cols;
  }

  // ==================== TERRITORY CAPTURE & FLOOD-FILL ====================
  function computeEnclosedCells(trailList) {
    if (!trailList || trailList.length === 0) return [];
    const sectorCode = trailList[0].sector;
    const sectorObj = state.sectors.find((s) => s.sector === sectorCode);
    if (!sectorObj || !sectorObj.corePos) return [];

    const trailSet = new Set(trailList.map((p) => `${p.r},${p.c}`));
    const visited = new Set();
    const queue = [sectorObj.corePos];
    visited.add(`${sectorObj.corePos.r},${sectorObj.corePos.c}`);

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];

    while (queue.length > 0) {
      const cur = queue.shift();
      for (const [dr, dc] of dirs) {
        const nr = cur.r + dr;
        const nc = cur.c + dc;
        if (!inBounds(nr, nc)) continue;
        const key = `${nr},${nc}`;
        if (visited.has(key) || trailSet.has(key)) continue;
        const nCell = state.grid[nr][nc];
        if (nCell.type === CELL_TYPE.UNCLAIMED && nCell.sector === sectorCode) {
          visited.add(key);
          queue.push({ r: nr, c: nc });
        }
      }
    }

    const enclosed = [];
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.grid[r][c];
        if (cell.type === CELL_TYPE.UNCLAIMED && cell.sector === sectorCode) {
          const key = `${r},${c}`;
          if (!trailSet.has(key) && !visited.has(key)) {
            enclosed.push({ r, c });
          }
        }
      }
    }
    return enclosed;
  }

  function updatePreviewCache() {
    if (state.trail.length === 0) {
      state.previewCache = { trailKey: '', enclosed: [] };
      return;
    }
    const key = state.trail.map((p) => `${p.r},${p.c}`).join('|');
    if (state.previewCache.trailKey !== key) {
      state.previewCache = {
        trailKey: key,
        enclosed: computeEnclosedCells(state.trail)
      };
    }
  }

  function saveUndoSnapshot() {
    const unclaimedCoords = [];
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.grid[r][c];
        if (cell.type === CELL_TYPE.SAFE && cell.sector) {
          // Track captured sector tiles that can revert to UNCLAIMED
          unclaimedCoords.push({ r, c, type: cell.type, sector: cell.sector });
        }
      }
    }
    state.undoStack.push({
      capturedSafeCells: unclaimedCoords,
      sectorCounts: state.sectors.map((s) => s.captured),
      score: state.score,
      playerR: state.player.lastSafeR,
      playerC: state.player.lastSafeC
    });
  }

  function performUndo() {
    if (state.playState !== 'playing') return;
    if (state.trail.length > 0) {
      // Cancel current trail back to last safe tile
      state.trail = [];
      state.moveQueue = [];
      state.player.r = state.player.lastSafeR;
      state.player.c = state.player.lastSafeC;
      updatePreviewCache();
      global.CryoAudio.undo();
      showToast('Active trail cleared.', 1.4);
      updateHUD();
      return;
    }
    if (state.undoStack.length === 0) {
      showToast('Nothing to undo.', 1.2);
      return;
    }

    const snap = state.undoStack.pop();
    // Reset all previously sector-owned SAFE cells back to UNCLAIMED, then reapply snapshot
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.grid[r][c];
        if (cell.type === CELL_TYPE.SAFE && cell.sector) {
          cell.type = CELL_TYPE.UNCLAIMED;
        }
      }
    }
    for (const item of snap.capturedSafeCells) {
      state.grid[item.r][item.c].type = CELL_TYPE.SAFE;
    }
    state.sectors.forEach((s, idx) => {
      s.captured = snap.sectorCounts[idx];
    });
    state.score = snap.score;

    // Ensure player isn't stranded on a reverted unclaimed cell
    if (!isSafeTile(state.grid[state.player.r][state.player.c])) {
      state.player.r = snap.playerR;
      state.player.c = snap.playerC;
      state.player.lastSafeR = snap.playerR;
      state.player.lastSafeC = snap.playerC;
    }

    state.moveQueue = [];
    updatePreviewCache();
    global.CryoAudio.undo();
    showToast('Last capture undone.', 1.5);
    updateHUD();
  }

  function completeTrailCapture() {
    if (state.trail.length === 0) return;
    const sectorCode = state.trail[0].sector;
    const sectorObj = state.sectors.find((s) => s.sector === sectorCode);
    const enclosed = computeEnclosedCells(state.trail);
    const allCaptured = [...state.trail, ...enclosed];

    saveUndoSnapshot();

    for (const pos of allCaptured) {
      const cell = state.grid[pos.r][pos.c];
      cell.type = CELL_TYPE.SAFE;
      cell.sector = sectorCode;
      spawnParticles(pos.c + 0.5, pos.r + 0.5, '#67e8f9', 5, 1.4);
    }

    const gained = allCaptured.length;
    sectorObj.captured += gained;
    state.trail = [];
    state.previewCache = { trailKey: '', enclosed: [] };
    state.hasCapturedOnce = true;

    // Score award
    state.score += gained * 50;
    if (sectorObj.captured === sectorObj.target) {
      state.score += 250;
    }

    if (sectorObj.captured > sectorObj.target) {
      global.CryoAudio.overshoot();
      showToast(
        `${sectorObj.label} overshot (${sectorObj.captured}/${sectorObj.target})! Press Z to Undo.`,
        3.2
      );
    } else {
      global.CryoAudio.capture(gained);
      if (sectorObj.captured === sectorObj.target) {
        showToast(`${sectorObj.label} calibrated: ${sectorObj.captured}/${sectorObj.target}!`, 2.4);
      } else {
        showToast(`Captured +${gained} cells in ${sectorObj.label}`, 1.8);
      }
    }

    updateTutorialBanner();
    updateHUD();
    checkWinCondition();
  }

  function checkWinCondition() {
    const allExact = state.sectors.every((s) => s.captured === s.target);
    if (allExact) {
      handleLevelComplete();
    }
  }

  // ==================== PLAYER MOVEMENT & COLLISIONS ====================
  function attemptStep(dr, dc) {
    if (state.playState !== 'playing') return false;
    const nr = state.player.r + dr;
    const nc = state.player.c + dc;
    if (!inBounds(nr, nc)) return false;

    const targetCell = state.grid[nr][nc];

    // Check Frost Fracture collision!
    if (targetCell.type === CELL_TYPE.FRACTURE) {
      handleFractureCollision(nr, nc);
      return false;
    }

    if (!isPassable(targetCell)) {
      if (targetCell.type === CELL_TYPE.GATE && !isGateOpen(targetCell)) {
        showToast(`Gate locked! Activate Frost-Valve [${targetCell.gateValveId}].`, 1.6);
      }
      return false;
    }

    // Backtrack if stepping onto immediately previous trail cell
    if (state.trail.length >= 2) {
      const prev = state.trail[state.trail.length - 2];
      if (prev.r === nr && prev.c === nc) {
        state.trail.pop();
        state.player.r = nr;
        state.player.c = nc;
        updatePreviewCache();
        global.CryoAudio.step(true);
        return true;
      }
    } else if (state.trail.length === 1 && nr === state.player.lastSafeR && nc === state.player.lastSafeC) {
      // Stepped directly back onto starting safe cell without looping
      state.trail.pop();
      state.player.r = nr;
      state.player.c = nc;
      updatePreviewCache();
      global.CryoAudio.step(false);
      return true;
    }

    // Prevent crossing earlier parts of active trail
    if (state.trail.some((p) => p.r === nr && p.c === nc)) {
      return false;
    }

    // Move player
    state.player.r = nr;
    state.player.c = nc;
    state.player.stepsMoved++;

    if (isSafeTile(targetCell)) {
      if (state.trail.length > 0) {
        completeTrailCapture();
      } else {
        global.CryoAudio.step(false);
      }
      state.player.lastSafeR = nr;
      state.player.lastSafeC = nc;
    } else if (targetCell.type === CELL_TYPE.UNCLAIMED) {
      // Ensure trail stays within one sector
      if (state.trail.length > 0 && state.trail[0].sector !== targetCell.sector) {
        return false;
      }
      state.trail.push({ r: nr, c: nc, sector: targetCell.sector });
      updatePreviewCache();
      spawnParticles(nc + 0.5, nr + 0.5, '#22d3ee', 2, 0.7);
      global.CryoAudio.step(true);
    }

    updateTutorialBanner();
    updateHUD();
    return true;
  }

  function handleFractureCollision(fr, fc) {
    state.lives--;
    state.trail = [];
    state.moveQueue = [];
    state.pendingValveActivate = null;
    state.previewCache = { trailKey: '', enclosed: [] };
    state.player.r = state.player.lastSafeR;
    state.player.c = state.player.lastSafeC;
    state.screenShake = 0.35;

    spawnParticles(fc + 0.5, fr + 0.5, '#f87171', 18, 2.8);
    spawnParticles(fc + 0.5, fr + 0.5, '#f8fafc', 10, 2.2);
    global.CryoAudio.fractureHit();
    updateHUD();

    if (state.lives <= 0) {
      handleGameOver('Cryo suit integrity depleted on Frost Fractures.');
    } else {
      showToast(`Frost Fracture collision! -1 Life (${state.lives} left)`, 2.3);
    }
  }

  // ==================== FROST-VALVE SWITCHES & EMP PULSES ====================
  function findNearbyValve() {
    const pr = state.player.r;
    const pc = state.player.c;
    for (const v of Object.values(state.valves)) {
      const dist = Math.abs(v.r - pr) + Math.abs(v.c - pc);
      if (dist <= 1) return v;
    }
    return null;
  }

  function activateValve(valve) {
    if (!valve || state.playState !== 'playing') return;
    if (state.trail.length > 0) {
      showToast('Complete or cancel your active trail before toggling valves.', 1.8);
      global.CryoAudio.lockedClick();
      return;
    }
    if (valve.lockedRemaining > 0) {
      showToast(`Valve [${valve.id}] EMP-LOCKED for ${valve.lockedRemaining.toFixed(1)}s!`, 1.8);
      global.CryoAudio.lockedClick();
      return;
    }

    // Prevent toggling a gate OFF if the player is standing on one of its gates
    const currentCell = state.grid[state.player.r][state.player.c];
    if (valve.active && currentCell.type === CELL_TYPE.GATE && currentCell.gateValveId === valve.id) {
      showToast('Step off the Cryo Gate before closing its valve.', 1.8);
      global.CryoAudio.lockedClick();
      return;
    }

    valve.active = !valve.active;
    state.lastUsedValveId = valve.id;
    global.CryoAudio.valve(valve.active);
    spawnParticles(valve.c + 0.5, valve.r + 0.5, valve.active ? '#22d3ee' : '#94a3b8', 14, 2.0);
    showToast(`Frost-Valve [${valve.id}] ${valve.active ? 'ENGAGED' : 'DISENGAGED'}`, 1.6);

    updateTutorialBanner();
    updateHUD();
  }

  function triggerEmpPulse() {
    const def = state.levelDef;
    global.CryoAudio.empPulse();
    state.screenShake = 0.25;

    let originR = Math.floor(state.rows / 2);
    let originC = Math.floor(state.cols / 2);

    if (state.lastUsedValveId && state.valves[state.lastUsedValveId]) {
      const v = state.valves[state.lastUsedValveId];
      v.lockedRemaining = def.emp.lockDuration;
      v.lockTotal = def.emp.lockDuration;
      originR = v.r;
      originC = v.c;
      spawnParticles(v.c + 0.5, v.r + 0.5, '#c084fc', 20, 2.5);
      showToast(`EMP PULSE! Frost-Valve [${v.id}] locked for ${def.emp.lockDuration.toFixed(0)}s`, 2.6);
    } else {
      showToast('EMP Pulse discharged (no recently used valve to lock).', 2.0);
    }

    state.emp.pulseWave = {
      r: originR + 0.5,
      c: originC + 0.5,
      radius: 0.4,
      maxRadius: Math.max(state.rows, state.cols),
      alpha: 0.95
    };
  }

  // ==================== MOUSE CLICK PATHFINDING ====================
  function computeBfsPath(startR, startC, goalR, goalC) {
    if (startR === goalR && startC === goalC) return [];
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];
    const visited = new Set([`${startR},${startC}`]);
    const parent = {};
    const queue = [{ r: startR, c: startC }];

    while (queue.length > 0) {
      const cur = queue.shift();
      for (const [dr, dc] of dirs) {
        const nr = cur.r + dr;
        const nc = cur.c + dc;
        if (!inBounds(nr, nc)) continue;
        const key = `${nr},${nc}`;
        if (visited.has(key)) continue;

        const cell = state.grid[nr][nc];
        // Avoid fractures & walls & closed gates during click pathfinding
        if (!isPassable(cell) || cell.type === CELL_TYPE.FRACTURE) continue;
        // Avoid crossing active trail
        if (state.trail.some((p) => p.r === nr && p.c === nc)) continue;

        visited.add(key);
        parent[key] = cur;
        if (nr === goalR && nc === goalC) {
          // Reconstruct steps
          const steps = [];
          let trace = { r: goalR, c: goalC };
          while (trace.r !== startR || trace.c !== startC) {
            steps.unshift({ r: trace.r, c: trace.c });
            trace = parent[`${trace.r},${trace.c}`];
          }
          return steps;
        }
        queue.push({ r: nr, c: nc });
      }
    }
    return null;
  }

  function handleCanvasClick(clientX, clientY) {
    if (state.playState !== 'playing') return;
    const rect = dom.gameCanvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const c = Math.floor((x / rect.width) * state.cols);
    const r = Math.floor((y / rect.height) * state.rows);
    if (!inBounds(r, c)) return;

    const clickedCell = state.grid[r][c];
    const dist = Math.abs(r - state.player.r) + Math.abs(c - state.player.c);

    // Clicking a Frost-Valve while standing on or next to it activates it immediately
    if (clickedCell.type === CELL_TYPE.VALVE && dist <= 1) {
      state.moveQueue = [];
      activateValve(state.valves[clickedCell.valveId]);
      return;
    }

    // Direct adjacent click allows stepping even onto a Fracture (player's explicit choice)
    if (dist === 1) {
      state.moveQueue = [];
      state.pendingValveActivate = null;
      attemptStep(r - state.player.r, c - state.player.c);
      return;
    }

    // Farther click: BFS pathfind over passable non-fracture tiles
    const path = computeBfsPath(state.player.r, state.player.c, r, c);
    if (path && path.length > 0) {
      state.moveQueue = path;
      state.pendingValveActivate = clickedCell.type === CELL_TYPE.VALVE ? clickedCell.valveId : null;
    } else if (clickedCell.type === CELL_TYPE.GATE && !isGateOpen(clickedCell)) {
      showToast(`Gate closed! Activate Frost-Valve [${clickedCell.gateValveId}].`, 1.7);
    }
  }

  // ==================== STAGE OUTCOMES ====================
  function handleLevelComplete() {
    state.playState = 'levelComplete';
    const base = 1000 * state.levelDef.id;
    const timeBonus = Math.round(state.timeLeft * 12);
    const livesBonus = state.lives * 250;
    const stageTotal = state.score + base + timeBonus + livesBonus;

    session.completed[state.levelDef.id] = true;
    session.bestScores[state.levelDef.id] = Math.max(
      session.bestScores[state.levelDef.id] || 0,
      stageTotal
    );
    if (state.levelDef.id >= session.unlockedUpTo && state.levelDef.id < global.CRYO_LEVELS.length) {
      session.unlockedUpTo = state.levelDef.id + 1;
    }
    saveSession();

    const isFinalLevel = state.levelIdx === global.CRYO_LEVELS.length - 1;
    if (isFinalLevel) {
      global.CryoAudio.victory();
      renderVictoryScreen();
      showOverlay('victory');
      state.playState = 'victory';
      return;
    }

    global.CryoAudio.levelComplete();
    dom.completeTitle.textContent = `Level ${state.levelDef.id} Complete!`;
    dom.completeMessage.textContent = `${state.levelDef.name} stabilized with exact planimeter calibration.`;
    dom.brkBase.textContent = `+${base}`;
    dom.brkTime.textContent = `+${timeBonus}`;
    dom.brkLives.textContent = `+${livesBonus}`;
    dom.brkTotal.textContent = `${stageTotal}`;
    showOverlay('levelComplete');
  }

  function renderVictoryScreen() {
    dom.victoryBreakdown.innerHTML = '';
    let grandTotal = 0;
    global.CRYO_LEVELS.forEach((lvl) => {
      const best = session.bestScores[lvl.id] || 0;
      grandTotal += best;
      const row = document.createElement('div');
      row.className = 'score-row';
      row.innerHTML = `<span>${lvl.code}: ${lvl.name}</span><span>${best} pts</span>`;
      dom.victoryBreakdown.appendChild(row);
    });
    const totalRow = document.createElement('div');
    totalRow.className = 'score-row total';
    totalRow.innerHTML = `<span>Facility G0515 Total</span><span>${grandTotal} pts</span>`;
    dom.victoryBreakdown.appendChild(totalRow);
  }

  function handleGameOver(reason) {
    state.playState = 'gameOver';
    global.CryoAudio.gameOver();
    const totalCaptured = state.sectors.reduce((acc, s) => acc + s.captured, 0);
    const totalTarget = state.sectors.reduce((acc, s) => acc + s.target, 0);
    dom.gameOverReason.textContent = reason;
    dom.goScore.textContent = `${state.score}`;
    dom.goCaptured.textContent = `${totalCaptured} / ${totalTarget}`;
    showOverlay('gameOver');
  }

  function togglePause() {
    if (state.activeScreen !== 'game') return;
    if (state.playState === 'playing') {
      state.playState = 'paused';
      global.CryoAudio.uiClick();
      showOverlay('pause');
    } else if (state.playState === 'paused') {
      state.playState = 'playing';
      global.CryoAudio.uiClick();
      hideAllOverlays();
    }
  }

  // ==================== HUD & TUTORIAL UPDATES ====================
  function updateTutorialBanner() {
    if (!state.levelDef || !state.levelDef.hasTutorial) return;

    const v1Active = state.valves[1] && state.valves[1].active;
    if (state.hasCapturedOnce) {
      state.tutorialStep = 4;
      dom.tutStepTag.textContent = 'STEP 4/4';
      dom.tutMessage.textContent =
        'Great capture! Reach exact target 10/10 in Sector A. Press Z to Undo if you capture too much.';
    } else if (v1Active) {
      state.tutorialStep = 3;
      dom.tutStepTag.textContent = 'STEP 3/4';
      dom.tutMessage.textContent =
        'Step into the dark Unclaimed Grid, avoid red Frost Fractures, and return to any Safe Cyan tile to seal territory!';
    } else if (state.player.stepsMoved >= 2) {
      state.tutorialStep = 2;
      dom.tutStepTag.textContent = 'STEP 2/4';
      dom.tutMessage.textContent =
        'Move onto or next to Frost-Valve [1] at the bottom and press SPACE (or click it) to activate the central Cryo Pier.';
    } else {
      state.tutorialStep = 1;
      dom.tutStepTag.textContent = 'STEP 1/4';
      dom.tutMessage.textContent =
        'Use WASD / Arrow Keys (or click tiles) to move along the Safe Cyan boundary.';
    }
  }

  function updateHUD() {
    if (!state.levelDef) return;
    const def = state.levelDef;
    dom.hudLevel.textContent = `${def.code}: ${def.name}`;
    dom.hudScore.textContent = `${state.score}`;

    const totalCap = state.sectors.reduce((acc, s) => acc + s.captured, 0);
    const totalTar = state.sectors.reduce((acc, s) => acc + s.target, 0);
    dom.hudTerritory.textContent = `${totalCap} / ${totalTar}`;

    // Lives hearts
    const hearts = '♥'.repeat(Math.max(0, state.lives)) + '♡'.repeat(Math.max(0, def.lives - state.lives));
    dom.hudLives.textContent = hearts;

    // Timer
    const secs = Math.max(0, Math.ceil(state.timeLeft));
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    dom.hudTimer.textContent = `${mm}:${ss}`;
    dom.hudTimer.style.color = secs <= 20 ? '#f87171' : '#f8fafc';

    // EMP Status
    const lockedValve = Object.values(state.valves).find((v) => v.lockedRemaining > 0);
    dom.hudEmp.className = 'metric-value';
    if (!state.emp.enabled) {
      dom.hudEmp.textContent = 'INACTIVE';
      dom.hudEmp.classList.add('emp-standby');
    } else if (lockedValve) {
      dom.hudEmp.textContent = `LOCKED V${lockedValve.id}: ${lockedValve.lockedRemaining.toFixed(1)}s`;
      dom.hudEmp.classList.add('emp-locked');
    } else if (state.emp.phase === 'warning') {
      dom.hudEmp.textContent = `WARNING: ${state.emp.timer.toFixed(1)}s`;
      dom.hudEmp.classList.add('emp-warning');
    } else {
      dom.hudEmp.textContent = `NEXT: ${state.emp.timer.toFixed(1)}s`;
      dom.hudEmp.classList.add('emp-countdown');
    }

    // Objective & Sector pills
    const remainingSectors = state.sectors.filter((s) => s.captured !== s.target);
    if (remainingSectors.length === 0) {
      dom.hudObjective.textContent = 'All sector targets calibrated!';
    } else if (state.sectors.length === 1) {
      const s = state.sectors[0];
      dom.hudObjective.textContent =
        s.captured > s.target
          ? `Overshot ${s.label} (${s.captured}/${s.target}) — Press Z to Undo`
          : `Capture exact ${s.target} cells in ${s.label}`;
    } else {
      dom.hudObjective.textContent = 'Calibrate every sector to its exact target area';
    }

    dom.hudSectorPills.innerHTML = '';
    state.sectors.forEach((s) => {
      const pill = document.createElement('span');
      const statusCls = s.captured === s.target ? ' exact' : s.captured > s.target ? ' overshoot' : '';
      pill.className = `sector-pill${statusCls}`;
      const mark = s.captured === s.target ? ' ✓' : s.captured > s.target ? ' !' : '';
      pill.textContent = `${s.label}: ${s.captured}/${s.target}${mark}`;
      dom.hudSectorPills.appendChild(pill);
    });
  }

  // ==================== PARTICLES ====================
  function spawnParticles(cx, cy, color, count, speedScale = 1) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (0.6 + Math.random() * 2.2) * speedScale;
      state.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.35 + Math.random() * 0.45,
        maxLife: 0.8,
        size: 1.8 + Math.random() * 2.8,
        color
      });
    }
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  }

  // ==================== CANVAS SIZING & RENDERING ====================
  const ctx = dom.gameCanvas.getContext('2d');

  function resizeGameCanvas() {
    if (!state.levelDef) return;
    const frameRect = dom.canvasFrame.getBoundingClientRect();
    const availW = Math.max(280, frameRect.width - 24);
    const maxH = Math.max(280, Math.min(window.innerHeight * 0.62, 580));
    const cellW = Math.floor(availW / state.cols);
    const cellH = Math.floor(maxH / state.rows);
    state.cellSize = Math.max(22, Math.min(54, cellW, cellH));

    const logicalW = state.cols * state.cellSize;
    const logicalH = state.rows * state.cellSize;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);

    dom.gameCanvas.style.width = `${logicalW}px`;
    dom.gameCanvas.style.height = `${logicalH}px`;
    dom.gameCanvas.width = Math.floor(logicalW * state.dpr);
    dom.gameCanvas.height = Math.floor(logicalH * state.dpr);
  }

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function renderGame() {
    if (!state.levelDef || state.activeScreen !== 'game') return;

    const cs = state.cellSize;
    const W = state.cols * cs;
    const H = state.rows * cs;
    const t = state.animTime;

    ctx.save();
    ctx.scale(state.dpr, state.dpr);

    // Optional impact shake
    if (state.screenShake > 0) {
      const mag = state.screenShake * 10;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // Background
    ctx.fillStyle = '#040c18';
    ctx.fillRect(0, 0, W, H);

    // Precompute preview & trail sets
    const trailSet = new Set(state.trail.map((p) => `${p.r},${p.c}`));
    const previewSet = new Set(
      session.settings.preview ? state.previewCache.enclosed.map((p) => `${p.r},${p.c}`) : []
    );

    // Render Grid Cells
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.grid[r][c];
        const x = c * cs;
        const y = r * cs;
        const key = `${r},${c}`;

        if (cell.type === CELL_TYPE.WALL) {
          ctx.fillStyle = '#0a1628';
          ctx.fillRect(x, y, cs, cs);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 1, y + 1, cs - 2, cs - 2);
          // Subtle diagonal bulkhead bevel
          ctx.fillStyle = 'rgba(148, 163, 184, 0.05)';
          ctx.fillRect(x + 4, y + 4, cs - 8, cs - 8);
          continue;
        }

        if (cell.type === CELL_TYPE.UNCLAIMED) {
          ctx.fillStyle = '#071324';
          ctx.fillRect(x, y, cs, cs);

          // Sector faint coordinate dot
          ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
          ctx.beginPath();
          ctx.arc(x + cs / 2, y + cs / 2, 1.5, 0, Math.PI * 2);
          ctx.fill();

          if (previewSet.has(key)) {
            const pulse = 0.18 + 0.08 * Math.sin(t * 6);
            ctx.fillStyle = `rgba(52, 211, 153, ${pulse})`;
            ctx.fillRect(x + 2, y + 2, cs - 4, cs - 4);
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 2.5, y + 2.5, cs - 5, cs - 5);
          }

          ctx.strokeStyle = 'rgba(30, 58, 95, 0.45)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, cs, cs);
        } else if (cell.type === CELL_TYPE.SAFE || cell.type === CELL_TYPE.VALVE) {
          // Frosted safe boundary cell
          ctx.fillStyle = cell.sector ? 'rgba(14, 116, 144, 0.42)' : 'rgba(14, 165, 233, 0.22)';
          ctx.fillRect(x, y, cs, cs);
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, cs - 1, cs - 1);
        } else if (cell.type === CELL_TYPE.GATE) {
          const open = isGateOpen(cell);
          if (open) {
            ctx.fillStyle = 'rgba(34, 211, 238, 0.34)';
            ctx.fillRect(x, y, cs, cs);
            ctx.strokeStyle = '#67e8f9';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(x + 2, y + 2, cs - 4, cs - 4);
            // Energy bars
            ctx.fillStyle = 'rgba(103, 232, 249, 0.5)';
            ctx.fillRect(x + 5, y + cs * 0.44, cs - 10, cs * 0.12);
          } else {
            ctx.fillStyle = '#111c33';
            ctx.fillRect(x, y, cs, cs);
            // Closed shutter stripes
            ctx.save();
            ctx.beginPath();
            ctx.rect(x + 2, y + 2, cs - 4, cs - 4);
            ctx.clip();
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
            ctx.lineWidth = 3;
            for (let d = -cs; d < cs * 2; d += 8) {
              ctx.beginPath();
              ctx.moveTo(x + d, y);
              ctx.lineTo(x + d + cs, y + cs);
              ctx.stroke();
            }
            ctx.restore();
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(x + 2, y + 2, cs - 4, cs - 4);
          }
          // Valve link badge
          ctx.fillStyle = open ? '#f8fafc' : '#94a3b8';
          ctx.font = `bold ${Math.max(9, Math.floor(cs * 0.28))}px Consolas, monospace`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          ctx.fillText(`V${cell.gateValveId}`, x + cs - 4, y + cs - 3);
        } else if (cell.type === CELL_TYPE.FRACTURE) {
          ctx.fillStyle = 'rgba(127, 29, 29, 0.32)';
          ctx.fillRect(x, y, cs, cs);
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.6)';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(x + 1.5, y + 1.5, cs - 3, cs - 3);

          // Jagged ice fracture vectors
          const cx = x + cs / 2;
          const cy = y + cs / 2;
          const rMax = cs * 0.36;
          ctx.strokeStyle = '#fca5a5';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(cx - rMax, cy - rMax * 0.6);
          ctx.lineTo(cx - rMax * 0.2, cy - rMax * 0.1);
          ctx.lineTo(cx + rMax * 0.85, cy - rMax * 0.75);
          ctx.moveTo(cx - rMax * 0.2, cy - rMax * 0.1);
          ctx.lineTo(cx + rMax * 0.15, cy + rMax * 0.85);
          ctx.moveTo(cx - rMax * 0.8, cy + rMax * 0.7);
          ctx.lineTo(cx + rMax * 0.3, cy + rMax * 0.2);
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(cx, cy, 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (cell.type === CELL_TYPE.CORE) {
          ctx.fillStyle = '#071324';
          ctx.fillRect(x, y, cs, cs);
          const cx = x + cs / 2;
          const cy = y + cs / 2;
          const sectorObj = state.sectors.find((s) => s.sector === cell.sector);
          const coreColor = sectorObj ? sectorObj.color : '#22d3ee';

          // Rotating cryo core ring
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(t * 1.4);
          ctx.strokeStyle = coreColor;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, cs * 0.36, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Glowing center orb
          const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, cs * 0.32);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.5, coreColor);
          grad.addColorStop(1, 'rgba(34, 211, 238, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, cs * 0.32, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#03111d';
          ctx.font = `bold ${Math.max(10, Math.floor(cs * 0.34))}px Consolas, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(cell.sector, cx, cy + 0.5);
        }

        // Active trail tile highlight
        if (trailSet.has(key)) {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.24)';
          ctx.fillRect(x + 2, y + 2, cs - 4, cs - 4);
        }

        // Render Frost-Valve Switch overlay
        if (cell.type === CELL_TYPE.VALVE) {
          const valve = state.valves[cell.valveId];
          const cx = x + cs / 2;
          const cy = y + cs / 2;
          const locked = valve.lockedRemaining > 0;
          const isEmpTarget =
            state.emp.enabled &&
            state.emp.phase === 'warning' &&
            state.lastUsedValveId === valve.id;

          if (isEmpTarget) {
            const warnAlpha = 0.45 + 0.45 * Math.sin(t * 14);
            ctx.strokeStyle = `rgba(251, 191, 36, ${warnAlpha})`;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cx, cy, cs * 0.44, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Valve wheel
          ctx.fillStyle = locked ? '#581c87' : valve.active ? '#06b6d4' : '#1e293b';
          ctx.strokeStyle = locked ? '#c084fc' : valve.active ? '#e0f2fe' : '#64748b';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(cx, cy, cs * 0.34, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Lock countdown arc
          if (locked) {
            const pct = Math.max(0, valve.lockedRemaining / valve.lockTotal);
            ctx.strokeStyle = '#e9d5ff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx, cy, cs * 0.42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
            ctx.stroke();
          }

          ctx.fillStyle = '#ffffff';
          ctx.font = `bold ${Math.max(10, Math.floor(cs * 0.32))}px Consolas, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(locked ? `${Math.ceil(valve.lockedRemaining)}` : `${valve.id}`, cx, cy + 0.5);
        }
      }
    }

    // Render active Planimeter Trail laser line
    if (state.trail.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#67e8f9';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 10;
      ctx.lineWidth = Math.max(3, cs * 0.14);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo((state.player.lastSafeC + 0.5) * cs, (state.player.lastSafeR + 0.5) * cs);
      for (const pt of state.trail) {
        ctx.lineTo((pt.c + 0.5) * cs, (pt.r + 0.5) * cs);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Render EMP Expanding Shockwave
    if (state.emp.pulseWave) {
      const wv = state.emp.pulseWave;
      ctx.save();
      ctx.strokeStyle = `rgba(192, 132, 252, ${wv.alpha})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(wv.c * cs, wv.r * cs, wv.radius * cs, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Render Particles
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x * cs, p.y * cs, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Render Player Planimeter Cursor
    const px = (state.player.renderC + 0.5) * cs;
    const py = (state.player.renderR + 0.5) * cs;

    ctx.save();
    ctx.translate(px, py);

    // Outer caliper ring
    ctx.save();
    ctx.rotate(t * 2.1);
    ctx.strokeStyle = state.trail.length > 0 ? '#67e8f9' : '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, cs * 0.36, 0.25, Math.PI - 0.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, cs * 0.36, Math.PI + 0.25, Math.PI * 2 - 0.25);
    ctx.stroke();
    ctx.restore();

    // Inner glowing core
    ctx.fillStyle = state.trail.length > 0 ? '#22d3ee' : '#38bdf8';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, cs * 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, cs * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Floating Planimeter Preview Badge when drawing a trail
    if (state.trail.length > 0 && session.settings.preview) {
      const totalGain = state.trail.length + state.previewCache.enclosed.length;
      const badgeText = `+${totalGain}`;
      const bx = Math.min(W - 26, Math.max(26, px));
      const by = py - cs * 0.55 < 16 ? py + cs * 0.68 : py - cs * 0.55;

      ctx.fillStyle = 'rgba(4, 12, 26, 0.88)';
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.2;
      drawRoundedRect(bx - 18, by - 10, 36, 18, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, bx, by);
    }

    // Subtle EMP warning border flash
    if (state.emp.enabled && state.emp.phase === 'warning') {
      const flash = 0.22 + 0.18 * Math.sin(t * 14);
      ctx.strokeStyle = `rgba(251, 191, 36, ${flash})`;
      ctx.lineWidth = 5;
      ctx.strokeRect(2.5, 2.5, W - 5, H - 5);
    }

    ctx.restore();
  }

  // ==================== MAIN GAME LOOP ====================
  let lastTimestamp = performance.now();
  let hudTickAccum = 0;

  function gameLoop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
    lastTimestamp = now;
    state.animTime += dt;

    updateBgMotes(dt);

    if (state.activeScreen === 'game' && state.playState === 'playing') {
      // Smooth cursor interpolation
      const lerpSpeed = 22 * dt;
      state.player.renderR += (state.player.r - state.player.renderR) * Math.min(1, lerpSpeed);
      state.player.renderC += (state.player.c - state.player.renderC) * Math.min(1, lerpSpeed);

      // Held keyboard repeat or click-to-move queue
      if (state.moveQueue.length > 0) {
        state.keyRepeatTimer -= dt;
        if (state.keyRepeatTimer <= 0) {
          const next = state.moveQueue.shift();
          const moved = attemptStep(next.r - state.player.r, next.c - state.player.c);
          state.keyRepeatTimer = 0.085;
          if (!moved) {
            state.moveQueue = [];
            state.pendingValveActivate = null;
          } else if (state.moveQueue.length === 0 && state.pendingValveActivate !== null) {
            const vid = state.pendingValveActivate;
            state.pendingValveActivate = null;
            activateValve(state.valves[vid]);
          }
        }
      } else if (state.heldDir) {
        state.keyRepeatTimer -= dt;
        if (state.keyRepeatTimer <= 0) {
          attemptStep(state.heldDir.dr, state.heldDir.dc);
          state.keyRepeatTimer = 0.13;
        }
      }

      // Countdown Timer
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        updateHUD();
        handleGameOver('Cryogenic vault timer expired before calibration completed.');
      }

      // Valve Lock Timers
      for (const v of Object.values(state.valves)) {
        if (v.lockedRemaining > 0) {
          v.lockedRemaining = Math.max(0, v.lockedRemaining - dt);
        }
      }

      // EMP Pulse Schedule
      if (state.emp.enabled) {
        state.emp.timer -= dt;
        if (state.emp.phase === 'cooldown' && state.emp.timer <= 0) {
          state.emp.phase = 'warning';
          state.emp.timer = state.levelDef.emp.warningDuration;
          state.emp.warningBeepTimer = 0;
          global.CryoAudio.empWarning();
        } else if (state.emp.phase === 'warning') {
          state.emp.warningBeepTimer += dt;
          if (state.emp.warningBeepTimer >= 0.75) {
            state.emp.warningBeepTimer = 0;
            global.CryoAudio.empWarning();
          }
          if (state.emp.timer <= 0) {
            triggerEmpPulse();
            state.emp.phase = 'cooldown';
            state.emp.timer = state.levelDef.emp.interval;
          }
        }
      }

      // EMP Expanding Shockwave animation
      if (state.emp.pulseWave) {
        const wv = state.emp.pulseWave;
        wv.radius += dt * 16;
        wv.alpha -= dt * 1.4;
        if (wv.alpha <= 0 || wv.radius >= wv.maxRadius) {
          state.emp.pulseWave = null;
        }
      }

      // Toast fade
      if (state.toastTimer > 0) {
        state.toastTimer -= dt;
        if (state.toastTimer <= 0) {
          dom.stageToast.classList.add('hidden');
        }
      }

      if (state.screenShake > 0) {
        state.screenShake = Math.max(0, state.screenShake - dt);
      }

      updateParticles(dt);

      // Update HUD timers smoothly at 10Hz
      hudTickAccum += dt;
      if (hudTickAccum >= 0.1) {
        hudTickAccum = 0;
        updateHUD();
      }
    }

    renderGame();
    requestAnimationFrame(gameLoop);
  }

  // ==================== INPUT BINDINGS ====================
  const DIR_KEYS = {
    ArrowUp: { dr: -1, dc: 0 },
    KeyW: { dr: -1, dc: 0 },
    ArrowDown: { dr: 1, dc: 0 },
    KeyS: { dr: 1, dc: 0 },
    ArrowLeft: { dr: 0, dc: -1 },
    KeyA: { dr: 0, dc: -1 },
    ArrowRight: { dr: 0, dc: 1 },
    KeyD: { dr: 0, dc: 1 }
  };

  window.addEventListener('keydown', (e) => {
    // Allow Spacebar on overlays to confirm primary action
    if (e.code === 'Space' && state.activeScreen === 'game' && state.playState !== 'playing') {
      e.preventDefault();
      if (state.playState === 'levelComplete') dom.btnNextLevel.click();
      else if (state.playState === 'gameOver') dom.btnGameOverRestart.click();
      else if (state.playState === 'paused') togglePause();
      return;
    }

    if (state.activeScreen !== 'game') return;

    if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      togglePause();
      return;
    }

    if (e.code === 'KeyR') {
      e.preventDefault();
      startLevel(state.levelIdx);
      return;
    }

    if (state.playState !== 'playing') return;

    if (e.code === 'KeyZ' || e.code === 'Backspace') {
      e.preventDefault();
      performUndo();
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      const valve = findNearbyValve();
      if (valve) {
        activateValve(valve);
      } else {
        showToast('Move next to a Frost-Valve (1, 2, 3) to activate it.', 1.5);
      }
      return;
    }

    const dir = DIR_KEYS[e.code];
    if (dir) {
      e.preventDefault();
      state.moveQueue = [];
      state.pendingValveActivate = null;
      if (!e.repeat) {
        attemptStep(dir.dr, dir.dc);
        state.heldDir = dir;
        state.keyRepeatTimer = 0.18;
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    const dir = DIR_KEYS[e.code];
    if (dir && state.heldDir && state.heldDir.dr === dir.dr && state.heldDir.dc === dir.dc) {
      state.heldDir = null;
    }
  });

  dom.gameCanvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handleCanvasClick(e.clientX, e.clientY);
  });

  // Mobile D-pad buttons
  document.querySelectorAll('.dpad-btn').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (state.playState !== 'playing') return;
      const dir = btn.dataset.dir;
      if (dir === 'up') attemptStep(-1, 0);
      else if (dir === 'down') attemptStep(1, 0);
      else if (dir === 'left') attemptStep(0, -1);
      else if (dir === 'right') attemptStep(0, 1);
      else if (btn.dataset.action === 'activate') {
        const v = findNearbyValve();
        if (v) activateValve(v);
        else showToast('Stand next to a Frost-Valve to activate.', 1.4);
      }
    });
  });

  dom.btnMobActivate.addEventListener('click', () => {
    const v = findNearbyValve();
    if (v) activateValve(v);
    else showToast('Stand next to a Frost-Valve to activate.', 1.4);
  });
  dom.btnMobUndo.addEventListener('click', performUndo);

  // ==================== UI BUTTON EVENT WIRING ====================
  dom.btnPlay.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    const startIdx = Math.min(session.unlockedUpTo - 1, global.CRYO_LEVELS.length - 1);
    startLevel(Math.max(0, startIdx));
  });
  dom.btnLevelSelect.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    showScreen('levels');
  });
  dom.btnInstructions.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    showScreen('instructions');
  });
  dom.btnSettings.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    showScreen('settings');
  });

  dom.btnLevelsBack.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    showScreen('menu');
  });
  dom.btnInstructionsBack.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    showScreen('menu');
  });
  dom.btnSettingsBack.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    showScreen('menu');
  });

  // Settings listeners
  dom.optSound.addEventListener('change', (e) => {
    session.settings.sound = e.target.checked;
    saveSession();
    syncSettingsUI();
    global.CryoAudio.uiClick();
  });
  dom.optMobileControls.addEventListener('change', (e) => {
    session.settings.mobileControls = e.target.checked;
    saveSession();
    syncSettingsUI();
    resizeGameCanvas();
  });
  dom.optPreview.addEventListener('change', (e) => {
    session.settings.preview = e.target.checked;
    saveSession();
  });
  dom.optUnlockAll.addEventListener('change', (e) => {
    session.settings.unlockAll = e.target.checked;
    saveSession();
    syncSettingsUI();
  });
  dom.chkUnlockAllQuick.addEventListener('change', (e) => {
    session.settings.unlockAll = e.target.checked;
    saveSession();
    renderLevelSelect();
  });
  dom.btnResetProgress.addEventListener('click', () => {
    const keepSettings = { ...session.settings };
    session = defaultSession();
    session.settings = keepSettings;
    saveSession();
    global.CryoAudio.uiClick();
    renderLevelSelect();
    showToast('Session progress reset.', 1.8);
  });

  // HUD buttons
  dom.btnHudUndo.addEventListener('click', performUndo);
  dom.btnHudMute.addEventListener('click', () => {
    session.settings.sound = !session.settings.sound;
    saveSession();
    syncSettingsUI();
    if (session.settings.sound) global.CryoAudio.uiClick();
  });
  dom.btnHudRestart.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    startLevel(state.levelIdx);
  });
  dom.btnHudPause.addEventListener('click', togglePause);

  // Overlay buttons
  dom.btnResume.addEventListener('click', togglePause);
  dom.btnPauseRestart.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    startLevel(state.levelIdx);
  });
  dom.btnPauseLevels.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    state.playState = 'idle';
    showScreen('levels');
  });
  dom.btnPauseMenu.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    state.playState = 'idle';
    showScreen('menu');
  });

  dom.btnNextLevel.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    startLevel(state.levelIdx + 1);
  });
  dom.btnCompleteReplay.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    startLevel(state.levelIdx);
  });
  dom.btnCompleteLevels.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    state.playState = 'idle';
    showScreen('levels');
  });

  dom.btnGameOverRestart.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    startLevel(state.levelIdx);
  });
  dom.btnGameOverLevels.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    state.playState = 'idle';
    showScreen('levels');
  });
  dom.btnGameOverMenu.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    state.playState = 'idle';
    showScreen('menu');
  });

  dom.btnVictoryPlayAgain.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    startLevel(0);
  });
  dom.btnVictoryLevels.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    state.playState = 'idle';
    showScreen('levels');
  });
  dom.btnVictoryMenu.addEventListener('click', () => {
    global.CryoAudio.uiClick();
    state.playState = 'idle';
    showScreen('menu');
  });

  window.addEventListener('resize', () => {
    initBgMotes();
    if (state.activeScreen === 'game') resizeGameCanvas();
  });

  // Expose lightweight debug/test hook for verification without polluting globals
  global.__CRYO_DEBUG__ = {
    getState: () => state,
    startLevel,
    attemptStep,
    activateValve,
    performUndo
  };

  // ==================== BOOTSTRAP ====================
  initBgMotes();
  syncSettingsUI();
  showScreen('menu');
  requestAnimationFrame(gameLoop);
})(window);
