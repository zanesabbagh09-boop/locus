"use client";

import { useSyncExternalStore } from "react";
import { currentSettings, DEFAULTS, subscribeSettings, type SettingsState } from "./index";

const SERVER: SettingsState = { status: "loading", me: null, settings: DEFAULTS };
// Your settings, kept up to date in every part of the page that reads them.
export function useSettings(): SettingsState {
  return useSyncExternalStore(subscribeSettings, currentSettings, () => SERVER);
}
