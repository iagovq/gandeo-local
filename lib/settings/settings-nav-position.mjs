export const SETTINGS_NAV_POSITION_STORAGE_KEY = 'gandeo-settings-nav-position';
export const SETTINGS_NAV_POSITION_CHANGE_EVENT = 'gandeo:settings-nav-position-changed';
export const DEFAULT_SETTINGS_NAV_POSITION = 'right';

export function isSettingsNavPosition(value) {
  return value === 'left' || value === 'right';
}

export function readSettingsNavPosition(storage) {
  try {
    const stored = storage?.getItem(SETTINGS_NAV_POSITION_STORAGE_KEY);
    return isSettingsNavPosition(stored) ? stored : DEFAULT_SETTINGS_NAV_POSITION;
  } catch {
    return DEFAULT_SETTINGS_NAV_POSITION;
  }
}

export function persistSettingsNavPosition(storage, position) {
  try {
    storage?.setItem(SETTINGS_NAV_POSITION_STORAGE_KEY, position);
  } catch {
    // Local storage may be unavailable in private browsing or restricted contexts.
  }
}
