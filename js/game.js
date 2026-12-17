/**
 * Cat Aowu Arcade — Core Game Engine
 * - Aowu (Attack): hold to charge (3 levels), release to unleash sonic cat roar
 * - Nage (Defend): hold to guard (uses shield bar), press right before impact for GOLDEN PARRY!
 * - Solo vs AI (multi-stage cat opponents) + 2P 4-digit Room P2P PvP
 */

import { sound } from './audio.js?v=8';
import { GameRenderer, CAT_SKINS } from './renderer.js?v=8';
import { CatAI } from './ai.js?v=8';
import { RoomNetwork } from './network.js?v=8';

const MAX_HP = 100;
const MAX_SHIELD = 100;
const PARRY_WINDOW = 0.22; // seconds after pressing Nage for golden perfect parry
const ARC_LEN = 245;       // SVG stroke-dasharray length for button arc gauges
const P1_HOME_X = 210;
const P2_HOME_X = 750;
const MIN_GAP = 165;       // Nose-to-nose head-to-head standoff gap!
const STALK_SPEED = 118;   // Creeping forward while charging Aowu
const RETREAT_SPEED = 96;  // Backing away while holding Nage defense

function createFighter(x, skinIndex) {
  return {
    x,
    knockbackX: 0,
    walkPhase: 0,
    headTilt: 0,
    skin: CAT_SKINS[skinIndex % CAT_SKINS.length],
    hp: MAX_HP,
    hpTrail: MAX_HP,
    maxHp: MAX_HP,
    shield: MAX_SHIELD,
    maxShield: MAX_SHIELD,
    shieldBroken: false,
    shieldBreakTimer: 0,
    state: 'idle', // idle | charge | roar | defend | hit | ko | win
    stateTimer: 0,
    chargeTime: 0,
    chargeLevel: 1,
    lastRoarLevel: 1,
    parryTimer: 0,
    hitFlash: 0,
    spamCount: 0,
    spamDecayTimer: 0,
    attackCooldown: 0,
  };
}

class CatAowuGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new GameRenderer(this.canvas);

    // UI elements
    this.overlayHome = document.getElementById('overlay-home');
    this.overlayRoom = document.getElementById('overlay-room');
    this.overlayResult = document.getElementById('overlay-result');
    this.resultEmblem = document.getElementById('result-emblem');
    this.streakNum = document.getElementById('streak-num');
    this.roomPill = document.getElementById('room-pill');
    this.roomPillCode = document.getElementById('room-pill-code');
    this.roomPillDot = document.getElementById('room-pill-dot');

    // Room lobby elements
    this.btnCreateRoom = document.getElementById('btn-create-room');
    this.createdCodeDisplay = document.getElementById('created-code-display');
    this.hostCodeDigits = document.getElementById('host-code-digits');
    this.hostWaitSpinner = document.getElementById('host-wait-spinner');
    this.inputRoomCode = document.getElementById('input-room-code');
    this.btnJoinRoom = document.getElementById('btn-join-room');
    this.joinStatusIcon = document.getElementById('join-status-icon');

    // Control buttons & arc gauges
    this.btnAttack = document.getElementById('btn-attack');
    this.btnDefend = document.getElementById('btn-defend');
    this.gaugeCharge = document.getElementById('gauge-charge');
    this.gaugeShield = document.getElementById('gauge-shield');

    // Game state
    this.mode = 'menu'; // menu | solo | pvp
    this.phase = 'menu'; // menu | lobby | playing | result
    this.streak = Number(localStorage.getItem('cat_aowu_streak') || '0');
    this.lossStreak = 0;
    const savedDiff = localStorage.getItem('cat_aowu_ai_diff');
    this.aiDifficulty = savedDiff !== null ? Math.max(0, Math.min(10, Number(savedDiff))) : 1.5;
    this.streakNum.textContent = String(this.streak);

    this.state = {
      time: 0,
      shake: 0,
      hitStop: 0,
      flashAlpha: 0,
      flashColor: '#ffc933',
      boltPulse: 0,
      p1: createFighter(P1_HOME_X, 0),
      p2: createFighter(P2_HOME_X, 1),
      waves: [],
      particles: [],
    };

    this.ai = null;
    this.net = new RoomNetwork({
      onReady: (code) => this._onRoomCreated(code),
      onConnected: (info) => this._onRoomConnected(info),
      onMessage: (msg) => this._onNetMessage(msg),
      onDisconnected: () => this._onNetDisconnected(),
      onError: (err) => this._onNetError(err),
    });

    this.rematchWanted = false;
    this.peerRematchWanted = false;
    this.lastFrame = performance.now();

    this._bindUI();
    this._loop(this.lastFrame);
  }

  _bindUI() {
    // Top bar
    document.getElementById('btn-home').addEventListener('click', () => {
      sound.uiClick();
      this.goHome();
    });

    document.getElementById('btn-sound').addEventListener('click', () => {
      const muted = sound.toggleMute();
      document.getElementById('icon-sound-on').classList.toggle('hidden', muted);
      document.getElementById('icon-sound-off').classList.toggle('hidden', !muted);
      if (!muted) sound.uiClick();
    });

    // Home mode buttons
    document.getElementById('btn-mode-solo').addEventListener('click', () => {
      sound.ensureContext();
      sound.uiClick();
      this.startSolo();
    });

    document.getElementById('btn-mode-pvp').addEventListener('click', () => {
      sound.ensureContext();
      sound.uiClick();
      this.openRoomLobby();
    });

    // Room lobby controls
    this.btnCreateRoom.addEventListener('click', () => {
      sound.ensureContext();
      sound.uiClick();
      this.joinStatusIcon.classList.add('hidden');
      this.createdCodeDisplay.classList.remove('hidden');
      this.hostCodeDigits.textContent = '....';
      this.hostWaitSpinner.classList.remove('hidden');
      this.net.createRoom();
    });

    document.getElementById('btn-copy-code').addEventListener('click', () => {
      sound.uiClick();
      if (this.net.roomCode && navigator.clipboard) {
        navigator.clipboard.writeText(this.net.roomCode).catch(() => {});
      }
      this.hostCodeDigits.style.color = '#4e99aa';
      setTimeout(() => (this.hostCodeDigits.style.color = ''), 350);
    });

    this.inputRoomCode.addEventListener('input', () => {
      this.inputRoomCode.value = this.inputRoomCode.value.replace(/\D/g, '').slice(0, 4);
    });

    this.btnJoinRoom.addEventListener('click', () => {
      sound.ensureContext();
      sound.uiClick();
      const code = this.inputRoomCode.value.trim();
      if (code.length !== 4) {
        this._showJoinStatus('error');
        return;
      }
      this._showJoinStatus('loading');
      this.net.joinRoom(code);
    });

    document.getElementById('btn-room-back').addEventListener('click', () => {
      sound.uiClick();
      this.goHome();
    });

    // Result actions
    document.getElementById('btn-rematch').addEventListener('click', () => {
      sound.uiClick();
      if (this.mode === 'solo') {
        this.startSolo();
      } else if (this.mode === 'pvp') {
        this.rematchWanted = true;
        this.net.send({ type: 'rematch' });
        if (this.peerRematchWanted) {
          this._startPvPRound();
        }
      }
    });

    document.getElementById('btn-result-home').addEventListener('click', () => {
      sound.uiClick();
      this.goHome();
    });

    // Arcade Buttons (Pointer Events for instant mobile touch + desktop mouse)
    const bindHoldBtn = (el, onDown, onUp) => {
      let activeId = null;
      const finish = (e) => {
        if (activeId === null) return;
        if (e && e.pointerId !== undefined && e.pointerId !== activeId) return;
        activeId = null;
        el.classList.remove('pressed');
        onUp();
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        sound.ensureContext();
        if (activeId !== null) finish();
        activeId = e.pointerId;
        try { el.setPointerCapture(e.pointerId); } catch {}
        el.classList.add('pressed');
        onDown();
      });
      el.addEventListener('pointerup', finish);
      el.addEventListener('pointercancel', finish);
      el.addEventListener('lostpointercapture', finish);
    };

    bindHoldBtn(
      this.btnAttack,
      () => this._localStartAttack(),
      () => this._localReleaseAttack()
    );
    bindHoldBtn(
      this.btnDefend,
      () => this._localStartDefend(),
      () => this._localStopDefend()
    );

    // Desktop keyboard support (Q / Shift / K / ← = Nage Defend, E / Space / J / → = Aowu Attack)
    // Uses native e.repeat instead of a sticky boolean lock so Windows IME / CapsLock can NEVER jam keys!
    const isAttackKey = (e) =>
      e.code === 'KeyE' || e.code === 'Space' || e.code === 'KeyJ' || e.code === 'ArrowRight' ||
      e.key === 'e' || e.key === 'E' || e.key === 'j' || e.key === 'J' || e.keyCode === 69;
    const isDefendKey = (e) =>
      e.code === 'KeyQ' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyK' || e.code === 'ArrowLeft' ||
      e.key === 'q' || e.key === 'Q' || e.key === 'k' || e.key === 'K' || e.keyCode === 81;

    const releaseAllKeys = () => {
      this.btnAttack.classList.remove('pressed');
      this.btnDefend.classList.remove('pressed');
      if (this.state.p1.state === 'charge') this._localReleaseAttack();
      if (this.state.p1.state === 'defend') this._localStopDefend();
    };

    document.addEventListener('keydown', (e) => {
      if (document.activeElement === this.inputRoomCode) return;
      if (e.code === 'CapsLock') {
        releaseAllKeys();
        return;
      }
      if (isAttackKey(e)) {
        e.preventDefault();
        if (e.repeat) return;
        sound.ensureContext();
        this.btnDefend.classList.remove('pressed');
        this.btnAttack.classList.add('pressed');
        this._localStartAttack();
      } else if (isDefendKey(e)) {
        e.preventDefault();
        if (e.repeat) return;
        sound.ensureContext();
        this.btnAttack.classList.remove('pressed');
        this.btnDefend.classList.add('pressed');
        this._localStartDefend();
      }
    }, true);

    document.addEventListener('keyup', (e) => {
      if (isAttackKey(e)) {
        this.btnAttack.classList.remove('pressed');
        if (this.state.p1.state === 'charge') this._localReleaseAttack();
      } else if (isDefendKey(e)) {
        this.btnDefend.classList.remove('pressed');
        if (this.state.p1.state === 'defend') this._localStopDefend();
      }
    }, true);

    window.addEventListener('blur', releaseAllKeys);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) releaseAllKeys();
    });
  }

  // --- Navigation ---
  goHome() {
    sound.stopChargeLoop();
    this.net.destroy();
    this.mode = 'menu';
    this.phase = 'menu';
    this.ai = null;
    this.roomPill.classList.add('hidden');
    this.overlayHome.classList.remove('hidden');
    this.overlayRoom.classList.add('hidden');
    this.overlayResult.classList.add('hidden');
    this._resetArena(0, 1);
  }

  startSolo() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    this.net.destroy();
    this.mode = 'solo';
    this.phase = 'playing';
    this.roomPill.classList.add('hidden');
    this.overlayHome.classList.add('hidden');
    this.overlayRoom.classList.add('hidden');
    this.overlayResult.classList.add('hidden');
    this.ai = new CatAI(this.aiDifficulty);
    this._resetArena(0, this.ai.skinIndex);
  }

  openRoomLobby() {
    this.mode = 'pvp';
    this.phase = 'lobby';
    this.ai = null;
    this.overlayHome.classList.add('hidden');
    this.overlayResult.classList.add('hidden');
    this.overlayRoom.classList.remove('hidden');
    this.createdCodeDisplay.classList.add('hidden');
    this.hostWaitSpinner.classList.add('hidden');
    this.joinStatusIcon.classList.add('hidden');
    this.inputRoomCode.value = '';
  }

  _resetArena(p1Skin, p2Skin) {
    sound.stopChargeLoop();
    this.state.p1 = createFighter(P1_HOME_X, p1Skin);
    this.state.p2 = createFighter(P2_HOME_X, p2Skin);
    this.state.waves = [];
    this.state.particles = [];
    this.state.shake = 0;
    this.state.hitStop = 0;
    this.state.flashAlpha = 0;
    this.state.boltPulse = 0;
    this.rematchWanted = false;
    this.peerRematchWanted = false;
  }

  // --- Room Networking Events ---
  _onRoomCreated(code) {
    this.hostCodeDigits.textContent = code;
    this.roomPill.classList.remove('hidden');
    this.roomPillCode.textContent = code;
    this.roomPillDot.className = 'conn-dot';
  }

  _onRoomConnected({ isHost, roomCode }) {
    this.roomPill.classList.remove('hidden');
    this.roomPillCode.textContent = roomCode;
    this.roomPillDot.className = 'conn-dot connected';
    this.overlayRoom.classList.add('hidden');
    this._startPvPRound();
  }

  _startPvPRound() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    this.phase = 'playing';
    this.overlayResult.classList.add('hidden');
    // Local player is ALWAYS drawn on the left (p1) for intuitive mobile ergonomics!
    const mySkin = this.net.isHost ? 0 : 2;
    const foeSkin = this.net.isHost ? 2 : 0;
    this._resetArena(mySkin, foeSkin);
    sound.playNage(1.2);
  }

  _onNetMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'rematch') {
      this.peerRematchWanted = true;
      if (this.rematchWanted) this._startPvPRound();
      return;
    }
    if (this.phase !== 'playing') return;

    // Opponent actions apply directly to p2 (right cat)
    if (typeof msg.x === 'number') {
      // Smoothly reconcile mirrored opponent x position
      this.state.p2.x = Math.max(this.state.p1.x + MIN_GAP, Math.min(P2_HOME_X, msg.x));
    }
    if (msg.type === 'startAttack') {
      this._fighterStartAttack(this.state.p2, false);
    } else if (msg.type === 'releaseAttack') {
      this._fighterReleaseAttack(this.state.p2, -1, msg.level, false);
    } else if (msg.type === 'startDefend') {
      this._fighterStartDefend(this.state.p2, false);
    } else if (msg.type === 'stopDefend') {
      this._fighterStopDefend(this.state.p2);
    }
  }

  _onNetDisconnected() {
    this.roomPillDot.className = 'conn-dot error';
    if (this.mode === 'pvp' && this.phase === 'playing') {
      this.goHome();
    }
  }

  _onNetError() {
    this.roomPillDot.className = 'conn-dot error';
    this._showJoinStatus('error');
  }

  _showJoinStatus(kind) {
    this.joinStatusIcon.classList.remove('hidden');
    if (kind === 'loading') {
      this.joinStatusIcon.innerHTML = `<div class="wait-dots"><span></span><span></span><span></span></div>`;
    } else {
      this.joinStatusIcon.innerHTML = `
        <svg viewBox="0 0 28 28" width="24" height="24">
          <path d="M6 6 L22 22 M22 6 L6 22" stroke="#d94c3d" stroke-width="3.6" stroke-linecap="round"/>
        </svg>`;
    }
  }

  // --- Local Player Inputs (always controls p1 on left) ---
  _localStartAttack() {
    if (this.phase !== 'playing') return;
    if (this._fighterStartAttack(this.state.p1, true)) {
      if (this.mode === 'pvp') this.net.send({ type: 'startAttack' });
    }
  }

  _localReleaseAttack() {
    if (this.phase !== 'playing') return;
    const level = this._fighterReleaseAttack(this.state.p1, 1, null, true);
    if (level && this.mode === 'pvp') {
      this.net.send({ type: 'releaseAttack', level, x: Math.round(960 - this.state.p1.x) });
    }
  }

  _localStartDefend() {
    if (this.phase !== 'playing') return;
    if (this._fighterStartDefend(this.state.p1, true)) {
      if (this.mode === 'pvp') this.net.send({ type: 'startDefend', x: Math.round(960 - this.state.p1.x) });
    }
  }

  _localStopDefend() {
    if (this.phase !== 'playing') return;
    if (this._fighterStopDefend(this.state.p1)) {
      if (this.mode === 'pvp') this.net.send({ type: 'stopDefend', x: Math.round(960 - this.state.p1.x) });
    }
  }

  // --- Fighter State Actions ---
  _fighterStartAttack(f, isLocal) {
    if (f.attackCooldown > 0) return false;
    // Allow seamless defend -> attack transition when switching Q -> E quickly
    if (f.state === 'defend') {
      f.state = 'idle';
      f.parryTimer = 0;
    }
    if (f.state !== 'idle') return false;
    f.state = 'charge';
    f.chargeTime = 0;
    f.chargeLevel = 1;
    if (isLocal) sound.startChargeLoop();
    return true;
  }

  _fighterReleaseAttack(f, dir, forcedLevel, isLocal) {
    if (f.state !== 'charge') return 0;
    if (isLocal) sound.stopChargeLoop();

    const level = forcedLevel || f.chargeLevel;
    f.state = 'roar';
    f.stateTimer = level === 1 ? 0.36 : level === 2 ? 0.32 : 0.4;
    f.lastRoarLevel = level;
    f.chargeTime = 0;

    // Anti-spam throat fatigue: spamming 3 quick Lv1 meows causes a brief breathless cooldown!
    if (level === 1) {
      f.spamCount += 1;
      f.spamDecayTimer = 1.8;
      if (f.spamCount >= 3) {
        f.attackCooldown = 0.85;
        f.spamCount = 0;
        this._spawnParticles(f.x, 315, 6, 'sweat', '#a9dce8');
      }
    } else {
      f.spamCount = 0;
      f.spamDecayTimer = 0;
    }

    // Point-blank head-to-head bonus (+20% damage when nose-to-nose!)
    const gap = Math.abs(this.state.p2.x - this.state.p1.x);
    const pointBlank = gap < 220;

    // Spawn sonic wave projectile (Lv1 = fast poke/interrupt; Lv2/Lv3 = real damage & shield pressure)
    const speed = level === 1 ? 620 : level === 2 ? 600 : 560;
    const baseDmg = level === 1 ? 5 : level === 2 ? 20 : 36;
    const damage = pointBlank ? Math.round(baseDmg * 1.2) : baseDmg;
    this.state.waves.push({
      x: f.x + dir * (pointBlank ? 62 : 84),
      y: 332,
      dir,
      level,
      speed,
      damage,
      pointBlank,
      parried: false,
      radius: level === 1 ? 28 : level === 2 ? 44 : 62,
    });

    sound.playAowu(level, dir === 1 ? 1.0 : 0.88);
    if (level >= 2) this.state.shake = Math.max(this.state.shake, level === 2 ? 6 : 13);
    this._spawnParticles(f.x + dir * 70, 330, level * 3, 'spark', level === 3 ? '#e84530' : '#ffc933');
    return level;
  }

  _fighterStartDefend(f, isLocal) {
    if (f.shieldBroken) return false;
    // Allow cancelling charge into defend for snappy responsiveness!
    if (f.state === 'charge' && isLocal) sound.stopChargeLoop();
    if (f.state !== 'idle' && f.state !== 'charge') return false;

    f.state = 'defend';
    f.chargeTime = 0;
    f.parryTimer = PARRY_WINDOW;
    sound.playNage(f === this.state.p1 ? 1.0 : 0.9);
    return true;
  }

  _fighterStopDefend(f) {
    if (f.state !== 'defend') return false;
    f.state = 'idle';
    f.parryTimer = 0;
    return true;
  }

  // --- Main Loop ---
  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const rawDt = Math.max(0, Math.min(0.05, (now - this.lastFrame) / 1000));
    this.lastFrame = now;

    try {
      this._update(rawDt);
      this.renderer.render(this.state);
      this._syncButtonUI();
    } catch (err) {
      console.error('[CatAowuGame loop error]', err);
    }
  }

  _update(dt) {
    this.state.time += dt;

    // Decay screen effects even during hit-stop
    this.state.shake = Math.max(0, this.state.shake - dt * 36);
    this.state.flashAlpha = Math.max(0, this.state.flashAlpha - dt * 2.8);
    this.state.boltPulse = Math.max(0, this.state.boltPulse - dt * 4);

    if (this.state.hitStop > 0) {
      this.state.hitStop -= dt;
      return;
    }

    // Update particles
    for (let i = this.state.particles.length - 1; i >= 0; i--) {
      const p = this.state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity || 0) * dt;
      p.rot += p.vrot * dt;
      if (p.life <= 0) this.state.particles.splice(i, 1);
    }

    if (this.phase !== 'playing') {
      // Gentle idle animation on menu/result
      this._updateFighter(this.state.p1, dt, false, 1);
      this._updateFighter(this.state.p2, dt, false, -1);
      return;
    }

    // Update both fighters & handle cat-fight stalking / retreating movement
    this._updateFighter(this.state.p1, dt, true, 1);
    this._updateFighter(this.state.p2, dt, false, -1);
    this._enforceCatSpacing();

    // Update Solo AI
    if (this.mode === 'solo' && this.ai) {
      this.ai.update(dt, this.state.p2, this.state.p1, this.state.waves, {
        startAttack: () => this._fighterStartAttack(this.state.p2, false),
        releaseAttack: () => this._fighterReleaseAttack(this.state.p2, -1, null, false),
        startDefend: () => this._fighterStartDefend(this.state.p2, false),
        stopDefend: () => this._fighterStopDefend(this.state.p2),
      });
    }

    // Update sonic waves & check clashes / impacts
    this._updateWaves(dt);
  }

  _updateFighter(f, dt, isLocal, dir = 1) {
    // Smooth red HP trail & knockback recovery
    if (f.hpTrail > f.hp) {
      f.hpTrail = Math.max(f.hp, f.hpTrail - dt * 38);
    }
    f.knockbackX *= Math.pow(0.001, dt);
    if (Math.abs(f.knockbackX) < 0.3) f.knockbackX = 0;
    f.hitFlash = Math.max(0, f.hitFlash - dt);
    f.attackCooldown = Math.max(0, f.attackCooldown - dt);
    if (f.spamDecayTimer > 0) {
      f.spamDecayTimer -= dt;
      if (f.spamDecayTimer <= 0) f.spamCount = 0;
    }

    if (f.state === 'ko' || f.state === 'win') {
      f.headTilt *= Math.pow(0.02, dt);
      return;
    }

    // Cat-fight stalking forward (Aowu charge) & cautious backpedaling (Nage defend)
    let targetTilt = 0;
    if (this.phase === 'playing') {
      if (f.state === 'charge') {
        const prevX = f.x;
        f.x += dir * STALK_SPEED * dt;
        if (Math.abs(f.x - prevX) > 0.01) {
          f.walkPhase += dt * 9.5;
        }
        // Classic sideways head-tilt while creeping closer!
        targetTilt = 0.32 + Math.min(0.16, f.chargeTime * 0.14) + Math.sin(this.state.time * 7.5 + dir) * 0.05;
      } else if (f.state === 'roar') {
        targetTilt = 0.24;
      } else if (f.state === 'defend') {
        const atHome = dir === 1 ? f.x <= P1_HOME_X : f.x >= P2_HOME_X;
        if (!atHome) {
          f.x -= dir * RETREAT_SPEED * dt;
          f.walkPhase -= dt * 10.5;
        }
        targetTilt = -0.1;
      }
    }
    f.headTilt += (targetTilt - f.headTilt) * Math.min(1, dt * 12);

    // Shield break cooldown
    if (f.shieldBroken) {
      f.shieldBreakTimer -= dt;
      f.shield = Math.min(MAX_SHIELD, f.shield + dt * 28);
      if (f.shieldBreakTimer <= 0 && f.shield >= 40) {
        f.shieldBroken = false;
      }
    } else if (f.state === 'defend') {
      f.parryTimer = Math.max(0, f.parryTimer - dt);
      f.shield = Math.max(0, f.shield - dt * 24);
      if (f.shield <= 0) {
        f.shieldBroken = true;
        f.shieldBreakTimer = 1.6;
        f.state = 'hit';
        f.stateTimer = 0.4;
        this._spawnParticles(f.x, 330, 6, 'sweat', '#a9dce8');
        sound.playBlock();
      }
    } else {
      f.shield = Math.min(MAX_SHIELD, f.shield + dt * 20);
    }

    // Charging progression (auto-unleash at 3.5s so a dropped keyup can never freeze the cat!)
    if (f.state === 'charge') {
      f.chargeTime += dt;
      f.chargeLevel = f.chargeTime >= 1.15 ? 3 : f.chargeTime >= 0.45 ? 2 : 1;
      if (isLocal) sound.updateChargeLoop(Math.min(1, f.chargeTime / 1.25));
      if (f.chargeTime >= 3.5) {
        if (isLocal) {
          this.btnAttack.classList.remove('pressed');
          this._localReleaseAttack();
        } else {
          this._fighterReleaseAttack(f, dir, 3, false);
        }
      }
    }

    // Roar / Hit recovery timers
    if (f.state === 'roar' || f.state === 'hit') {
      f.stateTimer -= dt;
      if (f.stateTimer <= 0) {
        f.state = 'idle';
      }
    }
  }

  _enforceCatSpacing() {
    const p1 = this.state.p1;
    const p2 = this.state.p2;
    p1.x = Math.max(P1_HOME_X, Math.min(480 - MIN_GAP / 2 + 45, p1.x));
    p2.x = Math.min(P2_HOME_X, Math.max(480 + MIN_GAP / 2 - 45, p2.x));

    const gap = p2.x - p1.x;
    if (gap < MIN_GAP) {
      const overlap = (MIN_GAP - gap) / 2;
      p1.x = Math.max(P1_HOME_X, p1.x - overlap);
      p2.x = Math.min(P2_HOME_X, p2.x + overlap);
      // If one cat is pinned at edge, push the other fully back
      if (p2.x - p1.x < MIN_GAP) {
        if (p1.x <= P1_HOME_X) p2.x = p1.x + MIN_GAP;
        else p1.x = p2.x - MIN_GAP;
      }
    }
  }

  _updateWaves(dt) {
    const waves = this.state.waves;

    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.x += w.dir * w.speed * dt;

      // Remove out of bounds
      if (w.x < -80 || w.x > 1040) {
        waves.splice(i, 1);
        continue;
      }

      // Check mid-air wave-vs-wave clash!
      let destroyed = false;
      for (let j = i - 1; j >= 0; j--) {
        const o = waves[j];
        if (w.dir === o.dir) continue;
        if (Math.abs(w.x - o.x) < (w.radius + o.radius) * 0.72) {
          const midX = (w.x + o.x) / 2;
          this._spawnParticles(midX, 332, 10, 'star', '#ffc933');
          this.state.shake = Math.max(this.state.shake, 9);
          this.state.boltPulse = 1;
          sound.playBlock();

          if (w.level === o.level) {
            waves.splice(i, 1);
            waves.splice(j, 1);
            i--;
            destroyed = true;
            break;
          } else if (w.level > o.level) {
            const diff = w.level - o.level;
            w.level = Math.max(1, diff);
            w.damage = Math.round(w.damage * (diff >= 2 ? 0.85 : 0.72));
            waves.splice(j, 1);
            i--;
          } else {
            const diff = o.level - w.level;
            o.level = Math.max(1, diff);
            o.damage = Math.round(o.damage * (diff >= 2 ? 0.85 : 0.72));
            waves.splice(i, 1);
            destroyed = true;
            break;
          }
        }
      }
      if (destroyed) continue;

      // Check hit on target cat
      const target = w.dir === 1 ? this.state.p2 : this.state.p1;
      const hitDist = Math.abs(w.x - target.x);
      if (hitDist < 58 + w.radius * 0.45) {
        this._resolveWaveHit(w, target, i);
      }
    }
  }

  _resolveWaveHit(w, target, waveIndex) {
    const isTargetP1 = target === this.state.p1;

    // 1. GOLDEN PERFECT PARRY!
    if (target.state === 'defend' && target.parryTimer > 0 && !w.parried) {
      w.dir *= -1;
      w.parried = true;
      w.speed *= 1.45;
      w.damage = Math.max(16, Math.round(w.damage * 1.35));
      w.x = target.x + w.dir * 86;

      target.shield = Math.min(MAX_SHIELD, target.shield + 32);
      target.parryTimer = 0;

      this.state.hitStop = 0.095;
      this.state.shake = 14;
      this.state.flashAlpha = 0.42;
      this.state.flashColor = '#ffe169';
      this.state.boltPulse = 1.2;
      this._spawnParticles(target.x + w.dir * 52, 332, 14, 'star', '#ffc933');
      sound.playParry();
      return;
    }

    // Remove projectile on impact
    this.state.waves.splice(waveIndex, 1);

    // 2. Normal Nage Block (Lv1 deals 0 chip & tiny shield drain; Lv2/Lv3 pressure shield hard)
    if (target.state === 'defend') {
      const chip = w.level === 1 && !w.parried ? 0 : Math.max(3, Math.round(w.damage * 0.22));
      const shieldDrain = w.level === 1 ? 7 : w.level === 2 ? 26 : 48;
      target.hp = Math.max(0, target.hp - chip);
      target.shield = Math.max(0, target.shield - shieldDrain);
      target.knockbackX = w.dir * (10 + w.level * 7);
      target.x = Math.max(P1_HOME_X, Math.min(P2_HOME_X, target.x + w.dir * (12 + w.level * 8)));
      target.hitFlash = chip > 0 ? 0.16 : 0;

      this.state.hitStop = 0.04;
      this.state.shake = 5 + w.level * 2;
      this._spawnParticles(target.x - w.dir * 45, 332, 7, 'spark', '#7cc0cf');
      sound.playBlock();

      if (target.shield <= 0) {
        target.shieldBroken = true;
        target.shieldBreakTimer = 1.6;
        target.state = 'hit';
        target.stateTimer = 0.45;
      }
    } else {
      // 3. Direct Hit! (Counter-hit bonus if caught charging!)
      const wasCharging = target.state === 'charge';
      if (wasCharging && isTargetP1) sound.stopChargeLoop();

      const finalDmg = wasCharging ? Math.round(w.damage * 1.3) : w.damage;
      target.hp = Math.max(0, target.hp - finalDmg);
      target.state = 'hit';
      target.stateTimer = 0.24 + w.level * 0.07;
      target.chargeTime = 0;
      target.knockbackX = w.dir * (22 + w.level * 14);
      target.x = Math.max(P1_HOME_X, Math.min(P2_HOME_X, target.x + w.dir * (w.pointBlank ? 48 : 22 + w.level * 12)));
      target.hitFlash = 0.24;

      this.state.hitStop = 0.05 + w.level * 0.025;
      this.state.shake = 8 + w.level * 6;
      this.state.boltPulse = 0.8 + w.level * 0.2;
      this._spawnParticles(target.x, 330, 6 + w.level * 3, 'fur', target.skin.coat);
      this._spawnParticles(target.x, 320, 4 + w.level * 2, 'star', '#e85d4a');
      sound.playHit(w.level);
    }

    // Check KO!
    if (target.hp <= 0) {
      this._triggerKO(target);
    }
  }

  _triggerKO(loser) {
    this.phase = 'result';
    sound.stopChargeLoop();
    const winner = loser === this.state.p1 ? this.state.p2 : this.state.p1;
    loser.state = 'ko';
    winner.state = 'win';
    this.state.waves = [];
    this.state.hitStop = 0.14;
    this.state.shake = 18;
    this.state.flashAlpha = 0.5;
    this.state.flashColor = '#fffdf7';
    this._spawnParticles(loser.x, 340, 18, 'fur', loser.skin.coat);
    this._spawnParticles(loser.x, 320, 12, 'star', '#ffc933');

    const didWin = winner === this.state.p1;
    sound.playKO();
    if (didWin) {
      setTimeout(() => sound.playWin(), 280);
      if (this.mode === 'solo') {
        this.streak += 1;
        this.lossStreak = 0;
        // Asymmetric DDA: steady climb on wins (+0.9, or +1.2 on win streak)
        const stepUp = this.streak >= 2 ? 1.2 : 0.9;
        this.aiDifficulty = Math.min(10, +(this.aiDifficulty + stepUp).toFixed(2));
        localStorage.setItem('cat_aowu_streak', String(this.streak));
        localStorage.setItem('cat_aowu_ai_diff', String(this.aiDifficulty));
        this.streakNum.textContent = String(this.streak);
      }
    } else if (this.mode === 'solo') {
      this.streak = 0;
      this.lossStreak += 1;
      // Asymmetric DDA: faster relief on losses (-1.4, or -2.2 on losing streak)
      const stepDown = this.lossStreak >= 2 ? 2.2 : 1.4;
      this.aiDifficulty = Math.max(0, +(this.aiDifficulty - stepDown).toFixed(2));
      localStorage.setItem('cat_aowu_streak', '0');
      localStorage.setItem('cat_aowu_ai_diff', String(this.aiDifficulty));
      this.streakNum.textContent = '0';
    }

    // Show pure-icon result card after dramatic KO moment
    setTimeout(() => {
      if (this.phase !== 'result') return;
      this.resultEmblem.innerHTML = didWin
        ? `<svg viewBox="0 0 80 80">
             <path d="M14 58 L10 24 L28 38 L40 14 L52 38 L70 24 L66 58 Z" fill="#ffc933" stroke="#1f1b18" stroke-width="4" stroke-linejoin="round"/>
             <circle cx="40" cy="14" r="4" fill="#ff7058" stroke="#1f1b18" stroke-width="2.5"/>
             <circle cx="10" cy="24" r="4" fill="#7cc0cf" stroke="#1f1b18" stroke-width="2.5"/>
             <circle cx="70" cy="24" r="4" fill="#7cc0cf" stroke="#1f1b18" stroke-width="2.5"/>
           </svg>`
        : `<svg viewBox="0 0 80 80">
             <circle cx="40" cy="42" r="24" fill="#f7efe0" stroke="#1f1b18" stroke-width="4"/>
             <path d="M22 26 L16 12 L32 20 M58 26 L64 12 L48 20" fill="#f7efe0" stroke="#1f1b18" stroke-width="4" stroke-linejoin="round"/>
             <path d="M27 36 L35 44 M35 36 L27 44 M45 36 L53 44 M53 36 L45 44" stroke="#1f1b18" stroke-width="3.6" stroke-linecap="round"/>
             <path d="M32 54 Q40 48 48 54" fill="none" stroke="#1f1b18" stroke-width="3.6" stroke-linecap="round"/>
           </svg>`;
      this.overlayResult.classList.remove('hidden');
    }, 650);
  }

  _spawnParticles(x, y, count, type, color) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 240;
      const maxLife = 0.28 + Math.random() * 0.35;
      this.state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 60,
        gravity: type === 'fur' || type === 'sweat' ? 420 : 0,
        size: type === 'star' ? 8 + Math.random() * 10 : 5 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        life: maxLife,
        maxLife,
        type,
        color,
      });
    }
  }

  _syncButtonUI() {
    const p1 = this.state.p1;
    // Shield arc gauge
    const shieldRatio = Math.max(0, Math.min(1, p1.shield / p1.maxShield));
    this.gaugeShield.style.strokeDashoffset = String(ARC_LEN * (1 - shieldRatio));
    this.btnDefend.classList.toggle('shield-broken', p1.shieldBroken);

    // Charge arc gauge & shake intensity
    const chargeRatio = p1.state === 'charge' ? Math.min(1, p1.chargeTime / 1.25) : 0;
    this.gaugeCharge.style.strokeDashoffset = String(ARC_LEN * (1 - chargeRatio));
    this.btnAttack.classList.remove('charging-1', 'charging-2', 'charging-3');
    this.btnAttack.classList.toggle('attack-tired', p1.attackCooldown > 0);
    if (p1.state === 'charge') {
      this.btnAttack.classList.add(`charging-${p1.chargeLevel}`);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new CatAowuGame();
});
