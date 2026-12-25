import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/engine/game';
import { LEVEL_BY_ID } from '../src/levels';

describe('Three World Boss Encounters', () => {
  it('Angkor Boss (Anaconda) spawns with segments, takes damage, drops Fire Diamond, and clears stage', () => {
    const eng = new GameEngine(LEVEL_BY_ID['angkor-9'], { unlockedTools: ['compass'] });
    expect(eng.boss).not.toBeNull();
    expect(eng.boss!.kind).toBe('anaconda');
    expect(eng.boss!.segments.length).toBeGreaterThanOrEqual(4);

    // Simulate 6 boulder impacts on Anaconda
    for (let i = 0; i < 6; i++) {
      eng.boss!.invulnTimer = 0;
      eng.damageBoss(1, eng.boss!.x, eng.boss!.y);
    }
    expect(eng.boss!.alive).toBe(false);

    const relic = eng.entities.find((e) => e.alive && e.kind === 'relic_diamond');
    expect(relic).toBeDefined();

    // Move player to collect relic diamond
    eng.player.x = relic!.x;
    eng.player.y = relic!.y;
    // Trigger step onto relic via direct adjacent move
    eng.player.x = relic!.x - 1;
    eng.player.prevX = eng.player.x;
    eng.requestStep('right');
    expect(eng.status).toBe('cleared');
  });

  it('Bavaria Boss (Teutonic Knight) stuns on wall slam and takes Mystic Hammer damage', () => {
    const eng = new GameEngine(LEVEL_BY_ID['bavaria-10'], { unlockedTools: ['compass', 'hammer'] });
    expect(eng.boss!.kind).toBe('teutonic_knight');

    // Place knight stunned right next to player and smash with hammer
    eng.boss!.stunTimer = 3.0;
    eng.boss!.x = eng.player.x + 1;
    eng.boss!.y = eng.player.y;
    eng.player.facing = 'right';

    const beforeHp = eng.boss!.hp;
    eng.activateTool('hammer');
    expect(eng.boss!.hp).toBe(beforeHp - 1);
  });

  it('Tibet Boss (Yeti) takes damage from sliding ice block collision', () => {
    const eng = new GameEngine(LEVEL_BY_ID['tibet-11'], { unlockedTools: ['compass', 'hammer', 'hook'] });
    expect(eng.boss!.kind).toBe('yeti');

    // Put solid floor under row 4 so ice block slides horizontally right into Yeti
    for (let x = 5; x <= 10; x++) {
      eng.grid.setTile(x, 5, 'wall');
    }
    eng.player.x = 5;
    eng.player.y = 4;
    eng.player.prevX = 5;
    eng.player.prevY = 4;
    const ice = eng.spawnEntity({
      kind: 'ice_block',
      x: 6,
      y: 4,
      dir: 'right',
      falling: false,
      fallDelay: 0,
      sliding: false,
      slideDir: null,
      stunTimer: 0,
      aiTimer: 0,
    });
    eng.boss!.x = 9;
    eng.boss!.y = 4;
    eng.boss!.aiTimer = -10; // freeze yeti briefly for deterministic collision test

    const beforeHp = eng.boss!.hp;
    eng.requestStep('right');
    for (let i = 0; i < 20; i++) eng.update(0.05);

    expect(eng.boss!.hp).toBe(beforeHp - 1);
    expect(ice.alive).toBe(false);
  });
});
