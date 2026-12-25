import { GameEvent, WorldId } from '../engine/types';
import { WORLD_PALETTES } from './palette';

export interface Particle {
  x: number; // in tile units
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export class ParticleSystem {
  particles: Particle[] = [];

  clear(): void {
    this.particles = [];
  }

  spawnFromEvent(ev: GameEvent, world: WorldId): void {
    const cx = ev.x + 0.5;
    const cy = ev.y + 0.5;
    const pal = WORLD_PALETTES[world];

    switch (ev.type) {
      case 'diamond':
        this.burst(cx, cy, 10, '#c084fc', '#f5d0fe', 2.4, 0.45);
        break;
      case 'red_diamond':
        this.burst(cx, cy, 18, '#fb7185', '#fef08a', 3.0, 0.65);
        break;
      case 'chest':
        this.burst(cx, cy, 22, '#facc15', '#fef9c3', 3.4, 0.7);
        break;
      case 'heart':
        this.burst(cx, cy, 10, '#f43f5e', '#fecdd3', 2.0, 0.5);
        break;
      case 'vine_cut':
        this.burst(cx, cy, 8, pal.vineBase, pal.vineHighlight, 2.0, 0.35, 3.0);
        break;
      case 'boulder_land':
        this.burst(cx, cy + 0.35, 8, '#a8a29e', '#d6d3d1', 1.8, 0.35, 2.5);
        break;
      case 'hammer':
        this.burst(cx, cy, 14, '#cbd5e1', '#facc15', 3.2, 0.45, 4.0);
        break;
      case 'splash':
        this.burst(cx, cy, 14, '#38bdf8', '#fb923c', 2.6, 0.5, 4.0);
        break;
      case 'crush':
        this.burst(cx, cy, 16, '#ef4444', '#fca5a5', 3.0, 0.5, 3.0);
        break;
      case 'secret_reveal':
        this.burst(cx, cy, 24, '#fde047', '#ffffff', 3.5, 0.8);
        break;
      case 'checkpoint':
        this.burst(cx, cy, 18, '#38bdf8', '#e0f2fe', 2.8, 0.7);
        break;
      case 'tool_pickup':
        this.burst(cx, cy, 26, '#fbbf24', '#ffffff', 3.6, 0.9);
        break;
      case 'hurt':
      case 'die':
        this.burst(cx, cy, 16, '#ef4444', '#fde047', 3.0, 0.55, 2.5);
        break;
      case 'boss_hit':
        this.burst(cx, cy, 22, '#f97316', '#fef08a', 3.8, 0.6, 2.0);
        break;
      case 'boss_defeat':
        this.burst(cx, cy, 42, '#facc15', '#38bdf8', 4.6, 1.1, 1.5);
        break;
      case 'stage_clear':
      case 'secret_clear':
        this.burst(cx, cy, 32, '#fde047', '#c084fc', 4.0, 0.9);
        break;
      default:
        break;
    }
  }

  private burst(
    x: number,
    y: number,
    count: number,
    colorA: string,
    colorB: string,
    speed: number,
    life: number,
    gravity = 0
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - (gravity > 0 ? 0.8 : 0),
        size: 2 + Math.floor(Math.random() * 3),
        color: i % 2 === 0 ? colorA : colorB,
        life,
        maxLife: life,
        gravity,
      });
    }
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }
}
