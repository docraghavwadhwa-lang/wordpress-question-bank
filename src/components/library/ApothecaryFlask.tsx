import React from "react";
import { getFlaskTierForDuration, type FlaskTier } from "@/lib/apothecary";
import { skinById } from "@/lib/drops";

interface ApothecaryFlaskProps {
  fillPercent: number; // 0 to 100
  durationMinutes: number;
  status?: "running" | "completed" | "abandoned";
  size?: number;
  className?: string;
  showGlow?: boolean;
  showLabels?: boolean;
  /** Animate elixir pouring into the flask (while a focus session is running). */
  pouring?: boolean;
  /** A premium vial skin bought with Drops (recolours the liquid and adds an effect). */
  skin?: string | null;
  /** Pro plans get a golden cork on sealed vials. */
  goldCork?: boolean;
}

const SHEEN: Record<FlaskTier["type"], string> = {
  vial: "M 49,46 Q 47.5,82 49,120",
  erlenmeyer: "M 56,58 L 34,116",
  florence: "M 33,86 A 28,28 0 0,0 42,121",
  phial: "M 51,55 Q 33,76 32,100",
};

export function ApothecaryFlask({
  fillPercent,
  durationMinutes,
  status = "running",
  size = 180,
  className = "",
  showGlow = true,
  showLabels = true,
  pouring = false,
  skin = null,
  goldCork = false,
}: ApothecaryFlaskProps) {
  const sk = skinById(skin);
  const uid = React.useId().replace(/:/g, "");
  const tier: FlaskTier = getFlaskTierForDuration(durationMinutes);
  const clampedFill = Math.min(100, Math.max(0, fillPercent));
  const isCracked = status === "abandoned";
  const isSealed = status === "completed";

  // Liquid height within SVG viewBox (0 to 140 base, flask liquid bounds 35 to 135)
  const liquidY = 135 - (clampedFill / 100) * 85;
  const liquidHeight = Math.max(0, 135 - liquidY);

  const mainLiquidColor = isCracked ? "#64748B" : (sk?.liquid ?? tier.liquidColor);
  const accentLiquidColor = isCracked ? "#94A3B8" : (sk?.accent ?? tier.liquidAccent);

  return (
    <div
      className={`relative inline-flex flex-col items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Background ambient glow */}
      {showGlow && (
        <div
          className="absolute inset-0 rounded-full blur-2xl transition-all duration-700 pointer-events-none"
          style={{
            background: isCracked
              ? "radial-gradient(circle, rgba(148, 163, 184, 0.25) 0%, transparent 70%)"
              : `radial-gradient(circle, ${sk?.glow ?? tier.glowColor} 0%, transparent 75%)`,
            opacity: clampedFill > 5 ? 0.8 : 0.2,
          }}
        />
      )}

      <svg
        viewBox="0 0 120 150"
        width={size}
        height={size}
        className={`relative overflow-visible drop-shadow-md select-none ${
          status === "running" && pouring ? "flask-float" : isSealed ? "flask-sealed" : ""
        }`}
      >
        <defs>
          {/* Liquid gradient */}
          <linearGradient id={`liquid-grad-${tier.type}-${uid}`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor={mainLiquidColor} />
            <stop offset="100%" stopColor={accentLiquidColor} />
          </linearGradient>

          {/* Glass reflection gradient */}
          <linearGradient id="glass-specular" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(255,255,255,0.4)" />
            <stop offset="30%" stopColor="rgba(255,255,255,0.05)" />
            <stop offset="70%" stopColor="rgba(255,255,255,0.0)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.25)" />
          </linearGradient>

          {/* Flask shape clip paths */}
          {tier.type === "vial" && (
            <clipPath id={`flask-clip-vial-${uid}`}>
              <rect x="42" y="32" width="36" height="100" rx="18" />
            </clipPath>
          )}

          {tier.type === "erlenmeyer" && (
            <clipPath id={`flask-clip-erlenmeyer-${uid}`}>
              <path d="M 52,32 L 68,32 L 68,52 L 96,124 Q 98,136 86,136 L 34,136 Q 22,136 24,124 L 52,52 Z" />
            </clipPath>
          )}

          {tier.type === "florence" && (
            <clipPath id={`flask-clip-florence-${uid}`}>
              <path d="M 52,30 L 68,30 L 68,58 A 40,40 0 1,1 52,58 Z" />
            </clipPath>
          )}

          {tier.type === "phial" && (
            <clipPath id={`flask-clip-phial-${uid}`}>
              <path d="M 50,30 L 70,30 L 70,50 Q 95,75 95,100 A 35,35 0 0,1 25,100 Q 25,75 50,50 Z" />
            </clipPath>
          )}
        </defs>

        {/* 1. Liquid fill inside clip-path */}
        <g clipPath={`url(#flask-clip-${tier.type}-${uid})`}>
          {/* Base fluid background */}
          <rect
            x="10"
            y={liquidY}
            width="100"
            height={liquidHeight + 10}
            fill={`url(#liquid-grad-${tier.type}-${uid})`}
            style={{ transition: "y 900ms cubic-bezier(.2,.8,.2,1), height 900ms cubic-bezier(.2,.8,.2,1)" }}
          />

          {/* Liquid meniscus wave highlight */}
          {clampedFill > 2 && (
            <g style={{ transform: `translateY(${liquidY}px)`, transition: "transform 900ms cubic-bezier(.2,.8,.2,1)" }}>
              <path
                d="M -60 0 Q -45 -4 -30 0 T 0 0 T 30 0 T 60 0 T 90 0 T 120 0 T 150 0 T 180 0 V 8 H -60 Z"
                fill={accentLiquidColor}
                opacity="0.85"
              >
                {(pouring || status === "running") && (
                  <animateTransform attributeName="transform" type="translate" from="0 0" to="60 0" dur={pouring ? "1.6s" : "4s"} repeatCount="indefinite" />
                )}
              </path>
            </g>
          )}

          {/* Rising bubbles while running */}
          {status === "running" && clampedFill > 10 && (
            <>
              <circle cx="56" cy={liquidY + 18} r="2" fill="#FFFFFF" opacity="0.6">
                <animate attributeName="cy" from="130" to={liquidY} dur="2.4s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.6;0.2;0" dur="2.4s" repeatCount="indefinite" />
              </circle>
              <circle cx="64" cy={liquidY + 28} r="2.5" fill="#FFFFFF" opacity="0.7">
                <animate attributeName="cy" from="130" to={liquidY} dur="1.8s" begin="0.8s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.7;0.3;0" dur="1.8s" begin="0.8s" repeatCount="indefinite" />
              </circle>
            </>
          )}
          {/* Premium skin effect inside the liquid */}
          {sk && !isCracked && clampedFill > 8 && sk.effect !== "none" && (
            <g pointerEvents="none">
              {sk.effect === "swirl" && (
                <path d={`M 20 ${liquidY + 20} Q 45 ${liquidY + 8} 60 ${liquidY + 22} T 100 ${liquidY + 18}`} fill="none" stroke={sk.accent} strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round">
                  <animateTransform attributeName="transform" type="translate" values="-14 0; 14 6; -14 0" dur="5s" repeatCount="indefinite" />
                </path>
              )}
              {(sk.effect === "sparkle" || sk.effect === "stars") &&
                [
                  [48, 0.3, 1.6],
                  [70, 1.2, 1.2],
                  [58, 2.1, 1.9],
                  [64, 0.8, 1],
                ].map(([x, b, r]) => (
                  <circle key={x} cx={x} cy={Math.min(128, liquidY + 14 + (x! % 5) * 6)} r={r} fill={sk.effect === "stars" ? "#ffffff" : sk.accent}>
                    <animate attributeName="opacity" values="0;1;0" dur="2.2s" begin={`${b}s`} repeatCount="indefinite" />
                  </circle>
                ))}
              {sk.effect === "ember" &&
                [52, 60, 68].map((x, i) => (
                  <circle key={x} cx={x} cy="130" r="1.8" fill={sk.accent}>
                    <animate attributeName="cy" from="132" to={liquidY + 4} dur={`${2 + i * 0.5}s`} repeatCount="indefinite" />
                    <animate attributeName="opacity" values="1;0.6;0" dur={`${2 + i * 0.5}s`} repeatCount="indefinite" />
                  </circle>
                ))}
            </g>
          )}
        </g>

        {/* 2. Glass Outline Shapes */}
        {tier.type === "vial" && (
          <>
            {/* Lip / Rim */}
            <rect x="38" y="26" width="44" height="6" rx="2" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-foreground/70" />
            {/* Body */}
            <rect x="42" y="32" width="36" height="100" rx="18" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-foreground/70" />
            {/* Graduated markings */}
            <line x1="72" y1="55" x2="66" y2="55" stroke="currentColor" strokeWidth="1.5" className="text-foreground/40" />
            <line x1="72" y1="75" x2="63" y2="75" stroke="currentColor" strokeWidth="1.5" className="text-foreground/40" />
            <line x1="72" y1="95" x2="66" y2="95" stroke="currentColor" strokeWidth="1.5" className="text-foreground/40" />
            <line x1="72" y1="115" x2="63" y2="115" stroke="currentColor" strokeWidth="1.5" className="text-foreground/40" />
          </>
        )}

        {tier.type === "erlenmeyer" && (
          <>
            {/* Lip / Rim */}
            <rect x="48" y="26" width="24" height="6" rx="2" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-foreground/70" />
            {/* Body */}
            <path
              d="M 52,32 L 68,32 L 68,52 L 96,124 Q 98,136 86,136 L 34,136 Q 22,136 24,124 L 52,52 Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              className="text-foreground/70"
            />
            {/* Graduation marks */}
            <line x1="42" y1="115" x2="48" y2="115" stroke="currentColor" strokeWidth="1.5" className="text-foreground/40" />
            <line x1="47" y1="95" x2="55" y2="95" stroke="currentColor" strokeWidth="1.5" className="text-foreground/40" />
            <line x1="52" y1="75" x2="58" y2="75" stroke="currentColor" strokeWidth="1.5" className="text-foreground/40" />
          </>
        )}

        {tier.type === "florence" && (
          <>
            {/* Lip / Rim */}
            <rect x="48" y="24" width="24" height="6" rx="2" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-foreground/70" />
            {/* Neck + Round Bulb */}
            <path
              d="M 52,30 L 68,30 L 68,58 A 40,40 0 1,1 52,58 Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              className="text-foreground/70"
            />
          </>
        )}

        {tier.type === "phial" && (
          <>
            {/* Ornate Rim */}
            <path d="M 44,24 L 76,24 Q 76,28 72,30 L 48,30 Q 44,28 44,24 Z" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-foreground/70" />
            {/* Ornate Phial Body */}
            <path
              d="M 50,30 L 70,30 L 70,50 Q 95,75 95,100 A 35,35 0 0,1 25,100 Q 25,75 50,50 Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              className="text-foreground/70"
            />
          </>
        )}

        {/* Elixir pouring in from above while studying */}
        {pouring && clampedFill < 100 && !isCracked && (
          <g pointerEvents="none">
            <linearGradient id={`pour-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentLiquidColor} stopOpacity="0" />
              <stop offset="35%" stopColor={accentLiquidColor} stopOpacity="0.95" />
              <stop offset="100%" stopColor={mainLiquidColor} stopOpacity="0.95" />
            </linearGradient>
            <rect x="58.5" y="-6" width="3" height={Math.max(0, liquidY + 6)} rx="1.5" fill={`url(#pour-${uid})`}>
              <animate attributeName="width" values="3;2.2;3" dur="0.9s" repeatCount="indefinite" />
              <animate attributeName="x" values="58.5;58.9;58.5" dur="0.9s" repeatCount="indefinite" />
            </rect>
            <line x1="60" y1="-6" x2="60" y2={liquidY} stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="2 9" strokeLinecap="round">
              <animate attributeName="stroke-dashoffset" from="0" to="-22" dur="0.5s" repeatCount="indefinite" />
            </line>
            {/* droplets splashing at the surface */}
            {[-1, 1].map((d, i) => (
              <circle key={d} cx={60} cy={liquidY} r="1.4" fill={accentLiquidColor}>
                <animate attributeName="cx" values={`60;${60 + d * 7}`} dur="0.8s" begin={`${i * 0.4}s`} repeatCount="indefinite" />
                <animate attributeName="cy" values={`${liquidY};${liquidY - 6};${liquidY}`} dur="0.8s" begin={`${i * 0.4}s`} repeatCount="indefinite" />
                <animate attributeName="opacity" values="1;0.8;0" dur="0.8s" begin={`${i * 0.4}s`} repeatCount="indefinite" />
              </circle>
            ))}
          </g>
        )}

        {/* 3. Glass highlights: a soft curved sheen that follows each flask's own
            wall (clipped inside the glass), plus a light sweep while brewing. */}
        <g clipPath={`url(#flask-clip-${tier.type}-${uid})`} pointerEvents="none">
          <path
            d={SHEEN[tier.type]}
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.28"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          {(status === "running" || isSealed) && !isCracked && (
            <rect x="-40" y="0" width="14" height="160" fill="#ffffff" opacity="0.16" transform="skewX(-18)">
              <animateTransform
                attributeName="transform"
                type="translate"
                values="-20 0; 160 0; 160 0"
                keyTimes="0; 0.45; 1"
                dur={isSealed ? "3.2s" : "5s"}
                repeatCount="indefinite"
                additive="sum"
              />
            </rect>
          )}
        </g>

        {/* Sparkles drifting up from the neck while a session is brewing */}
        {status === "running" && !isCracked && clampedFill > 0 && (
          <g pointerEvents="none" fill={accentLiquidColor}>
            {[
              [54, 0],
              [66, 1.1],
              [60, 2.2],
            ].map(([x, b]) => (
              <path key={x} d={`M ${x} 20 l 1.2 2.8 2.8 1.2 -2.8 1.2 -1.2 2.8 -1.2 -2.8 -2.8 -1.2 2.8 -1.2 Z`} opacity="0">
                <animateTransform attributeName="transform" type="translate" values="0 0; 0 -22" dur="3.3s" begin={`${b}s`} repeatCount="indefinite" />
                <animate attributeName="opacity" values="0;0.9;0" dur="3.3s" begin={`${b}s`} repeatCount="indefinite" />
              </path>
            ))}
          </g>
        )}

        {/* 4. Stopper / Seal on completion */}
        {isSealed && (
          <g className="animate-in fade-in zoom-in duration-300">
            {/* Cork stopper */}
            {goldCork ? (
              <>
                <defs>
                  <linearGradient id={`gold-cork-${uid}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#A16207" />
                    <stop offset="45%" stopColor="#FDE047" />
                    <stop offset="100%" stopColor="#CA8A04" />
                  </linearGradient>
                </defs>
                <polygon points="50,16 70,16 67,27 53,27" fill={`url(#gold-cork-${uid})`} stroke="#854D0E" strokeWidth="1.5" />
                <path d="M 53 18 l 1 2 2 1 -2 1 -1 2 -1 -2 -2 -1 2 -1 Z" fill="#fff">
                  <animate attributeName="opacity" values="0;1;0" dur="2.4s" repeatCount="indefinite" />
                </path>
              </>
            ) : (
              <polygon points="50,16 70,16 67,27 53,27" fill="#B45309" stroke="#78350F" strokeWidth="1.5" />
            )}
            {/* Gold Wax Seal Badge */}
            <circle cx="60" cy="18" r="5" fill="#EAB308" stroke="#CA8A04" strokeWidth="1" />
            <text x="60" y="20.5" textAnchor="middle" fontSize="6" fontWeight="bold" fill="#713F12">
              ✓
            </text>
          </g>
        )}

        {/* 5. Fracture cracks on Give Up / Abandoned */}
        {isCracked && (
          <g className="animate-in fade-in duration-300">
            <path
              d="M 46,75 L 56,88 L 52,98 L 68,112 L 62,126"
              fill="none"
              stroke="#EF4444"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.9"
            />
            <path
              d="M 56,88 L 64,84 L 72,92"
              fill="none"
              stroke="#EF4444"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.8"
            />
          </g>
        )}
      </svg>

      {/* Flask Title and Rarity Badge */}
      {showLabels && (
      <div className="mt-1 flex flex-col items-center">
        <span className="text-xs font-semibold tracking-wide text-foreground">{tier.title}</span>
        <span
          className="text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.2 rounded-full border mt-0.5"
          style={{
            borderColor: isCracked ? "#EF4444" : tier.liquidAccent,
            color: isCracked ? "#EF4444" : tier.liquidAccent,
          }}
        >
          {isCracked ? "Cracked Vial" : isSealed ? "Sealed Elixir" : tier.rarity}
        </span>
      </div>
      )}
    </div>
  );
}
