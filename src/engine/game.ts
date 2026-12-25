import { createBoss, updateBoss } from './bosses';
import { GameContext, GateStates, isOccupiedByBoss, stepDirection } from './context';
import { updateTrapsAndEntities } from './entities';
import {
  allowsOneWay,
  isCollectible,
  isEnemy,
  isPushable,
  isSolidTile,
  LevelGrid,
} from './grid';
import { tryPushBlock, updatePhysics } from './physics';
import { useTool } from './tools';
import {
  BossState,
  CheckpointSnapshot,
  CompassHint,
  Direction,
  Entity,
  GameEvent,
  HookBeam,
  LevelDefinition,
  PlayerState,
  ToolId,
} from './types';
import { parseLevel } from '../levels/parser';

const PLAYER_MOVE_STEP = 0.135;

export class GameEngine implements GameContext {
  level: LevelDefinition;
  grid: LevelGrid;
  player: PlayerState;
  entities: Entity[] = [];
  boss: BossState | null = null;
  openGates: GateStates = { a: false, b: false, c: false, toggle: false };
  unlockedTools: Set<ToolId>;
  newlyUnlockedTools: ToolId[] = [];
  hookBeam: HookBeam | null = null;
  compassHint: CompassHint | null = null;
  purpleCollected = 0;
  purpleTotal = 0;
  redCollected = 0;
  redTotal = 0;
  elapsedTime = 0;
  tickCount = 0;
  spikesExtended = false;
  flamesActive = false;
  nextEntityId = 1;
  status: 'playing' | 'cleared' | 'secret_cleared' | 'dead' = 'playing';

  private events: GameEvent[] = [];
  private checkpoint: CheckpointSnapshot | null = null;
  private startSnapshot!: CheckpointSnapshot;
  private heldDir: Direction | null = null;
  private queuedDir: Direction | null = null;
  private holdDelayTimer = 0;

  constructor(
    level: LevelDefinition,
    options?: {
      unlockedTools?: ToolId[];
      maxHp?: number;
    }
  ) {
    this.level = level;
    this.unlockedTools = new Set<ToolId>(options?.unlockedTools ?? []);
    const parsed = parseLevel(level);
    this.grid = new LevelGrid(parsed.tiles, parsed.secretMask);

    const maxHp = options?.maxHp ?? 3;
    this.player = {
      x: parsed.playerStart.x,
      y: parsed.playerStart.y,
      prevX: parsed.playerStart.x,
      prevY: parsed.playerStart.y,
      moveTimer: PLAYER_MOVE_STEP,
      moveDuration: PLAYER_MOVE_STEP,
      facing: 'down',
      hp: maxHp,
      maxHp,
      invulnTimer: 0,
      pushAnimTimer: 0,
      toolAnimTimer: 0,
      activeTool: this.getFirstUnlockedTool(),
      slidingDir: null,
      alive: true,
    };

    for (const ent of parsed.entities) {
      this.spawnEntity(ent);
    }

    if (parsed.bossStart && level.bossKind) {
      this.boss = createBoss(level.bossKind, parsed.bossStart.x, parsed.bossStart.y);
    }

    this.purpleTotal = this.entities.filter((e) => e.kind === 'purple_diamond').length;
    this.redTotal = this.entities.filter((e) => e.kind === 'red_diamond').length;

    // Reveal if player spawned inside a masked tile (shouldn't happen normally)
    this.grid.revealSecretAt(this.player.x, this.player.y);
    this.recomputeGates();
    this.startSnapshot = this.createSnapshot();
  }

  getRequiredPurple(): number {
    if (this.level.isBoss) return 0;
    if (typeof this.level.requiredPurple === 'number') return this.level.requiredPurple;
    return this.purpleTotal;
  }

  isExitUnlocked(): boolean {
    if (this.level.isBoss) {
      return !this.boss || !this.boss.alive;
    }
    return this.purpleCollected >= this.getRequiredPurple();
  }

  getFirstUnlockedTool(): ToolId | null {
    if (this.unlockedTools.has('hammer')) return 'hammer';
    if (this.unlockedTools.has('hook')) return 'hook';
    if (this.unlockedTools.has('compass')) return 'compass';
    return null;
  }

  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  emit(event: GameEvent): void {
    this.events.push(event);
  }

  spawnEntity(
    partial: Omit<Entity, 'id' | 'prevX' | 'prevY' | 'moveTimer' | 'moveDuration' | 'alive'>
  ): Entity {
    const entity: Entity = {
      ...partial,
      id: this.nextEntityId++,
      prevX: partial.x,
      prevY: partial.y,
      moveTimer: 0.2,
      moveDuration: 0.2,
      alive: true,
    };
    this.entities.push(entity);
    return entity;
  }

