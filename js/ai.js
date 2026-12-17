/**
 * Cat Aowu Arcade — Multi-Personality AI Cat Brains
 * Scales smoothly with player's win streak.
 */

const PROFILES = [
  // Stage 0: Playful Tabby (friendly warm-up, still punishes mindless mashing)
  { skinIndex: 1, reaction: 0.36, parryChance: 0.22, blockChance: 0.58, chargePref: 0.50, thinkMin: 0.52, thinkMax: 1.05 },
  // Stage 1: Orange Cat (loves charging big Aowu!)
  { skinIndex: 2, reaction: 0.30, parryChance: 0.32, blockChance: 0.65, chargePref: 0.85, thinkMin: 0.45, thinkMax: 0.90 },
  // Stage 2: Tricky Calico (fast interrupts & strong defense)
  { skinIndex: 3, reaction: 0.24, parryChance: 0.45, blockChance: 0.78, chargePref: 0.58, thinkMin: 0.38, thinkMax: 0.75 },
  // Stage 3+: Boss Maine Coon (fierce arcade challenge)
  { skinIndex: 4, reaction: 0.18, parryChance: 0.58, blockChance: 0.86, chargePref: 0.78, thinkMin: 0.30, thinkMax: 0.65 },
];

export class CatAI {
  constructor(streak = 0) {
    this.profile = PROFILES[Math.min(streak, PROFILES.length - 1)];
    this.thinkTimer = 0.7;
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

      // If currently charging and wave is about to hit, decide whether to fire early or defend
      if (me.state === 'charge' && timeToHit < 0.28) {
        actions.releaseAttack();
        return;
      }

      // Schedule a defensive reaction (anti-spam: drastically boost parry if player is mashing Lv1!)
      if (me.state === 'idle' && !this.pendingDefend && timeToHit < 0.62) {
        const spamBoost = enemy.spamCount >= 2 ? 0.42 : enemy.spamCount === 1 ? 0.14 : 0;
        const wantParry = Math.random() < Math.min(0.88, this.profile.parryChance + spamBoost);
        const wantBlock = Math.random() < Math.min(0.95, this.profile.blockChance + spamBoost);
        if (wantParry) {
          this.pendingDefend = true;
          this.reactDelay = Math.max(0.01, timeToHit - 0.12);
          this.defendHoldTimer = 0.26;
        } else if (wantBlock) {
          this.pendingDefend = true;
          this.reactDelay = Math.max(0.02, timeToHit - this.profile.reaction);
          this.defendHoldTimer = 0.36;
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
      // If enemy is charging, sometimes fire a quick interrupt meow!
      if (enemy.state === 'charge' && Math.random() < 0.58) {
        this.targetChargeDur = 0.08;
        actions.startAttack();
        return;
      }

      // Choose charge duration based on personality
      const roll = Math.random();
      if (roll < 0.35) {
        this.targetChargeDur = 0.1 + Math.random() * 0.18; // Level 1 quick
      } else if (roll < 0.35 + (1 - this.profile.chargePref) * 0.5) {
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
