import { BossKind, Direction, EntityKind, TileType, ToolId, WorldId } from '../engine/types';
import { WORLD_PALETTES, WorldPalette } from './palette';

export const TILE_SIZE = 32;

function createCanvas(w = TILE_SIZE, h = TILE_SIZE): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/**
 * Procedural pixel-art sprite cache.
 * Renders crisp 32x32 tiles & animated characters with beveled retro shading for all 3 worlds.
 */
export class SpriteAtlas {
  private tileCache = new Map<string, HTMLCanvasElement>();
  private entityCache = new Map<string, HTMLCanvasElement>();

  getTileSprite(world: WorldId, tile: TileType, variant = 0): HTMLCanvasElement {
    const key = `${world}:${tile}:${variant}`;
    let c = this.tileCache.get(key);
    if (!c) {
      c = this.buildTile(world, tile, variant);
      this.tileCache.set(key, c);
    }
    return c;
  }

  getPlayerSprite(facing: Direction, frame: number, pushing: boolean): HTMLCanvasElement {
    const key = `player:${facing}:${frame % 2}:${pushing ? 1 : 0}`;
    let c = this.entityCache.get(key);
    if (!c) {
      c = this.buildPlayer(facing, frame % 2, pushing);
      this.entityCache.set(key, c);
    }
    return c;
  }

  getEntitySprite(world: WorldId, kind: EntityKind, frame: number, stunned = false): HTMLCanvasElement {
    const key = `ent:${world}:${kind}:${frame % 2}:${stunned ? 1 : 0}`;
    let c = this.entityCache.get(key);
    if (!c) {
      c = this.buildEntity(world, kind, frame % 2, stunned);
      this.entityCache.set(key, c);
    }
    return c;
  }

  getBossSprite(kind: BossKind, isHead: boolean, frame: number, stunned: boolean): HTMLCanvasElement {
    const key = `boss:${kind}:${isHead ? 1 : 0}:${frame % 2}:${stunned ? 1 : 0}`;
    let c = this.entityCache.get(key);
    if (!c) {
      c = this.buildBoss(kind, isHead, frame % 2, stunned);
      this.entityCache.set(key, c);
    }
    return c;
  }

  getToolIcon(tool: ToolId): HTMLCanvasElement {
    const key = `tool:${tool}`;
    let c = this.entityCache.get(key);
    if (!c) {
      c = this.buildToolSprite(tool);
      this.entityCache.set(key, c);
    }
    return c;
  }

  private drawFloor(ctx: CanvasRenderingContext2D, pal: WorldPalette, alt: number): void {
    px(ctx, 0, 0, 32, 32, alt ? pal.floorB : pal.floorA);
    // Subtle carved temple flagstones
    px(ctx, 1, 1, 14, 14, pal.floorAccent);
    px(ctx, 2, 2, 12, 12, alt ? pal.floorB : pal.floorA);
    px(ctx, 17, 17, 14, 14, pal.floorAccent);
    px(ctx, 18, 18, 12, 12, alt ? pal.floorB : pal.floorA);
    // Tiny mortar dots
    px(ctx, 15, 0, 1, 32, 'rgba(0,0,0,0.16)');
    px(ctx, 0, 15, 32, 1, 'rgba(0,0,0,0.16)');
  }

