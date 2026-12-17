/**
 * Cat Aowu Arcade — 2D Hand-Drawn Sketchy Line-Art Renderer
 * Pure Canvas 2D, boiling hand-drawn ink lines, zero text words.
 */

const W = 960;
const H = 540;
const INK = '#1f1b18';

// Deterministic pseudo-random for boiling-line animation (~9fps hand-drawn jitter)
function jitter(seed, frame, amp = 1.6) {
  const x = Math.sin(seed * 127.1 + frame * 311.7) * 43758.5453;
  return ((x - Math.floor(x)) * 2 - 1) * amp;
}

export const CAT_SKINS = [
  { id: 'cow', coat: '#fffdf7', pattern: 'spots', accent: '#231f1c', earInner: '#f3b4a8' },
  { id: 'tabby', coat: '#f7efe0', pattern: 'stripes', accent: '#5a4e44', earInner: '#f0b6a6' },
  { id: 'orange', coat: '#ffd99e', pattern: 'stripes', accent: '#c96f28', earInner: '#f4a999' },
  { id: 'calico', coat: '#fffaf0', pattern: 'calico', accent: '#d66d34', earInner: '#f2b1a2' },
  { id: 'boss', coat: '#e6e0d6', pattern: 'mane', accent: '#36302b', earInner: '#e79e92' },
];

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  render(state) {
    const ctx = this.ctx;
    const t = state.time;
    const boil = Math.floor(t * 9); // 9fps hand-drawn line wobble

    ctx.save();
    ctx.clearRect(0, 0, W, H);

    // Apply camera shake
    if (state.shake > 0.2) {
      const sx = (Math.random() - 0.5) * state.shake * 2;
      const sy = (Math.random() - 0.5) * state.shake * 2;
      ctx.translate(sx, sy);
    }

    this._drawPaperArena(ctx, boil);

    // Draw cats (left = p1, right = p2)
    this._drawCat(ctx, state.p1, 1, t, boil);
    this._drawCat(ctx, state.p2, -1, t, boil);

    // Head-to-head standoff tension sparks when cats creep nose-to-nose!
    const gap = Math.abs(state.p2.x - state.p1.x);
    if (gap < 215 && state.p1.state !== 'ko' && state.p2.state !== 'ko') {
      this._drawStandoffSparks(ctx, (state.p1.x + state.p2.x) / 2, 326, t, boil, gap < 180);
    }

    // Draw sonic wave projectiles
    for (const wave of state.waves) {
      this._drawSonicWave(ctx, wave, t, boil);
    }

    // Draw particles (fur puffs, sparks, sweat, impact stars)
    this._drawParticles(ctx, state.particles, boil);

    // Draw center flash on parry / big clash
    if (state.flashAlpha > 0.01) {
      ctx.fillStyle = state.flashColor || `rgba(255, 215, 80, ${state.flashAlpha})`;
      ctx.globalAlpha = state.flashAlpha;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    // Top arcade HUD (always crisp above gameplay)
    this._drawHUD(ctx, state, boil);

    ctx.restore();
  }

  _drawPaperArena(ctx, boil) {
    // Warm cream paper background
    ctx.fillStyle = '#fcf8ee';
    ctx.fillRect(0, 0, W, H);

    // Subtle sketchbook cross-hatching in background
    ctx.strokeStyle = 'rgba(31, 27, 24, 0.075)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    // Light wall sketch marks
    for (let i = 0; i < 4; i++) {
      const bx = 95 + i * 240;
      ctx.moveTo(bx, 155); ctx.lineTo(bx + 42, 154);
      ctx.moveTo(bx + 12, 145); ctx.lineTo(bx + 12, 178);
      ctx.moveTo(bx + 26, 148); ctx.lineTo(bx + 25, 174);
    }
    ctx.stroke();

    // Horizon / floor line
    const floorY = 445;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(24, floorY + jitter(1, boil, 1));
    ctx.quadraticCurveTo(W * 0.5, floorY + jitter(2, boil, 1.5), W - 24, floorY + jitter(3, boil, 1));
    ctx.stroke();

    // Floor perspective boards
    ctx.strokeStyle = 'rgba(31, 27, 24, 0.16)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(40, floorY + 26); ctx.lineTo(W - 40, floorY + 26);
    ctx.moveTo(70, floorY + 58); ctx.lineTo(W - 70, floorY + 58);
    for (let i = -3; i <= 3; i++) {
      const topX = W / 2 + i * 115;
      const botX = W / 2 + i * 165;
      ctx.moveTo(topX, floorY);
      ctx.lineTo(botX, H - 10);
    }
    ctx.stroke();
  }

  _drawHUD(ctx, state, boil) {
    const padX = 28;
    const topY = 20;
    const portSize = 78;
    const barW = 315;
    const barH = 30;

    // Left Portrait + Bars (P1)
    this._drawPortrait(ctx, padX, topY, portSize, state.p1, 1, boil);
    this._drawHealthAndShield(ctx, padX + portSize + 14, topY + 8, barW, barH, state.p1, 1, boil);

    // Right Portrait + Bars (P2)
    this._drawPortrait(ctx, W - padX - portSize, topY, portSize, state.p2, -1, boil);
    this._drawHealthAndShield(ctx, W - padX - portSize - 14 - barW, topY + 8, barW, barH, state.p2, -1, boil);

    // Center Lightning Bolt
    const pulse = 1 + (state.boltPulse || 0) * 0.25;
    ctx.save();
    ctx.translate(W / 2, topY + 40);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ffc933';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(8 + jitter(10, boil, 0.8), -32);
    ctx.lineTo(-18 + jitter(11, boil, 0.8), 4);
    ctx.lineTo(-2, 4);
    ctx.lineTo(-10 + jitter(12, boil, 0.8), 34);
    ctx.lineTo(19 + jitter(13, boil, 0.8), -4);
    ctx.lineTo(2, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawPortrait(ctx, x, y, size, fighter, dir, boil) {
    ctx.save();
    // Sketchy square frame
    ctx.fillStyle = '#fffdf7';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(x + jitter(20, boil, 0.7), y + jitter(21, boil, 0.7), size, size);
    ctx.fill();
    ctx.stroke();

    // Clip to frame
    ctx.beginPath();
    ctx.rect(x + 2, y + 2, size - 4, size - 4);
    ctx.clip();

    // Draw simplified cat face inside portrait
    ctx.translate(x + size / 2, y + size / 2 + 6);
    ctx.scale(dir, 1);

    const skin = fighter.skin;
    ctx.fillStyle = skin.coat;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';

    // Head + ears
    ctx.beginPath();
    ctx.moveTo(-24, 24);
    ctx.quadraticCurveTo(-28, 0, -20, -14);
    if (fighter.state === 'defend') {
      // Airplane ears
      ctx.lineTo(-34, -18);
      ctx.lineTo(-12, -20);
    } else {
      ctx.lineTo(-24, -30);
      ctx.lineTo(-10, -20);
    }
    ctx.quadraticCurveTo(0, -23, 10, -20);
    if (fighter.state === 'defend') {
      ctx.lineTo(34, -18);
      ctx.lineTo(20, -14);
    } else {
      ctx.lineTo(24, -30);
      ctx.lineTo(20, -14);
    }
    ctx.quadraticCurveTo(28, 0, 24, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Forehead stripes if tabby/orange/boss
    if (skin.pattern === 'stripes' || skin.pattern === 'mane') {
      ctx.strokeStyle = skin.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, -20); ctx.lineTo(-4, -10);
      ctx.moveTo(0, -21); ctx.lineTo(0, -9);
      ctx.moveTo(4, -20); ctx.lineTo(4, -10);
      ctx.stroke();
    }

    // Face expression
    ctx.strokeStyle = INK;
    ctx.fillStyle = INK;
    ctx.lineWidth = 2.4;
    if (fighter.state === 'ko' || fighter.state === 'hit') {
      // X / squint eyes
      ctx.beginPath();
      ctx.moveTo(-14, -6); ctx.lineTo(-6, 1);
      ctx.moveTo(-6, -6); ctx.lineTo(-14, 1);
      ctx.moveTo(6, -6); ctx.lineTo(14, 1);
      ctx.moveTo(14, -6); ctx.lineTo(6, 1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 11, 5, Math.PI, 0);
      ctx.stroke();
    } else if (fighter.state === 'defend') {
      ctx.beginPath();
      ctx.moveTo(-14, -5); ctx.lineTo(-6, -2); ctx.lineTo(-14, 1);
      ctx.moveTo(14, -5); ctx.lineTo(6, -2); ctx.lineTo(14, 1);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5, 9); ctx.quadraticCurveTo(0, 6, 5, 9);
      ctx.stroke();
    } else if (fighter.state === 'roar' || fighter.state === 'charge') {
      ctx.beginPath();
      ctx.arc(-10, -3, 3.2, 0, Math.PI * 2);
      ctx.arc(10, -3, 3.2, 0, Math.PI * 2);
      ctx.fill();
      // Angry brows
      ctx.beginPath();
      ctx.moveTo(-16, -10); ctx.lineTo(-5, -6);
      ctx.moveTo(16, -10); ctx.lineTo(5, -6);
      ctx.stroke();
      // Open screaming mouth
      ctx.fillStyle = '#d94c3d';
      ctx.beginPath();
      ctx.ellipse(0, 10, 9, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-10, -3, 2.8, 0, Math.PI * 2);
      ctx.arc(10, -3, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-6, 7); ctx.quadraticCurveTo(0, 12, 6, 7);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawHealthAndShield(ctx, x, y, w, h, fighter, dir, boil) {
    const hpRatio = Math.max(0, Math.min(1, fighter.hp / fighter.maxHp));
    const trailRatio = Math.max(hpRatio, Math.min(1, fighter.hpTrail / fighter.maxHp));

    ctx.save();
    // Outer HP frame
    ctx.fillStyle = '#fffdf7';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.fill();

    // Inner HP fill (dir=1 fills left-to-right from center or outer; classic arcade drains toward center!)
    const innerPad = 4;
    const iw = w - innerPad * 2;
    const ih = h - innerPad * 2;

    if (dir === 1) {
      // P1 drains from right to left (keeps fill anchored on left)
      // Red damage trail
      if (trailRatio > hpRatio) {
        ctx.fillStyle = '#e85d4a';
        ctx.fillRect(x + innerPad, y + innerPad, iw * trailRatio, ih);
      }
      ctx.fillStyle = hpRatio < 0.25 ? '#e85d4a' : '#f7b22c';
      ctx.fillRect(x + innerPad, y + innerPad, iw * hpRatio, ih);
    } else {
      // P2 drains from left to right (anchored on right)
      if (trailRatio > hpRatio) {
        const tw = iw * trailRatio;
        ctx.fillStyle = '#e85d4a';
        ctx.fillRect(x + w - innerPad - tw, y + innerPad, tw, ih);
      }
      const hw = iw * hpRatio;
      ctx.fillStyle = hpRatio < 0.25 ? '#e85d4a' : '#f7b22c';
      ctx.fillRect(x + w - innerPad - hw, y + innerPad, hw, ih);
    }

    // Re-stroke frame crisp
    ctx.strokeRect(x, y, w, h);

    // Damage burst star on HP edge when recently hit
    if (fighter.hitFlash > 0) {
      const edgeX = dir === 1 ? x + innerPad + iw * hpRatio : x + w - innerPad - iw * hpRatio;
      this._drawStarBurst(ctx, edgeX, y + h / 2, 18, '#e85d4a', boil);
    }

    // Compact Shield / Stamina bar underneath
    const sy = y + h + 12;
    const sw = w * 0.56;
    const sh = 12;
    const sx = dir === 1 ? x + 26 : x + w - 26 - sw;
    const shRatio = Math.max(0, Math.min(1, fighter.shield / fighter.maxShield));

    // Tiny shield icon
    const iconX = dir === 1 ? x + 10 : x + w - 10;
    ctx.fillStyle = fighter.shieldBroken ? '#d94c3d' : '#7cc0cf';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(iconX, sy - 3);
    ctx.lineTo(iconX + 9, sy);
    ctx.lineTo(iconX + 9, sy + 8);
    ctx.quadraticCurveTo(iconX, sy + 16, iconX, sy + 16);
    ctx.quadraticCurveTo(iconX - 9, sy + 8, iconX - 9, sy + 8);
    ctx.lineTo(iconX - 9, sy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fffdf7';
    ctx.fillRect(sx, sy, sw, sh);
    ctx.fillStyle = fighter.shieldBroken ? '#e85d4a' : '#7cc0cf';
    if (dir === 1) {
      ctx.fillRect(sx + 2, sy + 2, (sw - 4) * shRatio, sh - 4);
    } else {
      const fw = (sw - 4) * shRatio;
      ctx.fillRect(sx + sw - 2 - fw, sy + 2, fw, sh - 4);
    }
    ctx.strokeRect(sx, sy, sw, sh);

    ctx.restore();
  }

  _drawCat(ctx, f, dir, t, boil) {
    const skin = f.skin;
    const baseX = f.x + f.knockbackX;
    const baseY = 445;

    ctx.save();
    ctx.translate(baseX, baseY);

    // Subtle ground shadow
    ctx.fillStyle = 'rgba(31, 27, 24, 0.12)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 74, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flip horizontally for right cat (dir = -1 faces left)
    ctx.scale(dir, 1);

    // State-based dynamic transforms
    let shakeX = 0;
    let shakeY = 0;
    let arch = 0;
    let lungeX = 0;
    let crouchY = 0;
    let bodyRot = 0;

    if (f.state === 'idle') {
      crouchY = Math.sin(t * 5.2 + (dir > 0 ? 0 : 1.7)) * 3.5;
    } else if (f.state === 'charge') {
      const ratio = Math.min(1, f.chargeTime / 1.5);
      arch = 12 + ratio * 22;
      const amp = 1.5 + ratio * 4.5;
      shakeX = (Math.random() - 0.5) * amp * 2;
      shakeY = (Math.random() - 0.5) * amp * 2;
      lungeX = -8 - ratio * 10;
    } else if (f.state === 'roar') {
      lungeX = 24;
      arch = 14;
      bodyRot = -0.06;
    } else if (f.state === 'defend') {
      lungeX = -16;
      crouchY = 16;
      bodyRot = -0.1;
    } else if (f.state === 'hit') {
      lungeX = -26;
      bodyRot = -0.22;
      shakeX = (Math.random() - 0.5) * 8;
    } else if (f.state === 'ko') {
      // Flipped belly-up on the floor!
      ctx.translate(0, -34);
      ctx.rotate(-Math.PI + 0.12);
      ctx.translate(0, 34);
    } else if (f.state === 'win') {
      crouchY = Math.abs(Math.sin(t * 6)) * -10;
    }

    ctx.translate(lungeX + shakeX, crouchY + shakeY);
    ctx.rotate(bodyRot);

    // Charge aura rings behind cat
    if (f.state === 'charge' && f.chargeTime > 0.15) {
      const lvl = f.chargeLevel;
      const auraColor = lvl >= 3 ? '#ff4d2e' : lvl === 2 ? '#ff9f3c' : '#ffc933';
      ctx.save();
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = 2.5 + lvl;
      for (let i = 0; i < lvl; i++) {
        const r = 74 + i * 16 + Math.sin(t * 18 + i) * 5;
        ctx.beginPath();
        for (let a = 0; a <= Math.PI * 2; a += Math.PI / 8) {
          const rad = r + jitter(a * 10 + i, boil, 4 + lvl * 2);
          const px = Math.cos(a) * rad * 1.15;
          const py = -86 + Math.sin(a) * rad * 0.85;
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.4;

    // 1. Puffed-up bottle-brush Tail
    const tailWag = Math.sin(t * (f.state === 'charge' ? 20 : 6)) * 10;
    ctx.fillStyle = skin.coat;
    ctx.beginPath();
    ctx.moveTo(-58, -86 - arch * 0.4);
    ctx.bezierCurveTo(-112, -110, -115 + tailWag, -185, -86 + tailWag, -206);
    ctx.bezierCurveTo(-68 + tailWag, -214, -64 + tailWag, -180, -76 + tailWag * 0.5, -138);
    ctx.bezierCurveTo(-80, -112, -62, -96, -48, -74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tail tip stripe / spot
    ctx.fillStyle = skin.accent;
    ctx.beginPath();
    ctx.arc(-84 + tailWag, -190, 9, 0, Math.PI * 2);
    ctx.fill();

    // 2. Back legs (with stalking / backpedaling paw animation!)
    const isMoving = f.state === 'charge' || f.state === 'defend';
    const backStepX = isMoving ? Math.sin(f.walkPhase) * 11 : 0;
    const backLiftY = isMoving ? Math.max(0, -Math.cos(f.walkPhase)) * 7 : 0;
    ctx.fillStyle = skin.coat;
    ctx.beginPath();
    ctx.moveTo(-58, -62);
    ctx.quadraticCurveTo(-72 + backStepX * 0.5, -30, -64 + backStepX, -4 - backLiftY);
    ctx.lineTo(-42 + backStepX, -4 - backLiftY);
    ctx.quadraticCurveTo(-40 + backStepX * 0.4, -28, -32, -52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Arched Body
    ctx.fillStyle = skin.coat;
    ctx.beginPath();
    ctx.moveTo(-60, -72);
    // Arched spine (spiky when charging/roaring!)
    if (f.state === 'charge' || f.state === 'roar') {
      ctx.lineTo(-48, -114 - arch);
      ctx.lineTo(-34, -104 - arch);
      ctx.lineTo(-22, -126 - arch);
      ctx.lineTo(-8, -112 - arch);
      ctx.lineTo(8, -124 - arch);
      ctx.lineTo(20, -106 - arch * 0.8);
      ctx.lineTo(42, -100 - arch * 0.5);
    } else {
      ctx.quadraticCurveTo(-12, -122 - arch, 44, -96);
    }
    // Chest & front
    ctx.quadraticCurveTo(64, -76, 52, -48);
    // Belly
    ctx.quadraticCurveTo(4, -44, -60, -72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Coat markings (spots / stripes / calico)
    this._drawCoatPattern(ctx, skin, arch);

    // 4. Front Legs / Paws (raised defensively during Nage!)
    ctx.fillStyle = skin.coat;
    if (f.state === 'defend') {
      // Both paws raised forward blocking!
      ctx.beginPath();
      ctx.moveTo(42, -74);
      ctx.quadraticCurveTo(78, -94, 96, -112);
      ctx.quadraticCurveTo(106, -102, 92, -88);
      ctx.quadraticCurveTo(72, -68, 46, -54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Paw pads
      ctx.fillStyle = skin.earInner;
      ctx.beginPath();
      ctx.arc(92, -102, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.state === 'win') {
      // Licking raised paw happily
      ctx.beginPath();
      ctx.moveTo(42, -64);
      ctx.quadraticCurveTo(72, -82, 76, -108);
      ctx.quadraticCurveTo(86, -106, 80, -80);
      ctx.quadraticCurveTo(66, -54, 44, -48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Grounded front legs (alternating stalking step while charging!)
      const frontStepX = f.state === 'charge' ? Math.sin(f.walkPhase + Math.PI) * 12 : 0;
      const frontLiftY = f.state === 'charge' ? Math.max(0, -Math.cos(f.walkPhase + Math.PI)) * 8 : 0;
      ctx.beginPath();
      ctx.moveTo(26, -56);
      ctx.lineTo(30 + frontStepX, -4 - frontLiftY);
      ctx.lineTo(54 + frontStepX, -4 - frontLiftY);
      ctx.quadraticCurveTo(56 + frontStepX * 0.4, -24, 48, -54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 5. Expressive Head (leans forward & lowers slightly when stalking nose-to-nose!)
    const headX = f.state === 'roar' ? 70 : f.state === 'charge' ? 66 : f.state === 'defend' ? 40 : 54;
    const headY = f.state === 'defend' ? -98 : f.state === 'charge' ? -108 - arch * 0.15 : -118 - arch * 0.25;
    this._drawCatHead(ctx, headX, headY, f, skin, t, boil);

    // 6. Anger vein symbol when charging/roaring
    if (f.state === 'charge' || f.state === 'roar') {
      this._drawAngerVein(ctx, headX - 28, headY - 46, 10 + f.chargeLevel * 2);
    }

    // 7. Defensive Shield Arc (Nage!)
    if (f.state === 'defend') {
      const isParryWindow = f.parryTimer > 0;
      ctx.save();
      ctx.strokeStyle = isParryWindow ? '#ffc933' : '#4e99aa';
      ctx.lineWidth = isParryWindow ? 9 : 6;
      ctx.beginPath();
      ctx.arc(76, -98, 66, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();

      ctx.strokeStyle = isParryWindow ? '#fff7c2' : '#bce6ef';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(82, -98, 64, -Math.PI * 0.36, Math.PI * 0.36);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Victory Crown
    if (f.state === 'win') {
      ctx.save();
      ctx.translate(headX, headY - 56 + Math.sin(t * 5) * 4);
      ctx.fillStyle = '#ffc933';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-22, 12);
      ctx.lineTo(-26, -12);
      ctx.lineTo(-10, 0);
      ctx.lineTo(0, -18);
      ctx.lineTo(10, 0);
      ctx.lineTo(26, -12);
      ctx.lineTo(22, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  _drawCoatPattern(ctx, skin, arch) {
    ctx.save();
    if (skin.pattern === 'spots') {
      ctx.fillStyle = skin.accent;
      ctx.beginPath();
      ctx.ellipse(-28, -90 - arch * 0.4, 15, 10, -0.2, 0, Math.PI * 2);
      ctx.ellipse(2, -78 - arch * 0.3, 12, 9, 0.3, 0, Math.PI * 2);
      ctx.ellipse(-42, -68, 9, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (skin.pattern === 'stripes' || skin.pattern === 'mane') {
      ctx.strokeStyle = skin.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = -36; i <= 14; i += 16) {
        ctx.moveTo(i, -104 - arch * 0.5);
        ctx.lineTo(i - 4, -78 - arch * 0.3);
      }
      ctx.stroke();
    } else if (skin.pattern === 'calico') {
      ctx.fillStyle = '#e07b39';
      ctx.beginPath();
      ctx.ellipse(-26, -88 - arch * 0.4, 16, 11, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2c2723';
      ctx.beginPath();
      ctx.ellipse(8, -80 - arch * 0.3, 13, 9, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawCatHead(ctx, hx, hy, f, skin, t, boil) {
    ctx.save();
    ctx.translate(hx, hy);
    // Hilarious real-cat sideways head tilt while stalking closer!
    if (f.headTilt) {
      ctx.rotate(f.headTilt);
    }

    ctx.fillStyle = skin.coat;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;

    // Ears (flat airplane ears when defending/hit, perked back when roaring)
    if (f.state === 'defend' || f.state === 'hit') {
      // Flattened airplane ears
      ctx.beginPath();
      ctx.moveTo(-24, -18);
      ctx.lineTo(-50, -14);
      ctx.lineTo(-28, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(6, -24);
      ctx.lineTo(-12, -36);
      ctx.lineTo(-4, -18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Back ear
      ctx.beginPath();
      ctx.moveTo(-20, -24);
      ctx.lineTo(-28, -50);
      ctx.lineTo(-4, -30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Front ear
      ctx.beginPath();
      ctx.moveTo(2, -28);
      ctx.lineTo(14, -52);
      ctx.lineTo(24, -22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Round sketchy head
    ctx.beginPath();
    ctx.ellipse(0, 0, 36 + jitter(40, boil, 0.8), 31 + jitter(41, boil, 0.8), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eyes
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    if (f.state === 'defend' || f.state === 'hit') {
      // Tightly shut > < eyes
      ctx.beginPath();
      ctx.moveTo(-12, -9); ctx.lineTo(-2, -4); ctx.lineTo(-12, 1);
      ctx.moveTo(22, -9); ctx.lineTo(12, -4); ctx.lineTo(22, 1);
      ctx.stroke();
    } else if (f.state === 'ko') {
      // Dizzy X eyes
      ctx.beginPath();
      ctx.moveTo(-12, -10); ctx.lineTo(-2, 0);
      ctx.moveTo(-2, -10); ctx.lineTo(-12, 0);
      ctx.moveTo(10, -10); ctx.lineTo(20, 0);
      ctx.moveTo(20, -10); ctx.lineTo(10, 0);
      ctx.stroke();
    } else if (f.state === 'win') {
      // Happy ^ ^ eyes
      ctx.beginPath();
      ctx.arc(-6, -4, 6, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(16, -4, 6, Math.PI, 0);
      ctx.stroke();
    } else if (f.state === 'roar' || f.state === 'charge') {
      // Wide manic saucer eyes!
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(-5, -6, 9, 0, Math.PI * 2);
      ctx.arc(17, -6, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-3, -6, 3.5, 0, Math.PI * 2);
      ctx.arc(19, -6, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Angry furrowed brows
      ctx.beginPath();
      ctx.moveTo(-15, -16); ctx.lineTo(2, -11);
      ctx.moveTo(26, -16); ctx.lineTo(10, -11);
      ctx.stroke();
    } else {
      // Fierce idle eyes
      ctx.beginPath();
      ctx.arc(-4, -5, 4, 0, Math.PI * 2);
      ctx.arc(16, -5, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-12, -13); ctx.lineTo(2, -9);
      ctx.moveTo(24, -13); ctx.lineTo(10, -9);
      ctx.stroke();
    }

    // Little triangle nose
    ctx.fillStyle = skin.earInner;
    ctx.beginPath();
    ctx.moveTo(6, 2);
    ctx.lineTo(12, 2);
    ctx.lineTo(9, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mouth (HUGE screaming mouth during roar / charge!)
    if (f.state === 'roar') {
      const mSize = 11 + f.lastRoarLevel * 4;
      ctx.fillStyle = '#c93b2b';
      ctx.beginPath();
      ctx.ellipse(12, 16, mSize, mSize * 0.82, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Tongue
      ctx.fillStyle = '#f28b82';
      ctx.beginPath();
      ctx.ellipse(12, 22, mSize * 0.55, mSize * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      // Little white fangs
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(4, 9); ctx.lineTo(7, 16); ctx.lineTo(10, 9);
      ctx.moveTo(15, 9); ctx.lineTo(18, 16); ctx.lineTo(21, 9);
      ctx.fill();
    } else if (f.state === 'charge') {
      const open = 4 + Math.min(1, f.chargeTime / 1.4) * 9;
      ctx.fillStyle = '#c93b2b';
      ctx.beginPath();
      ctx.ellipse(10, 15, open * 0.9, open, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (f.state === 'defend') {
      // Gritted teeth / tense mouth
      ctx.beginPath();
      ctx.moveTo(2, 14);
      ctx.quadraticCurveTo(9, 10, 16, 14);
      ctx.stroke();
    } else {
      // Classic :3 mouth
      ctx.beginPath();
      ctx.moveTo(2, 11);
      ctx.quadraticCurveTo(6, 15, 9, 11);
      ctx.quadraticCurveTo(12, 15, 16, 11);
      ctx.stroke();
    }

    // Whiskers
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-22, 4); ctx.lineTo(-42, 0);
    ctx.moveTo(-22, 10); ctx.lineTo(-40, 13);
    ctx.moveTo(26, 4); ctx.lineTo(44, 0);
    ctx.moveTo(26, 10); ctx.lineTo(42, 13);
    ctx.stroke();

    ctx.restore();
  }

  _drawSonicWave(ctx, w, t, boil) {
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.scale(w.dir, 1);

    const scale = w.level === 1 ? 0.72 : w.level === 2 ? 1.05 : 1.45;
    ctx.scale(scale, scale);

    const isParried = w.parried;
    const mainColor = isParried ? '#ffc933' : w.level === 3 ? '#e84530' : w.level === 2 ? '#f58231' : '#2c2723';

    // Trailing comic speed lines
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-54, -24); ctx.lineTo(-14, -14);
    ctx.moveTo(-64, 0); ctx.lineTo(-16, 0);
    ctx.moveTo(-54, 24); ctx.lineTo(-14, 14);
    ctx.stroke();

    // Concentric jagged sonic arcs
    for (let ring = 0; ring < (w.level >= 2 ? 3 : 2); ring++) {
      const rx = ring * 16;
      const rad = 36 + ring * 14;
      ctx.strokeStyle = ring === 0 ? mainColor : INK;
      ctx.lineWidth = ring === 0 ? 5 : 3.2;
      ctx.beginPath();
      for (let a = -Math.PI * 0.42; a <= Math.PI * 0.42; a += Math.PI * 0.14) {
        const jag = (Math.round(a * 10) % 2 === 0 ? 6 : -4) + jitter(a * 20 + ring, boil, 2.5);
        const px = rx + Math.cos(a) * (rad + jag);
        const py = Math.sin(a) * (rad + jag);
        if (a === -Math.PI * 0.42) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Comic exclamation marks & mini lightning bolts (ZERO text letters!)
    ctx.fillStyle = isParried ? '#ffe169' : '#e84530';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    const bangs = w.level;
    for (let i = 0; i < bangs; i++) {
      const bx = -12 + i * 13;
      const by = -46 - (i % 2) * 8;
      // Exclamation bar
      ctx.beginPath();
      ctx.moveTo(bx - 3, by - 14);
      ctx.lineTo(bx + 3, by - 14);
      ctx.lineTo(bx + 1.5, by);
      ctx.lineTo(bx - 1.5, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Exclamation dot
      ctx.beginPath();
      ctx.arc(bx, by + 6, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Mini lightning bolt below wave for level 2+
    if (w.level >= 2 || isParried) {
      ctx.fillStyle = '#ffc933';
      ctx.beginPath();
      ctx.moveTo(4, 34);
      ctx.lineTo(-10, 50);
      ctx.lineTo(-1, 50);
      ctx.lineTo(-8, 66);
      ctx.lineTo(12, 46);
      ctx.lineTo(2, 46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawParticles(ctx, particles, boil) {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      if (p.type === 'star') {
        this._drawStarBurst(ctx, 0, 0, p.size, p.color, boil);
      } else if (p.type === 'fur') {
        ctx.fillStyle = p.color;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.arc(p.size * 0.7, -p.size * 0.3, p.size * 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.type === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-p.size, 0);
        ctx.lineTo(p.size, 0);
        ctx.stroke();
      } else if (p.type === 'sweat') {
        ctx.fillStyle = '#a9dce8';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.quadraticCurveTo(p.size, p.size * 0.5, 0, p.size);
        ctx.quadraticCurveTo(-p.size, p.size * 0.5, 0, -p.size);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  _drawStarBurst(ctx, x, y, r, color, boil) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const spikes = 7;
    for (let i = 0; i < spikes * 2; i++) {
      const rad = i % 2 === 0 ? r : r * 0.45;
      const a = (i * Math.PI) / spikes;
      const px = Math.cos(a) * rad + jitter(i, boil, 1);
      const py = Math.sin(a) * rad + jitter(i + 5, boil, 1);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawStandoffSparks(ctx, x, y, t, boil, intense) {
    ctx.save();
    ctx.translate(x, y);
    const rays = intense ? 7 : 4;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + t * 5;
      const r1 = 8 + Math.abs(jitter(i * 3, boil, 5));
      const r2 = (intense ? 34 : 22) + Math.abs(jitter(i * 7, boil, 9));
      ctx.strokeStyle = i % 2 === 0 ? '#e84530' : '#ffc933';
      ctx.lineWidth = intense ? 3.2 : 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a + 0.14) * ((r1 + r2) * 0.52), Math.sin(a + 0.14) * ((r1 + r2) * 0.52));
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawAngerVein(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#d94c3d';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.4); ctx.quadraticCurveTo(-s * 0.3, -s * 0.3, -s * 0.4, -s);
    ctx.moveTo(s, -s * 0.4); ctx.quadraticCurveTo(s * 0.3, -s * 0.3, s * 0.4, -s);
    ctx.moveTo(-s, s * 0.4); ctx.quadraticCurveTo(-s * 0.3, s * 0.3, -s * 0.4, s);
    ctx.moveTo(s, s * 0.4); ctx.quadraticCurveTo(s * 0.3, s * 0.3, s * 0.4, s);
    ctx.stroke();
    ctx.restore();
  }
}
