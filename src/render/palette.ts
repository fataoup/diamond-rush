import { WorldId } from '../engine/types';

export interface WorldPalette {
  bg: string;
  floorA: string;
  floorB: string;
  floorAccent: string;
  wallBase: string;
  wallLight: string;
  wallDark: string;
  wallTrim: string;
  vineBase: string;
  vineHighlight: string;
  vineDark: string;
  ambientTint: string;
  ambientParticle: string;
}

export const WORLD_PALETTES: Record<WorldId, WorldPalette> = {
  angkor: {
    bg: '#111a14',
    floorA: '#3b3326',
    floorB: '#342c20',
    floorAccent: '#4a4030',
    wallBase: '#6b634b',
    wallLight: '#8e8669',
    wallDark: '#3f3a2b',
    wallTrim: '#4c7a40', // mossy stone trim
    vineBase: '#2d7a36',
    vineHighlight: '#56b84f',
    vineDark: '#1b4d22',
    ambientTint: 'rgba(255, 200, 90, 0.05)',
    ambientParticle: '#b8e986',
  },
  bavaria: {
    bg: '#140f1a',
    floorA: '#2c2738',
    floorB: '#252030',
    floorAccent: '#393247',
    wallBase: '#555068',
    wallLight: '#76708f',
    wallDark: '#2f2b3b',
    wallTrim: '#8b3a3a', // crimson castle banner/mortar accents
    vineBase: '#9c96ad', // cobwebs
    vineHighlight: '#d8d4e6',
    vineDark: '#5b5669',
    ambientTint: 'rgba(255, 110, 50, 0.06)',
    ambientParticle: '#ff8a4c',
  },
  tibet: {
    bg: '#0c1824',
    floorA: '#243b53',
    floorB: '#1d3247',
    floorAccent: '#335270',
    wallBase: '#4c7596',
    wallLight: '#7cb1d4',
    wallDark: '#27435c',
    wallTrim: '#d9f2ff', // snow cap trim
    vineBase: '#b7e3fa', // soft snowpack
    vineHighlight: '#eefaff',
    vineDark: '#7ab3d4',
    ambientTint: 'rgba(130, 215, 255, 0.06)',
    ambientParticle: '#e0f6ff',
  },
};
