/**
 * Graphite sticker library. Emoji stickers drop in as scalable text; "label"
 * stickers are original Elixir-styled SVG badges rasterised to PNG so they
 * render, export and print identically everywhere.
 */
export type EmojiCategory = { id: string; name: string; items: string[] };

export const EMOJI_STICKERS: EmojiCategory[] = [
  {
    id: "marks",
    name: "Marks",
    items: [
      "⭐",
      "🌟",
      "✨",
      "✅",
      "✔️",
      "❌",
      "❗",
      "❓",
      "⁉️",
      "⚠️",
      "🚩",
      "📌",
      "📍",
      "🎯",
      "💯",
      "🔥",
      "💡",
      "🔔",
    ],
  },
  {
    id: "anatomy",
    name: "Body",
    items: [
      "🫀",
      "🧠",
      "🫁",
      "🦷",
      "🦴",
      "👁️",
      "👂",
      "👃",
      "👅",
      "🦵",
      "🦶",
      "💪",
      "🩸",
      "🧬",
      "🦠",
      "🧫",
      "🫃",
      "🤰",
    ],
  },
  {
    id: "clinic",
    name: "Clinic",
    items: [
      "🩺",
      "💊",
      "💉",
      "🩹",
      "🩻",
      "🧪",
      "⚗️",
      "🔬",
      "🌡️",
      "🩼",
      "🦽",
      "🏥",
      "🚑",
      "🧑‍⚕️",
      "👩‍⚕️",
      "👨‍⚕️",
      "🧴",
      "😷",
    ],
  },
  {
    id: "study",
    name: "Study",
    items: [
      "📝",
      "📚",
      "📖",
      "📒",
      "🗂️",
      "📎",
      "🖇️",
      "✏️",
      "🖊️",
      "🖍️",
      "📏",
      "📐",
      "🗓️",
      "⏰",
      "⏳",
      "🧾",
      "🔖",
      "🏆",
    ],
  },
  {
    id: "arrows",
    name: "Arrows",
    items: [
      "➡️",
      "⬅️",
      "⬆️",
      "⬇️",
      "↗️",
      "↘️",
      "↙️",
      "↖️",
      "↔️",
      "↕️",
      "🔄",
      "🔁",
      "⤴️",
      "⤵️",
      "🔀",
      "➕",
      "➖",
      "✖️",
    ],
  },
  {
    id: "mood",
    name: "Mood",
    items: [
      "😀",
      "🥳",
      "😎",
      "🤓",
      "🤯",
      "😴",
      "😵‍💫",
      "🥲",
      "🤔",
      "🙌",
      "👏",
      "👍",
      "👀",
      "💪",
      "🫶",
      "❤️",
      "💚",
      "💙",
    ],
  },
  {
    id: "cute",
    name: "Cute",
    items: [
      "🌸",
      "🌷",
      "🌻",
      "🌿",
      "🍀",
      "🌈",
      "☀️",
      "🌙",
      "☁️",
      "❄️",
      "🍵",
      "☕",
      "🍓",
      "🍋",
      "🐱",
      "🐶",
      "🦋",
      "🐝",
    ],
  },
];

export type LabelSticker = {
  id: string;
  text: string;
  bg: string;
  fg: string;
  shape: "pill" | "tape" | "tag" | "burst" | "ribbon";
  icon?: string;
};

