// Settings kept on the device under their own key (spec §10).

import { validChoice, type Choice } from '../game/modes';

/** `choice` is the game last played, offered again next time. */
export interface Settings { sound: boolean; choice: Choice }

const KEY = 'wordbusters.settings.v1';

export function loadSettings(store: Pick<Storage, 'getItem'> = localStorage): Settings {
  let raw: Partial<Settings> | null = null;
  try { raw = JSON.parse(store.getItem(KEY) ?? 'null') as Partial<Settings> | null; } catch { /* use the defaults */ }
  return { sound: typeof raw?.sound === 'boolean' ? raw.sound : true, choice: validChoice(raw?.choice) };
}

export function saveSettings(s: Settings, store: Pick<Storage, 'setItem'> = localStorage): void {
  try { store.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: it just won't be remembered */ }
}
