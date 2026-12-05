import { useEffect, useState } from "react";
import { Headphones, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import { ambientSound, AMBIENCE_TRACKS, type SoundscapePreset } from "@/lib/ambient-sound";
import { AmbiencePopover } from "./AmbiencePopover";
import { cn } from "@/lib/utils";

export function FloatingAmbienceWidget() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentPreset, setCurrentPreset] = useState<SoundscapePreset>("rain");

  useEffect(() => {
    const sound = ambientSound;
    if (!sound) return;
    setIsPlaying(sound.getIsPlaying());
    setCurrentPreset(sound.getCurrentPreset() || "rain");

    const unsubscribe = sound.subscribe(() => {
      setIsPlaying(sound.getIsPlaying());
      setCurrentPreset(sound.getCurrentPreset() || "rain");
    });

    return () => unsubscribe();
  }, []);

  if (!isPlaying) return null;

  const currentTrack = AMBIENCE_TRACKS.find((t) => t.id === currentPreset);

  return (
    <div className="fixed bottom-16 right-4 z-40 flex items-center gap-2 rounded-full border border-[#0e4547] bg-[#072a2b] px-3 py-1.5 text-xs text-[#f3fbfb] shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-2">
      <div className="flex items-center gap-2">
        <Headphones className="h-3.5 w-3.5 text-[#5fcfcb] animate-pulse" />
        <span className="font-medium max-w-28 truncate text-[11px] text-[#f3fbfb]">
          {currentTrack?.label || "Ambience"}
        </span>
      </div>

      <button
        type="button"
        onClick={() => ambientSound?.toggle(currentPreset)}
        aria-label="Pause ambience"
        className="rounded-full bg-[#0e4547] p-1 text-[#5fcfcb] hover:bg-[#0e4547]/80 cursor-pointer ml-1"
      >
        <Pause className="h-3 w-3" />
      </button>

      <AmbiencePopover compact />
    </div>
  );
}