export const LABEL_STICKERS: LabelSticker[] = [
  { id: "hy", text: "HIGH YIELD", bg: "#178C8E", fg: "#ffffff", shape: "pill", icon: "★" },
  { id: "pyq", text: "PYQ", bg: "#0a2e30", fg: "#5fd3cf", shape: "burst" },
  { id: "revise", text: "REVISE AGAIN", bg: "#f59e0b", fg: "#3b2300", shape: "tape" },
  { id: "imp", text: "IMPORTANT", bg: "#dc2626", fg: "#ffffff", shape: "ribbon", icon: "!" },
  { id: "mnem", text: "MNEMONIC", bg: "#7c3aed", fg: "#ffffff", shape: "tag" },
  { id: "pearl", text: "CLINICAL PEARL", bg: "#e0f2f1", fg: "#0a5c5e", shape: "pill", icon: "◆" },
  { id: "redflag", text: "RED FLAG", bg: "#fee2e2", fg: "#b91c1c", shape: "tag", icon: "⚑" },
  { id: "doc", text: "DRUG OF CHOICE", bg: "#dbeafe", fg: "#1e40af", shape: "pill", icon: "℞" },
  { id: "tip", text: "EXAM TIP", bg: "#fef3c7", fg: "#92400e", shape: "tape" },
  { id: "done", text: "DONE", bg: "#16a34a", fg: "#ffffff", shape: "burst", icon: "✓" },
  { id: "confusing", text: "CONFUSING", bg: "#fce7f3", fg: "#9d174d", shape: "tape" },
  { id: "def", text: "DEFINITION", bg: "#0f766e", fg: "#ffffff", shape: "ribbon" },
  { id: "recent", text: "RECENT PYQ", bg: "#fff7ed", fg: "#c2410c", shape: "pill", icon: "●" },
  { id: "dd", text: "DIFFERENTIAL", bg: "#ecfeff", fg: "#155e75", shape: "tag" },
  { id: "mistake", text: "MY MISTAKE", bg: "#fecaca", fg: "#7f1d1d", shape: "tape" },
  { id: "gold", text: "GOLD STANDARD", bg: "#fde68a", fg: "#713f12", shape: "ribbon", icon: "★" },
];

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Returns an SVG string plus intrinsic size for a label sticker. */
export function labelSvg(l: LabelSticker): { svg: string; w: number; h: number } {
  const label = (l.icon ? `${l.icon}  ` : "") + l.text;
  const font = 15;
  const textW = Math.ceil(label.length * font * 0.68);
  const font_ = `font-family="Montserrat, 'Helvetica Neue', Arial, sans-serif" font-weight="800" letter-spacing="1.2"`;
  if (l.shape === "burst") {
    const w = Math.max(96, textW + 30);
    const h = w;
    const cx = w / 2,
      cy = h / 2,
      R = w / 2 - 2,
      r = R * 0.86,
      n = 18;
    let d = "";
    for (let i = 0; i < n * 2; i++) {
      const a = (Math.PI * i) / n;
      const rr = i % 2 ? r : R;
      d += `${i ? "L" : "M"}${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${d}Z" fill="${l.bg}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.82}" fill="none" stroke="${l.fg}" stroke-opacity=".45" stroke-width="1.5" stroke-dasharray="3 3"/><text x="${cx}" y="${cy + font * 0.35}" text-anchor="middle" font-size="${font}" fill="${l.fg}" ${font_}>${esc(label)}</text></svg>`;
    return { svg, w, h };
  }
  const h = 40;
  const w = textW + 40;
  let shape = "";
  if (l.shape === "pill") {
    shape = `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${h / 2 - 1}" fill="${l.bg}"/><rect x="5" y="5" width="${w - 10}" height="${h - 10}" rx="${h / 2 - 5}" fill="none" stroke="${l.fg}" stroke-opacity=".25"/>`;
  } else if (l.shape === "tape") {
    const zig = (x: number) =>
      Array.from({ length: 6 }, (_, i) => `${x + (i % 2 ? 4 : 0)},${(i * h) / 5}`).join(" ");
    shape = `<polygon points="${zig(0)} ${w - 4},${h} ${w},${(h * 4) / 5} ${w - 4},${(h * 3) / 5} ${w},${(h * 2) / 5} ${w - 4},${h / 5} ${w},0" fill="${l.bg}" fill-opacity=".92"/>`;
  } else if (l.shape === "tag") {
    shape = `<path d="M14 1 H${w - 6} a5 5 0 0 1 5 5 V${h - 6} a5 5 0 0 1 -5 5 H14 L1 ${h / 2} Z" fill="${l.bg}"/><circle cx="13" cy="${h / 2}" r="3" fill="#ffffff" fill-opacity=".85"/>`;
  } else {
    shape = `<path d="M0 0 H${w} L${w - 10} ${h / 2} L${w} ${h} H0 L10 ${h / 2} Z" fill="${l.bg}"/>`;
  }
  const tx = l.shape === "tag" ? w / 2 + 6 : w / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${shape}<text x="${tx}" y="${h / 2 + font * 0.36}" text-anchor="middle" font-size="${font}" fill="${l.fg}" ${font_}>${esc(label)}</text></svg>`;
  return { svg, w, h };
}

export function labelDataUrl(l: LabelSticker) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(labelSvg(l).svg)}`;
}

/** Rasterise a label sticker to a crisp PNG blob (3x) for storage on the page. */
export async function labelPng(l: LabelSticker): Promise<{ blob: Blob; w: number; h: number }> {
  const { w, h } = labelSvg(l);
  const img = new Image();
  img.decoding = "async";
  img.src = labelDataUrl(l);
  await img.decode();
  const s = 3;
  const c = document.createElement("canvas");
  c.width = w * s;
  c.height = h * s;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0, w * s, h * s);
  const blob = await new Promise<Blob>((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("sticker"))), "image/png"),
  );
  return { blob, w, h };
}
