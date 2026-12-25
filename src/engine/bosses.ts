import { GameContext, isOccupiedByBoss, stepDirection } from './context';
import { isSolidTile } from './grid';
import { BossKind, BossState, Direction } from './types';

export function createBoss(kind: BossKind, x: number, y: number): BossState {
  if (kind === 'anaconda') {
    return {
      kind,
      name: '远古巨蟒 · 守护者',
      x,
      y,
      prevX: x,
      prevY: y,
      dir: 'left',
      hp: 6,
      maxHp: 6,
      phase: 1,
      aiTimer: 0,
      actionTimer: 0,
      stunTimer: 0,
      invulnTimer: 0,
      charging: false,
      segments: [
        { x: x + 1, y, prevX: x + 1, prevY: y },
        { x: x + 2, y, prevX: x + 2, prevY: y },
        { x: x + 3, y, prevX: x + 3, prevY: y },
        { x: x + 4, y, prevX: x + 4, prevY: y },
      ],
      alive: true,
    };
  }
  if (kind === 'teutonic_knight') {
    return {
      kind,
      name: '邪恶条顿骑士',
      x,
      y,
      prevX: x,
      prevY: y,
      dir: 'left',
      hp: 6,
      maxHp: 6,
      phase: 1,
      aiTimer: 0,
      actionTimer: 0,
      stunTimer: 0,
      invulnTimer: 0,
      charging: false,
      segments: [],
      alive: true,
    };
  }
  return {
    kind: 'yeti',
    name: '雪山雪人王',
    x,
    y,
    prevX: x,
    prevY: y,
    dir: 'down',
    hp: 6,
    maxHp: 6,
    phase: 1,
    aiTimer: 0,
    actionTimer: 0,
    stunTimer: 0,
    invulnTimer: 0,
    charging: false,
    segments: [],
    alive: true,
  };
}

export function updateBoss(ctx: GameContext, dt: number): void {
  const b = ctx.boss;
  if (!b || !b.alive) return;

  if (b.invulnTimer > 0) b.invulnTimer = Math.max(0, b.invulnTimer - dt);

  // Update phase based on remaining HP
  b.phase = b.hp > 4 ? 1 : b.hp > 2 ? 2 : 3;

  // Player contact damage (unless boss is stunned)
  if (ctx.player.alive && b.stunTimer <= 0 && isOccupiedByBoss(ctx, ctx.player.x, ctx.player.y)) {
    ctx.damagePlayer(1, ctx.player.x, ctx.player.y);
  }

  if (b.stunTimer > 0) {
    b.stunTimer = Math.max(0, b.stunTimer - dt);
    return;
  }

  b.aiTimer += dt;
  b.actionTimer += dt;

  if (b.kind === 'anaconda') {
    updateAnaconda(ctx, b);
  } else if (b.kind === 'teutonic_knight') {
    updateTeutonicKnight(ctx, b);
  } else {
    updateYeti(ctx, b);
  }
}

function updateAnaconda(ctx: GameContext, b: BossState): void {
  const stepInterval = b.phase === 1 ? 0.36 : b.phase === 2 ? 0.28 : 0.22;

  // Periodically spawn a fresh boulder at the top ceiling vents so player never runs out of ammo
  if (b.actionTimer >= 4.2) {
    b.actionTimer = 0;
    respawnArenaBoulder(ctx, 'boulder');
  }

  if (b.aiTimer < stepInterval) return;
  b.aiTimer = 0;

  // Slither toward player's general horizontal/vertical alignment while avoiding walls/boulders
  const desiredDirs = rankDirsToward(b.x, b.y, ctx.player.x, ctx.player.y, b.dir);
  for (const d of desiredDirs) {
    const { dx, dy } = stepDirection(d);
    const nx = b.x + dx;
    const ny = b.y + dy;
    if (!canBossStep(ctx, b, nx, ny)) continue;

    // Shift tail segments
    for (let i = b.segments.length - 1; i >= 1; i--) {
      b.segments[i].prevX = b.segments[i].x;
      b.segments[i].prevY = b.segments[i].y;
      b.segments[i].x = b.segments[i - 1].x;
      b.segments[i].y = b.segments[i - 1].y;
    }
    if (b.segments.length > 0) {
      b.segments[0].prevX = b.segments[0].x;
      b.segments[0].prevY = b.segments[0].y;
      b.segments[0].x = b.x;
      b.segments[0].y = b.y;
    }

    b.prevX = b.x;
    b.prevY = b.y;
    b.x = nx;
    b.y = ny;
    b.dir = d;

    if (ctx.player.alive && isOccupiedByBoss(ctx, ctx.player.x, ctx.player.y)) {
      ctx.damagePlayer(1, ctx.player.x, ctx.player.y);
    }
    break;
  }
}

