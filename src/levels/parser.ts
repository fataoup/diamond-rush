import { Direction, Entity, GridPos, LevelDefinition, TileType } from '../engine/types';

export interface ParsedLevel {
  tiles: TileType[][];
  secretMask: boolean[][];
  playerStart: GridPos;
  bossStart: GridPos | null;
  entities: Array<Omit<Entity, 'id' | 'prevX' | 'prevY' | 'moveTimer' | 'moveDuration' | 'alive'>>;
}

export function parseLevel(def: LevelDefinition): ParsedLevel {
  const height = def.map.length;
  const width = Math.max(...def.map.map((row) => row.length));

  const tiles: TileType[][] = [];
  const secretMask: boolean[][] = [];
  let playerStart: GridPos | null = null;
  let bossStart: GridPos | null = null;
  const entities: ParsedLevel['entities'] = [];

  for (let y = 0; y < height; y++) {
    const rowStr = def.map[y];
    const maskStr = def.secretCells?.[y] ?? '';
    const tileRow: TileType[] = [];
    const maskRow: boolean[] = [];

    for (let x = 0; x < width; x++) {
      const ch = rowStr[x] ?? '#';
      maskRow.push(maskStr[x] === '?');

      let tile: TileType = 'empty';
      const pushEnt = (kind: Entity['kind'], dir: Direction = 'left') => {
        entities.push({
          kind,
          x,
          y,
          dir,
          falling: false,
          fallDelay: 0,
          sliding: false,
          slideDir: null,
          stunTimer: 0,
          aiTimer: 0,
        });
      };

      switch (ch) {
        case '#':
          tile = 'wall';
          break;
        case '.':
        case ' ':
          tile = 'empty';
          break;
        case ':':
          tile = 'vine';
          break;
        case '%':
          tile = 'cracked_wall';
          break;
        case ',':
          tile = 'cracked_floor';
          break;
        case '~':
          tile = 'water';
          break;
        case '^':
          tile = 'lava';
          break;
        case '=':
          tile = 'bridge';
          break;
        case 'i':
          tile = 'ice_floor';
          break;
        case 'P':
          playerStart = { x, y };
          tile = 'empty';
          break;
        case 'E':
          tile = 'exit';
          break;
        case 'X':
          tile = 'secret_exit';
          break;
        case 'C':
          tile = 'checkpoint';
          break;
        case 'O':
          pushEnt('boulder', 'down');
          break;
        case 'I':
          pushEnt('ice_block', 'down');
          break;
        case 'B':
          pushEnt('crate', 'down');
          break;
        case 'd':
          pushEnt('purple_diamond', 'down');
          break;
        case 'R':
          pushEnt('red_diamond', 'down');
          break;
        case '$':
          pushEnt('chest', 'down');
          break;
        case '+':
          pushEnt('heart', 'down');
          break;
        case 'a':
          tile = 'switch_a';
          break;
        case 'A':
          tile = 'gate_a';
          break;
        case 'b':
          tile = 'switch_b';
          break;
        case 'G':
          tile = 'gate_b';
          break;
        case 'c':
          tile = 'switch_c';
          break;
        case 'H':
          tile = 'gate_c';
          break;
        case 't':
          tile = 'toggle_switch';
          break;
        case 'T':
          tile = 'toggle_gate';
          break;
        case '1':
          tile = 'oneway_up';
          break;
        case '2':
          tile = 'oneway_down';
          break;
        case '3':
          tile = 'oneway_left';
          break;
        case '4':
          tile = 'oneway_right';
          break;
        case 'x':
          tile = 'spikes';
          break;
        case 'f':
          tile = 'flame_trap';
          break;
        case '>':
          tile = 'arrow_right';
          break;
        case '<':
          tile = 'arrow_left';
          break;
        case 'u':
          tile = 'arrow_up';
          break;
        case 'v':
          tile = 'arrow_down';
          break;
        case 'V':
          tile = 'icicle_anchor';
          break;
        case 'S':
          pushEnt('snake', 'right');
          break;
        case 'M':
          pushEnt('spider', 'down');
          break;
        case 'K':
          pushEnt('knight', 'left');
          break;
        case 'Y':
          pushEnt('yeti_monkey', 'left');
          break;
        case 'W':
          bossStart = { x, y };
          tile = 'empty';
          break;
        case '7':
          tile = 'tool_compass';
          break;
        case '8':
          tile = 'tool_hammer';
          break;
        case '9':
          tile = 'tool_hook';
          break;
        default:
          throw new Error(`Unknown map symbol '${ch}' in level ${def.id} at (${x}, ${y})`);
      }

      tileRow.push(tile);
    }

    tiles.push(tileRow);
    secretMask.push(maskRow);
  }

  if (!playerStart) {
    throw new Error(`Level ${def.id} is missing player start 'P'`);
  }

  return { tiles, secretMask, playerStart, bossStart, entities };
}
