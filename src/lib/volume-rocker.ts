import { useEffect } from "react";
import { ambientSound } from "./ambient-sound";
import { toast } from "sonner";

/**
 * Handles hardware volume rocker buttons from Android native (via MainActivity dispatch)
 * with graceful browser fallbacks (AudioVolumeUp/Down key events).
 */
export function setupHardwareVolumeRocker(onVolumeChange?: (vol: number) => void) {
  if (typeof window === "undefined") return () => {};

  const handleDirection = (dir: "up" | "down") => {
    if (!ambientSound) return;
    const cur = ambientSound.getVolume();
    const step = 0.05;
    const next =
      dir === "up"
        ? Math.min(1, Math.round((cur + step) * 100) / 100)
        : Math.max(0, Math.round((cur - step) * 100) / 100);

    ambientSound.setVolume(next);
    if (onVolumeChange) onVolumeChange(next);

    // Provide visual volume feedback when soundscape is playing
    if (ambientSound.getIsPlaying()) {
      toast(`Ambience Volume: ${Math.round(next * 100)}%`, {
        id: "hardware-volume-toast",
        duration: 1200,
      });
    }
  };

  const handleCustomEvent = (e: Event) => {
    const custom = e as CustomEvent<{ direction?: "up" | "down" }>;
    if (custom.detail?.direction) {
      handleDirection(custom.detail.direction);
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    // Standard keyboard volume controls or specific keycodes for browser fallback
    if (e.key === "AudioVolumeUp" || (e as any).keyCode === 175) {
      handleDirection("up");
    } else if (e.key === "AudioVolumeDown" || (e as any).keyCode === 174) {
      handleDirection("down");
    }
  };

  window.addEventListener("hardwareVolume", handleCustomEvent);
  window.addEventListener("keydown", handleKeyDown);

  return () => {
    window.removeEventListener("hardwareVolume", handleCustomEvent);
    window.removeEventListener("keydown", handleKeyDown);
  };
}

export function useHardwareVolumeRocker(onVolumeChange?: (vol: number) => void) {
  useEffect(() => {
    return setupHardwareVolumeRocker(onVolumeChange);
  }, [onVolumeChange]);
}
