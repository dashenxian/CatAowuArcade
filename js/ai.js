/**
 * Cat Aowu Arcade — Dynamic Difficulty Adjustment (DDA) AI Cat Brain
 *
 * Uses a continuous difficulty rating [0.0 .. 10.0]:
 * - 0.0 ~ 2.0 : Chill playful cat (slow reaction, rare parry, frequent openings)
 * - 2.5 ~ 5.0 : Orange brawler (starts charging big Aowu & blocking)
 * - 5.0 ~ 7.5 : Tricky Calico (mixes interrupts and parries)
 * - 7.5 ~ 10.0: Boss Maine Coon (intense arcade mind-games, still beatable)
 */

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class CatAI {
  constructor(difficulty = 1.5) {
    this.difficulty = Math.max(0, Math.min(10, difficulty));
    const d = this.difficulty / 10; // normalized 0.0 -> 1.0

    // Skin progresses visually with AI strength
    const skinIndex =
      this.difficulty < 2.5 ? 1 :
      this.difficulty < 5.0 ? 2 :
      this.difficulty < 7.5 ? 3 : 4;

    this.profile = {
      skinIndex,
      reaction: lerp(0.48, 0.19, d),
      parryChance: lerp(0.02, 0.44, d),
      blockChance: lerp(0.22, 0.76, d),
      spamBoost: lerp(0.05, 0.34, d),
      interruptChance: lerp(0.15, 0.62, d),
      chargePref: lerp(0.38, 0.80, d),
      thinkMin: lerp(1.05, 0.34, d),
      thinkMax: lerp(1.85, 0.68, d),
    };

    this.thinkTimer = lerp(1.1, 0.45, d);
    this.targetChargeDur = 0;
    this.defendHoldTimer = 0;
    this.reactDelay = 0;
    this.pendingDefend = false;
  }

  get skinIndex() {
    return this.profile.skinIndex;
  }

  update(dt, me, enemy, waves, actions) {
    if (me.state === 'ko' || me.state === 'win' || me.state === 'hit') {
      this.pendingDefend = false;
      this.defendHoldTimer = 0;
      return;
    }

    // 1. Check incoming waves aimed at me
    const incoming = waves.find(w => w.dir === 1 && w.x < me.x && w.x > enemy.x - 40);
    if (incoming && !me.shieldBroken) {
      const dist = me.x - incoming.x;
      const timeToHit = dist / Math.max(100, incoming.speed);

      // If currently charging and wave is about to hit, decide whether to release early
      if (me.state === 'charge' && timeToHit < 0.26) {
        if (Math.random() < 0.5 + (this.difficulty / 20)) {
          actions.releaseAttack();
        }
        return;
      }

      // Schedule a defensive reaction scaled smoothly by DDA difficulty
      if (me.state === 'idle' && !this.pendingDefend && timeToHit < 0.62) {
        const spamExtra =
          enemy.spamCount >= 2 ? this.profile.spamBoost :
          enemy.spamCount === 1 ? this.profile.spamBoost * 0.35 : 0;
        const wantParry = Math.random() < Math.min(0.75, this.profile.parryChance + spamExtra);
        const wantBlock = Math.random() < Math.min(0.88, this.profile.blockChance + spamExtra);

        if (wantParry) {
          this.pendingDefend = true;
          this.reactDelay = Math.max(0.01, timeToHit - 0.12);
          this.defendHoldTimer = 0.26;
        } else if (wantBlock) {
          this.pendingDefend = true;
          this.reactDelay = Math.max(0.02, timeToHit - this.profile.reaction);
          this.defendHoldTimer = 0.38;
        }
      }
    }

    // Execute scheduled defense
    if (this.pendingDefend) {
      this.reactDelay -= dt;
      if (this.reactDelay <= 0) {
        this.pendingDefend = false;
        if (me.state === 'idle' && !me.shieldBroken) {
          actions.startDefend();
        }
      }
      return;
    }

    // Release defense after hold timer expires and no immediate wave
    if (me.state === 'defend') {
      this.defendHoldTimer -= dt;
      if (this.defendHoldTimer <= 0 && !incoming) {
        actions.stopDefend();
      }
      return;
    }

    // Manage active charge
    if (me.state === 'charge') {
      if (me.chargeTime >= this.targetChargeDur) {
        actions.releaseAttack();
        this.thinkTimer = this._rand(this.profile.thinkMin, this.profile.thinkMax);
      }
      return;
    }

    // Idle decision making
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0 && me.state === 'idle') {
      // If enemy is charging, sometimes fire a quick interrupt meow (gentle at low DDA)
      if (enemy.state === 'charge' && Math.random() < this.profile.interruptChance) {
        this.targetChargeDur = 0.08;
        actions.startAttack();
        return;
      }

      // Choose charge duration based on difficulty & personality
      const roll = Math.random();
      if (roll < 0.38) {
        this.targetChargeDur = 0.1 + Math.random() * 0.18; // Level 1 quick
      } else if (roll < 0.38 + (1 - this.profile.chargePref) * 0.5) {
        this.targetChargeDur = 0.55 + Math.random() * 0.35; // Level 2 medium
      } else {
        this.targetChargeDur = 1.2 + Math.random() * 0.25; // Level 3 MAX AOWU
      }
      actions.startAttack();
    }
  }

  _rand(min, max) {
    return min + Math.random() * (max - min);
  }
}