function updateTeutonicKnight(ctx: GameContext, b: BossState): void {
  // Periodically drop replacement boulders in top vents
  if (b.actionTimer >= 4.8) {
    b.actionTimer = 0;
    respawnArenaBoulder(ctx, 'boulder');
  }

  const stepInterval = b.charging ? 0.12 : b.phase === 1 ? 0.42 : b.phase === 2 ? 0.34 : 0.26;
  if (b.aiTimer < stepInterval) return;
  b.aiTimer = 0;

  // If aligned horizontally or vertically with player, start a fierce charge!
  if (!b.charging && ctx.player.alive) {
    if (ctx.player.y === b.y && Math.abs(ctx.player.x - b.x) <= 9) {
      b.dir = ctx.player.x > b.x ? 'right' : 'left';
      b.charging = true;
    } else if (ctx.player.x === b.x && Math.abs(ctx.player.y - b.y) <= 7) {
      b.dir = ctx.player.y > b.y ? 'down' : 'up';
      b.charging = true;
    }
  }

  if (b.charging) {
    const { dx, dy } = stepDirection(b.dir);
    const nx = b.x + dx;
    const ny = b.y + dy;
    const tile = ctx.grid.getTile(nx, ny);
    const solidEnt = ctx.getSolidEntityAt(nx, ny);

    // Charging into a wall, cracked wall, or boulder stuns the Knight! (Classic Bavaria boss weakness!)
    if (!ctx.grid.inBounds(nx, ny) || isSolidTile(tile, ctx.openGates, 'enemy') || solidEnt) {
      b.charging = false;
      b.stunTimer = 3.2;
      if (tile === 'cracked_wall') {
        ctx.grid.setTile(nx, ny, 'empty');
      }
      ctx.emit({ type: 'boulder_land', x: b.x, y: b.y });
      return;
    }

    b.prevX = b.x;
    b.prevY = b.y;
    b.x = nx;
    b.y = ny;
    if (ctx.player.alive && ctx.player.x === nx && ctx.player.y === ny) {
      ctx.damagePlayer(1, nx, ny);
      b.charging = false;
    }
    return;
  }

  // Normal patrol toward player
  const dirs = rankDirsToward(b.x, b.y, ctx.player.x, ctx.player.y, b.dir);
  for (const d of dirs) {
    const { dx, dy } = stepDirection(d);
    const nx = b.x + dx;
    const ny = b.y + dy;
    if (canBossStep(ctx, b, nx, ny)) {
      b.prevX = b.x;
      b.prevY = b.y;
      b.x = nx;
      b.y = ny;
      b.dir = d;
      break;
    }
  }
}

