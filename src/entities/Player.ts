import type {
  ClassDefinition,
  ClassId,
  CrisisFragmentKind,
  RelicType,
  SpiritBuffId,
  Vec2,
} from '../engine/types';
import { drawSprite } from '../graphics/PixelArt';
import type { SpriteBank } from '../graphics/Sprites';
import type { AtlasMap } from '../world/AtlasMap';
import { CLASS_DEFINITIONS } from './Classes';
import type { ArenaCollisionContext } from './Enemy';

export interface RelicCounts {
  move_speed: number;
  attack_speed: number;
  attack_damage: number;
}

export class Player {
  public x: number;
  public y: number;
  public readonly radius = 16;

  public classId: ClassId = 'sorceress';
  public maxHp = 100;
  public hp = 100;
  public level = 1;
  public xp = 0;
  public xpToNext = 18;
  public chaosOrbs = 0;

  // Bonus cumulatifs (classe + reliques + shop + cartes)
  public moveSpeedBonus = 0;
  public attackSpeedBonus = 0;
  public damageBonus = 0;
  public aoeBonus = 0;
  public magnetBonus = 0;
  public readonly relics: RelicCounts = {
    move_speed: 0,
    attack_speed: 0,
    attack_damage: 0,
  };

  // Réserve de Spirit (1 aura/buff persistant PoE 2)
  public spiritBuff: SpiritBuffId | null = null;

  // Crisis Fragments collectés sur les 3 types de Citadelles
  public readonly crisisFragments = new Set<CrisisFragmentKind>();

  // Flacon de Vie rechargeable aux kills (Life Flask PoE 2)
  public readonly maxFlaskCharges = 3;
  public flaskCharges = 3;
  public flaskChargeProgress = 0;
  public readonly killsPerFlaskCharge = 18;

  public readonly basePickupRadius = 96;
  public facingLeft = false;
  public isCycloning = false;
  public cycloneRadius = 0;
  public cycloneSpinAngle = 0;

  // Dodge Roll (Roulade d'esquive PoE 2 sur Espace)
  private dodgeTimer = 0;
  private dodgeRecoveryTimer = 0;
  private readonly dodgeDuration = 0.28;
  private readonly dodgeRecovery = 0.22;
  private dodgeDirX = 1;
  private dodgeDirY = 0;

  // Traînée de cape / direction fluide
  private lastMoveDirX = 1;
  private lastMoveDirY = 0;
  private capeSwayPhase = 0;

  private readonly baseSpeed = 222;
  private readonly baseHpRegen = 0.6;
  private readonly invulnerabilityDuration = 0.45;
  private invulnerabilityTimer = 0;
  private hitFlashTimer = 0;
  private walkAnimTimer = 0;
  private isMoving = false;

  constructor(startX: number, startY: number, classId: ClassId = 'sorceress') {
    this.x = startX;
    this.y = startY;
    this.reset(startX, startY, classId);
  }

  public getClassDef(): ClassDefinition {
    return CLASS_DEFINITIONS[this.classId];
  }

  public reset(startX: number, startY: number, classId: ClassId = this.classId): void {
    this.classId = classId;
    const cls = CLASS_DEFINITIONS[classId];

    this.x = startX;
    this.y = startY;
    this.maxHp = 100 + cls.bonusMaxHp;
    this.hp = this.maxHp;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 18;
    this.chaosOrbs = 0;

    this.moveSpeedBonus = cls.bonusMoveSpeed;
    this.attackSpeedBonus = cls.bonusAttackSpeed;
    this.damageBonus = cls.bonusDamage;
    this.aoeBonus = cls.bonusAoe;
    this.magnetBonus = cls.bonusMagnet;
    this.relics.move_speed = 0;
    this.relics.attack_speed = 0;
    this.relics.attack_damage = 0;

    this.spiritBuff = null;
    this.crisisFragments.clear();

    this.flaskCharges = this.maxFlaskCharges;
    this.flaskChargeProgress = 0;

    this.facingLeft = false;
    this.isCycloning = false;
    this.cycloneRadius = 0;
    this.cycloneSpinAngle = 0;
    this.dodgeTimer = 0;
    this.dodgeRecoveryTimer = 0;
    this.dodgeDirX = 1;
    this.dodgeDirY = 0;
    this.lastMoveDirX = 1;
    this.lastMoveDirY = 0;
    this.invulnerabilityTimer = 0;
    this.hitFlashTimer = 0;
    this.walkAnimTimer = 0;
    this.isMoving = false;
  }

