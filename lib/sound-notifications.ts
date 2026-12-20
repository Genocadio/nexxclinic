"use client";

/**
 * Lightweight, zero-dependency audio chime notification system using the Web Audio API.
 * Supports multiple distinct audible presets configurable per user in /account.
 */

export type NotificationSoundStyle =
  | "gentle_chime"
  | "bright_bell"
  | "clinical_ping"
  | "warm_marimba"
  | "crisp_alert";

export interface NotificationSoundPreset {
  id: NotificationSoundStyle;
  label: string;
  description: string;
}

export const NOTIFICATION_SOUND_PRESETS: NotificationSoundPreset[] = [
  {
    id: "bright_bell",
    label: "Crystal Bell",
    description: "Crisp high-clarity desk bell that cuts through noisy rooms",
  },
  {
    id: "gentle_chime",
    label: "Clear Chime",
    description: "Comfortable, bright two-note chime for everyday alerts",
  },
  {
    id: "clinical_ping",
    label: "Clinical Ping",
    description: "Short, unmistakable high-pitched medical double-ping",
  },
  {
    id: "warm_marimba",
    label: "Bright Xylophone",
    description: "Quick, pleasant three-note chime with a crisp bell attack",
  },
  {
    id: "crisp_alert",
    label: "Busy Desk Bell",
    description: "Extra-clear double-strike bell for loud reception or ward areas",
  },
];

const SOUND_ENABLED_KEY = "clinic_notifications_sound";
const SOUND_STYLE_KEY = "clinic_notification_sound_style";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(SOUND_ENABLED_KEY) !== "disabled";
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(SOUND_ENABLED_KEY, enabled ? "enabled" : "disabled");
}

export function getNotificationSoundStyle(): NotificationSoundStyle {
  if (typeof window === "undefined") return "gentle_chime";
  const stored = localStorage.getItem(SOUND_STYLE_KEY) as NotificationSoundStyle | null;
  if (stored && NOTIFICATION_SOUND_PRESETS.some((p) => p.id === stored)) {
    return stored;
  }
  return "gentle_chime";
}

export function setNotificationSoundStyle(style: NotificationSoundStyle): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(SOUND_STYLE_KEY, style);
}

interface ToneStep {
  freq: number;
  offset: number;
  duration: number;
  gain: number;
  wave?: OscillatorType;
}

function playToneSequence(ctx: AudioContext, steps: ToneStep[]): void {
  try {
    const now = ctx.currentTime;
    for (const step of steps) {
      const start = now + step.offset;
      const end = start + step.duration;
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();

      osc.type = step.wave || "sine";
      osc.frequency.setValueAtTime(step.freq, start);

      gainNode.gain.setValueAtTime(0.001, start);
      gainNode.gain.exponentialRampToValueAtTime(step.gain, start + 0.005);
      gainNode.gain.exponentialRampToValueAtTime(0.001, end);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(start);
      osc.stop(end);
    }
  } catch {
    // Fail silently on browser audio policy restrictions
  }
}

function getSequenceForStyle(
  style: NotificationSoundStyle,
  kind: "note" | "visit" | "billing",
): ToneStep[] {
  const pitchShift = kind === "billing" ? 1.08 : kind === "note" ? 1.0 : 0.96;
  switch (style) {
    case "bright_bell":
      return [
        { freq: 1567.98 * pitchShift, offset: 0, duration: 0.18, gain: 0.3, wave: "sine" },
        { freq: 3135.96 * pitchShift, offset: 0, duration: 0.11, gain: 0.11, wave: "sine" },
        { freq: 2093.0 * pitchShift, offset: 0.09, duration: 0.24, gain: 0.32, wave: "sine" },
        { freq: 4186.01 * pitchShift, offset: 0.09, duration: 0.14, gain: 0.1, wave: "sine" },
      ];
    case "clinical_ping":
      return [
        { freq: 1760.0 * pitchShift, offset: 0, duration: 0.09, gain: 0.28, wave: "sine" },
        { freq: 2349.32 * pitchShift, offset: 0.11, duration: 0.14, gain: 0.32, wave: "sine" },
      ];
    case "warm_marimba":
      return [
        { freq: 1174.66 * pitchShift, offset: 0, duration: 0.11, gain: 0.26, wave: "triangle" },
        { freq: 1479.98 * pitchShift, offset: 0.07, duration: 0.12, gain: 0.28, wave: "triangle" },
        { freq: 1760.0 * pitchShift, offset: 0.14, duration: 0.2, gain: 0.3, wave: "sine" },
      ];
    case "crisp_alert":
      return [
        { freq: 1567.98 * pitchShift, offset: 0, duration: 0.12, gain: 0.34, wave: "sine" },
        { freq: 3135.96 * pitchShift, offset: 0, duration: 0.08, gain: 0.14, wave: "triangle" },
        { freq: 2093.0 * pitchShift, offset: 0.11, duration: 0.12, gain: 0.36, wave: "sine" },
        { freq: 2637.02 * pitchShift, offset: 0.22, duration: 0.22, gain: 0.38, wave: "sine" },
      ];
    case "gentle_chime":
    default:
      if (kind === "visit") {
        return [
          { freq: 1046.5, offset: 0, duration: 0.13, gain: 0.24, wave: "sine" },
          { freq: 1318.51, offset: 0.07, duration: 0.14, gain: 0.26, wave: "sine" },
          { freq: 1567.98, offset: 0.14, duration: 0.2, gain: 0.28, wave: "sine" },
        ];
      }
      if (kind === "billing") {
        return [
          { freq: 1318.51, offset: 0, duration: 0.11, gain: 0.26, wave: "sine" },
          { freq: 1975.53, offset: 0.08, duration: 0.19, gain: 0.3, wave: "sine" },
        ];
      }
      return [
        { freq: 1174.66, offset: 0, duration: 0.12, gain: 0.25, wave: "sine" },
        { freq: 1760.0, offset: 0.08, duration: 0.2, gain: 0.29, wave: "sine" },
      ];
  }
}

export async function playNotificationSoundPreview(
  style: NotificationSoundStyle,
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return false;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      await audioCtx.resume();
    }
    playToneSequence(audioCtx, getSequenceForStyle(style, "note"));
    return audioCtx.state === "running";
  } catch (err) {
    console.warn("Failed to preview audio chime:", err);
    return false;
  }
}

/**
 * Explicit user-action test to resume AudioContext (granting browser autoplay permission)
 * and play a test notification chime using the currently selected style.
 */
export async function testSoundNotification(): Promise<boolean> {
  return playNotificationSoundPreview(getNotificationSoundStyle());
}

export function playNoteNotificationSound(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playToneSequence(ctx, getSequenceForStyle(getNotificationSoundStyle(), "note"));
}

export function playNewVisitNotificationSound(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playToneSequence(ctx, getSequenceForStyle(getNotificationSoundStyle(), "visit"));
}

export function playBillingNotificationSound(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playToneSequence(ctx, getSequenceForStyle(getNotificationSoundStyle(), "billing"));
}