  getEntityAt(x: number, y: number, excludeId?: number): Entity | undefined {
    return this.entities.find((e) => e.alive && e.id !== excludeId && e.x === x && e.y === y);
  }

  getSolidEntityAt(x: number, y: number, excludeId?: number): Entity | undefined {
    return this.entities.find(
      (e) =>
        e.alive &&
        e.id !== excludeId &&
        e.x === x &&
        e.y === y &&
        (isPushable(e.kind) || isEnemy(e.kind))
    );
  }

  setHeldDirection(dir: Direction | null): void {
    if (this.heldDir !== dir) {
      this.holdDelayTimer = 0;
    }
    this.heldDir = dir;
  }

  requestStep(dir: Direction): boolean {
    if (this.status !== 'playing' || !this.player.alive) return false;
    if (this.player.moveTimer >= this.player.moveDuration && !this.player.slidingDir) {
      this.queuedDir = null;
      this.holdDelayTimer = 0;
      return this.tryMovePlayer(dir);
    }
    this.queuedDir = dir;
    return false;
  }

  activateTool(tool?: ToolId): boolean {
    const chosen = tool ?? this.player.activeTool ?? this.getFirstUnlockedTool();
    if (!chosen) return false;
    const ok = useTool(this, chosen);
    if (ok) {
      // Pick up any item yanked onto player tile by hook
      this.collectAtPlayer();
    }
    return ok;
  }

  cycleTool(): ToolId | null {
    const order: ToolId[] = ['compass', 'hammer', 'hook'].filter((t) =>
      this.unlockedTools.has(t as ToolId)
    ) as ToolId[];
    if (order.length === 0) return null;
    const idx = this.player.activeTool ? order.indexOf(this.player.activeTool) : -1;
    const next = order[(idx + 1) % order.length];
    this.player.activeTool = next;
    return next;
  }

  selectTool(tool: ToolId): boolean {
    if (!this.unlockedTools.has(tool)) return false;
    this.player.activeTool = tool;
    return true;
  }

  /** Restore to last activated checkpoint (or stage start if no checkpoint touched). */
  respawnAtCheckpoint(): void {
    const snap = this.checkpoint ?? this.startSnapshot;
    this.restoreSnapshot(snap);
  }

  /** Full stage restart from initial state. */
  restartStage(): void {
    this.checkpoint = null;
    this.restoreSnapshot(this.startSnapshot);
  }

  hasCheckpoint(): boolean {
    return this.checkpoint !== null;
  }

  damagePlayer(amount: number, x: number, y: number): void {
    if (!this.player.alive || this.player.invulnTimer > 0 || this.status !== 'playing') return;
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.invulnTimer = 1.25;
    this.emit({ type: 'hurt', x, y });
    if (this.player.hp <= 0) {
      this.killPlayer(x, y);
    }
  }

  killPlayer(x: number, y: number): void {
    if (!this.player.alive) return;
    this.player.hp = 0;
    this.player.alive = false;
    this.status = 'dead';
    this.emit({ type: 'die', x, y });
  }

  damageBoss(amount: number, x: number, y: number): void {
    const b = this.boss;
    if (!b || !b.alive || b.invulnTimer > 0) return;
    b.hp = Math.max(0, b.hp - amount);
    b.invulnTimer = 0.7;
    b.stunTimer = Math.max(b.stunTimer, 0.8);
    this.emit({ type: 'boss_hit', x, y });
    if (b.hp <= 0) {
      b.alive = false;
      this.emit({ type: 'boss_defeat', x: b.x, y: b.y });
      // Spawn world's sacred Relic Diamond!
      this.spawnEntity({
        kind: 'relic_diamond',
        x: b.x,
        y: b.y,
        dir: 'down',
        falling: false,
        fallDelay: 0,
        sliding: false,
        slideDir: null,
        stunTimer: 0,
        aiTimer: 0,
      });
    }
  }

  recomputeGates(): void {
    const prev = { ...this.openGates };
    let a = false;
    let b = false;
    let c = false;

    const checkPos = (x: number, y: number) => {
      const t = this.grid.getTile(x, y);
      if (t === 'switch_a') a = true;
      if (t === 'switch_b') b = true;
      if (t === 'switch_c') c = true;
    };

    if (this.player.alive) {
      checkPos(this.player.x, this.player.y);
    }
    for (const e of this.entities) {
      if (!e.alive) continue;
      if (isPushable(e.kind) || isEnemy(e.kind)) {
        checkPos(e.x, e.y);
      }
    }

    this.openGates.a = a;
    this.openGates.b = b;
    this.openGates.c = c;

    if (prev.a !== a || prev.b !== b || prev.c !== c) {
      this.emit({ type: 'gate', x: this.player.x, y: this.player.y });
    }
  }

