// Colour themes (spec §9), matching SnapNine's. These are the board's colours; the page's are CSS, keyed on
// <html data-theme>. Bursts and flashes keep their colours in every theme, so they always mean the same.

export interface BoardColours {
  frameTop: string; frameBottom: string; frameShadow: string;
  wellTop: string; wellMid: string; wellBottom: string; hollow: string;
  tile: string; ink: string;
  /** Tiles in the word being traced. */
  picked: string;
  /** Tiles once the game is over. */
  grey: string;
  /** "r, g, b" of the shadow under a tile, and how strongly light catches the tile. */
  shadow: string; gloss: number;
}
export interface Theme { id: string; name: string; /** For the browser bar and the swatch. */ page: string; board: BoardColours }

export const THEMES: readonly Theme[] = [
  {
    id: 'lavender', name: 'Lavender', page: '#f3efff',
    board: {
      frameTop: '#ffffff', frameBottom: '#e6e9f7', frameShadow: 'rgba(60, 55, 130, 0.22)',
      wellTop: '#aab3d6', wellMid: '#bcc4e2', wellBottom: '#cbd2ea', hollow: 'rgba(55, 65, 120, 0.12)',
      tile: '#f7f8ff', ink: '#2b2a4c', picked: '#6a5cff', grey: '#c3c8da', shadow: '40, 32, 90', gloss: 1,
    },
  },
  {
    id: 'mint', name: 'Mint', page: '#e9f6ef',
    board: {
      frameTop: '#ffffff', frameBottom: '#e2f0e9', frameShadow: 'rgba(30, 90, 70, 0.2)',
      wellTop: '#9ec8b6', wellMid: '#b3d6c7', wellBottom: '#c6e2d6', hollow: 'rgba(35, 95, 75, 0.12)',
      tile: '#f6fdf9', ink: '#23423a', picked: '#17886b', grey: '#bfcfc8', shadow: '20, 70, 55', gloss: 1,
    },
  },
  {
    id: 'sand', name: 'Sand', page: '#fbf1e4',
    board: {
      frameTop: '#ffffff', frameBottom: '#f3e8d9', frameShadow: 'rgba(120, 80, 40, 0.2)',
      wellTop: '#d3b998', wellMid: '#dfcbb2', wellBottom: '#ebdcc8', hollow: 'rgba(120, 85, 45, 0.12)',
      tile: '#fffaf2', ink: '#45342a', picked: '#cc5a24', grey: '#d3c9bd', shadow: '90, 55, 25', gloss: 1,
    },
  },
  {
    id: 'night', name: 'Night', page: '#181a2e',
    board: {
      frameTop: '#2f3258', frameBottom: '#262947', frameShadow: 'rgba(0, 0, 0, 0.45)',
      wellTop: '#10111f', wellMid: '#15172b', wellBottom: '#1b1d36', hollow: 'rgba(0, 0, 0, 0.3)',
      tile: '#444a7d', ink: '#f1f2ff', picked: '#7d6fff', grey: '#393c56', shadow: '0, 0, 0', gloss: 0.3,
    },
  },
];
export const THEME_IDS = THEMES.map((t) => t.id);
export const DEFAULT_THEME = 'lavender';

let current = THEMES[0]!.board;
/** The colours the board draws with now. */
export const colours = (): BoardColours => current;

/** Switch the board's colours. The caller clears the sprite cache and redraws. */
export function useTheme(id: string): Theme {
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0]!;
  current = t.board;
  return t;
}
