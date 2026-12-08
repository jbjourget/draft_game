import type { Vec2 } from '../engine/types';
import type { Arena } from '../world/Arena';
import { Projectile } from './Projectile';

export class Player {
  public x: number;
  public y: number;
  public readonly radius = 18;
  public readonly maxHp = 5;
  public hp: number;
  public aimAngle = 0;

  private readonly speed = 250;
  private readonly fireCooldown = 0.2;
  private fireTimer = 0;
  private invulnerabilityTimer = 0;
  private readonly invulnerabilityDuration = 0.65;

  constructor(startX: number, startY: number) {
    this.x = startX;
    this.y = startY;
    this.hp = this.maxHp;
  }

  public reset(startX: number, startY: number): void {
    this.x = startX;
    this.y = startY;
    this.hp = this.maxHp;
    this.aimAngle = 0;
    this.fireTimer = 0;
    this.invulnerabilityTimer = 0;
  }

  public update(
    dt: number,
    moveVec: Vec2,
    aimTargetWorld: Vec2,
    wantsToFire: boolean,
    arena: Arena,
    projectiles: Projectile[]
  ): void {
    if (this.fireTimer > 0) {
      this.fireTimer -= dt;
    }
    if (this.invulnerabilityTimer > 0) {
      this.invulnerabilityTimer -= dt;
    }

    // Déplacement ZQSD / WASD borné à l'arène
    const nextPos = arena.clampPosition(
      {
        x: this.x + moveVec.x * this.speed * dt,
        y: this.y + moveVec.y * this.speed * dt,
      },
      this.radius
    );
    this.x = nextPos.x;
    this.y = nextPos.y;

    // Orientation vers le curseur de la souris
    this.aimAngle = Math.atan2(aimTargetWorld.y - this.y, aimTargetWorld.x - this.x);

    // Tir au clic gauche
    if (wantsToFire && this.fireTimer <= 0) {
      this.fireTimer = this.fireCooldown;
      const muzzleDistance = 26;
      const spawnX = this.x + Math.cos(this.aimAngle) * muzzleDistance;
      const spawnY = this.y + Math.sin(this.aimAngle) * muzzleDistance;
      projectiles.push(new Projectile(spawnX, spawnY, this.aimAngle));
    }
  }

  public takeDamage(amount: number): boolean {
    if (this.invulnerabilityTimer > 0 || this.hp <= 0) {
      return false;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.invulnerabilityTimer = this.invulnerabilityDuration;
    return true;
  }

  public isDead(): boolean {
    return this.hp <= 0;
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    // Clignotement pendant les frames d'invulnérabilité
    if (this.invulnerabilityTimer > 0) {
      const blink = Math.floor(this.invulnerabilityTimer * 16) % 2 === 0;
      if (blink) {
        ctx.globalAlpha = 0.45;
      }
    }

    // Ombre au sol
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(this.x, this.y + 5, 22, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(this.x, this.y);
    ctx.rotate(this.aimAngle);

    const outlineColor = '#4a2208';
    const furOrange = '#e07a2f';
    const furLightOrange = '#ec8d42';
    const furWhite = '#fff7eb';
    const earPink = '#f4b69c';

    // Petites pattes blanches (4 coins)
    ctx.fillStyle = furWhite;
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 1.8;
    const paws: Array<[number, number]> = [
      [11, -13],
      [11, 13],
      [-14, -12],
      [-14, 12],
    ];
    for (const [px, py] of paws) {
      ctx.beginPath();
      ctx.ellipse(px, py, 5, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Corps allongé du Corgi (roux)
    ctx.fillStyle = furOrange;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-3, 0, 20, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tache blanche arrière + petite queue ronde de Corgi
    ctx.fillStyle = furWhite;
    ctx.beginPath();
    ctx.ellipse(-18, 0, 5, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(-23, 0, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = furWhite;
    ctx.fill();
    ctx.stroke();

    // Collerette / poitrail blanc
    ctx.fillStyle = furWhite;
    ctx.beginPath();
    ctx.ellipse(7, 0, 9, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Grandes oreilles pointues (gauche et droite)
    for (const side of [-1, 1] as const) {
      // Oreille externe rousse
      ctx.fillStyle = furOrange;
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(7, side * 8);
      ctx.lineTo(5, side * 25);
      ctx.lineTo(16, side * 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Intérieur rose de l'oreille
      ctx.fillStyle = earPink;
      ctx.beginPath();
      ctx.moveTo(8.8, side * 9.5);
      ctx.lineTo(6.6, side * 20.5);
      ctx.lineTo(14.2, side * 8.5);
      ctx.closePath();
      ctx.fill();
    }

    // Tête rousse
    ctx.fillStyle = furLightOrange;
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(11, 0, 10.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Liste blanche sur le front + museau blanc
    ctx.fillStyle = furWhite;
    ctx.beginPath();
    ctx.ellipse(14, 0, 8, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(20.5, 0, 6, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Yeux sombres vifs
    ctx.fillStyle = '#1b1410';
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.arc(15, side * 5.2, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Truffe noire au bout du museau
    ctx.fillStyle = '#1b1410';
    ctx.beginPath();
    ctx.ellipse(25.5, 0, 2.3, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
