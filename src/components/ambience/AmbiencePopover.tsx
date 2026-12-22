import { useEffect, useState } from "react";
import { Headphones, Volume2, VolumeX, Pause, Play, Music2 } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  ambientSound,
  AMBIENCE_TRACKS,
  type SoundscapePreset,
} from "@/lib/ambient-sound";
import { cn } from "@/lib/utils";

export function AmbiencePopover({
  compact,
  label,
  floating,
}: {
  compact?: boolean;
  label?: string;
  /** Small round dark button used for the floating "now playing" control. */
  floating?: boolean;
}) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentPreset, setCurrentPreset] = useState<SoundscapePreset>("rain");
  const [volume, setVolume] = useState(0.7);

  useEffect(() => {
    const sound = ambientSound;
    if (!sound) return;
    setIsPlaying(sound.getIsPlaying());
    setCurrentPreset(sound.getCurrentPreset() || "rain");
    setVolume(sound.getVolume());

    const unsubscribe = sound.subscribe(() => {
      setIsPlaying(sound.getIsPlaying());
      setCurrentPreset(sound.getCurrentPreset() || "rain");
      setVolume(sound.getVolume());
    });

    return () => unsubscribe();
  }, []);

  const handleToggle = () => {
    if (!ambientSound) return;
    ambientSound.toggle(currentPreset);
  };

  const handleSelectTrack = (presetId: SoundscapePreset) => {
    if (!ambientSound) return;
    setCurrentPreset(presetId);
    ambientSound.play(presetId);
  };

  const handleVolumeChange = (values: number[]) => {
    const val = values[0] ?? 0.7;
    setVolume(val);
    if (ambientSound) {
      ambientSound.setVolume(val);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant={compact ? "outline" : "secondary"}
          size={label ? "sm" : "icon"}
          aria-label={isPlaying ? "Ambient Sounds playing" : "Ambient Sounds"}
          title={isPlaying ? "Ambient Sounds playing (tap to adjust)" : "Ambient Sounds"}
          className={cn(
            floating
              ? "relative h-10 w-10 shrink-0 cursor-pointer rounded-full border border-[#0e4547] bg-[#072a2b] text-[#5fcfcb] shadow-lg transition-colors hover:bg-[#0e4547] hover:text-[#5fcfcb]"
              : label
              ? "relative h-9 shrink-0 cursor-pointer gap-2 rounded-full px-3 shadow-xs transition-colors"
              : "relative h-9 w-9 shrink-0 cursor-pointer shadow-xs transition-colors",
            floating
              ? null
              : isPlaying
              ? "bg-[#5fcfcb] text-[#072a2b] hover:bg-[#5fcfcb]/90 border-[#5fcfcb] shadow-sm"
              : "text-foreground dark:text-foreground border border-input/80 bg-background hover:bg-accent hover:text-accent-foreground"
          )}
        >
          <Headphones
            className={cn(
              "h-4 w-4",
              floating
                ? "text-[#5fcfcb]"
                : isPlaying
                ? "text-[#072a2b]"
                : "text-foreground dark:text-foreground"
            )}
          />
          {label && <span className="text-xs font-semibold">{label}</span>}
          {isPlaying && label && <SoundBars className="text-current" />}
          {isPlaying && (
            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#5fcfcb] opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#5fcfcb]" />
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-80 p-4 bg-[#072a2b] border border-[#0e4547] text-[#f3fbfb] shadow-2xl rounded-2xl z-50"
      >
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-[#0e4547]">
            <div className="flex items-center gap-2">
              <Headphones className={cn("h-4 w-4 text-[#5fcfcb]", isPlaying && "motion-safe:animate-[drop-bob_2.4s_ease-in-out_infinite]")} />
              <h4 className="font-display font-semibold text-sm text-[#f3fbfb]">
                Ambient Sounds
              </h4>
              {isPlaying && <SoundBars className="ml-1" />}
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleToggle}
              className={cn(
                "h-7 px-2.5 text-xs font-semibold rounded-full gap-1.5 transition-colors cursor-pointer",
                isPlaying
                  ? "bg-[#5fcfcb] text-[#072a2b] hover:bg-[#5fcfcb]/90"
                  : "bg-[#0e4547] text-[#f3fbfb] hover:bg-[#0e4547]/80"
              )}
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3 w-3" /> Playing
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" /> Turn On
                </>
              )}
            </Button>
          </div>

          {/* Volume Control */}
          <div className="flex items-center gap-2.5 px-1">
            <button
              type="button"
              onClick={() => handleVolumeChange([volume > 0 ? 0 : 0.7])}
              className="text-[#f3fbfb]/70 hover:text-[#5fcfcb] transition-colors cursor-pointer"
              aria-label={volume === 0 ? "Unmute" : "Mute"}
            >
              {volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <Slider
              value={[volume]}
              min={0}
              max={1}
              step={0.05}
              onValueChange={handleVolumeChange}
              className="flex-1"
            />
            <span className="font-mono text-[11px] text-[#f3fbfb]/60 w-8 text-right">
              {Math.round(volume * 100)}%
            </span>
          </div>

          {/* 7 Ambience Tracks */}
          <div className="space-y-1.5">
            <p className="text-[10px] uppercase font-bold tracking-wider text-[#5fcfcb]/80">
              7 Focus Soundscapes
            </p>
            <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
              {AMBIENCE_TRACKS.map((track, i) => {
                const active = isPlaying && currentPreset === track.id;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => handleSelectTrack(track.id)}
                    style={{ animationDelay: `${i * 40}ms` }}
                    className={cn(
                      "relative flex items-center gap-2 overflow-hidden rounded-xl border p-2 text-left text-xs transition-all duration-300 cursor-pointer active:scale-95 motion-safe:animate-[ambience-in_0.4s_ease-out_both]",
                      active
                        ? "bg-[#0e4547] border-[#5fcfcb] text-[#f3fbfb] shadow-sm font-semibold ring-1 ring-[#5fcfcb]"
                        : "bg-[#072a2b]/80 border-[#0e4547]/80 text-[#f3fbfb]/80 hover:bg-[#0e4547]/50 hover:text-[#f3fbfb]"
                    )}
                  >
                    {active ? (
                      <SoundBars />
                    ) : (
                      <Music2 className="h-3.5 w-3.5 shrink-0 text-[#f3fbfb]/50" />
                    )}
                    <span className="truncate">{track.label}</span>
                    {active && (
                      <span aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-[#5fcfcb]/15 to-transparent motion-safe:animate-[shimmer_2.8s_ease-in-out_infinite]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Little live equaliser that dances while a soundscape plays. */
function SoundBars({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("flex h-3.5 shrink-0 items-end gap-[2px] text-[#5fcfcb]", className)}>
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className="w-[3px] rounded-full bg-current motion-safe:animate-[eq-bar_0.9s_ease-in-out_infinite]"
          style={{ animationDelay: `${i * -0.22}s`, height: "40%" }}
        />
      ))}
    </span>
  );
}
