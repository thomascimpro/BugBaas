import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { AccessibilityInfo, AppState, Platform, Vibration } from "react-native";

// How the app feels on this device. Stored locally: it has nothing to do with the account or the game.
export type FeelPreferences = {
  /** Phone setting: replaces movement by short fades. */
  reducedMotion: boolean;
  /** "Rustige tuin": no movement that keeps going by itself. Always on with reducedMotion. */
  calmGarden: boolean;
  haptics: boolean;
  /** False while the app is in the background, so ambient loops cost nothing there. */
  foreground: boolean;
};

const calmGardenKey = "bugbaas:feel:calmGarden";
const hapticsKey = "bugbaas:feel:haptics";
let preferences: FeelPreferences = { calmGarden: false, foreground: true, haptics: true, reducedMotion: false };
const listeners = new Set<() => void>();

function update(change: Partial<FeelPreferences>) {
  preferences = { ...preferences, ...change };
  listeners.forEach((listener) => listener());
}

AccessibilityInfo.isReduceMotionEnabled().then((reducedMotion) => update({ reducedMotion })).catch(() => undefined);
AccessibilityInfo.addEventListener("reduceMotionChanged", (reducedMotion) => update({ reducedMotion }));
AppState.addEventListener("change", (state) => {
  const foreground = state !== "background";
  if (foreground !== preferences.foreground) update({ foreground });
});
void Promise.all([AsyncStorage.getItem(calmGardenKey), AsyncStorage.getItem(hapticsKey)]).then(([calmGarden, haptics]) => {
  update({ calmGarden: calmGarden === "true", haptics: haptics !== "false" });
}).catch(() => undefined);

export function feelPreferences(): FeelPreferences {
  return preferences;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useFeelPreferences(): FeelPreferences {
  return useSyncExternalStore(subscribe, feelPreferences, feelPreferences);
}

export function setCalmGarden(calmGarden: boolean) {
  update({ calmGarden });
  void AsyncStorage.setItem(calmGardenKey, String(calmGarden)).catch(() => undefined);
}

export function setHaptics(haptics: boolean) {
  update({ haptics });
  void AsyncStorage.setItem(hapticsKey, String(haptics)).catch(() => undefined);
}

/** Android only: iOS ignores the duration and would give a long buzz. A pattern starts with its waiting time. */
export function vibrate(kind: "success" | "party") {
  if (Platform.OS !== "android" || !preferences.haptics) return;
  Vibration.vibrate(kind === "party" ? [0, 20, 60, 40] : 20);
}
