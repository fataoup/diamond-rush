import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/engine/game';
import { LevelDefinition } from '../src/engine/types';

function stepTicks(engine: GameEngine, ticks: number, dt = 0.05): void {
  for (let i = 0; i < ticks; i++) engine.update(dt);
}

function moveAndWait(engine: GameEngine, dir: 'up' | 'down' | 'left' | 'right'): void {
  engine.requestStep(dir);
  stepTicks(engine, 5, 0.05);
}

describe('Core Diamond Rush Mechanics', () => {
  it('cuts vines, triggers boulder drop, and crushes enemy below', () => {
    const lvl: LevelDefinition = {
      id: 'test-boulder',
      world: 'angkor',
      index: 1,
      isSecret: false,
      title: 'Boulder Test',
      subtitle: 'Test',
      requiredPurple: 0,
      map: [
        '#########',
        '#..O....#',
        '#P.:....#',
        '#.......#',
        '#..S...E#',
        '#########',
      ],
    };
    const eng = new GameEngine(lvl);
    // Freeze snake at x=3, y=4 so test is exact
    const snake = eng.entities.find((e) => e.kind === 'snake')!;
    snake.stunTimer = 10;

    // Move right twice to cut vine at (3,2) and step away to (4,2)
    moveAndWait(eng, 'right');
    moveAndWait(eng, 'right');
    moveAndWait(eng, 'right');

    // Let boulder fall down onto snake at (3,4)
    stepTicks(eng, 25, 0.05);
    expect(snake.alive).toBe(false);
  });

  it('pushes boulder into water to build a walkable bridge and holds switch A open', () => {
    const lvl: LevelDefinition = {
      id: 'test-water-switch',
      world: 'bavaria',
      index: 1,
      isSecret: false,
      title: 'Water & Switch',
      subtitle: 'Test',
      requiredPurple: 0,
      map: [
        '###########',
        '#PO~..B.aE#',
        '#########A#',
        '#.........#',
        '###########',
      ],
    };
    const eng = new GameEngine(lvl);
    // Push boulder at (2,1) right into water at (3,1)
    moveAndWait(eng, 'right');
    expect(eng.grid.getTile(3, 1)).toBe('bridge');

    // Walk across bridge and push crate onto switch_a at (8,1)
    moveAndWait(eng, 'right');
    moveAndWait(eng, 'right');
    moveAndWait(eng, 'right');
    moveAndWait(eng, 'right');
    moveAndWait(eng, 'right');
    expect(eng.openGates.a).toBe(true);
  });

  it('moves strictly 1 tile on a single tap without phantom double-stepping', () => {
    const lvl: LevelDefinition = {
      id: 'test-single-tap',
      world: 'angkor',
      index: 1,
      isSecret: false,
      title: 'Single Tap',
      subtitle: 'Test',
      requiredPurple: 0,
      map: [
        '###########',
        '#P.......E#',
        '###########',
      ],
    };
    const eng = new GameEngine(lvl);
    // Simulate keydown followed by quick release
    eng.setHeldDirection('right');
    eng.requestStep('right');
    eng.setHeldDirection(null);
    stepTicks(eng, 20, 0.05);
    expect(eng.player.x).toBe(2); // Strictly 1 step right, never 2!
  });

  it('drops ice blocks under gravity when unsupported or pushed off a ledge', () => {
    const lvl: LevelDefinition = {
      id: 'test-ice-gravity',
      world: 'tibet',
      index: 1,
      isSecret: false,
      title: 'Ice Gravity',
      subtitle: 'Test',
      requiredPurple: 0,
      map: [
        '#########',
        '#PI.....#',
        '#.##....#',
        '#.......#',
        '#...S..E#',
        '#########',
      ],
    };
    const eng = new GameEngine(lvl);
    const ice = eng.entities.find((e) => e.kind === 'ice_block')!;
    const snake = eng.entities.find((e) => e.kind === 'snake')!;
    snake.stunTimer = 10;

    // Push ice block at (2,1) right across ledge (3,1) and off into open column x=4
    moveAndWait(eng, 'right');
    stepTicks(eng, 35, 0.05);
    expect(ice.x).toBe(4);
    expect(ice.y).toBe(4);
    expect(snake.alive).toBe(false);
  });

  it('slides ice block continuously across Tibet floor until wall', () => {
    const lvl: LevelDefinition = {
      id: 'test-ice',
      world: 'tibet',
      index: 1,
      isSecret: false,
      title: 'Ice Slide',
      subtitle: 'Test',
      requiredPurple: 0,
      map: [
        '###########',
        '#PI......E#',
        '###########',
      ],
    };
    const eng = new GameEngine(lvl);
    const ice = eng.entities.find((e) => e.kind === 'ice_block')!;
    moveAndWait(eng, 'right');
    stepTicks(eng, 30, 0.05);
    // Stops right before exit tile (exit is solid for blocks)
    expect(ice.x).toBe(8);
    expect(ice.sliding).toBe(false);
  });

  it('supports Mystic Hammer breaking cracked wall and Mystic Hook toggling distant switch & snatching red diamond', () => {
    const lvl: LevelDefinition = {
      id: 'test-tools',
      world: 'tibet',
      index: 2,
      isSecret: false,
      title: 'Tools',
      subtitle: 'Test',
      requiredPurple: 0,
      map: [
        '###########',
        '#P%..~..tE#',
        '#..~R..T..#',
        '###########',
      ],
    };
    const eng = new GameEngine(lvl, { unlockedTools: ['compass', 'hammer', 'hook'] });
    eng.player.facing = 'right';
    eng.activateTool('hammer');
    expect(eng.grid.getTile(2, 1)).toBe('empty');

    // Move right to (3,1) and hook toggle switch across water at (8,1)
    moveAndWait(eng, 'right');
    moveAndWait(eng, 'right');
    eng.player.facing = 'right';
    eng.activateTool('hook');
    expect(eng.openGates.toggle).toBe(true);

    // Move left to (1,1), down to (1,2), face right and hook red diamond across water at (4,2)
    moveAndWait(eng, 'left');
    moveAndWait(eng, 'left');
    moveAndWait(eng, 'down');
    eng.player.facing = 'right';
    eng.activateTool('hook');
    expect(eng.redCollected).toBe(1);
  });

  it('reveals hidden rooms, triggers compass, and restores state from checkpoint', () => {
    const lvl: LevelDefinition = {
      id: 'test-secret-cp',
      world: 'angkor',
      index: 3,
      isSecret: false,
      title: 'Secret & Checkpoint',
      subtitle: 'Test',
      requiredPurple: 1,
      map: [
        '#########',
        '#PC.d.RE#',
        '#########',
      ],
      secretCells: [
        '.........',
        '.....??..',
        '.........',
      ],
    };
    const eng = new GameEngine(lvl, { unlockedTools: ['compass'] });
    // Activate compass -> should target hidden cell at (5,1)
    eng.activateTool('compass');
    expect(eng.compassHint?.targetX).toBe(5);

    // Step onto checkpoint (2,1)
    moveAndWait(eng, 'right');
    expect(eng.hasCheckpoint()).toBe(true);

    // Walk into diamond (4,1) and hidden cell (5,1)
    moveAndWait(eng, 'right');
    moveAndWait(eng, 'right');
    moveAndWait(eng, 'right');
    expect(eng.purpleCollected).toBe(1);
    expect(eng.grid.isSecretHidden(5, 1)).toBe(false);
    expect(eng.grid.isSecretHidden(6, 1)).toBe(false);

    // Respawn at checkpoint -> reverts position, purple count, and hidden mask!
    eng.respawnAtCheckpoint();
    expect(eng.player.x).toBe(2);
    expect(eng.purpleCollected).toBe(0);
    expect(eng.grid.isSecretHidden(5, 1)).toBe(true);
  });
});