  public getMoveSpeed(): number {
    const cycloneBoost = this.isCycloning ? 1.08 : 1.0;
    return this.baseSpeed * (1 + this.moveSpeedBonus) * cycloneBoost;
  }

  public getAttackSpeedMultiplier(): number {
    return 1 + this.attackSpeedBonus;
  }

  public getDamageMultiplier(): number {
    return 1 + this.damageBonus;
  }

  public getAoeMultiplier(): number {
    return 1 + this.aoeBonus;
  }

  public getPickupRadius(): number {
    return this.basePickupRadius * (1 + this.magnetBonus);
  }

  public isDodgeRolling(): boolean {
    return this.dodgeTimer > 0;
  }

  public getDodgeCooldownRatio(): number {
    if (this.dodgeTimer > 0) return 1;
    if (this.dodgeRecoveryTimer > 0) {
      return Math.min(1, this.dodgeRecoveryTimer / this.dodgeRecovery);
    }
    return 0;
  }

  public startDodgeRoll(moveVec: Vec2): boolean {
    if (this.dodgeTimer > 0 || this.dodgeRecoveryTimer > 0 || this.hp <= 0) {
      return false;
    }

    const len = Math.hypot(moveVec.x, moveVec.y);
    if (len > 0.05) {
      this.dodgeDirX = moveVec.x / len;
      this.dodgeDirY = moveVec.y / len;
    } else {
      this.dodgeDirX = this.lastMoveDirX;
      this.dodgeDirY = this.lastMoveDirY;
    }

    if (this.dodgeDirX < -0.05) this.facingLeft = true;
    else if (this.dodgeDirX > 0.05) this.facingLeft = false;

    this.dodgeTimer = this.dodgeDuration;
    return true;
  }

  public useLifeFlask(): number {
    if (this.flaskCharges <= 0 || this.hp <= 0 || this.hp >= this.maxHp) {
      return 0;
    }
    this.flaskCharges -= 1;
    const healAmount = Math.round(this.maxHp * 0.42);
    return this.heal(healAmount);
  }

  public gainFlaskKillProgress(points = 1): boolean {
    if (this.flaskCharges >= this.maxFlaskCharges) {
      this.flaskChargeProgress = 0;
      return false;
    }
    this.flaskChargeProgress += points;
    let gained = false;
    while (this.flaskChargeProgress >= this.killsPerFlaskCharge && this.flaskCharges < this.maxFlaskCharges) {
      this.flaskChargeProgress -= this.killsPerFlaskCharge;
      this.flaskCharges += 1;
      gained = true;
    }
    if (this.flaskCharges >= this.maxFlaskCharges) {
      this.flaskChargeProgress = 0;
    }
    return gained;
  }

  public applyRelic(type: RelicType): { title: string; detail: string } {
    this.relics[type] += 1;
    if (type === 'move_speed') {
      this.moveSpeedBonus += 0.1;
      return { title: 'Bottes de Hâte', detail: '+10% Vitesse de déplacement' };
    }
    if (type === 'attack_speed') {
      this.attackSpeedBonus += 0.12;
      return { title: 'Gemme de Célérité', detail: "+12% Vitesse d'attaque" };
    }
    this.damageBonus += 0.15;
    return { title: 'Lame de Fureur', detail: "+15% Dégâts d'attaque" };
  }

  public heal(amount: number): number {
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    return Math.round(this.hp - before);
  }