  private buildTile(world: WorldId, tile: TileType, variant: number): HTMLCanvasElement {
    const [c, ctx] = createCanvas();
    const pal = WORLD_PALETTES[world];
    this.drawFloor(ctx, pal, variant & 1);

    switch (tile) {
      case 'empty':
        break;

      case 'wall': {
        px(ctx, 0, 0, 32, 32, pal.wallDark);
        // Beveled 2-row temple bricks
        px(ctx, 1, 1, 14, 13, pal.wallBase);
        px(ctx, 1, 1, 14, 2, pal.wallLight);
        px(ctx, 1, 1, 2, 13, pal.wallLight);

        px(ctx, 17, 1, 14, 13, pal.wallBase);
        px(ctx, 17, 1, 14, 2, pal.wallLight);
        px(ctx, 17, 1, 2, 13, pal.wallLight);

        px(ctx, 1, 17, 6, 13, pal.wallBase);
        px(ctx, 1, 17, 6, 2, pal.wallLight);

        px(ctx, 9, 17, 14, 13, pal.wallBase);
        px(ctx, 9, 17, 14, 2, pal.wallLight);
        px(ctx, 9, 17, 2, 13, pal.wallLight);

        px(ctx, 25, 17, 6, 13, pal.wallBase);
        px(ctx, 25, 17, 6, 2, pal.wallLight);

        // World thematic top trim (moss / gothic iron / snow cap)
        if (world === 'angkor') {
          px(ctx, 2, 1, 10, 3, pal.wallTrim);
          px(ctx, 18, 1, 9, 2, pal.wallTrim);
          px(ctx, 4, 4, 4, 2, pal.wallTrim);
        } else if (world === 'tibet') {
          px(ctx, 0, 0, 32, 4, pal.wallTrim);
          px(ctx, 3, 4, 7, 2, pal.wallTrim);
          px(ctx, 19, 4, 9, 2, pal.wallTrim);
        } else {
          px(ctx, 6, 6, 3, 3, pal.wallTrim);
          px(ctx, 22, 22, 3, 3, pal.wallTrim);
        }
        break;
      }

      case 'cracked_wall': {
        const w = this.buildTile(world, 'wall', 0);
        ctx.drawImage(w, 0, 0);
        // Deep jagged cracks signaling Hammer/Boulder breakability
        ctx.strokeStyle = '#141010';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(6, 3);
        ctx.lineTo(14, 12);
        ctx.lineTo(10, 20);
        ctx.lineTo(22, 29);
        ctx.moveTo(14, 12);
        ctx.lineTo(25, 15);
        ctx.stroke();
        // Golden amber glint inside crack
        px(ctx, 13, 12, 3, 3, '#fbbf24');
        px(ctx, 19, 24, 2, 2, '#f59e0b');
        break;
      }

      case 'cracked_floor': {
        px(ctx, 2, 2, 28, 28, '#54423b');
        px(ctx, 4, 4, 24, 24, '#6b5349');
        ctx.strokeStyle = '#ff5722';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(5, 8);
        ctx.lineTo(15, 15);
        ctx.lineTo(26, 11);
        ctx.moveTo(15, 15);
        ctx.lineTo(12, 27);
        ctx.stroke();
        break;
      }

      case 'vine': {
        if (world === 'bavaria') {
          // Intricate spiderweb!
          ctx.strokeStyle = pal.vineHighlight;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const ang = (Math.PI * 2 * i) / 8;
            ctx.moveTo(16, 16);
            ctx.lineTo(16 + Math.cos(ang) * 15, 16 + Math.sin(ang) * 15);
          }
          ctx.stroke();
          ctx.strokeStyle = pal.vineBase;
          ctx.beginPath();
          ctx.arc(16, 16, 5, 0, Math.PI * 2);
          ctx.arc(16, 16, 11, 0, Math.PI * 2);
          ctx.stroke();
        } else if (world === 'tibet') {
          // Soft carved snowdrift supporting boulders
          px(ctx, 2, 3, 28, 26, pal.vineDark);
          px(ctx, 3, 4, 26, 22, pal.vineBase);
          px(ctx, 5, 5, 22, 12, pal.vineHighlight);
          px(ctx, 8, 19, 6, 4, pal.vineHighlight);
          px(ctx, 19, 17, 6, 4, pal.vineHighlight);
        } else {
          // Lush Angkor jungle leaves
          px(ctx, 2, 2, 28, 28, pal.vineDark);
          for (const [lx, ly] of [
            [4, 4],
            [16, 3],
            [8, 14],
            [19, 15],
            [4, 21],
            [16, 22],
          ]) {
            px(ctx, lx, ly, 10, 7, pal.vineBase);
            px(ctx, lx + 2, ly + 1, 6, 3, pal.vineHighlight);
          }
        }
        break;
      }

      case 'water': {
        px(ctx, 0, 0, 32, 32, '#0c4a6e');
        px(ctx, 2, 2, 28, 28, '#0284c7');
        const shift = (variant % 2) * 4;
        px(ctx, 4 + shift, 8, 10, 2, '#7dd3fc');
        px(ctx, 14 - shift, 17, 12, 2, '#bae6fd');
        px(ctx, 6 + shift, 24, 9, 2, '#7dd3fc');
        break;
      }

      case 'lava': {
        px(ctx, 0, 0, 32, 32, '#7f1d1d');
        px(ctx, 2, 2, 28, 28, '#dc2626');
        const shift = (variant % 2) * 3;
        px(ctx, 4 + shift, 6, 11, 5, '#f97316');
        px(ctx, 6 + shift, 7, 6, 3, '#fde047');
        px(ctx, 15 - shift, 19, 11, 5, '#f97316');
        px(ctx, 18 - shift, 20, 5, 2, '#fef08a');
        break;
      }

      case 'bridge': {
        px(ctx, 0, 0, 32, 32, '#44403c');
        px(ctx, 2, 2, 28, 28, '#78716c');
        px(ctx, 4, 4, 24, 24, '#a8a29e');
        px(ctx, 6, 6, 20, 4, '#d6d3d1');
        px(ctx, 4, 15, 24, 2, '#57534e');
        break;
      }

      case 'ice_floor': {
        px(ctx, 0, 0, 32, 32, '#38bdf8');
        px(ctx, 1, 1, 30, 30, '#7dd3fc');
        px(ctx, 3, 3, 26, 26, '#bae6fd');
        // Glossy diagonal ice sheen
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(6, 12);
        ctx.lineTo(14, 4);
        ctx.moveTo(14, 26);
        ctx.lineTo(26, 14);
        ctx.stroke();
        break;
      }

      case 'switch_a':
      case 'switch_b':
      case 'switch_c':
      case 'toggle_switch': {
        const col =
          tile === 'switch_a'
            ? '#f59e0b'
            : tile === 'switch_b'
            ? '#38bdf8'
            : tile === 'switch_c'
            ? '#a855f7'
            : '#22c55e';
        px(ctx, 5, 5, 22, 22, '#1f2937');
        px(ctx, 7, 7, 18, 18, col);
        px(ctx, 10, 10, 12, 12, '#ffffff');
        px(ctx, 12, 12, 8, 8, col);
        break;
      }

      case 'gate_a':
      case 'gate_b':
      case 'gate_c':
      case 'toggle_gate': {
        const col =
          tile === 'gate_a'
            ? '#f59e0b'
            : tile === 'gate_b'
            ? '#38bdf8'
            : tile === 'gate_c'
            ? '#a855f7'
            : '#22c55e';
        const isOpen = variant === 1;
        if (isOpen) {
          // Recessed floor frame
          px(ctx, 1, 1, 30, 4, col);
          px(ctx, 1, 27, 30, 4, col);
        } else {
          // Heavy iron bars with color seal
          px(ctx, 1, 1, 30, 30, '#1f2937');
          for (let bx = 4; bx <= 24; bx += 6) {
            px(ctx, bx, 2, 4, 28, '#64748b');
            px(ctx, bx, 2, 1, 28, '#cbd5e1');
          }
          px(ctx, 2, 13, 28, 6, col);
          px(ctx, 13, 11, 6, 10, '#fef08a');
        }
        break;
      }

      case 'oneway_up':
      case 'oneway_down':
      case 'oneway_left':
      case 'oneway_right': {
        px(ctx, 4, 4, 24, 24, 'rgba(250, 204, 21, 0.22)');
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        if (tile === 'oneway_right') {
          ctx.moveTo(9, 7);
          ctx.lineTo(24, 16);
          ctx.lineTo(9, 25);
        } else if (tile === 'oneway_left') {
          ctx.moveTo(23, 7);
          ctx.lineTo(8, 16);
          ctx.lineTo(23, 25);
        } else if (tile === 'oneway_up') {
          ctx.moveTo(7, 23);
          ctx.lineTo(16, 8);
          ctx.lineTo(25, 23);
        } else {
          ctx.moveTo(7, 9);
          ctx.lineTo(16, 24);
          ctx.lineTo(25, 9);
        }
        ctx.closePath();
        ctx.fill();
        break;
      }

      case 'checkpoint': {
        // Classic glowing cyan save crystal pillar
        px(ctx, 7, 22, 18, 8, '#475569');
        px(ctx, 9, 20, 14, 4, '#94a3b8');
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.moveTo(16, 3);
        ctx.lineTo(23, 13);
        ctx.lineTo(19, 22);
        ctx.lineTo(13, 22);
        ctx.lineTo(9, 13);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        ctx.moveTo(16, 5);
        ctx.lineTo(18, 13);
        ctx.lineTo(15, 20);
        ctx.lineTo(12, 13);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case 'exit': {
        const unlocked = variant === 1;
        px(ctx, 3, 2, 26, 28, '#92400e');
        px(ctx, 5, 4, 22, 26, unlocked ? '#fde047' : '#334155');
        if (unlocked) {
          px(ctx, 8, 7, 16, 22, '#fef9c3');
          px(ctx, 11, 10, 10, 16, '#ffffff');
        } else {
          // Locked temple door bars
          px(ctx, 7, 6, 18, 22, '#475569');
          px(ctx, 13, 13, 6, 8, '#f59e0b');
          px(ctx, 15, 16, 2, 3, '#1e293b');
        }
        break;
      }

      case 'secret_exit': {
        // Swirling golden-emerald secret portal
        px(ctx, 3, 2, 26, 28, '#065f46');
        px(ctx, 6, 5, 20, 22, '#10b981');
        px(ctx, 9, 8, 14, 16, '#fde047');
        px(ctx, 12, 11, 8, 10, '#ffffff');
        break;
      }

      case 'spikes': {
        const active = variant === 1;
        px(ctx, 4, 4, 24, 24, '#1e293b');
        if (active) {
          ctx.fillStyle = '#e2e8f0';
          for (const [sx, sy] of [
            [8, 12],
            [20, 12],
            [8, 24],
            [20, 24],
          ]) {
            ctx.beginPath();
            ctx.moveTo(sx - 3, sy);
            ctx.lineTo(sx, sy - 8);
            ctx.lineTo(sx + 3, sy);
            ctx.closePath();
            ctx.fill();
          }
        } else {
          for (const [sx, sy] of [
            [7, 10],
            [19, 10],
            [7, 21],
            [19, 21],
          ]) {
            px(ctx, sx, sy, 4, 4, '#0f172a');
          }
        }
        break;
      }

      case 'flame_trap': {
        const active = variant === 1;
        px(ctx, 6, 6, 20, 20, '#3f2e2b');
        px(ctx, 10, 10, 12, 12, '#1c1917');
        if (active) {
          px(ctx, 7, 4, 18, 22, '#ef4444');
          px(ctx, 10, 7, 12, 16, '#f97316');
          px(ctx, 13, 11, 6, 10, '#fef08a');
        } else {
          px(ctx, 13, 13, 6, 6, '#991b1b');
        }
        break;
      }

      case 'arrow_up':
      case 'arrow_down':
      case 'arrow_left':
      case 'arrow_right': {
        const w = this.buildTile(world, 'wall', 0);
        ctx.drawImage(w, 0, 0);
        // Carved totem face with nozzle
        px(ctx, 6, 6, 20, 20, '#44403c');
        px(ctx, 8, 8, 16, 16, '#78716c');
        px(ctx, 12, 12, 8, 8, '#0f172a');
        px(ctx, 14, 14, 4, 4, '#ef4444');
        if (tile === 'arrow_right') px(ctx, 25, 13, 6, 6, '#facc15');
        if (tile === 'arrow_left') px(ctx, 1, 13, 6, 6, '#facc15');
        if (tile === 'arrow_up') px(ctx, 13, 1, 6, 6, '#facc15');
        if (tile === 'arrow_down') px(ctx, 13, 25, 6, 6, '#facc15');
        break;
      }

      case 'icicle_anchor': {
        const w = this.buildTile(world, 'wall', 0);
        ctx.drawImage(w, 0, 0);
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(8, 18);
        ctx.lineTo(16, 32);
        ctx.lineTo(24, 18);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(12, 18);
        ctx.lineTo(16, 31);
        ctx.lineTo(20, 18);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case 'tool_compass':
      case 'tool_hammer':
      case 'tool_hook': {
        // Golden glowing pedestal
        px(ctx, 5, 22, 22, 8, '#92400e');
        px(ctx, 7, 20, 18, 4, '#f59e0b');
        const toolId: ToolId =
          tile === 'tool_compass' ? 'compass' : tile === 'tool_hammer' ? 'hammer' : 'hook';
        ctx.drawImage(this.getToolIcon(toolId), 0, -4);
        break;
      }
    }

    return c;
  }

  private buildToolSprite(tool: ToolId): HTMLCanvasElement {
    const [c, ctx] = createCanvas();
    if (tool === 'compass') {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(16, 16, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(16, 16, 8, 0, Math.PI * 2);
      ctx.fill();
      // Compass needle
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(16, 7);
      ctx.lineTo(19, 16);
      ctx.lineTo(13, 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.moveTo(16, 25);
      ctx.lineTo(19, 16);
      ctx.lineTo(13, 16);
      ctx.closePath();
      ctx.fill();
    } else if (tool === 'hammer') {
      // Mystic Hammer
      px(ctx, 14, 13, 4, 15, '#92400e');
      px(ctx, 15, 13, 2, 15, '#d97706');
      px(ctx, 6, 5, 20, 10, '#475569');
      px(ctx, 8, 6, 16, 4, '#cbd5e1');
      px(ctx, 14, 7, 4, 6, '#38bdf8'); // mystic rune
    } else {
      // Mystic Grappling Hook
      px(ctx, 14, 15, 4, 12, '#b45309');
      px(ctx, 12, 11, 8, 5, '#94a3b8');
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(7, 13);
      ctx.lineTo(16, 5);
      ctx.lineTo(25, 13);
      ctx.moveTo(16, 5);
      ctx.lineTo(16, 15);
      ctx.stroke();
    }
    return c;
  }

  private buildPlayer(facing: Direction, frame: number, pushing: boolean): HTMLCanvasElement {
    const [c, ctx] = createCanvas();
    const bob = frame === 1 ? -1 : 0;

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(16, 29, 9, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boots (alternating walk stride)
    const legShift = frame === 1 ? 2 : 0;
    px(ctx, 10, 24 - legShift, 5, 5, '#451a03');
    px(ctx, 17, 24 + (legShift ? -1 : 0), 5, 5, '#451a03');

    // Khaki explorer jacket + satchel strap
    px(ctx, 9, 14 + bob, 14, 11, '#b45309');
    px(ctx, 10, 15 + bob, 12, 9, '#d97706');
    px(ctx, 14, 15 + bob, 4, 9, '#fef3c7'); // shirt front
    px(ctx, 10, 16 + bob, 3, 7, '#78350f'); // leather strap

    // Arms (extended when pushing!)
    if (pushing) {
      if (facing === 'right') px(ctx, 21, 15 + bob, 8, 4, '#fde68a');
      else if (facing === 'left') px(ctx, 3, 15 + bob, 8, 4, '#fde68a');
      else px(ctx, 7, 13 + bob, 18, 4, '#fde68a');
    } else {
      px(ctx, 6, 15 + bob, 3, 7, '#d97706');
      px(ctx, 23, 15 + bob, 3, 7, '#d97706');
      px(ctx, 6, 21 + bob, 3, 3, '#fed7aa');
      px(ctx, 23, 21 + bob, 3, 3, '#fed7aa');
    }

    // Face
    px(ctx, 10, 7 + bob, 12, 8, '#fed7aa');
    if (facing !== 'up') {
      const eyeOffset = facing === 'left' ? -2 : facing === 'right' ? 2 : 0;
      px(ctx, 12 + eyeOffset, 10 + bob, 2, 2, '#1e293b');
      px(ctx, 18 + eyeOffset, 10 + bob, 2, 2, '#1e293b');
    }

    // Signature Indiana-style brown explorer Fedora Hat!
    px(ctx, 5, 6 + bob, 22, 3, '#78350f'); // brim
    px(ctx, 8, 2 + bob, 16, 5, '#92400e'); // crown
    px(ctx, 8, 5 + bob, 16, 2, '#451a03'); // hatband
    px(ctx, 10, 3 + bob, 6, 2, '#b45309'); // highlight

    return c;
  }

  private buildEntity(world: WorldId, kind: EntityKind, frame: number, stunned: boolean): HTMLCanvasElement {
    const [c, ctx] = createCanvas();

    switch (kind) {
      case 'boulder': {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(16, 29, 12, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#57534e';
        ctx.beginPath();
        ctx.arc(16, 16, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#78716c';
        ctx.beginPath();
        ctx.arc(15, 14, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#a8a29e';
        ctx.beginPath();
        ctx.arc(12, 11, 5, 0, Math.PI * 2);
        ctx.fill();
        // Carved stone fissure
        px(ctx, 16, 14, 6, 2, '#44403c');
        px(ctx, 18, 16, 2, 5, '#44403c');
        break;
      }

      case 'ice_block': {
        px(ctx, 3, 3, 26, 26, '#0284c7');
        px(ctx, 5, 5, 22, 22, '#38bdf8');
        px(ctx, 7, 7, 18, 18, '#bae6fd');
        px(ctx, 8, 8, 8, 6, '#ffffff');
        px(ctx, 18, 18, 5, 5, '#7dd3fc');
        break;
      }

      case 'crate': {
        px(ctx, 3, 3, 26, 26, '#451a03');
        px(ctx, 5, 5, 22, 22, '#92400e');
        px(ctx, 7, 7, 18, 18, '#b45309');
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(6, 6);
        ctx.lineTo(26, 26);
        ctx.moveTo(26, 6);
        ctx.lineTo(6, 26);
        ctx.stroke();
        px(ctx, 7, 7, 3, 3, '#f59e0b');
        px(ctx, 22, 22, 3, 3, '#f59e0b');
        break;
      }

      case 'purple_diamond':
      case 'red_diamond':
      case 'relic_diamond': {
        const dy = frame === 1 ? -1 : 1;
        const colors =
          kind === 'purple_diamond'
            ? ['#581c87', '#a855f7', '#e9d5ff']
            : kind === 'red_diamond'
            ? ['#881337', '#f43f5e', '#fecdd3']
            : world === 'angkor'
            ? ['#9a3412', '#f97316', '#fef08a']
            : world === 'bavaria'
            ? ['#334155', '#e2e8f0', '#ffffff']
            : ['#0c4a6e', '#38bdf8', '#f0f9ff'];

        ctx.fillStyle = colors[0];
        ctx.beginPath();
        ctx.moveTo(16, 4 + dy);
        ctx.lineTo(27, 13 + dy);
        ctx.lineTo(16, 28 + dy);
        ctx.lineTo(5, 13 + dy);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = colors[1];
        ctx.beginPath();
        ctx.moveTo(16, 6 + dy);
        ctx.lineTo(24, 13 + dy);
        ctx.lineTo(16, 25 + dy);
        ctx.lineTo(8, 13 + dy);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = colors[2];
        ctx.beginPath();
        ctx.moveTo(16, 7 + dy);
        ctx.lineTo(20, 13 + dy);
        ctx.lineTo(12, 13 + dy);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case 'chest': {
        px(ctx, 4, 9, 24, 18, '#451a03');
        px(ctx, 6, 11, 20, 14, '#b45309');
        px(ctx, 4, 15, 24, 3, '#facc15');
        px(ctx, 13, 14, 6, 6, '#fde047');
        px(ctx, 15, 16, 2, 2, '#1e293b');
        break;
      }

      case 'heart': {
        const dy = frame === 1 ? -1 : 0;
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.arc(11, 13 + dy, 6, 0, Math.PI * 2);
        ctx.arc(21, 13 + dy, 6, 0, Math.PI * 2);
        ctx.moveTo(5, 14 + dy);
        ctx.lineTo(16, 26 + dy);
        ctx.lineTo(27, 14 + dy);
        ctx.fill();
        px(ctx, 9, 10 + dy, 3, 3, '#fecdd3');
        break;
      }

      case 'snake': {
        const w = frame === 1 ? 2 : -2;
        px(ctx, 6, 19, 20, 8, '#15803d');
        px(ctx, 8 + w, 13, 14, 7, '#22c55e');
        px(ctx, 10, 7, 12, 8, '#4ade80');
        px(ctx, 12, 9, 2, 2, '#fef08a');
        px(ctx, 18, 9, 2, 2, '#fef08a');
        px(ctx, 15, 15, 2, 4, '#ef4444'); // forked tongue
        break;
      }

      case 'spider': {
        const leg = frame === 1 ? 2 : 0;
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
          const ly = 10 + i * 4;
          ctx.beginPath();
          ctx.moveTo(10, ly);
          ctx.lineTo(3, ly - 2 + (i % 2 === 0 ? leg : -leg));
          ctx.moveTo(22, ly);
          ctx.lineTo(29, ly - 2 + (i % 2 === 0 ? -leg : leg));
          ctx.stroke();
        }
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(16, 16, 8, 0, Math.PI * 2);
        ctx.fill();
        px(ctx, 12, 13, 2, 2, '#ef4444');
        px(ctx, 18, 13, 2, 2, '#ef4444');
        px(ctx, 15, 18, 2, 3, '#dc2626');
        break;
      }

      case 'knight': {
        const bob = frame === 1 ? -1 : 0;
        px(ctx, 8, 14 + bob, 16, 14, '#475569');
        px(ctx, 10, 5 + bob, 12, 10, '#94a3b8');
        px(ctx, 12, 9 + bob, 8, 2, '#ef4444'); // glowing visor
        px(ctx, 4, 15 + bob, 6, 11, '#cbd5e1'); // steel shield
        px(ctx, 24, 8 + bob, 3, 14, '#e2e8f0'); // sword
        break;
      }

      case 'yeti_monkey': {
        const bob = frame === 1 ? -1 : 0;
        px(ctx, 7, 13 + bob, 18, 14, '#cbd5e1');
        px(ctx, 9, 6 + bob, 14, 9, '#f1f5f9');
        px(ctx, 11, 9 + bob, 10, 5, '#64748b');
        px(ctx, 12, 10 + bob, 2, 2, '#38bdf8');
        px(ctx, 18, 10 + bob, 2, 2, '#38bdf8');
        break;
      }

      case 'projectile': {
        px(ctx, 10, 12, 12, 8, '#facc15');
        px(ctx, 12, 14, 8, 4, '#ffffff');
        break;
      }
    }

    if (stunned) {
      px(ctx, 9, 2, 4, 4, '#fde047');
      px(ctx, 19, 4, 4, 4, '#fde047');
    }

    return c;
  }

  private buildBoss(kind: BossKind, isHead: boolean, frame: number, stunned: boolean): HTMLCanvasElement {
    const [c, ctx] = createCanvas();
    const pulse = frame === 1 ? 1 : 0;

    if (kind === 'anaconda') {
      if (isHead) {
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.arc(16, 16, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(16, 15, 11, 0, Math.PI * 2);
        ctx.fill();
        px(ctx, 9, 9, 4, 4, '#facc15');
        px(ctx, 19, 9, 4, 4, '#facc15');
        px(ctx, 10, 10, 2, 2, '#dc2626');
        px(ctx, 20, 10, 2, 2, '#dc2626');
        px(ctx, 11, 20, 3, 5, '#ffffff'); // fangs
        px(ctx, 18, 20, 3, 5, '#ffffff');
      } else {
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.arc(16, 16, 11, 0, Math.PI * 2);
        ctx.fill();
        px(ctx, 11, 11, 10, 10, '#86efac');
        px(ctx, 13, 13, 6, 6, '#166534');
      }
    } else if (kind === 'teutonic_knight') {
      // Heavy crimson-caped armored boss!
      px(ctx, 4, 12 - pulse, 24, 18, '#7f1d1d'); // cape
      px(ctx, 7, 11 - pulse, 18, 16, '#334155'); // armor
      px(ctx, 9, 3 - pulse, 14, 10, '#64748b'); // horned helm
      px(ctx, 4, 2 - pulse, 5, 5, '#e2e8f0'); // left horn
      px(ctx, 23, 2 - pulse, 5, 5, '#e2e8f0'); // right horn
      px(ctx, 11, 7 - pulse, 10, 3, stunned ? '#38bdf8' : '#ef4444');
      px(ctx, 12, 15 - pulse, 8, 8, '#facc15'); // Teutonic cross crest
    } else {
      // Giant Yeti King!
      px(ctx, 3, 10 - pulse, 26, 20, '#94a3b8');
      px(ctx, 5, 11 - pulse, 22, 17, '#e2e8f0');
      px(ctx, 7, 3 - pulse, 18, 11, '#f8fafc');
      px(ctx, 10, 7 - pulse, 12, 5, '#475569');
      px(ctx, 11, 8 - pulse, 3, 3, '#38bdf8');
      px(ctx, 18, 8 - pulse, 3, 3, '#38bdf8');
      px(ctx, 3, 20, 6, 7, '#38bdf8'); // frosty fists
      px(ctx, 23, 20, 6, 7, '#38bdf8');
    }

    if (stunned) {
      px(ctx, 7, 1, 5, 5, '#fde047');
      px(ctx, 20, 1, 5, 5, '#fde047');
    }
    return c;
  }
}
