import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/engine/game';
import { ALL_LEVELS, getWorldLevels } from '../src/levels';
import { validateAllLevels } from '../src/levels/validator';

describe('40-Level Campaign Integrity', () => {
  it('contains exactly 40 levels with exact per-world breakdown (13 + 13 + 14)', () => {
    expect(ALL_LEVELS).toHaveLength(40);

    const angkor = getWorldLevels('angkor');
    expect(angkor.main).toHaveLength(9);
    expect(angkor.secrets).toHaveLength(4);

    const bavaria = getWorldLevels('bavaria');
    expect(bavaria.main).toHaveLength(10);
    expect(bavaria.secrets).toHaveLength(3);

    const tibet = getWorldLevels('tibet');
    expect(tibet.main).toHaveLength(11);
    expect(tibet.secrets).toHaveLength(3);
  });

  it('passes static validation with zero errors across all 40 levels', () => {
    const issues = validateAllLevels(ALL_LEVELS);
    expect(issues).toEqual([]);
  });

  it('links all 10 secret levels to secret exits in main stages', () => {
    const secretIds = new Set(ALL_LEVELS.filter((l) => l.isSecret).map((l) => l.id));
    expect(secretIds.size).toBe(10);

    const linkedTargets = new Set(
      ALL_LEVELS.filter((l) => !l.isSecret && l.secretExitTargetId).map((l) => l.secretExitTargetId!)
    );
    expect(linkedTargets).toEqual(secretIds);
  });

  it('places all 3 Mystic Tool pickups (compass, hammer, hook) in main campaign', () => {
    const allChars = ALL_LEVELS.filter((l) => !l.isSecret)
      .map((l) => l.map.join(''))
      .join('');
    expect(allChars).toContain('7'); // compass
    expect(allChars).toContain('8'); // hammer
    expect(allChars).toContain('9'); // hook
  });

  it('instantiates and ticks every one of the 40 levels cleanly', () => {
    for (const lvl of ALL_LEVELS) {
      const engine = new GameEngine(lvl, { unlockedTools: ['compass', 'hammer', 'hook'], maxHp: 3 });
      for (let i = 0; i < 40; i++) {
        engine.update(0.05);
      }
      expect(engine.player.alive).toBe(true);
    }
  });
});
