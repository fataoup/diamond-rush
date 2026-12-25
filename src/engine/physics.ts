import { GameContext, isCellFreeForBlock, isOccupiedByBoss, stepDirection } from './context';
import { isEnemy, isRoundedForRoll, isSolidTile } from './grid';
import { Direction, Entity } from './types';

const BOULDER_FALL_STEP = 0.14;
const ICE_SLIDE_STEP = 0.085;

/**
 * Resolve pushing a boulder, ice block, or crate one tile in `dir`.
 * Returns true if the push succeeded and the player can advance into the block's old cell.
 */
export function tryPushBlock(ctx: GameContext, block: Entity, dir: Direction): boolean {
  if (!block.alive || block.falling || block.sliding) return false;

  // Classic Diamond Rush rule: boulders can only be pushed horizontally (left/right).
  // Ice blocks obey gravity so they cannot be pushed upward; crates can be pushed in 4 directions.
  if (block.kind === 'boulder' && (dir === 'up' || dir === 'down')) {
    return false;
  }
  if (block.kind === 'ice_block' && dir === 'up') {
    return false;
  }

  const { dx, dy } = stepDirection(dir);
  const nx = block.x + dx;
  const ny = block.y + dy;

  if (!ctx.grid.inBounds(nx, ny)) return false;

  // Check tile & entity occupancy (blocks can be pushed into water/lava to fill pits!)
  const targetTile = ctx.grid.getTile(nx, ny);
  if (isSolidTile(targetTile, ctx.openGates, 'boulder')) return false;
  if (
    targetTile === 'tool_compass' ||
    targetTile === 'tool_hammer' ||
    targetTile === 'tool_hook'
  ) {
    return false;
  }

  // Boss collision for sliding ice block (pushing ice directly into boss triggers slide hit!)
  if (isOccupiedByBoss(ctx, nx, ny)) {
    if (block.kind === 'ice_block') {
      ctx.damageBoss(1, nx, ny);
      block.alive = false;
      ctx.emit({ type: 'crush', x: nx, y: ny });
      return true;
    }
    return false;
  }

  const occ = ctx.getEntityAt(nx, ny, block.id);
  if (occ) return false;

  // Move block
  block.prevX = block.x;
  block.prevY = block.y;
  block.x = nx;
  block.y = ny;
  block.moveTimer = 0;
  block.moveDuration = block.kind === 'ice_block' ? ICE_SLIDE_STEP : 0.14;

  // Fill water or lava!
  if (handlePitFill(ctx, block)) {
    ctx.emit({ type: 'push', x: nx, y: ny });
    ctx.recomputeGates();
    return true;
  }

  // Ice block starts sliding continuously in pushed direction!
  if (block.kind === 'ice_block') {
    block.sliding = true;
    block.slideDir = dir;
    ctx.emit({ type: 'ice_slide', x: nx, y: ny });
  } else {
    ctx.emit({ type: 'push', x: nx, y: ny });
  }

  // Trigger toggle switch if pushed onto one
  if (targetTile === 'toggle_switch') {
    ctx.openGates.toggle = !ctx.openGates.toggle;
    ctx.emit({ type: 'switch', x: nx, y: ny });
  }

  ctx.recomputeGates();
  return true;
}

function handlePitFill(ctx: GameContext, block: Entity): boolean {
  const tile = ctx.grid.getTile(block.x, block.y);
  if (tile === 'water') {
    ctx.grid.setTile(block.x, block.y, 'bridge');
    block.alive = false;
    ctx.emit({ type: 'splash', x: block.x, y: block.y });
    return true;
  }
  if (tile === 'lava') {
    if (block.kind === 'ice_block') {
      // Ice melts into steam without forming a bridge
      block.alive = false;
      ctx.emit({ type: 'splash', x: block.x, y: block.y });
      return true;
    }
    ctx.grid.setTile(block.x, block.y, 'bridge');
    block.alive = false;
    ctx.emit({ type: 'splash', x: block.x, y: block.y });
    return true;
  }
  return false;
}

/**
 * Step gravity for boulders (bottom-up scan so stacked boulders fall smoothly)
 * and continuous sliding for ice blocks.
 */
