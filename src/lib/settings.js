// User preferences, saved with AsyncStorage (the native equivalent of localStorage).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

const KEY = "scenevoice.settings";

export const DEFAULT_SETTINGS = {
  theme: "light", // light | dark | contrast
  rate: 1,
  verbosity: "short", // short | detailed
  earcons: true,
  haptics: true,
  liveInterval: 3, // seconds between live-mode checks
  adaptive: true, // learn from behaviour (on this device only)
  setupDone: false,
};

let state = DEFAULT_SETTINGS;
const listeners = new Set();

/** Call once at start-up, before the first screen is shown. */
export async function loadSettings() {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) || "{}");
    state = { ...DEFAULT_SETTINGS, ...saved };
  } catch {
    state = DEFAULT_SETTINGS;
  }
  listeners.forEach((listener) => listener());
}

export function getSettings() {
  return state;
}

export function updateSettings(patch) {
  state = { ...state, ...patch };
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {
    // storage can fail; the setting still applies this session
  });
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSettings() {
  return useSyncExternalStore(subscribe, getSettings, () => DEFAULT_SETTINGS);
}
