import { LevelGrid } from './grid';
import {
  BossState,
  CompassHint,
  Direction,
  Entity,
  GameEvent,
  HookBeam,
  LevelDefinition,
  PlayerState,
  ToolId,
} from './types';

export interface GateStates {
  a: boolean;
  b: boolean;
  c: boolean;
  toggle: boolean;
}

export interface GameContext {
  level: LevelDefinition;
  grid: LevelGrid;
  player: PlayerState;
  entities: Entity[];
  boss: BossState | null;
  openGates: GateStates;
  unlockedTools: Set<ToolId>;
  hookBeam: HookBeam | null;
  compassHint: CompassHint | null;
  purpleCollected: number;
  purpleTotal: number;
  redCollected: number;
  redTotal: number;
  elapsedTime: number;
  tickCount: number;
  spikesExtended: boolean;
  flamesActive: boolean;
  nextEntityId: number;
  status: 'playing' | 'cleared' | 'secret_cleared' | 'dead';
  emit(event: GameEvent): void;
  getEntityAt(x: number, y: number, excludeId?: number): Entity | undefined;
  getSolidEntityAt(x: number, y: number, excludeId?: number): Entity | undefined;
  damagePlayer(amount: number, x: number, y: number): void;
  killPlayer(x: number, y: number): void;
  spawnEntity(partial: Omit<Entity, 'id' | 'prevX' | 'prevY' | 'moveTimer' | 'moveDuration' | 'alive'>): Entity;
  damageBoss(amount: number, x: number, y: number): void;
  recomputeGates(): void;
}

export function isCellFreeForBlock(
  ctx: GameContext,
  x: number,
  y: number,
  excludeId?: number
): boolean {
  if (!ctx.grid.inBounds(x, y)) return false;
  const tile = ctx.grid.getTile(x, y);
  if (
    tile === 'wall' ||
    tile === 'cracked_wall' ||
    tile === 'vine' ||
    tile === 'exit' ||
    tile === 'secret_exit' ||
    tile === 'checkpoint' ||
    tile === 'arrow_up' ||
    tile === 'arrow_down' ||
    tile === 'arrow_left' ||
    tile === 'arrow_right' ||
    tile === 'tool_compass' ||
    tile === 'tool_hammer' ||
    tile === 'tool_hook'
  ) {
    return false;
  }
  if (tile === 'gate_a' && !ctx.openGates.a) return false;
  if (tile === 'gate_b' && !ctx.openGates.b) return false;
  if (tile === 'gate_c' && !ctx.openGates.c) return false;
  if (tile === 'toggle_gate' && !ctx.openGates.toggle) return false;

  if (ctx.player.alive && ctx.player.x === x && ctx.player.y === y) return false;
  const occ = ctx.getEntityAt(x, y, excludeId);
  if (occ) return false;
  return true;
}

export function isOccupiedByBoss(ctx: GameContext, x: number, y: number): boolean {
  const b = ctx.boss;
  if (!b || !b.alive) return false;
  if (b.x === x && b.y === y) return true;
  return b.segments.some((s) => s.x === x && s.y === y);
}

export function stepDirection(dir: Direction): { dx: number; dy: number } {
  switch (dir) {
    case 'up':
      return { dx: 0, dy: -1 };
    case 'down':
      return { dx: 0, dy: 1 };
    case 'left':
      return { dx: -1, dy: 0 };
    case 'right':
      return { dx: 1, dy: 0 };
  }
}
