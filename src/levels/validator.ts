import { LevelDefinition, TileType } from '../engine/types';
import { parseLevel } from './parser';

export interface ValidationIssue {
  levelId: string;
  message: string;
}

export function validateLevel(def: LevelDefinition, allIds: Set<string>): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (message: string) => issues.push({ levelId: def.id, message });

  if (def.map.length < 7) add('Map height too small (< 7)');
  const width = def.map[0]?.length ?? 0;
  if (width < 9) add('Map width too small (< 9)');

  for (let y = 0; y < def.map.length; y++) {
    if (def.map[y].length !== width) {
      add(`Row ${y} length ${def.map[y].length} !== expected width ${width}`);
    }
  }
  if (def.secretCells) {
    if (def.secretCells.length !== def.map.length) {
      add('secretCells row count mismatch');
    } else {
      for (let y = 0; y < def.secretCells.length; y++) {
        if (def.secretCells[y].length !== width) {
          add(`secretCells row ${y} length mismatch`);
        }
      }
    }
  }

  let parsed;
  try {
    parsed = parseLevel(def);
  } catch (err) {
    add((err as Error).message);
    return issues;
  }

  const countTile = (t: TileType) =>
    parsed.tiles.reduce((acc, r) => acc + r.filter((c) => c === t).length, 0);

  const isBorderSafe = (t: TileType) =>
    t === 'wall' ||
    t === 'arrow_up' ||
    t === 'arrow_down' ||
    t === 'arrow_left' ||
    t === 'arrow_right' ||
    t === 'icicle_anchor';

  for (let x = 0; x < width; x++) {
    if (!isBorderSafe(parsed.tiles[0][x])) add(`Top border open at x=${x}`);
    if (!isBorderSafe(parsed.tiles[parsed.tiles.length - 1][x])) add(`Bottom border open at x=${x}`);
  }
  for (let y = 0; y < parsed.tiles.length; y++) {
    if (!isBorderSafe(parsed.tiles[y][0])) add(`Left border open at y=${y}`);
    if (!isBorderSafe(parsed.tiles[y][width - 1])) add(`Right border open at y=${y}`);
  }

  const exits = countTile('exit');
  if (def.isBoss) {
    if (!parsed.bossStart) add('Boss level missing boss spawn W');
    if (!def.bossKind) add('Boss level missing bossKind');
  } else {
    if (exits < 1) add('Non-boss level missing main exit E');
  }

  if (countTile('gate_a') > 0 && countTile('switch_a') === 0) add('gate_a without switch_a');
  if (countTile('gate_b') > 0 && countTile('switch_b') === 0) add('gate_b without switch_b');
  if (countTile('gate_c') > 0 && countTile('switch_c') === 0) add('gate_c without switch_c');
  if (countTile('toggle_gate') > 0 && countTile('toggle_switch') === 0) add('toggle_gate without toggle_switch');

  const secretExits = countTile('secret_exit');
  if (secretExits > 0) {
    if (!def.secretExitTargetId) {
      add('Has secret_exit tile X but no secretExitTargetId');
    } else if (!allIds.has(def.secretExitTargetId)) {
      add(`secretExitTargetId '${def.secretExitTargetId}' does not exist`);
    }
  } else if (def.secretExitTargetId) {
    add(`Declares secretExitTargetId '${def.secretExitTargetId}' but has no X tile`);
  }

  const hasBlocks = parsed.entities.some(
    (e) => e.kind === 'boulder' || e.kind === 'crate' || e.kind === 'ice_block'
  );
  const visited = Array.from({ length: parsed.tiles.length }, () => Array(width).fill(false));
  const queue = [parsed.playerStart];
  visited[parsed.playerStart.y][parsed.playerStart.x] = true;

  const isPotentiallyWalkable = (t: TileType) => {
    if (
      t === 'wall' ||
      t === 'arrow_up' ||
      t === 'arrow_down' ||
      t === 'arrow_left' ||
      t === 'arrow_right' ||
      t === 'icicle_anchor'
    ) {
      return false;
    }
    if ((t === 'water' || t === 'lava') && !hasBlocks) return false;
    return true;
  };

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = curr.x + dx;
      const ny = curr.y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= parsed.tiles.length) continue;
      if (visited[ny][nx]) continue;
      if (!isPotentiallyWalkable(parsed.tiles[ny][nx])) continue;
      visited[ny][nx] = true;
      queue.push({ x: nx, y: ny });
    }
  }

  for (let y = 0; y < parsed.tiles.length; y++) {
    for (let x = 0; x < width; x++) {
      if (parsed.tiles[y][x] === 'exit' && !visited[y][x]) {
        add(`Exit at (${x},${y}) is completely unreachable from player start`);
      }
      if (parsed.tiles[y][x] === 'secret_exit' && !visited[y][x]) {
        add(`Secret exit at (${x},${y}) is completely unreachable from player start`);
      }
    }
  }

  const purpleCount = parsed.entities.filter((e) => e.kind === 'purple_diamond').length;
  const chestCount = parsed.entities.filter((e) => e.kind === 'chest').length;
  if (typeof def.requiredPurple === 'number' && def.requiredPurple > purpleCount + chestCount * 5) {
    add(`requiredPurple (${def.requiredPurple}) exceeds available purple diamonds (${purpleCount + chestCount * 5})`);
  }

  return issues;
}

export function validateAllLevels(levels: LevelDefinition[]): ValidationIssue[] {
  const ids = new Set(levels.map((l) => l.id));
  const issues: ValidationIssue[] = [];
  if (ids.size !== levels.length) {
    issues.push({ levelId: 'GLOBAL', message: 'Duplicate level IDs detected' });
  }
  for (const level of levels) {
    issues.push(...validateLevel(level, ids));
  }
  return issues;
}
