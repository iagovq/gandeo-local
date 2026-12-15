export type OfflineFormPayload = Record<string, boolean | number | string | string[] | null>;

export function offlineFormPayload(formData: FormData): OfflineFormPayload {
  const payload: OfflineFormPayload = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value !== 'string') continue;
    const current = payload[key];
    payload[key] = current === undefined ? value : Array.isArray(current) ? [...current, value] : [String(current), value];
  }
  return payload;
}

export function appendOfflineFormPayload(formData: FormData, payload: OfflineFormPayload) {
  for (const [key, value] of Object.entries(payload)) {
    if (Array.isArray(value)) for (const item of value) formData.append(key, item);
    else if (value !== null) formData.append(key, String(value));
  }
}
