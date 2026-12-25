import { GameContext, isOccupiedByBoss, stepDirection } from './context';
import { isEnemy, isPushable, isSolidTile } from './grid';
import { ToolId } from './types';

const HOOK_MAX_RANGE = 6;

/**
 * Activate a Mystic Tool:
 * - Compass: locates nearest unrevealed secret cell, red diamond, secret exit, or main exit.
 * - Mystic Hammer: breaks cracked wall/boulder in front, stuns enemy, or strikes stunned boss.
 * - Mystic Hook: reaches up to 6 tiles over water/lava/empty to pull boulders/crates/ice blocks,
 *   toggle distant switches, or grab distant diamonds/hearts!
 */
export function useTool(ctx: GameContext, tool: ToolId): boolean {
  if (!ctx.player.alive || ctx.status !== 'playing') return false;
  if (!ctx.unlockedTools.has(tool)) return false;

  ctx.player.activeTool = tool;
  ctx.player.toolAnimTimer = 0.25;

  if (tool === 'compass') {
    return useCompass(ctx);
  }
  if (tool === 'hammer') {
    return useHammer(ctx);
  }
  if (tool === 'hook') {
    return useHook(ctx);
  }
  return false;
}

function useCompass(ctx: GameContext): boolean {
  const px = ctx.player.x;
  const py = ctx.player.y;

  type Candidate = { x: number; y: number; label: string; priority: number; dist: number };
  const candidates: Candidate[] = [];

  // 1. Unrevealed secret room cells (highest discovery excitement)
  for (let y = 0; y < ctx.grid.height; y++) {
    for (let x = 0; x < ctx.grid.width; x++) {
      if (ctx.grid.isSecretHidden(x, y)) {
        candidates.push({
          x,
          y,
          label: '隐藏密室',
          priority: 1,
          dist: Math.abs(x - px) + Math.abs(y - py),
        });
      }
      const t = ctx.grid.getTile(x, y);
      if (t === 'secret_exit') {
        candidates.push({
          x,
          y,
          label: '隐藏关传送门',
          priority: 2,
          dist: Math.abs(x - px) + Math.abs(y - py),
        });
      } else if (t === 'exit') {
        candidates.push({
          x,
          y,
          label: '关卡出口',
          priority: 4,
          dist: Math.abs(x - px) + Math.abs(y - py),
        });
      }
    }
  }

  // 2. Uncollected red diamonds
  for (const e of ctx.entities) {
    if (!e.alive) continue;
    if (e.kind === 'red_diamond') {
      candidates.push({
        x: e.x,
        y: e.y,
        label: '红钻石',
        priority: 2,
        dist: Math.abs(e.x - px) + Math.abs(e.y - py),
      });
    } else if (e.kind === 'purple_diamond') {
      candidates.push({
        x: e.x,
        y: e.y,
        label: '紫钻石',
        priority: 3,
        dist: Math.abs(e.x - px) + Math.abs(e.y - py),
      });
    }
  }

  if (candidates.length === 0) return false;
  candidates.sort((a, b) => a.priority - b.priority || a.dist - b.dist);
  const best = candidates[0];
  ctx.compassHint = {
    targetX: best.x,
    targetY: best.y,
    label: best.label,
    timer: 4.0,
  };
  ctx.emit({ type: 'compass', x: px, y: py, meta: best.label });
  return true;
}

function useHammer(ctx: GameContext): boolean {
  const { dx, dy } = stepDirection(ctx.player.facing);
  const tx = ctx.player.x + dx;
  const ty = ctx.player.y + dy;
  if (!ctx.grid.inBounds(tx, ty)) return false;

  // 1. Smash cracked wall!
  const tile = ctx.grid.getTile(tx, ty);
  if (tile === 'cracked_wall') {
    ctx.grid.setTile(tx, ty, 'empty');
    ctx.emit({ type: 'hammer', x: tx, y: ty });
    ctx.recomputeGates();
    return true;
  }

  // 2. Hit stunned Boss (especially Teutonic Knight or Yeti!)
  if (ctx.boss && ctx.boss.alive && isOccupiedByBoss(ctx, tx, ty)) {
    if (ctx.boss.stunTimer > 0 || ctx.boss.kind === 'anaconda') {
      ctx.damageBoss(1, tx, ty);
      ctx.emit({ type: 'hammer', x: tx, y: ty });
      return true;
    }
    ctx.emit({ type: 'hammer', x: tx, y: ty });
    return true;
  }

  // 3. Stun enemy or smash ice block / boulder?
  // Classic rule: hammer stuns snakes/spiders/monkeys (knights block frontal hammer!), and shatters ice_block if needed
  const ent = ctx.getEntityAt(tx, ty);
  if (ent && ent.alive) {
    if (isEnemy(ent.kind)) {
      if (ent.kind !== 'knight') {
        ent.stunTimer = 3.5;
        ctx.emit({ type: 'hammer', x: tx, y: ty });
      } else {
        // Clangs off knight's shield!
        ctx.emit({ type: 'boulder_land', x: tx, y: ty });
      }
      return true;
    }
    if (ent.kind === 'ice_block') {
      ent.alive = false;
      ctx.emit({ type: 'hammer', x: tx, y: ty });
      ctx.recomputeGates();
      return true;
    }
  }

  // Swing in air (feedback sound/animation)
  ctx.emit({ type: 'hammer', x: tx, y: ty });
  return true;
}

