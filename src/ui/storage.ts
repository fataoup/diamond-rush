import { SaveData, ToolId } from '../engine/types';
import { ALL_LEVELS } from '../levels';

const STORAGE_KEY = 'diamond_rush_save_v1';

interface ElectronBridge {
  loadSave: () => Promise<string | null>;
  writeSave: (json: string) => Promise<void>;
  getPlatform: () => string;
}

declare global {
  interface Window {
    diamondRushAPI?: ElectronBridge;
  }
}

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    unlockedLevels: ['angkor-1'],
    unlockedTools: [],
    relics: {
      fire: false,
      silver: false,
      ice: false,
    },
    purpleBank: 0,
    maxHp: 3,
    lives: 5,
    progress: {},
    settings: {
      musicVolume: 0.22,
      sfxVolume: 0.45,
      muted: false,
    },
  };
}

export async function loadSaveData(): Promise<SaveData> {
  try {
    let raw: string | null = null;
    if (window.diamondRushAPI) {
      raw = await window.diamondRushAPI.loadSave();
    } else {
      raw = window.localStorage.getItem(STORAGE_KEY);
    }
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const def = createDefaultSave();
    return {
      ...def,
      ...parsed,
      relics: { ...def.relics, ...(parsed.relics ?? {}) },
      settings: { ...def.settings, ...(parsed.settings ?? {}) },
      progress: parsed.progress ?? {},
      unlockedLevels: parsed.unlockedLevels?.length ? parsed.unlockedLevels : def.unlockedLevels,
      unlockedTools: parsed.unlockedTools ?? [],
    };
  } catch {
    return createDefaultSave();
  }
}

export async function persistSaveData(data: SaveData): Promise<void> {
  const json = JSON.stringify(data, null, 2);
  try {
    if (window.diamondRushAPI) {
      await window.diamondRushAPI.writeSave(json);
    } else {
      window.localStorage.setItem(STORAGE_KEY, json);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function unlockAllForExplorerMode(save: SaveData): void {
  save.unlockedLevels = ALL_LEVELS.map((l) => l.id);
  const tools: ToolId[] = ['compass', 'hammer', 'hook'];
  for (const t of tools) {
    if (!save.unlockedTools.includes(t)) save.unlockedTools.push(t);
  }
}
