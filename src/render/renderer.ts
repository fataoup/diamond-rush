import { GameEngine } from '../engine/game';
import { WORLD_PALETTES } from './palette';
import { ParticleSystem } from './particles';
import { SpriteAtlas, TILE_SIZE } from './sprites';

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

export class GameRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private atlas = new SpriteAtlas();
  private particles = new ParticleSystem();
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private cameraX = 0;
  private cameraY = 0;
  private cameraInit = false;
  private motes: AmbientMote[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    this.initMotes();
  }

  private initMotes(): void {
    this.motes = Array.from({ length: 28 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.04,
      vy: 0.02 + Math.random() * 0.05,
      size: 2 + Math.floor(Math.random() * 2),
      alpha: 0.25 + Math.random() * 0.5,
    }));
  }

  resetForLevel(): void {
    this.particles.clear();
    this.cameraInit = false;
    this.shakeTimer = 0;
  }

  triggerShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  ingestEvents(engine: GameEngine, events: ReturnType<GameEngine['drainEvents']>): void {
    for (const ev of events) {
      this.particles.spawnFromEvent(ev, engine.level.world);
      if (ev.type === 'boulder_land' || ev.type === 'hammer') {
        this.triggerShake(3, 0.12);
      } else if (ev.type === 'hurt' || ev.type === 'boss_hit' || ev.type === 'crush') {
        this.triggerShake(6, 0.22);
      } else if (ev.type === 'boss_defeat') {
        this.triggerShake(10, 0.45);
      }
    }
  }

  render(engine: GameEngine, dt: number): void {
    this.particles.update(dt);
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    const targetW = Math.max(320, Math.floor(rect.width * dpr));
    const targetH = Math.max(240, Math.floor(rect.height * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = false;

    const viewW = rect.width;
    const viewH = rect.height;
    const world = engine.level.world;
    const pal = WORLD_PALETTES[world];

    // Background fill
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, viewW, viewH);

    // Responsive zoom so level looks crisp & legible at any window size
    const mapPixW = engine.grid.width * TILE_SIZE;
    const mapPixH = engine.grid.height * TILE_SIZE;
    const fitScale = Math.min((viewW - 24) / mapPixW, (viewH - 24) / mapPixH);
    const scale = Math.max(1.25, Math.min(2.4, fitScale));

    // Smooth player interpolated world position
    const pInterp = Math.min(1, engine.player.moveTimer / Math.max(0.001, engine.player.moveDuration));
    const playerWorldX = (engine.player.prevX + (engine.player.x - engine.player.prevX) * pInterp + 0.5) * TILE_SIZE;
    const playerWorldY = (engine.player.prevY + (engine.player.y - engine.player.prevY) * pInterp + 0.5) * TILE_SIZE;

    const desiredCamX = playerWorldX - viewW / (2 * scale);
    const desiredCamY = playerWorldY - viewH / (2 * scale);

    if (!this.cameraInit) {
      this.cameraX = desiredCamX;
      this.cameraY = desiredCamY;
      this.cameraInit = true;
    } else {
      const follow = Math.min(1, dt * 8);
      this.cameraX += (desiredCamX - this.cameraX) * follow;
      this.cameraY += (desiredCamY - this.cameraY) * follow;
    }

    // Clamp or center camera nicely
    const maxCamX = mapPixW - viewW / scale;
    const maxCamY = mapPixH - viewH / scale;
    const camX = maxCamX <= 0 ? maxCamX / 2 : Math.max(0, Math.min(maxCamX, this.cameraX));
    const camY = maxCamY <= 0 ? maxCamY / 2 : Math.max(0, Math.min(maxCamY, this.cameraY));

    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeIntensity : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeIntensity : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);
    ctx.scale(scale, scale);
    ctx.translate(-Math.round(camX), -Math.round(camY));

    const animFrame = Math.floor(engine.elapsedTime * 4) % 2;
    const exitUnlocked = engine.isExitUnlocked();

    // 1. Draw tiles
    for (let y = 0; y < engine.grid.height; y++) {
      for (let x = 0; x < engine.grid.width; x++) {
        // Hidden room mask renders as a temple wall until discovered!
        if (engine.grid.isSecretHidden(x, y)) {
          const fakeWall = this.atlas.getTileSprite(world, 'wall', 0);
          ctx.drawImage(fakeWall, x * TILE_SIZE, y * TILE_SIZE);
          // Subtle golden shimmer when Compass is active
          if (engine.compassHint) {
            ctx.fillStyle = `rgba(253, 224, 71, ${0.15 + 0.12 * Math.sin(engine.elapsedTime * 8)})`;
            ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
          }
          continue;
        }

        const tile = engine.grid.getTile(x, y);
        let variant = (x + y) & 1;
        if (tile === 'water' || tile === 'lava') variant = animFrame;
        else if (tile === 'gate_a') variant = engine.openGates.a ? 1 : 0;
        else if (tile === 'gate_b') variant = engine.openGates.b ? 1 : 0;
        else if (tile === 'gate_c') variant = engine.openGates.c ? 1 : 0;
        else if (tile === 'toggle_gate') variant = engine.openGates.toggle ? 1 : 0;
        else if (tile === 'exit') variant = exitUnlocked ? 1 : 0;
        else if (tile === 'spikes') variant = engine.spikesExtended ? 1 : 0;
        else if (tile === 'flame_trap') variant = engine.flamesActive ? 1 : 0;

        const spr = this.atlas.getTileSprite(world, tile, variant);
        ctx.drawImage(spr, x * TILE_SIZE, y * TILE_SIZE);
      }
    }

    // 2. Draw entities (skip entities hidden inside unrevealed secret rooms)
    for (const e of engine.entities) {
      if (!e.alive) continue;
      if (engine.grid.isSecretHidden(e.x, e.y)) continue;

      const t = Math.min(1, e.moveTimer / Math.max(0.001, e.moveDuration));
      const ex = (e.prevX + (e.x - e.prevX) * t) * TILE_SIZE;
      const ey = (e.prevY + (e.y - e.prevY) * t) * TILE_SIZE;

      if (e.kind === 'projectile') {
        this.drawProjectile(ctx, ex, ey, e.projectileType ?? 'arrow');
        continue;
      }

      const spr = this.atlas.getEntitySprite(world, e.kind, animFrame, e.stunTimer > 0);
      ctx.drawImage(spr, ex, ey);
    }

    // 3. Draw Boss
    if (engine.boss && engine.boss.alive) {
      const b = engine.boss;
      // Draw body segments first (for Anaconda)
      for (const seg of b.segments) {
        const segSpr = this.atlas.getBossSprite(b.kind, false, animFrame, b.stunTimer > 0);
        ctx.drawImage(segSpr, seg.x * TILE_SIZE, seg.y * TILE_SIZE);
      }
      const headSpr = this.atlas.getBossSprite(b.kind, true, animFrame, b.stunTimer > 0);
      if (b.invulnTimer <= 0 || Math.floor(engine.elapsedTime * 16) % 2 === 0) {
        ctx.drawImage(headSpr, b.x * TILE_SIZE, b.y * TILE_SIZE);
      }
    }

    // 4. Draw Hook Beam if active
    if (engine.hookBeam) {
      const hb = engine.hookBeam;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo((hb.startX + 0.5) * TILE_SIZE, (hb.startY + 0.5) * TILE_SIZE);
      ctx.lineTo((hb.endX + 0.5) * TILE_SIZE, (hb.endY + 0.5) * TILE_SIZE);
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc((hb.endX + 0.5) * TILE_SIZE, (hb.endY + 0.5) * TILE_SIZE, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Draw Player
    if (engine.player.alive) {
      const blink = engine.player.invulnTimer > 0 && Math.floor(engine.elapsedTime * 16) % 2 === 1;
      if (!blink) {
        const pxPos = (engine.player.prevX + (engine.player.x - engine.player.prevX) * pInterp) * TILE_SIZE;
        const pyPos = (engine.player.prevY + (engine.player.y - engine.player.prevY) * pInterp) * TILE_SIZE;
        const walkFrame = pInterp < 1 ? Math.floor(engine.elapsedTime * 12) % 2 : 0;
        const pSpr = this.atlas.getPlayerSprite(
          engine.player.facing,
          walkFrame,
          engine.player.pushAnimTimer > 0 || engine.player.toolAnimTimer > 0
        );
        ctx.drawImage(pSpr, pxPos, pyPos);
      }
    }

    // 6. Draw Compass Guidance Beacon & Arrow
    if (engine.compassHint) {
      const ch = engine.compassHint;
      const tx = (ch.targetX + 0.5) * TILE_SIZE;
      const ty = (ch.targetY + 0.5) * TILE_SIZE;
      const pulseR = 12 + Math.sin(engine.elapsedTime * 10) * 4;

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(tx, ty, pulseR, 0, Math.PI * 2);
      ctx.stroke();

      // Pointer near player pointing toward target
      const ang = Math.atan2(ty - playerWorldY, tx - playerWorldX);
      const ax = playerWorldX + Math.cos(ang) * 24;
      const ay = playerWorldY + Math.sin(ang) * 24;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 7. Draw Particles
    for (const p of this.particles.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x * TILE_SIZE - p.size / 2, p.y * TILE_SIZE - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    ctx.restore(); // end world transform

    // 8. Ambient world atmosphere (jungle spores / castle embers / snow)
    ctx.fillStyle = pal.ambientTint;
    ctx.fillRect(0, 0, viewW, viewH);
    for (const m of this.motes) {
      m.x = (m.x + m.vx * dt + 1) % 1;
      m.y = (m.y + m.vy * dt * (world === 'bavaria' ? -1 : 1) + 1) % 1;
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = pal.ambientParticle;
      ctx.fillRect(m.x * viewW, m.y * viewH, m.size, m.size);
    }
    ctx.globalAlpha = 1;

    // Soft atmospheric vignette
    const grad = ctx.createRadialGradient(
      viewW / 2,
      viewH / 2,
      Math.min(viewW, viewH) * 0.35,
      viewW / 2,
      viewH / 2,
      Math.max(viewW, viewH) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.restore();
  }

  private drawProjectile(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    type: 'arrow' | 'fire' | 'snowball' | 'icicle'
  ): void {
    if (type === 'fire') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(x + 16, y + 16, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(x + 16, y + 16, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'snowball') {
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.arc(x + 16, y + 16, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x + 14, y + 14, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'icicle') {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(x + 10, y + 4);
      ctx.lineTo(x + 22, y + 4);
      ctx.lineTo(x + 16, y + 28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x + 14, y + 6, 3, 14);
    } else {
      // Temple poison dart
      ctx.fillStyle = '#fde047';
      ctx.fillRect(x + 8, y + 14, 16, 4);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(x + 20, y + 13, 5, 6);
    }
  }
}
