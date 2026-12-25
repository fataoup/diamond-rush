import { Direction, Entity, GridPos, TileType } from './types';

export class LevelGrid {
  readonly width: number;
  readonly height: number;
  tiles: TileType[][];
  secretMask: boolean[][];

  constructor(tiles: TileType[][], secretMask: boolean[][]) {
    this.height = tiles.length;
    this.width = tiles[0]?.length ?? 0;
    this.tiles = tiles.map((row) => [...row]);
    this.secretMask = secretMask.map((row) => [...row]);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  getTile(x: number, y: number): TileType {
    if (!this.inBounds(x, y)) return 'wall';
    return this.tiles[y][x];
  }

  setTile(x: number, y: number, tile: TileType): void {
    if (this.inBounds(x, y)) {
      this.tiles[y][x] = tile;
    }
  }

  isSecretHidden(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    return this.secretMask[y][x];
  }

  /** Flood-fill reveal a contiguous hidden room region when player enters any masked tile. */
  revealSecretAt(x: number, y: number): GridPos[] {
    if (!this.isSecretHidden(x, y)) return [];
    const revealed: GridPos[] = [];
    const queue: GridPos[] = [{ x, y }];
    this.secretMask[y][x] = false;

    while (queue.length > 0) {
      const curr = queue.shift()!;
      revealed.push(curr);
      const neighbors: GridPos[] = [
        { x: curr.x + 1, y: curr.y },
        { x: curr.x - 1, y: curr.y },
        { x: curr.x, y: curr.y + 1 },
        { x: curr.x, y: curr.y - 1 },
      ];
      for (const n of neighbors) {
        if (this.isSecretHidden(n.x, n.y)) {
          this.secretMask[n.y][n.x] = false;
          queue.push(n);
        }
      }
    }
    return revealed;
  }

  cloneTiles(): TileType[][] {
    return this.tiles.map((row) => [...row]);
  }

  cloneSecretMask(): boolean[][] {
    return this.secretMask.map((row) => [...row]);
  }
}

export function isGateTile(tile: TileType): boolean {
  return tile === 'gate_a' || tile === 'gate_b' || tile === 'gate_c' || tile === 'toggle_gate';
}

export function isSwitchTile(tile: TileType): boolean {
  return tile === 'switch_a' || tile === 'switch_b' || tile === 'switch_c' || tile === 'toggle_switch';
}

export function isShooterTile(tile: TileType): boolean {
  return tile === 'arrow_up' || tile === 'arrow_down' || tile === 'arrow_left' || tile === 'arrow_right';
}

export function shooterDirection(tile: TileType): Direction | null {
  switch (tile) {
    case 'arrow_up':
      return 'up';
    case 'arrow_down':
      return 'down';
    case 'arrow_left':
      return 'left';
    case 'arrow_right':
      return 'right';
    default:
      return null;
  }
}

export function allowsOneWay(tile: TileType, moveDir: Direction): boolean {
  switch (tile) {
    case 'oneway_up':
      return moveDir === 'up';
    case 'oneway_down':
      return moveDir === 'down';
    case 'oneway_left':
      return moveDir === 'left';
    case 'oneway_right':
      return moveDir === 'right';
    default:
      return true;
  }
}

export function isSolidTile(
  tile: TileType,
  openGates: { a: boolean; b: boolean; c: boolean; toggle: boolean },
  forEntity: 'player' | 'boulder' | 'enemy' | 'projectile'
): boolean {
  if (tile === 'wall' || tile === 'cracked_wall' || isShooterTile(tile)) {
    return true;
  }
  if (tile === 'gate_a') return !openGates.a;
  if (tile === 'gate_b') return !openGates.b;
  if (tile === 'gate_c') return !openGates.c;
  if (tile === 'toggle_gate') return !openGates.toggle;

  if (forEntity === 'boulder') {
    // Boulders are supported by vines, cannot fall through exit/checkpoint/switches?
    // Wait: boulders CAN land on switches (to press them!), empty, bridge, ice_floor, spikes, cracked_floor, water, lava
    return tile === 'vine' || tile === 'exit' || tile === 'secret_exit' || tile === 'checkpoint';
  }
  if (forEntity === 'enemy') {
    return (
      tile === 'vine' ||
      tile === 'water' ||
      tile === 'lava' ||
      tile === 'exit' ||
      tile === 'secret_exit' ||
      tile === 'checkpoint'
    );
  }
  if (forEntity === 'projectile') {
    return tile === 'vine';
  }
  // Player cannot walk into water or lava (lava kills or blocks; water blocks)
  if (forEntity === 'player') {
    return tile === 'water' || tile === 'lava';
  }
  return false;
}

export function isRoundedForRoll(entity: Entity): boolean {
  return (
    entity.kind === 'boulder' ||
    entity.kind === 'purple_diamond' ||
    entity.kind === 'red_diamond' ||
    entity.kind === 'ice_block'
  );
}

export function isCollectible(kind: Entity['kind']): boolean {
  return (
    kind === 'purple_diamond' ||
    kind === 'red_diamond' ||
    kind === 'chest' ||
    kind === 'heart' ||
    kind === 'relic_diamond'
  );
}

export function isEnemy(kind: Entity['kind']): boolean {
  return kind === 'snake' || kind === 'spider' || kind === 'knight' || kind === 'yeti_monkey';
}

export function isPushable(kind: Entity['kind']): boolean {
  return kind === 'boulder' || kind === 'ice_block' || kind === 'crate';
}
