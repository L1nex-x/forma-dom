import { type PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { isNativeAndroid } from '../storage/native';

export interface NativeRestTimerStartOptions {
  endTimeMs: number;
  durationSec: number;
  exerciseName?: string;
  nextSetLabel?: string;
}

export interface NativeRestTimerState {
  reason?: string;
  running: boolean;
  endTimeMs: number;
  remainingSec: number;
  durationSec: number;
  exerciseName: string;
  nextSetLabel: string;
  finished: boolean;
}

interface RestTimerNativePlugin {
  ensurePermission: () => Promise<{ granted: boolean }>;
  start: (opts: NativeRestTimerStartOptions) => Promise<{ started?: boolean; endTimeMs?: number }>;
  addTime: (opts: { deltaSec: number }) => Promise<{ endTimeMs: number }>;
  stop: () => Promise<{ stopped: boolean }>;
  getState: () => Promise<NativeRestTimerState>;
  addListener: (
    eventName: 'timerStateChange',
    listenerFunc: (state: NativeRestTimerState) => void,
  ) => Promise<PluginListenerHandle>;
}

const RestTimerPlugin = registerPlugin<RestTimerNativePlugin>('RestTimer');

export async function startNativeRestTimer(opts: NativeRestTimerStartOptions): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await RestTimerPlugin.start(opts);
  } catch {
    // На старых/ограниченных устройствах внутренний JS-таймер продолжает работу без ошибок
  }
}

export async function addNativeRestTimerTime(deltaSec: number): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await RestTimerPlugin.addTime({ deltaSec });
  } catch {
    // ignore
  }
}

export async function stopNativeRestTimer(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await RestTimerPlugin.stop();
  } catch {
    // ignore
  }
}

export async function getNativeRestTimerState(): Promise<NativeRestTimerState | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await RestTimerPlugin.getState();
  } catch {
    return null;
  }
}

export function subscribeNativeRestTimer(
  onStateChange: (state: NativeRestTimerState) => void,
): () => void {
  if (!isNativeAndroid()) {
    return () => {};
  }

  let disposed = false;
  let handleRef: PluginListenerHandle | null = null;

  void RestTimerPlugin.addListener('timerStateChange', (payload) => {
    if (!disposed) {
      onStateChange(payload);
    }
  })
    .then((handle) => {
      if (disposed) {
        void handle.remove();
      } else {
        handleRef = handle;
      }
    })
    .catch(() => {
      // Веб / неактивный мост
    });

  return () => {
    disposed = true;
    if (handleRef) {
      void handleRef.remove();
      handleRef = null;
    }
  };
}
