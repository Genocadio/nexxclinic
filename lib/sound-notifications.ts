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
    id: "gentle_chime",
    label: "Gentle Chime",
    description: "Soft warm dual-tone chime for quiet clinical rooms",
  },
  {
    id: "bright_bell",
    label: "Bright Bell",
    description: "Clear high-clarity glass bell with harmonic sparkle",
  },
  {
    id: "clinical_ping",
    label: "Clinical Ping",
    description: "Clean two-pulse medical monitor double-beep",
  },
  {
    id: "warm_marimba",
    label: "Warm Marimba",
    description: "Melodic woody triad with crisp percussive attack",
  },
  {
    id: "crisp_alert",
    label: "Crisp Alert",
    description: "Louder ascending three-note chime for busy departments",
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
      gainNode.gain.exponentialRampToValueAtTime(step.gain, start + 0.02);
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
  const pitchShift = kind === "billing" ? 1.12 : kind === "note" ? 1.0 : 0.94;
  switch (style) {
    case "bright_bell":
      return [
        { freq: 987.77 * pitchShift, offset: 0, duration: 0.24, gain: 0.22, wave: "sine" },
        { freq: 1975.53 * pitchShift, offset: 0, duration: 0.18, gain: 0.09, wave: "triangle" },
        { freq: 1318.51 * pitchShift, offset: 0.11, duration: 0.3, gain: 0.24, wave: "sine" },
      ];
    case "clinical_ping":
      return [
        { freq: 698.46 * pitchShift, offset: 0, duration: 0.12, gain: 0.22, wave: "sine" },
        { freq: 1046.5 * pitchShift, offset: 0.15, duration: 0.18, gain: 0.24, wave: "sine" },
      ];
    case "warm_marimba":
      return [
        { freq: 659.25 * pitchShift, offset: 0, duration: 0.16, gain: 0.2, wave: "triangle" },
        { freq: 830.61 * pitchShift, offset: 0.09, duration: 0.18, gain: 0.22, wave: "triangle" },
        { freq: 987.77 * pitchShift, offset: 0.18, duration: 0.26, gain: 0.24, wave: "triangle" },
      ];
    case "crisp_alert":
      return [
        { freq: 880.0 * pitchShift, offset: 0, duration: 0.12, gain: 0.24, wave: "triangle" },
        { freq: 1108.73 * pitchShift, offset: 0.1, duration: 0.14, gain: 0.26, wave: "triangle" },
        { freq: 1318.51 * pitchShift, offset: 0.2, duration: 0.28, gain: 0.28, wave: "sine" },
      ];
    case "gentle_chime":
    default:
      if (kind === "visit") {
        return [
          { freq: 523.25, offset: 0, duration: 0.22, gain: 0.16, wave: "sine" },
          { freq: 659.25, offset: 0.08, duration: 0.22, gain: 0.17, wave: "sine" },
          { freq: 783.99, offset: 0.16, duration: 0.26, gain: 0.18, wave: "sine" },
        ];
      }
      if (kind === "billing") {
        return [
          { freq: 783.99, offset: 0, duration: 0.15, gain: 0.17, wave: "sine" },
          { freq: 1046.5, offset: 0.09, duration: 0.22, gain: 0.19, wave: "triangle" },
        ];
      }
      return [
        { freq: 587.33, offset: 0, duration: 0.16, gain: 0.16, wave: "sine" },
        { freq: 880.0, offset: 0.1, duration: 0.24, gain: 0.19, wave: "sine" },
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