  update(dt: number): void {
    const clampedDt = Math.min(dt, 0.05);
    if (this.status !== 'playing') return;

    this.elapsedTime += clampedDt;
    this.tickCount++;

    if (this.player.invulnTimer > 0) {
      this.player.invulnTimer = Math.max(0, this.player.invulnTimer - clampedDt);
    }
    if (this.player.pushAnimTimer > 0) {
      this.player.pushAnimTimer = Math.max(0, this.player.pushAnimTimer - clampedDt);
    }
    if (this.player.toolAnimTimer > 0) {
      this.player.toolAnimTimer = Math.max(0, this.player.toolAnimTimer - clampedDt);
    }
    if (this.hookBeam) {
      this.hookBeam.timer -= clampedDt;
      if (this.hookBeam.timer <= 0) this.hookBeam = null;
    }
    if (this.compassHint) {
      this.compassHint.timer -= clampedDt;
      if (this.compassHint.timer <= 0) this.compassHint = null;
    }

    // Advance player movement interpolation
    if (this.player.moveTimer < this.player.moveDuration) {
      this.player.moveTimer = Math.min(this.player.moveDuration, this.player.moveTimer + clampedDt);
    }

    // Handle player sliding on ice_floor OR single queued tap OR sustained held key
    if (this.player.alive && this.player.moveTimer >= this.player.moveDuration) {
      if (this.player.slidingDir) {
        const slideDir = this.player.slidingDir;
        if (!this.tryMovePlayer(slideDir, true)) {
          this.player.slidingDir = null;
        }
      } else if (this.queuedDir) {
        const dir = this.queuedDir;
        this.queuedDir = null;
        this.holdDelayTimer = 0;
        this.tryMovePlayer(dir, false);
      } else if (this.heldDir) {
        this.holdDelayTimer += clampedDt;
        if (this.holdDelayTimer >= 0.14) {
          this.tryMovePlayer(this.heldDir, false);
        }
      }
    }

    // Update physics (falling boulders, rolling, sliding ice blocks)
    updatePhysics(this, clampedDt);

    // Update traps, projectiles, and enemies
    updateTrapsAndEntities(this, clampedDt);

    // Update boss
    updateBoss(this, clampedDt);

    // Prune dead entities periodically
    if (this.tickCount % 30 === 0) {
      this.entities = this.entities.filter((e) => e.alive);
    }
  }

  private tryMovePlayer(dir: Direction, isSlide = false): boolean {
    if (!this.player.alive || this.status !== 'playing') return false;
    this.player.facing = dir;

    const { dx, dy } = stepDirection(dir);
    const nx = this.player.x + dx;
    const ny = this.player.y + dy;

    if (!this.grid.inBounds(nx, ny)) return false;

    const targetTile = this.grid.getTile(nx, ny);
    if (!allowsOneWay(targetTile, dir)) return false;
    if (isSolidTile(targetTile, this.openGates, 'player')) return false;

    // Check pushable entity on target tile
    const occ = this.getEntityAt(nx, ny);
    if (occ && isPushable(occ.kind)) {
      if (isSlide) return false;
      const pushed = tryPushBlock(this, occ, dir);
      if (!pushed) return false;
      this.player.pushAnimTimer = 0.16;
    } else if (occ && isEnemy(occ.kind)) {
      // Walking into an enemy hurts player
      this.damagePlayer(1, nx, ny);
      return false;
    }

    // Cracked floor collapses behind player when stepping off!
    const prevTile = this.grid.getTile(this.player.x, this.player.y);
    if (prevTile === 'cracked_floor') {
      this.grid.setTile(this.player.x, this.player.y, 'lava');
    }

    // Execute player step
    this.player.prevX = this.player.x;
    this.player.prevY = this.player.y;
    this.player.x = nx;
    this.player.y = ny;
    this.player.moveTimer = 0;
    this.player.moveDuration = isSlide ? 0.085 : PLAYER_MOVE_STEP;

    // Reveal hidden room if entering masked cell!
    const revealed = this.grid.revealSecretAt(nx, ny);
    if (revealed.length > 0) {
      this.emit({ type: 'secret_reveal', x: nx, y: ny });
    }

    // Cut vine / cobweb / snow!
    if (targetTile === 'vine') {
      this.grid.setTile(nx, ny, 'empty');
      this.emit({ type: 'vine_cut', x: nx, y: ny });
    } else if (!isSlide) {
      this.emit({ type: 'step', x: nx, y: ny });
    }

    // Toggle switch
    if (targetTile === 'toggle_switch') {
      this.openGates.toggle = !this.openGates.toggle;
      this.emit({ type: 'switch', x: nx, y: ny });
    }

    // Tool altar pickup
    if (targetTile === 'tool_compass' || targetTile === 'tool_hammer' || targetTile === 'tool_hook') {
      const tool: ToolId =
        targetTile === 'tool_compass'
          ? 'compass'
          : targetTile === 'tool_hammer'
          ? 'hammer'
          : 'hook';
      this.grid.setTile(nx, ny, 'empty');
      if (!this.unlockedTools.has(tool)) {
        this.unlockedTools.add(tool);
        this.newlyUnlockedTools.push(tool);
      }
      this.player.activeTool = tool;
      this.emit({ type: 'tool_pickup', x: nx, y: ny, meta: tool });
    }

    // Collect items on cell
    this.collectAtPlayer();

    // Update pressure switches & gates
    this.recomputeGates();

    // Checkpoint activation
    if (targetTile === 'checkpoint') {
      this.player.hp = this.player.maxHp;
      this.checkpoint = this.createSnapshot();
      this.emit({ type: 'checkpoint', x: nx, y: ny });
    }

    // Continue sliding if on ice_floor
    if (targetTile === 'ice_floor') {
      this.player.slidingDir = dir;
      if (!isSlide) this.emit({ type: 'ice_slide', x: nx, y: ny });
    } else {
      this.player.slidingDir = null;
    }

    // Check hazards on entered cell
    if (targetTile === 'spikes' && this.spikesExtended) {
      this.damagePlayer(1, nx, ny);
    } else if (targetTile === 'flame_trap' && this.flamesActive) {
      this.damagePlayer(1, nx, ny);
    }

    // Check secret exit!
    if (targetTile === 'secret_exit') {
      this.status = 'secret_cleared';
      this.emit({ type: 'secret_clear', x: nx, y: ny });
      return true;
    }

    // Check main exit!
    if (targetTile === 'exit' && this.isExitUnlocked()) {
      this.status = 'cleared';
      this.emit({ type: 'stage_clear', x: nx, y: ny });
      return true;
    }

    return true;
  }