export function updatePhysics(ctx: GameContext, dt: number): void {
  // 1. Update sliding ice blocks
  for (const e of ctx.entities) {
    if (!e.alive || e.kind !== 'ice_block' || !e.sliding || !e.slideDir) continue;
    e.moveTimer += dt;
    if (e.moveTimer < e.moveDuration) continue;

    // If sliding horizontally and the tile directly below is now open/unsupported,
    // stop horizontal sliding and let gravity drop the ice block straight down!
    if (e.slideDir === 'left' || e.slideDir === 'right') {
      const by = e.y + 1;
      if (ctx.grid.inBounds(e.x, by)) {
        const belowTile = ctx.grid.getTile(e.x, by);
        const belowEnt = ctx.getEntityAt(e.x, by, e.id);
        const playerBelow = ctx.player.alive && ctx.player.x === e.x && ctx.player.y === by;
        const bossBelow = isOccupiedByBoss(ctx, e.x, by);
        if (!isSolidTile(belowTile, ctx.openGates, 'boulder') && !belowEnt && !playerBelow && !bossBelow) {
          e.sliding = false;
          e.slideDir = null;
          e.falling = true;
          e.fallDelay = 0;
          moveBoulderDown(ctx, e, e.x, by);
          continue;
        }
      }
    }

    const { dx, dy } = stepDirection(e.slideDir);
    const nx = e.x + dx;
    const ny = e.y + dy;

    // Hit boss while sliding!
    if (isOccupiedByBoss(ctx, nx, ny)) {
      ctx.damageBoss(1, nx, ny);
      e.alive = false;
      e.sliding = false;
      ctx.emit({ type: 'crush', x: nx, y: ny });
      ctx.recomputeGates();
      continue;
    }

    // Hit enemy while sliding -> crush/freeze enemy!
    const hitEnt = ctx.getEntityAt(nx, ny, e.id);
    if (hitEnt && isEnemy(hitEnt.kind)) {
      hitEnt.alive = false;
      ctx.emit({ type: 'crush', x: nx, y: ny });
      // Advance into enemy tile
      e.prevX = e.x;
      e.prevY = e.y;
      e.x = nx;
      e.y = ny;
      e.moveTimer = 0;
      e.moveDuration = ICE_SLIDE_STEP;
      ctx.recomputeGates();
      continue;
    }

    const tile = ctx.grid.getTile(nx, ny);
    const canSlideInto =
      ctx.grid.inBounds(nx, ny) &&
      !isSolidTile(tile, ctx.openGates, 'boulder') &&
      tile !== 'tool_compass' &&
      tile !== 'tool_hammer' &&
      tile !== 'tool_hook' &&
      !(ctx.player.alive && ctx.player.x === nx && ctx.player.y === ny) &&
      !hitEnt;

    if (canSlideInto) {
      e.prevX = e.x;
      e.prevY = e.y;
      e.x = nx;
      e.y = ny;
      e.moveTimer = 0;
      e.moveDuration = ICE_SLIDE_STEP;

      if (handlePitFill(ctx, e)) {
        e.sliding = false;
        ctx.recomputeGates();
        continue;
      }
      if (tile === 'toggle_switch') {
        ctx.openGates.toggle = !ctx.openGates.toggle;
        ctx.emit({ type: 'switch', x: nx, y: ny });
      }
      ctx.recomputeGates();
    } else {
      e.sliding = false;
      e.slideDir = null;
      e.prevX = e.x;
      e.prevY = e.y;
      ctx.emit({ type: 'boulder_land', x: e.x, y: e.y });
      ctx.recomputeGates();
    }
  }

  // 2. Update gravity for boulders AND ice blocks (scan bottom-to-top)
  const heavyBlocks = ctx.entities
    .filter((e) => e.alive && (e.kind === 'boulder' || (e.kind === 'ice_block' && !e.sliding)))
    .sort((a, b) => b.y - a.y || a.x - b.x);

  for (const b of heavyBlocks) {
    if (b.moveTimer < b.moveDuration) {
      b.moveTimer += dt;
      if (b.moveTimer < b.moveDuration) continue;
    }

    const belowX = b.x;
    const belowY = b.y + 1;
    if (!ctx.grid.inBounds(belowX, belowY)) {
      if (b.falling) {
        b.falling = false;
        ctx.emit({ type: 'boulder_land', x: b.x, y: b.y });
      }
      continue;
    }

    const belowTile = ctx.grid.getTile(belowX, belowY);
    const belowEnt = ctx.getEntityAt(belowX, belowY, b.id);
    const playerBelow = ctx.player.alive && ctx.player.x === belowX && ctx.player.y === belowY;
    const bossBelow = isOccupiedByBoss(ctx, belowX, belowY);

    // Check if boulder can fall straight down
    const tilePassable = !isSolidTile(belowTile, ctx.openGates, 'boulder');

    // Crushing falling logic:
    // If already falling, boulder can fall onto player, enemy, or boss!
    // If stationary, boulder does NOT crush player standing directly underneath (classic Diamond Rush rule:
    // player supports the boulder until stepping away, then brief warning delay before drop!).
    if (tilePassable && !belowEnt && !playerBelow && !bossBelow) {
      if (!b.falling) {
        b.fallDelay += dt;
        if (b.fallDelay < 0.08) continue;
        b.falling = true;
        b.fallDelay = 0;
      }
      moveBoulderDown(ctx, b, belowX, belowY);
      continue;
    }

    if (b.falling && tilePassable) {
      if (bossBelow) {
        ctx.damageBoss(1, belowX, belowY);
        b.alive = false;
        ctx.emit({ type: 'crush', x: belowX, y: belowY });
        ctx.recomputeGates();
        continue;
      }
      if (belowEnt && isEnemy(belowEnt.kind)) {
        belowEnt.alive = false;
        ctx.emit({ type: 'crush', x: belowX, y: belowY });
        moveBoulderDown(ctx, b, belowX, belowY);
        continue;
      }
      if (playerBelow) {
        ctx.damagePlayer(2, belowX, belowY);
        b.falling = false;
        ctx.emit({ type: 'crush', x: belowX, y: belowY });
        continue;
      }
      // Falling onto cracked_wall breaks it!
    }

    if (b.falling && belowTile === 'cracked_wall') {
      ctx.grid.setTile(belowX, belowY, 'empty');
      ctx.emit({ type: 'hammer', x: belowX, y: belowY });
      moveBoulderDown(ctx, b, belowX, belowY);
      continue;
    }

    // Round boulders roll off rounded entities (square ice blocks drop straight down only)
    if (b.kind === 'boulder' && belowEnt && isRoundedForRoll(belowEnt) && !belowEnt.falling) {
      const canRollLeft =
        isCellFreeForBlock(ctx, b.x - 1, b.y, b.id) &&
        isCellFreeForBlock(ctx, b.x - 1, b.y + 1, b.id) &&
        !isOccupiedByBoss(ctx, b.x - 1, b.y) &&
        !isOccupiedByBoss(ctx, b.x - 1, b.y + 1);
      const canRollRight =
        isCellFreeForBlock(ctx, b.x + 1, b.y, b.id) &&
        isCellFreeForBlock(ctx, b.x + 1, b.y + 1, b.id) &&
        !isOccupiedByBoss(ctx, b.x + 1, b.y) &&
        !isOccupiedByBoss(ctx, b.x + 1, b.y + 1);

      if (canRollLeft || canRollRight) {
        const rollDx = canRollLeft ? -1 : 1;
        b.prevX = b.x;
        b.prevY = b.y;
        b.x += rollDx;
        b.falling = true;
        b.moveTimer = 0;
        b.moveDuration = BOULDER_FALL_STEP;
        ctx.recomputeGates();
        continue;
      }
    }

    // Otherwise boulder rests
    if (b.falling) {
      b.falling = false;
      b.fallDelay = 0;
      ctx.emit({ type: 'boulder_land', x: b.x, y: b.y });
      // Cracked floor collapses if boulder lands on it
      if (ctx.grid.getTile(b.x, b.y) === 'cracked_floor') {
        ctx.grid.setTile(b.x, b.y, 'lava');
        b.alive = false;
        ctx.emit({ type: 'splash', x: b.x, y: b.y });
        ctx.recomputeGates();
      }
    } else {
      b.fallDelay = 0;
    }
  }
}

function moveBoulderDown(ctx: GameContext, b: Entity, nx: number, ny: number): void {
  b.prevX = b.x;
  b.prevY = b.y;
  b.x = nx;
  b.y = ny;
  b.moveTimer = 0;
  b.moveDuration = BOULDER_FALL_STEP;

  if (handlePitFill(ctx, b)) {
    b.falling = false;
    ctx.recomputeGates();
    return;
  }

  if (ctx.grid.getTile(nx, ny) === 'toggle_switch') {
    ctx.openGates.toggle = !ctx.openGates.toggle;
    ctx.emit({ type: 'switch', x: nx, y: ny });
  }
  ctx.recomputeGates();
}