  /**
   * Ajoute l'XP en boucle while pour gérer les multi-level-ups sur un gros drop de Boss.
   * Retourne le nombre de niveaux gagnés.
   */
  public addXp(amount: number): number {
    this.xp += amount;
    let gained = 0;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.xpToNext = Math.round(20 * Math.pow(1.26, this.level - 1) + this.level * 12);
      this.hp = Math.min(this.maxHp, this.hp + 10);
      gained += 1;
    }
    return gained;
  }

  public update(
    dt: number,
    moveVec: Vec2,
    world: AtlasMap,
    confinementCircle?: { x: number; y: number; radius: number } | null,
    arena?: ArenaCollisionContext | null
  ): void {
    if (this.invulnerabilityTimer > 0) this.invulnerabilityTimer -= dt;
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;
    if (this.dodgeRecoveryTimer > 0) this.dodgeRecoveryTimer = Math.max(0, this.dodgeRecoveryTimer - dt);

    if (this.hp > 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + this.baseHpRegen * dt);
    }

    this.capeSwayPhase += dt * (this.isMoving || this.dodgeTimer > 0 ? 11 : 4.2);

    let dx = moveVec.x;
    let dy = moveVec.y;
    let speed = this.getMoveSpeed();

    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      dx = this.dodgeDirX;
      dy = this.dodgeDirY;
      const progress = 1 - Math.max(0, this.dodgeTimer) / this.dodgeDuration;
      const rollFactor = progress < 0.65 ? 2.45 : 1.5;
      speed = this.getMoveSpeed() * rollFactor;
      if (this.dodgeTimer <= 0) {
        this.dodgeTimer = 0;
        this.dodgeRecoveryTimer = this.dodgeRecovery;
      }
    } else {
      this.isMoving = Math.abs(moveVec.x) > 0.01 || Math.abs(moveVec.y) > 0.01;
      if (this.isMoving) {
        this.lastMoveDirX = moveVec.x;
        this.lastMoveDirY = moveVec.y;
      }
      if (moveVec.x < -0.05) this.facingLeft = true;
      else if (moveVec.x > 0.05) this.facingLeft = false;
    }

    if (this.isMoving || this.dodgeTimer > 0) {
      this.walkAnimTimer += dt * 7.8;
    } else {
      this.walkAnimTimer = 0;
    }

    if (this.isCycloning) {
      this.cycloneSpinAngle += dt * 16;
    }

    const nextX = this.x + dx * speed * dt;
    const nextY = this.y + dy * speed * dt;

    if (arena) {
      let rx = nextX;
      let ry = nextY;
      for (let i = 0; i < arena.pillars.length; i++) {
        const pil = arena.pillars[i];
        if (!pil) continue;
        const pdx = rx - pil.x;
        const pdy = ry - pil.y;
        const minDist = this.radius + pil.radius;
        const dSq = pdx * pdx + pdy * pdy;
        if (dSq < minDist * minDist) {
          const d = Math.sqrt(dSq) || 0.001;
          rx = pil.x + (pdx / d) * minDist;
          ry = pil.y + (pdy / d) * minDist;
        }
      }
      const adx = rx - arena.x;
      const ady = ry - arena.y;
      const aDist = Math.hypot(adx, ady);
      const maxR = arena.radius - this.radius - 6;
      if (aDist > maxR && aDist > 0.001) {
        rx = arena.x + (adx / aDist) * maxR;
        ry = arena.y + (ady / aDist) * maxR;
      }
      this.x = rx;
      this.y = ry;
    } else {
      const resolved = world.resolveObstacles({ x: nextX, y: nextY }, this.radius);
      this.x = resolved.x;
      this.y = resolved.y;

      // Confinement d'un événement Ritual actif
      if (confinementCircle) {
        const rx = this.x - confinementCircle.x;
        const ry = this.y - confinementCircle.y;
        const dist = Math.hypot(rx, ry);
        const maxR = confinementCircle.radius - this.radius - 6;
        if (dist > maxR && dist > 0.001) {
          this.x = confinementCircle.x + (rx / dist) * maxR;
          this.y = confinementCircle.y + (ry / dist) * maxR;
        }
      }
    }
  }

  /**
   * Les attaques de type slam massif de Boss (`ignoresDodge = true`) traversent l'invulnérabilité de la roulade.
   */
  public takeDamage(amount: number, ignoresDodge = false): boolean {
    if (this.hp <= 0) return false;
    if (!ignoresDodge && this.dodgeTimer > 0) return false;
    if (this.invulnerabilityTimer > 0) return false;

    this.hp = Math.max(0, this.hp - amount);
    this.invulnerabilityTimer = this.invulnerabilityDuration;
    this.hitFlashTimer = 0.14;
    return true;
  }

  public isDead(): boolean {
    return this.hp <= 0;
  }

  public render(ctx: CanvasRenderingContext2D, sprites: SpriteBank): void {
    const cls = this.getClassDef();
    ctx.save();

    // Aura persistante Blasphemy (Spirit Buff)
    if (this.spiritBuff === 'blasphemy') {
      ctx.save();
      ctx.fillStyle = 'rgba(147, 51, 234, 0.1)';
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(Math.round(this.x), Math.round(this.y + 2), 155, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Visuel Cyclone
    if (this.isCycloning && this.cycloneRadius > 0) {
      ctx.save();
      ctx.translate(Math.round(this.x), Math.round(this.y - 6));

      ctx.fillStyle = 'rgba(148, 197, 255, 0.13)';
      ctx.beginPath();
      ctx.arc(0, 0, this.cycloneRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(226, 232, 240, 0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, this.cycloneRadius, this.cycloneSpinAngle, this.cycloneSpinAngle + Math.PI * 0.85);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        this.cycloneRadius * 0.78,
        this.cycloneSpinAngle + Math.PI,
        this.cycloneSpinAngle + Math.PI * 1.85
      );
      ctx.stroke();

      ctx.rotate(this.cycloneSpinAngle);
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(Math.round(this.cycloneRadius * 0.45), -3, Math.round(this.cycloneRadius * 0.48), 5);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(Math.round(this.cycloneRadius * 0.55), -1, Math.round(this.cycloneRadius * 0.35), 2);
      }
      ctx.restore();
    }

    // Anneau discret sous l'Exilé (teinté par la classe, ou cyan lumineux pendant la roulade)
    ctx.strokeStyle = this.dodgeTimer > 0 ? '#7dd3fc' : 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = this.dodgeTimer > 0 ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.ellipse(Math.round(this.x), Math.round(this.y + 4), 21, 9.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Ombre au sol
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(Math.round(this.x), Math.round(this.y + 4), 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cape dynamique qui flotte dans la direction opposée au mouvement
    if (this.dodgeTimer <= 0) {
      const capeBackX = -this.lastMoveDirX * (this.isMoving ? 15 : 8);
      const capeBackY = -this.lastMoveDirY * (this.isMoving ? 9 : 4);
      const sway = Math.sin(this.capeSwayPhase) * (this.isMoving ? 4 : 2);
      const anchorX = Math.round(this.x);
      const anchorY = Math.round(this.y - 24);

      ctx.fillStyle = cls.capeColor;
      ctx.beginPath();
      ctx.moveTo(anchorX - 5, anchorY);
      ctx.lineTo(anchorX + 5, anchorY);
      ctx.lineTo(anchorX + capeBackX + 7 + sway, anchorY + 20 + capeBackY);
      ctx.lineTo(anchorX + capeBackX - 7 + sway, anchorY + 20 + capeBackY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = cls.capeHighlight;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(anchorX + capeBackX - 6 + sway, anchorY + 19 + capeBackY);
      ctx.lineTo(anchorX + capeBackX + 6 + sway, anchorY + 19 + capeBackY);
      ctx.stroke();
    }

    if (this.invulnerabilityTimer > 0 && Math.floor(this.invulnerabilityTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    const bank = sprites.classes[this.classId];
    const frameIdx = this.isMoving ? Math.floor(this.walkAnimTimer) % bank.frames.length : 0;
    const bounceY = this.isMoving ? Math.abs(Math.sin(this.walkAnimTimer * Math.PI)) * -3 : 0;
    const flip = this.isCycloning
      ? Math.floor(this.cycloneSpinAngle / Math.PI) % 2 === 0
      : this.facingLeft;

    const spriteSet = this.hitFlashTimer > 0 ? bank.flashFrames : bank.frames;
    const frame = spriteSet[frameIdx] ?? spriteSet[0];

    if (frame) {
      if (this.dodgeTimer > 0) {
        // Animation de roulade compacte et tournoyante
        const rollProgress = 1 - this.dodgeTimer / this.dodgeDuration;
        const spin = rollProgress * Math.PI * 2 * (this.dodgeDirX >= 0 ? 1 : -1);
        ctx.save();
        ctx.translate(Math.round(this.x), Math.round(this.y - 12));
        ctx.rotate(spin);
        ctx.scale(0.92, 0.82);
        drawSprite(ctx, frame, 0, 12, 3, flip, 0.5, 0.5);
        ctx.restore();
      } else {
        drawSprite(ctx, frame, this.x, this.y + 4 + bounceY, 3, flip, 0.5, 0.9);
      }
    }

    ctx.restore();
  }
}
