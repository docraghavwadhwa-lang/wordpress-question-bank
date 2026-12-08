import { useEffect, useState } from "react";
import { ambientSound } from "@/lib/ambient-sound";
import { AmbiencePopover } from "./AmbiencePopover";

/**
 * Small round "now playing" control that floats just above the bottom tab bar
 * while an ambient sound is playing. Tapping it opens the full Ambient Sounds
 * panel (pause, volume, track list). Kept deliberately compact so it never
 * covers question content, and without an entry animation so it doesn't
 * flash on every page change.
 */
export function FloatingAmbienceWidget() {
  const [isPlaying, setIsPlaying] = useState(() => ambientSound?.getIsPlaying() ?? false);

  useEffect(() => {
    const sound = ambientSound;
    if (!sound) return;
    setIsPlaying(sound.getIsPlaying());
    const unsubscribe = sound.subscribe(() => setIsPlaying(sound.getIsPlaying()));
    return () => unsubscribe();
  }, []);

  if (!isPlaying) return null;

  return (
    <div
      className="fixed right-3 z-40"
      style={{ bottom: "calc(env(safe-area-inset-bottom) + 4.5rem)" }}
    >
      <AmbiencePopover floating />
    </div>
  );
}
