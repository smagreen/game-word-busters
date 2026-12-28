// Settings kept on the device under their own key (spec §10).

import { validChoice, type Choice } from '../game/modes';
import { DEFAULT_THEME, THEME_IDS } from '../render/themes';

/** `choice` is the game last played, offered again next time. index.html also reads `theme`. */
export interface Settings { sound: boolean; theme: string; choice: Choice }

const KEY = 'wordbusters.settings.v1';

export function loadSettings(store: Pick<Storage, 'getItem'> = localStorage): Settings {
  let raw: Partial<Settings> | null = null;
  try { raw = JSON.parse(store.getItem(KEY) ?? 'null') as Partial<Settings> | null; } catch { /* use the defaults */ }
  return {
    sound: typeof raw?.sound === 'boolean' ? raw.sound : true,
    theme: THEME_IDS.includes(raw?.theme as string) ? raw!.theme! : DEFAULT_THEME,
    choice: validChoice(raw?.choice),
  };
}

export function saveSettings(s: Settings, store: Pick<Storage, 'setItem'> = localStorage): void {
  try { store.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: it just won't be remembered */ }
}
