export type WorldId = 'angkor' | 'bavaria' | 'tibet';

export type Direction = 'up' | 'down' | 'left' | 'right';

export type ToolId = 'compass' | 'hammer' | 'hook';

export type BossKind = 'anaconda' | 'teutonic_knight' | 'yeti';

export type TileType =
  | 'empty'
  | 'wall'
  | 'vine'
  | 'cracked_wall'
  | 'cracked_floor'
  | 'water'
  | 'lava'
  | 'bridge'
  | 'ice_floor'
  | 'switch_a'
  | 'switch_b'
  | 'switch_c'
  | 'toggle_switch'
  | 'gate_a'
  | 'gate_b'
  | 'gate_c'
  | 'toggle_gate'
  | 'oneway_up'
  | 'oneway_down'
  | 'oneway_left'
  | 'oneway_right'
  | 'checkpoint'
  | 'exit'
  | 'secret_exit'
  | 'spikes'
  | 'flame_trap'
  | 'arrow_up'
  | 'arrow_down'
  | 'arrow_left'
  | 'arrow_right'
  | 'icicle_anchor'
  | 'tool_compass'
  | 'tool_hammer'
  | 'tool_hook';

export type EntityKind =
  | 'boulder'
  | 'ice_block'
  | 'crate'
  | 'purple_diamond'
  | 'red_diamond'
  | 'chest'
  | 'heart'
  | 'snake'
  | 'spider'
  | 'knight'
  | 'yeti_monkey'
  | 'projectile'
  | 'relic_diamond';

export interface GridPos {
  x: number;
  y: number;
}

export interface Entity {
  id: number;
  kind: EntityKind;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  moveTimer: number;
  moveDuration: number;
  dir: Direction;
  falling: boolean;
  fallDelay: number;
  sliding: boolean;
  slideDir: Direction | null;
  stunTimer: number;
  aiTimer: number;
  projectileType?: 'arrow' | 'fire' | 'snowball' | 'icicle';
  alive: boolean;
}

export interface PlayerState {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  moveTimer: number;
  moveDuration: number;
  facing: Direction;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  pushAnimTimer: number;
  toolAnimTimer: number;
  activeTool: ToolId | null;
  slidingDir: Direction | null;
  alive: boolean;
}

export interface BossSegment {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
}

export interface BossState {
  kind: BossKind;
  name: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  dir: Direction;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  aiTimer: number;
  actionTimer: number;
  stunTimer: number;
  invulnTimer: number;
  charging: boolean;
  segments: BossSegment[];
  alive: boolean;
}

export interface HookBeam {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  timer: number;
  maxTimer: number;
}

export interface CompassHint {
  targetX: number;
  targetY: number;
  label: string;
  timer: number;
}

export interface GameEvent {
  type:
    | 'step'
    | 'vine_cut'
    | 'diamond'
    | 'red_diamond'
    | 'chest'
    | 'heart'
    | 'push'
    | 'boulder_land'
    | 'ice_slide'
    | 'splash'
    | 'switch'
    | 'gate'
    | 'hammer'
    | 'hook'
    | 'compass'
    | 'tool_pickup'
    | 'checkpoint'
    | 'secret_reveal'
    | 'shoot'
    | 'crush'
    | 'hurt'
    | 'die'
    | 'boss_hit'
    | 'boss_defeat'
    | 'stage_clear'
    | 'secret_clear';
  x: number;
  y: number;
  meta?: string;
}

export interface LevelDefinition {
  id: string;
  world: WorldId;
  index: number; // 1-based main stage index or secret index
  isSecret: boolean;
  isBoss?: boolean;
  bossKind?: BossKind;
  title: string;
  subtitle: string;
  hint?: string;
  requiredPurple?: number; // default: all purple diamonds in main area, or custom target
  secretExitTargetId?: string; // which secret level ID this level's secret_exit unlocks
  recommendedTools?: ToolId[];
  map: string[];
  secretCells?: string[]; // optional overlay mask where '?' marks hidden room cells
}

export interface CheckpointSnapshot {
  tiles: TileType[][];
  secretMask: boolean[][];
  entities: Entity[];
  playerX: number;
  playerY: number;
  playerFacing: Direction;
  purpleCollected: number;
  redCollected: number;
  toggleOpen: boolean;
  boss: BossState | null;
  tickCount: number;
}

export interface LevelProgress {
  cleared: boolean;
  bestPurple: number;
  totalPurple: number;
  bestRed: number;
  totalRed: number;
  secretExitFound: boolean;
}

export interface SaveData {
  version: number;
  unlockedLevels: string[];
  unlockedTools: ToolId[];
  relics: {
    fire: boolean;
    silver: boolean;
    ice: boolean;
  };
  purpleBank: number;
  maxHp: number;
  lives: number;
  progress: Record<string, LevelProgress>;
  settings: {
    musicVolume: number;
    sfxVolume: number;
    muted: boolean;
  };
}

export const DIR_DELTA: Record<Direction, GridPos> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const OPPOSITE_DIR: Record<Direction, Direction> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};
