import { useRef, useCallback, useEffect } from "react";
import { useGameShell } from "../components/GameShell/GameShell";
import { DEFAULT_VOLUME } from "../utils/volume";
import { getAudioContextClass } from "../utils/webAudio";

export function useSound(enabled = true) {
  const {
    soundEnabled: shellSoundEnabled = true,
    volume = DEFAULT_VOLUME,
    audioAvailable = true,
    reportAudioUnavailable,
  } = useGameShell() ?? {};
  const isEnabled = Boolean(enabled && shellSoundEnabled);
  const ctxRef = useRef(null);
  // Once no context can be created, later tones do not try again. A ref keeps
  // playTone the same function, because games list it in their effects.
  const unavailableRef = useRef(false);
  if (!audioAvailable) unavailableRef.current = true;
  const timeoutsRef = useRef(new Set());
  const isEnabledRef = useRef(isEnabled);
  isEnabledRef.current = isEnabled;
  // Read when a tone starts, so queued notes follow the slider too.
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  const cancelQueuedTones = useCallback(() => {
    for (const handle of timeoutsRef.current) {
      clearTimeout(handle);
    }
    timeoutsRef.current.clear();
  }, []);

  // Muting (or unmounting) must silence notes that are already queued.
  useEffect(() => {
    if (!isEnabled) cancelQueuedTones();
  }, [isEnabled, cancelQueuedTones]);

  useEffect(() => {
    return () => {
      cancelQueuedTones();
      const ctx = ctxRef.current;
      ctxRef.current = null;
      if (ctx && ctx.state !== "closed" && typeof ctx.close === "function") {
        try {
          Promise.resolve(ctx.close()).catch(() => {});
        } catch {
          // Ignore synchronous close() failures during teardown.
        }
      }
    };
  }, [cancelQueuedTones]);

  const getCtx = useCallback(() => {
    if (ctxRef.current) return ctxRef.current;
    if (unavailableRef.current) throw new Error("Web Audio is unavailable");
    try {
      ctxRef.current = new (getAudioContextClass())();
    } catch (error) {
      unavailableRef.current = true;
      reportAudioUnavailable?.();
      throw error;
    }
    return ctxRef.current;
  }, [reportAudioUnavailable]);

  const playTone = useCallback(
    (frequency, duration, type = "sine") => {
      const isEnabled = isEnabledRef.current;
      if (!isEnabled) return;
      const level = volumeRef.current / 100;
      if (level <= 0) return;
      try {
        const ctx = getCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, ctx.currentTime);
        gain.gain.setValueAtTime(0.12 * level, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(
          0.001 * level,
          ctx.currentTime + duration,
        );
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + duration);
      } catch {}
    },
    [getCtx],
  );

  const queueTone = useCallback(
    (frequency, duration, type, delay) => {
      const handle = setTimeout(() => {
        timeoutsRef.current.delete(handle);
        playTone(frequency, duration, type);
      }, delay);
      timeoutsRef.current.add(handle);
    },
    [playTone],
  );

  const playSuccess = useCallback(() => {
    playTone(523, 0.1);
    queueTone(659, 0.1, "sine", 100);
    queueTone(784, 0.15, "sine", 200);
  }, [playTone, queueTone]);

  const playFail = useCallback(() => {
    playTone(300, 0.15, "sawtooth");
    queueTone(220, 0.2, "sawtooth", 150);
  }, [playTone, queueTone]);

  const playClick = useCallback(() => {
    playTone(800, 0.05, "square");
  }, [playTone]);

  return { playTone, playSuccess, playFail, playClick };
}
