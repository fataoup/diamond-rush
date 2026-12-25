import { GameContext, isOccupiedByBoss, stepDirection } from './context';
import { isEnemy, isSolidTile, shooterDirection } from './grid';
import { Direction, Entity, OPPOSITE_DIR } from './types';

const ENEMY_STEP: Record<string, number> = {
  snake: 0.42,
  spider: 0.32,
  knight: 0.46,
  yeti_monkey: 0.55,
};

const PROJECTILE_STEP = 0.11;

export function updateTrapsAndEntities(ctx: GameContext, dt: number): void {
  // 1. Periodic floor traps (spikes & flames)
  const prevSpikes = ctx.spikesExtended;
  const prevFlames = ctx.flamesActive;
  ctx.spikesExtended = Math.floor(ctx.elapsedTime / 1.8) % 2 === 1;
  ctx.flamesActive = Math.floor((ctx.elapsedTime + 0.9) / 2.2) % 2 === 1;

  // Check player standing on active spikes / flames
  if (ctx.player.alive) {
    const pTile = ctx.grid.getTile(ctx.player.x, ctx.player.y);
    if (pTile === 'spikes' && ctx.spikesExtended && !prevSpikes) {
      ctx.damagePlayer(1, ctx.player.x, ctx.player.y);
    } else if (pTile === 'spikes' && ctx.spikesExtended && ctx.player.invulnTimer <= 0) {
      ctx.damagePlayer(1, ctx.player.x, ctx.player.y);
    }
    if (pTile === 'flame_trap' && ctx.flamesActive && (!prevFlames || ctx.player.invulnTimer <= 0)) {
      ctx.damagePlayer(1, ctx.player.x, ctx.player.y);
    }
  }

  // 2. Wall dart/flame shooters (fire every 2.4s if player is within range or periodically)
  const shootCycle = Math.floor(ctx.elapsedTime / 2.4);
  const prevCycle = Math.floor((ctx.elapsedTime - dt) / 2.4);
  if (shootCycle > prevCycle) {
    for (let y = 0; y < ctx.grid.height; y++) {
      for (let x = 0; x < ctx.grid.width; x++) {
        const tile = ctx.grid.getTile(x, y);
        const dir = shooterDirection(tile);
        if (!dir) continue;
        const { dx, dy } = stepDirection(dir);
        const sx = x + dx;
        const sy = y + dy;
        if (!ctx.grid.inBounds(sx, sy)) continue;
        if (isSolidTile(ctx.grid.getTile(sx, sy), ctx.openGates, 'projectile')) continue;
        const occ = ctx.getSolidEntityAt(sx, sy);
        if (occ) continue;

        const pType = ctx.level.world === 'bavaria' ? 'fire' : ctx.level.world === 'tibet' ? 'snowball' : 'arrow';
        ctx.spawnEntity({
          kind: 'projectile',
          x: sx,
          y: sy,
          dir,
          falling: false,
          fallDelay: 0,
          sliding: false,
          slideDir: null,
          stunTimer: 0,
          aiTimer: 0,
          projectileType: pType,
        });
        ctx.emit({ type: 'shoot', x, y });
      }
    }
  }

  // 3. Tibet ceiling icicle triggers (drop when player passes underneath within 5 tiles)
  if (ctx.player.alive) {
    for (let y = 0; y < ctx.grid.height; y++) {
      for (let x = 0; x < ctx.grid.width; x++) {
        if (ctx.grid.getTile(x, y) !== 'icicle_anchor') continue;
        if (ctx.player.x === x && ctx.player.y > y && ctx.player.y <= y + 6) {
          // Check clear line of sight below anchor
          let clear = true;
          for (let cy = y + 1; cy < ctx.player.y; cy++) {
            if (isSolidTile(ctx.grid.getTile(x, cy), ctx.openGates, 'projectile')) {
              clear = false;
              break;
            }
          }
          if (clear) {
            ctx.grid.setTile(x, y, 'wall');
            ctx.spawnEntity({
              kind: 'projectile',
              x,
              y: y + 1,
              dir: 'down',
              falling: true,
              fallDelay: 0,
              sliding: false,
              slideDir: null,
              stunTimer: 0,
              aiTimer: 0,
              projectileType: 'icicle',
            });
            ctx.emit({ type: 'shoot', x, y });
          }
        }
      }
    }
  }

  // 4. Update projectiles
  for (const e of ctx.entities) {
    if (!e.alive || e.kind !== 'projectile') continue;

    // Immediate collision with player / boss / enemy on spawn or current cell
    if (checkProjectileHit(ctx, e, e.x, e.y)) continue;

    e.moveTimer += dt;
    if (e.moveTimer < PROJECTILE_STEP) continue;
    e.moveTimer = 0;

    const { dx, dy } = stepDirection(e.dir);
    const nx = e.x + dx;
    const ny = e.y + dy;

    if (!ctx.grid.inBounds(nx, ny) || isSolidTile(ctx.grid.getTile(nx, ny), ctx.openGates, 'projectile')) {
      e.alive = false;
      continue;
    }

    const solidEnt = ctx.getSolidEntityAt(nx, ny, e.id);
    if (solidEnt) {
      e.alive = false;
      continue;
    }

    e.prevX = e.x;
    e.prevY = e.y;
    e.x = nx;
    e.y = ny;
    e.moveDuration = PROJECTILE_STEP;

    checkProjectileHit(ctx, e, nx, ny);
  }

  // 5. Update enemy AI
  for (const e of ctx.entities) {
    if (!e.alive || !isEnemy(e.kind)) continue;

    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      continue;
    }

    // Touch player on same cell
    if (ctx.player.alive && ctx.player.x === e.x && ctx.player.y === e.y) {
      ctx.damagePlayer(1, e.x, e.y);
    }

    e.aiTimer += dt;
    const stepInterval = ENEMY_STEP[e.kind] ?? 0.45;
    if (e.aiTimer < stepInterval) continue;
    e.aiTimer = 0;

    // Yeti monkey throws snowball if lined up with player
    if (e.kind === 'yeti_monkey' && ctx.player.alive) {
      const throwDir = getLineOfSightDir(ctx, e.x, e.y, ctx.player.x, ctx.player.y, 6);
      if (throwDir && ctx.tickCount % 3 === 0) {
        e.dir = throwDir;
        const { dx, dy } = stepDirection(throwDir);
        const sx = e.x + dx;
        const sy = e.y + dy;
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
          ctx.emit({ type: 'shoot', x: e.x, y: e.y });
          continue;
        }
      }
    }

    // Knight chases player if in direct line of sight
    if (e.kind === 'knight' && ctx.player.alive) {
      const chaseDir = getLineOfSightDir(ctx, e.x, e.y, ctx.player.x, ctx.player.y, 7);
      if (chaseDir) {
        e.dir = chaseDir;
      }
    }

    // Try moving in current direction, else reverse, else try perpendicular
    const tryDirs: Direction[] = [
      e.dir,
      OPPOSITE_DIR[e.dir],
      ...perpendicularDirs(e.dir),
    ];

    for (const d of tryDirs) {
      const { dx, dy } = stepDirection(d);
      const nx = e.x + dx;
      const ny = e.y + dy;
      if (canEnemyEnter(ctx, e, nx, ny)) {
        e.prevX = e.x;
        e.prevY = e.y;
        e.x = nx;
        e.y = ny;
        e.dir = d;
        e.moveTimer = 0;
        e.moveDuration = stepInterval * 0.85;
        if (ctx.player.alive && ctx.player.x === nx && ctx.player.y === ny) {
          ctx.damagePlayer(1, nx, ny);
        }
        break;
      }
    }
  }
}