function useHook(ctx: GameContext): boolean {
  const { dx, dy } = stepDirection(ctx.player.facing);
  const px = ctx.player.x;
  const py = ctx.player.y;

  let endX = px;
  let endY = py;
  let hit = false;

  for (let dist = 1; dist <= HOOK_MAX_RANGE; dist++) {
    const cx = px + dx * dist;
    const cy = py + dy * dist;
    if (!ctx.grid.inBounds(cx, cy)) break;

    endX = cx;
    endY = cy;

    const tile = ctx.grid.getTile(cx, cy);

    // Toggle switch can be triggered from afar with the Hook!
    if (tile === 'toggle_switch') {
      ctx.openGates.toggle = !ctx.openGates.toggle;
      ctx.emit({ type: 'switch', x: cx, y: cy });
      hit = true;
      break;
    }

    const ent = ctx.getEntityAt(cx, cy);
    if (ent && ent.alive) {
      // Pull pushable block one tile closer toward player!
      if (isPushable(ent.kind) && dist >= 2) {
        const pullX = cx - dx;
        const pullY = cy - dy;
        const pullTile = ctx.grid.getTile(pullX, pullY);
        const pullBlocked =
          isSolidTile(pullTile, ctx.openGates, 'boulder') ||
          Boolean(ctx.getEntityAt(pullX, pullY, ent.id)) ||
          isOccupiedByBoss(ctx, pullX, pullY);

        if (!pullBlocked) {
          ent.prevX = ent.x;
          ent.prevY = ent.y;
          ent.x = pullX;
          ent.y = pullY;
          ent.moveTimer = 0;
          ent.moveDuration = 0.14;
          ent.sliding = false;
          // Fill water/lava if pulled into pit!
          if (pullTile === 'water' || pullTile === 'lava') {
            if (pullTile === 'lava' && ent.kind === 'ice_block') {
              ent.alive = false;
            } else {
              ctx.grid.setTile(pullX, pullY, 'bridge');
              ent.alive = false;
            }
            ctx.emit({ type: 'splash', x: pullX, y: pullY });
          }
          ctx.recomputeGates();
          hit = true;
        }
        break;
      }

      // Snatch collectible diamonds / hearts from across a gap!
      if (ent.kind === 'purple_diamond' || ent.kind === 'red_diamond' || ent.kind === 'heart') {
        ent.x = px;
        ent.y = py;
        ent.prevX = cx;
        ent.prevY = cy;
        hit = true;
        break;
      }

      // Yank snake / enemy to stun and shift them
      if (isEnemy(ent.kind)) {
        ent.stunTimer = 2.5;
        if (dist >= 2) {
          const pullX = cx - dx;
          const pullY = cy - dy;
          if (
            !isSolidTile(ctx.grid.getTile(pullX, pullY), ctx.openGates, 'enemy') &&
            !ctx.getEntityAt(pullX, pullY, ent.id)
          ) {
            ent.prevX = ent.x;
            ent.prevY = ent.y;
            ent.x = pullX;
            ent.y = pullY;
          }
        }
        hit = true;
        break;
      }
    }

    // Hook passes over water, lava, empty, bridge, ice_floor, spikes, switches, open gates,
    // but stops at solid walls / closed gates / vines
    if (
      tile === 'wall' ||
      tile === 'cracked_wall' ||
      tile === 'vine' ||
      tile === 'arrow_up' ||
      tile === 'arrow_down' ||
      tile === 'arrow_left' ||
      tile === 'arrow_right' ||
      (tile === 'gate_a' && !ctx.openGates.a) ||
      (tile === 'gate_b' && !ctx.openGates.b) ||
      (tile === 'gate_c' && !ctx.openGates.c) ||
      (tile === 'toggle_gate' && !ctx.openGates.toggle)
    ) {
      break;
    }
  }

  ctx.hookBeam = {
    startX: px,
    startY: py,
    endX,
    endY,
    timer: 0.22,
    maxTimer: 0.22,
  };
  ctx.emit({ type: 'hook', x: endX, y: endY, meta: hit ? 'hit' : 'miss' });
  return true;
}