function updateYeti(ctx: GameContext, b: BossState): void {
  // Periodically toss a snowball or shake loose an ice block in the arena
  if (b.actionTimer >= 3.4) {
    b.actionTimer = 0;
    respawnArenaBoulder(ctx, 'ice_block');

    // Toss snowball toward player if lined up
    if (ctx.player.alive) {
      let throwDir: Direction | null = null;
      if (ctx.player.y === b.y) throwDir = ctx.player.x > b.x ? 'right' : 'left';
      else if (ctx.player.x === b.x) throwDir = ctx.player.y > b.y ? 'down' : 'up';

      if (throwDir) {
        const { dx, dy } = stepDirection(throwDir);
        const sx = b.x + dx;
        const sy = b.y + dy;
        if (ctx.grid.inBounds(sx, sy) && !isSolidTile(ctx.grid.getTile(sx, sy), ctx.openGates, 'projectile')) {
          ctx.spawnEntity({
            kind: 'projectile',
            x: sx,
            y: sy,
            dir: throwDir,
            falling: false,
            fallDelay: 0,
            sliding: false,
            slideDir: null,
            stunTimer: 0,
            aiTimer: 0,
            projectileType: 'snowball',
          });
          ctx.emit({ type: 'shoot', x: b.x, y: b.y });
        }
      }
    }
  }

  const stepInterval = b.phase === 1 ? 0.45 : b.phase === 2 ? 0.35 : 0.27;
  if (b.aiTimer < stepInterval) return;
  b.aiTimer = 0;

  const dirs = rankDirsToward(b.x, b.y, ctx.player.x, ctx.player.y, b.dir);
  for (const d of dirs) {
    const { dx, dy } = stepDirection(d);
    const nx = b.x + dx;
    const ny = b.y + dy;
    if (canBossStep(ctx, b, nx, ny)) {
      b.prevX = b.x;
      b.prevY = b.y;
      b.x = nx;
      b.y = ny;
      b.dir = d;
      if (ctx.player.alive && ctx.player.x === nx && ctx.player.y === ny) {
        ctx.damagePlayer(1, nx, ny);
      }
      break;
    }
  }
}

function canBossStep(ctx: GameContext, b: BossState, x: number, y: number): boolean {
  if (!ctx.grid.inBounds(x, y)) return false;
  const tile = ctx.grid.getTile(x, y);
  if (isSolidTile(tile, ctx.openGates, 'enemy')) return false;
  if (ctx.getSolidEntityAt(x, y)) return false;
  // Don't collide with own segments
  if (b.segments.some((s) => s.x === x && s.y === y)) return false;
  return true;
}

function rankDirsToward(
  bx: number,
  by: number,
  px: number,
  py: number,
  currentDir: Direction
): Direction[] {
  const dx = px - bx;
  const dy = py - by;
  const dirs: Direction[] = [];
  if (Math.abs(dx) >= Math.abs(dy)) {
    dirs.push(dx >= 0 ? 'right' : 'left');
    dirs.push(dy >= 0 ? 'down' : 'up');
    dirs.push(dy >= 0 ? 'up' : 'down');
    dirs.push(dx >= 0 ? 'left' : 'right');
  } else {
    dirs.push(dy >= 0 ? 'down' : 'up');
    dirs.push(dx >= 0 ? 'right' : 'left');
    dirs.push(dx >= 0 ? 'left' : 'right');
    dirs.push(dy >= 0 ? 'up' : 'down');
  }
  // Slight preference not to jitter backward if first choice blocked
  return [...new Set([...dirs, currentDir])];
}

function respawnArenaBoulder(ctx: GameContext, kind: 'boulder' | 'ice_block'): void {
  const existing = ctx.entities.filter((e) => e.alive && e.kind === kind).length;
  if (existing >= 4) return;

  // Find a safe open spot in upper half (for boulder) or mid arena (for ice_block)
  const candidates: { x: number; y: number }[] = [];
  const yStart = kind === 'boulder' ? 2 : 3;
  const yEnd = kind === 'boulder' ? Math.min(4, ctx.grid.height - 3) : ctx.grid.height - 3;

  for (let y = yStart; y <= yEnd; y++) {
    for (let x = 2; x < ctx.grid.width - 2; x++) {
      const t = ctx.grid.getTile(x, y);
      if (t !== 'empty' && t !== 'ice_floor') continue;
      if (ctx.getEntityAt(x, y)) continue;
      if (ctx.player.x === x && ctx.player.y === y) continue;
      if (isOccupiedByBoss(ctx, x, y)) continue;
      // Avoid dropping right on top of player's head
      if (kind === 'boulder' && x === ctx.player.x) continue;
      candidates.push({ x, y });
    }
  }
  if (candidates.length === 0) return;

  // Deterministic choice based on tickCount so tests stay deterministic
  const pick = candidates[ctx.tickCount % candidates.length];
  ctx.spawnEntity({
    kind,
    x: pick.x,
    y: pick.y,
    dir: 'down',
    falling: false,
    fallDelay: 0,
    sliding: false,
    slideDir: null,
    stunTimer: 0,
    aiTimer: 0,
  });
  ctx.emit({ type: 'boulder_land', x: pick.x, y: pick.y });
}
