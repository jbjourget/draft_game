import type { RelicType, Vec2 } from '../engine/types';
import { drawSprite } from '../graphics/PixelArt';
import type { SpriteBank } from '../graphics/Sprites';
import type { AtlasMap } from '../world/AtlasMap';

export interface RelicCounts {
  move_speed: number;
  attack_speed: number;
  attack_damage: number;
}

export class Player {
  public x: number;
  public y: number;
  public readonly radius = 16;

  public maxHp = 100;
  public hp = 100;
  public level = 1;
  public xp = 0;
  public xpToNext = 18;

  // Bonus cumulatifs des reliques + cartes de maîtrise
  public moveSpeedBonus = 0; // +0.10 = +10%
  public attackSpeedBonus = 0; // +0.12 = +12%
  public damageBonus = 0; // +0.15 = +15%
  public readonly relics: RelicCounts = {
    move_speed: 0,
    attack_speed: 0,
    attack_damage: 0,
  };

  public pickupRadius = 96;
  public facingLeft = false;
  public isCycloning = false;
  public cycloneRadius = 0;
  public cycloneSpinAngle = 0;

  private readonly baseSpeed = 215;
  private readonly baseHpRegen = 0.6; // Légère régénération passive façon survivor
  private readonly invulnerabilityDuration = 0.45;
  private invulnerabilityTimer = 0;
  private hitFlashTimer = 0;
  private walkAnimTimer = 0;
  private isMoving = false;

  constructor(startX: number, startY: number) {
    this.x = startX;
    this.y = startY;
  }

  public reset(startX: number, startY: number): void {
    this.x = startX;
    this.y = startY;
    this.maxHp = 100;
    this.hp = 100;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 18;
    this.moveSpeedBonus = 0;
    this.attackSpeedBonus = 0;
    this.damageBonus = 0;
    this.relics.move_speed = 0;
    this.relics.attack_speed = 0;
    this.relics.attack_damage = 0;
    this.facingLeft = false;
    this.isCycloning = false;
    this.cycloneRadius = 0;
    this.cycloneSpinAngle = 0;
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

  public applyRelic(type: RelicType): { title: string; detail: string } {
    this.relics[type] += 1;
    if (type === 'move_speed') {
      this.moveSpeedBonus += 0.1;
      return { title: 'Bottes de Hâte', detail: '+10% Vitesse de déplacement' };
    }
    if (type === 'attack_speed') {
      this.attackSpeedBonus += 0.12;
      return { title: 'Gemme de Célérité', detail: '+12% Vitesse d\'attaque' };
    }
    this.damageBonus += 0.15;
    return { title: 'Lame de Fureur', detail: '+15% Dégâts d\'attaque' };
  }

  public heal(amount: number): number {
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    return Math.round(this.hp - before);
  }

  public addXp(amount: number): boolean {
    this.xp += amount;
    if (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.xpToNext = Math.round(24 * Math.pow(1.32, this.level - 1) + this.level * 10);
      // Petit soin de confort au passage de niveau
      this.hp = Math.min(this.maxHp, this.hp + 8);
      return true;
    }
    return false;
  }

  public update(dt: number, moveVec: Vec2, world: AtlasMap): void {
    if (this.invulnerabilityTimer > 0) this.invulnerabilityTimer -= dt;
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;

    if (this.hp > 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + this.baseHpRegen * dt);
    }

    this.isMoving = Math.abs(moveVec.x) > 0.01 || Math.abs(moveVec.y) > 0.01;
    if (moveVec.x < -0.05) this.facingLeft = true;
    else if (moveVec.x > 0.05) this.facingLeft = false;

    if (this.isMoving) {
      this.walkAnimTimer += dt * 7.5;
    } else {
      this.walkAnimTimer = 0;
    }

    if (this.isCycloning) {
      this.cycloneSpinAngle += dt * 16;
    }

    const speed = this.getMoveSpeed();
    const resolved = world.resolveObstacles(
      {
        x: this.x + moveVec.x * speed * dt,
        y: this.y + moveVec.y * speed * dt,
      },
      this.radius
    );
    this.x = resolved.x;
    this.y = resolved.y;
  }

  public takeDamage(amount: number): boolean {
    if (this.invulnerabilityTimer > 0 || this.hp <= 0) {
      return false;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.invulnerabilityTimer = this.invulnerabilityDuration;
    this.hitFlashTimer = 0.14;
    return true;
  }

  public isDead(): boolean {
    return this.hp <= 0;
  }

  public render(ctx: CanvasRenderingContext2D, sprites: SpriteBank): void {
    ctx.save();

    // Halo tourbillonnant de Cyclone sous/autour du Corgi
    if (this.isCycloning && this.cycloneRadius > 0) {
      ctx.save();
      ctx.translate(Math.round(this.x), Math.round(this.y - 6));

      ctx.fillStyle = 'rgba(148, 197, 255, 0.13)';
      ctx.beginPath();
      ctx.arc(0, 0, this.cycloneRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, this.cycloneRadius, this.cycloneSpinAngle, this.cycloneSpinAngle + Math.PI * 0.85);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.8)';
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

      // Lames tourbillonnantes pixel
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

    // Petit cercle au sol façon Pokémon Survivor (image_2)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(Math.round(this.x), Math.round(this.y + 4), 22, 10, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Ombre au sol
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(Math.round(this.x), Math.round(this.y + 4), 17, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Clignotement pendant l'invulnérabilité
    if (this.invulnerabilityTimer > 0 && Math.floor(this.invulnerabilityTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    const frameIdx = this.isMoving ? Math.floor(this.walkAnimTimer) % 2 : 0;
    const bounceY = this.isMoving ? Math.abs(Math.sin(this.walkAnimTimer * Math.PI)) * -3 : 0;
    const flip = this.isCycloning
      ? Math.floor(this.cycloneSpinAngle / Math.PI) % 2 === 0
      : this.facingLeft;

    const spriteSet = this.hitFlashTimer > 0 ? sprites.corgi.flashFrames : sprites.corgi.frames;
    const frame = spriteSet[frameIdx] ?? spriteSet[0];
    if (frame) {
      drawSprite(ctx, frame, this.x, this.y + 4 + bounceY, 3, flip, 0.5, 0.88);
    }

    ctx.restore();
  }
}
