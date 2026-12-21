const STATION_KEY_REGEX = /^[A-Za-z0-9]{8}$/;

export function isValidStationKey(key: string): boolean {
  return STATION_KEY_REGEX.test(key.trim());
}

export function normalizeStationKey(key: string): string {
  return key.trim();
}