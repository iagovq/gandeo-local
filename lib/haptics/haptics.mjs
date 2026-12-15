export const HAPTIC_STORAGE_KEY = 'gandeo-haptics';
export const HAPTIC_DISABLED_VALUE = 'off';
export const HAPTIC_CHANGE_EVENT = 'gandeo:haptics-change';
export const HAPTIC_DEDUPE_WINDOW_MS = 120;
export const HAPTIC_CLICK_FALLBACK_WINDOW_MS = 750;

export const HAPTIC_PATTERNS = Object.freeze({
  // Web vibration motors need a little more duration than native haptic APIs
  // to be felt reliably across Android devices.
  tap: [28, 18, 52],
  primary: [38, 20, 68],
  success: [30, 24, 52, 24, 78],
});

let memoryPreference = true;

export function readHapticsPreference(storage) {
  try {
    memoryPreference = storage?.getItem(HAPTIC_STORAGE_KEY) !== HAPTIC_DISABLED_VALUE;
    return memoryPreference;
  } catch {
    return memoryPreference;
  }
}

export function persistHapticsPreference(storage, enabled) {
  memoryPreference = enabled;
  try {
    storage?.setItem(HAPTIC_STORAGE_KEY, enabled ? 'on' : HAPTIC_DISABLED_VALUE);
  } catch {
    // Storage can be unavailable in private browsing or embedded contexts.
  }
}

export function shouldSkipDuplicateHaptic({
  target,
  lastTarget,
  now,
  lastFeedbackAt,
  eventType,
  lastFeedbackEventType,
}) {
  if (target !== lastTarget) {
    return false;
  }

  const elapsed = now - lastFeedbackAt;
  if (eventType === 'click' && lastFeedbackEventType !== 'click') {
    return elapsed < HAPTIC_CLICK_FALLBACK_WINDOW_MS;
  }

  return elapsed < HAPTIC_DEDUPE_WINDOW_MS;
}

export function triggerHaptic(navigatorLike, pattern = 'tap') {
  if (typeof navigatorLike?.vibrate !== 'function') {
    return false;
  }

  try {
    return navigatorLike.vibrate(HAPTIC_PATTERNS[pattern] ?? HAPTIC_PATTERNS.tap);
  } catch {
    return false;
  }
}