function checkProjectileHit(ctx: GameContext, proj: Entity, x: number, y: number): boolean {
  if (ctx.player.alive && ctx.player.x === x && ctx.player.y === y) {
    ctx.damagePlayer(1, x, y);
    proj.alive = false;
    return true;
  }
  if (proj.projectileType === 'icicle' && isOccupiedByBoss(ctx, x, y)) {
    ctx.damageBoss(1, x, y);
    proj.alive = false;
    return true;
  }
  const ent = ctx.getEntityAt(x, y, proj.id);
  if (ent && isEnemy(ent.kind)) {
    if (proj.projectileType === 'icicle') {
      ent.alive = false;
      ctx.emit({ type: 'crush', x, y });
    }
    proj.alive = false;
    return true;
  }
  return false;
}

function canEnemyEnter(ctx: GameContext, e: Entity, x: number, y: number): boolean {
  if (!ctx.grid.inBounds(x, y)) return false;
  const tile = ctx.grid.getTile(x, y);
  if (isSolidTile(tile, ctx.openGates, 'enemy')) return false;
  if (tile === 'spikes' && ctx.spikesExtended) return false;
  if (tile === 'flame_trap' && ctx.flamesActive) return false;
  const occ = ctx.getEntityAt(x, y, e.id);
  if (occ) return false;
  return true;
}

function getLineOfSightDir(
  ctx: GameContext,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  maxDist: number
): Direction | null {
  if (x1 === x2) {
    const dist = Math.abs(y2 - y1);
    if (dist === 0 || dist > maxDist) return null;
    const step = y2 > y1 ? 1 : -1;
    for (let cy = y1 + step; cy !== y2; cy += step) {
      if (isSolidTile(ctx.grid.getTile(x1, cy), ctx.openGates, 'enemy') || ctx.getSolidEntityAt(x1, cy)) {
        return null;
      }
    }
    return step > 0 ? 'down' : 'up';
  }
  if (y1 === y2) {
    const dist = Math.abs(x2 - x1);
    if (dist === 0 || dist > maxDist) return null;
    const step = x2 > x1 ? 1 : -1;
    for (let cx = x1 + step; cx !== x2; cx += step) {
      if (isSolidTile(ctx.grid.getTile(cx, y1), ctx.openGates, 'enemy') || ctx.getSolidEntityAt(cx, y1)) {
        return null;
      }
    }
    return step > 0 ? 'right' : 'left';
  }
  return null;
}

function perpendicularDirs(dir: Direction): Direction[] {
  return dir === 'left' || dir === 'right' ? ['up', 'down'] : ['left', 'right'];
}
