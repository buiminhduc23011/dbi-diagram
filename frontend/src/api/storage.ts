// A full quota or private browser must never prevent a server read or write.
export function stored(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function persist(key: string, value: string | null) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function storageKeys() {
  try {
    return Object.keys(localStorage);
  } catch {
    return [];
  }
}
