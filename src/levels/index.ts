import { LevelDefinition, WorldId } from '../engine/types';
import { ANGKOR_LEVELS } from './angkor';
import { BAVARIA_LEVELS } from './bavaria';
import { TIBET_LEVELS } from './tibet';

export interface WorldMetadata {
  id: WorldId;
  name: string;
  englishName: string;
  subtitle: string;
  relicName: string;
  relicKey: 'fire' | 'silver' | 'ice';
  accentColor: string;
  bgGradient: string;
}

export const WORLDS: WorldMetadata[] = [
  {
    id: 'angkor',
    name: '吴哥窟',
    englishName: 'Angkor Wat',
    subtitle: '热带丛林遗迹 · 9 主线 + 4 隐藏关',
    relicName: '火之钻石',
    relicKey: 'fire',
    accentColor: '#f59e0b',
    bgGradient: 'linear-gradient(135deg, #1b3424 0%, #2d2417 100%)',
  },
  {
    id: 'bavaria',
    name: '巴伐利亚城堡',
    englishName: 'Bavaria Castle',
    subtitle: '中世纪熔岩地牢 · 10 主线 + 3 隐藏关',
    relicName: '银之钻石',
    relicKey: 'silver',
    accentColor: '#a78bfa',
    bgGradient: 'linear-gradient(135deg, #241b35 0%, #2f1922 100%)',
  },
  {
    id: 'tibet',
    name: '西藏冰窟',
    englishName: 'Tibet Caves',
    subtitle: '极寒雪山神殿 · 11 主线 + 3 隐藏关',
    relicName: '冰之钻石',
    relicKey: 'ice',
    accentColor: '#38bdf8',
    bgGradient: 'linear-gradient(135deg, #102a43 0%, #1c2541 100%)',
  },
];

export const ALL_LEVELS: LevelDefinition[] = [
  ...ANGKOR_LEVELS,
  ...BAVARIA_LEVELS,
  ...TIBET_LEVELS,
];

export const LEVEL_BY_ID: Record<string, LevelDefinition> = Object.fromEntries(
  ALL_LEVELS.map((l) => [l.id, l])
);

export function getWorldLevels(world: WorldId): {
  main: LevelDefinition[];
  secrets: LevelDefinition[];
} {
  const list = ALL_LEVELS.filter((l) => l.world === world);
  return {
    main: list.filter((l) => !l.isSecret).sort((a, b) => a.index - b.index),
    secrets: list.filter((l) => l.isSecret).sort((a, b) => a.index - b.index),
  };
}

/**
 * Determine the next main progression level ID after clearing `levelId`.
 */
export function getNextMainLevelId(levelId: string): string | null {
  const mainOrder = ALL_LEVELS.filter((l) => !l.isSecret);
  const idx = mainOrder.findIndex((l) => l.id === levelId);
  if (idx < 0 || idx + 1 >= mainOrder.length) return null;
  return mainOrder[idx + 1].id;
}
