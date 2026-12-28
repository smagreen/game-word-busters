// Settings kept on the device under their own key (spec §10).

export interface Settings { sound: boolean }

const KEY = 'wordbusters.settings.v1';

export function loadSettings(store: Pick<Storage, 'getItem'> = localStorage): Settings {
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? 'null') as Partial<Settings> | null;
    return { sound: typeof raw?.sound === 'boolean' ? raw.sound : true };
  } catch { return { sound: true }; }
}

export function saveSettings(s: Settings, store: Pick<Storage, 'setItem'> = localStorage): void {
  try { store.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: it just won't be remembered */ }
}