  private collectAtPlayer(): void {
    for (const e of this.entities) {
      if (!e.alive || !isCollectible(e.kind)) continue;
      if (e.x !== this.player.x || e.y !== this.player.y) continue;

      e.alive = false;
      if (e.kind === 'purple_diamond') {
        this.purpleCollected++;
        this.emit({ type: 'diamond', x: e.x, y: e.y });
      } else if (e.kind === 'red_diamond') {
        this.redCollected++;
        this.emit({ type: 'red_diamond', x: e.x, y: e.y });
      } else if (e.kind === 'chest') {
        this.purpleCollected += 5;
        this.emit({ type: 'chest', x: e.x, y: e.y });
      } else if (e.kind === 'heart') {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
        this.emit({ type: 'heart', x: e.x, y: e.y });
      } else if (e.kind === 'relic_diamond') {
        this.status = 'cleared';
        this.emit({ type: 'stage_clear', x: e.x, y: e.y, meta: 'relic' });
      }
    }
  }

  private createSnapshot(): CheckpointSnapshot {
    return {
      tiles: this.grid.cloneTiles(),
      secretMask: this.grid.cloneSecretMask(),
      entities: this.entities.filter((e) => e.alive).map((e) => ({ ...e })),
      playerX: this.player.x,
      playerY: this.player.y,
      playerFacing: this.player.facing,
      purpleCollected: this.purpleCollected,
      redCollected: this.redCollected,
      toggleOpen: this.openGates.toggle,
      boss: this.boss
        ? {
            ...this.boss,
            segments: this.boss.segments.map((s) => ({ ...s })),
          }
        : null,
      tickCount: this.tickCount,
    };
  }

  private restoreSnapshot(snap: CheckpointSnapshot): void {
    this.grid = new LevelGrid(snap.tiles, snap.secretMask);
    this.entities = snap.entities.map((e) => ({
      ...e,
      prevX: e.x,
      prevY: e.y,
      falling: false,
      sliding: false,
      slideDir: null,
    }));
    this.player.x = snap.playerX;
    this.player.y = snap.playerY;
    this.player.prevX = snap.playerX;
    this.player.prevY = snap.playerY;
    this.player.facing = snap.playerFacing;
    this.player.hp = this.player.maxHp;
    this.player.invulnTimer = 0.6;
    this.player.slidingDir = null;
    this.player.alive = true;
    this.player.moveTimer = this.player.moveDuration;
    this.purpleCollected = snap.purpleCollected;
    this.redCollected = snap.redCollected;
    this.openGates.toggle = snap.toggleOpen;
    this.boss = snap.boss
      ? {
          ...snap.boss,
          segments: snap.boss.segments.map((s) => ({ ...s })),
        }
      : null;
    this.hookBeam = null;
    this.compassHint = null;
    this.status = 'playing';
    this.recomputeGates();
  }
}
