import { FloatingMiniTimer } from "@/components/library/FloatingMiniTimer";
import { AmbiencePopover } from "@/components/ambience/AmbiencePopover";
import { ambientSound } from "@/lib/ambient-sound";
import { readGraphitePosition, saveGraphitePosition } from "@/lib/graphite/resume";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ElixirSelect } from "@/components/ui/elixir-pickers";
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Download,
  Eraser,
  FileImage,
  FileText,
  Hand,
  Highlighter,
  ImagePlus,
  Lasso,
  LayoutGrid,
  Lock,
  Mic,
  MoreHorizontal,
  PanelLeft,
  Pause,
  Pen,
  Play,
  Plus,
  Presentation,
  Redo2,
  Scissors,
  Search,
  Settings2,
  Shapes,
  Square,
  Sticker,
  Trash2,
  Type,
  Undo2,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowUpToLine,
  ArrowDownToLine,
  Save,
  ClipboardPaste,
  Eye,
  EyeOff,
  Minus,
  MoveRight,
  Triangle,
  Hexagon,
  Sparkle,
  StopCircle,
  ChevronUp,
  Maximize2,
  Focus,
  SlidersHorizontal,
  Check,
  Palette,
  Layers,
  Smile,
  Tags,
  RotateCw,
  FileOutput,
  Share2,
  ListTree,
  Columns2,
  Rows2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Store } from "@/lib/graphite/store";
import type {
  Element,
  Notebook,
  Page,
  Recording,
  SavedElement,
  TemplateId,
} from "@/lib/graphite/types";
import {
  HIGHLIGHT_COLORS,
  INK_COLORS,
  PAGE_SIZES,
  PAPER_COLORS,
  TAPE_COLORS,
  uid,
} from "@/lib/graphite/types";
import { TEMPLATES, drawPage, drawTemplate, loadImage } from "@/lib/graphite/render";
import { translate, transform, unionBox, type Box } from "@/lib/graphite/geometry";
import {
  compressImage,
  exportBackup,
  exportPdf,
  exportPng,
  importPdf,
  renderPageCanvas,
  toBlob,
} from "@/lib/graphite/io";
import { PageCanvas, activeTouches, penRecently } from "./PageCanvas";
import {
  bgKey,
  bucketFor,
  cachedPdfPage,
  renderPdfPage,
  thumbBg,
  type BgSource,
} from "@/lib/graphite/pdf";
import { loadTools, saveTools, type ToolState } from "./tools";
import {
  EMOJI_STICKERS,
  LABEL_STICKERS,
  labelDataUrl,
  labelPng,
  type LabelSticker,
} from "./stickers";

type History =
  | { kind: "els"; pageId: string; before: Element[]; after: Element[] }
  | { kind: "pages"; before: Page[]; after: Page[] };

export function Editor({
  store,
  notebookId,
  onClose,
}: {
  store: Store;
  notebookId: string;
  onClose: () => void;
}) {
  const [nb, setNb] = useState<Notebook | null>(null);
  const [pages, setPagesState] = useState<Page[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [tools, setToolsState] = useState<ToolState>(loadTools);
  const [zoom, setZoom] = useState(1);
  // The zoom the page pictures are drawn for: follows the real zoom once pinching settles,
  // so book pages are re-drawn sharp after a zoom instead of on every frame of it.
  const [settledZoom, setSettledZoom] = useState(1);
  useEffect(() => {
    const t = window.setTimeout(() => setSettledZoom(zoom), 220);
    return () => window.clearTimeout(t);
  }, [zoom]);
  const [layout, setLayout] = useState<"vertical" | "horizontal">(
    () => (localStorage.getItem("graphite-layout") as "vertical" | "horizontal") || "vertical",
  );
  const [current, setCurrent] = useState(0);
  const [visible, setVisible] = useState<Set<string>>(new Set());
  const [sidebar, setSidebar] = useState<
    null | "pages" | "outline" | "search" | "audio" | "elements"
  >(null);
  const [selection, setSelection] = useState<{ pageId: string; ids: string[] } | null>(null);
  const [editing, setEditing] = useState<{ pageId: string; id: string } | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [presenting, setPresenting] = useState(false);
  // Focus mode: only the page is on screen (no bars, no page numbers), with the chosen tool.
  const [focus, setFocus] = useState(false);
  const bare = (focus || readOnly) && !presenting;
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef<number | null>(null);
  const showPeek = useCallback(() => {
    setPeek(true);
    if (peekTimer.current) window.clearTimeout(peekTimer.current);
    peekTimer.current = window.setTimeout(() => setPeek(false), 2600);
  }, []);
  useEffect(() => {
    if (bare) showPeek();
    else setPeek(false);
  }, [bare, showPeek]);
  const mobile = useIsMobile();
  const [tray, setTray] = useState(false);
  const [inking, setInking] = useState(false);
  const [images, setImages] = useState(new Map<string, HTMLImageElement>());
  const [bgs, setBgs] = useState(new Map<string, BgSource>());
  const [pageDialog, setPageDialog] = useState<null | { scope: "new" | "this" | "all" }>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [recording, setRecording] = useState<{
    rec: string;
    start: number;
    mr: MediaRecorder;
  } | null>(null);
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [playback, setPlayback] = useState<{ rec: string; time: number } | null>(null);
  const [saved, setSaved] = useState<SavedElement[]>([]);
  const undo = useRef<History[]>([]);
  const redo = useRef<History[]>([]);
  const [, force] = useState(0);
  const clipboard = useRef<{ elements: Element[] } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const anchor = useRef<{
    pid: string;
    fx: number;
    fy: number;
    tx: number;
    ty: number;
    clearTransform?: boolean;
  } | null>(null);
  /** Remembers which point of which page is at (x, y) now, to be put back at (tx, ty) after zooming. */
  const captureAnchor = (x: number, y: number, tx = x, ty = y, clearTransform = false) => {
    const el = scroller.current;
    if (!el) return;
    const inner = content.current;
    // While a pinch transform is applied, measure the untransformed layout.
    const t = inner?.style.transform ?? "";
    if (inner && t) inner.style.transform = "";
    let best: { pid: string; r: DOMRect; d: number } | null = null;
    for (const n of Array.from(el.querySelectorAll<HTMLElement>("[data-pid]"))) {
      const r = n.getBoundingClientRect();
      const d = Math.max(0, r.top - y, y - r.bottom) + Math.max(0, r.left - x, x - r.right);
      if (!best || d < best.d) best = { pid: n.dataset["pid"]!, r, d };
      if (d === 0) break;
    }
    if (inner && t) inner.style.transform = t;
    if (!best) return;
    anchor.current = {
      pid: best.pid,
      fx: (x - best.r.left) / Math.max(1, best.r.width),
      fy: (y - best.r.top) / Math.max(1, best.r.height),
      tx,
      ty,
      clearTransform,
    };
  };
  /** The zoom at which the widest page exactly fills the width of the screen. */
  const fitWidthZoom = () => {
    const el = scroller.current;
    const w = el?.clientWidth ?? 800;
    const pw = Math.max(1, ...pagesRef.current.map((x) => x.w));
    return Math.max(0.25, (w - (w < 768 ? 12 : 32)) / pw);
  };
  /** Pinch/trackpad zooms that end close to "fit width" or 100% click into place. */
  const snapZoom = (z: number) => {
    const fw = fitWidthZoom();
    if (Math.abs(z / fw - 1) < 0.07) return fw;
    if (Math.abs(z - 1) < 0.04) return 1;
    return z;
  };
  /** Zoom from the middle of the visible area (buttons and keyboard). */
  const zoomBy = (f: number) => {
    const el = scroller.current;
    if (el) {
      const r = el.getBoundingClientRect();
      captureAnchor(r.left + r.width / 2, r.top + r.height / 2);
    }
    setZoom((z) => Math.max(0.25, Math.min(4, z * f)));
  };
  const pagesRef = useRef(pages);
  const turnDir = useRef(0);
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  pagesRef.current = pages;
  const savedPages = useRef(new Map<string, Page>());
  const pdfInput = useRef<HTMLInputElement>(null);
  const imgInput = useRef<HTMLInputElement>(null);
  const bgInput = useRef<HTMLInputElement>(null);
  const bgTarget = useRef<"this" | "all">("this");

  const setTools = useCallback(
    (patch: Partial<ToolState> | ((t: ToolState) => ToolState)) =>
      setToolsState((t) => {
        const n = typeof patch === "function" ? patch(t) : { ...t, ...patch };
        saveTools(n);
        return n;
      }),
    [],
  );
  useEffect(() => {
    localStorage.setItem("graphite-layout", layout);
  }, [layout]);

  // Load
  useEffect(() => {
    let live = true;
    void (async () => {
      const n = await store.notebook(notebookId);
      if (!live) return;
      if (!n) {
        onClose();
        return;
      }
      const ps = await store.pages(notebookId);
      ps.forEach((p) => savedPages.current.set(p.id, p));
      setNb({ ...n, openedAt: Date.now() });
      await store.putNotebook({ ...n, openedAt: Date.now() });
      setPagesState(ps);
      // PDFs and books read naturally as one continuous vertical scroll.
      if (ps.some((p) => p.pdf)) setLayout("vertical");
      setRecordings(await store.recordings(notebookId));
      setSaved(await store.savedElements());
      setLoaded(true);
    })();
    return () => {
      live = false;
    };
  }, [store, notebookId, onClose]);

  // Persist changed pages (debounced)
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => void persist(), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, loaded]);
  async function persist() {
    const ps = pagesRef.current;
    const changed = ps.filter((p) => savedPages.current.get(p.id) !== p);
    const removed = [...savedPages.current.keys()].filter((id) => !ps.some((p) => p.id === id));
    if (!changed.length && !removed.length) return;
    await store.putPages(changed);
    for (const id of removed) {
      await store.deletePage(id);
      savedPages.current.delete(id);
    }
    changed.forEach((p) => savedPages.current.set(p.id, p));
    setNb((n) => {
      if (!n) return n;
      const next = { ...n, updatedAt: Date.now(), pageCount: ps.length };
      void store.putNotebook(next);
      return next;
    });
  }
  // On leave: save and refresh the library thumbnail.
  useEffect(
    () => () => {
      void persist().then(async () => {
        const first = pagesRef.current[0];
        if (!first) return;
        try {
          const c = await renderPageCanvas(store, first, 0.32);
          const blob = await toBlob(c, "image/webp", 0.7);
          const n = await store.notebook(notebookId);
          if (!n) return;
          const id = await store.putAsset(blob);
          if (n.thumb) await store.deleteAsset(n.thumb);
          await store.putNotebook({ ...n, thumb: id });
        } catch {
          /* thumbnail is optional */
        }
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Load images & backgrounds only for pages on or near the screen, and let go of the rest,
  // so a 900-page book holds a handful of page pictures in memory instead of all of them.
  // Book (PDF) pages are drawn on demand at the size the screen needs: a quick small version
  // first, then a sharp one, the current page before its neighbours.
  const bgWidth = useRef(new Map<string, number>());
  // Pages whose picture is still wanted. Checked by queued renders, so a quick scroll never
  // throws away a page that is already being drawn (that left pages white for a while).
  const wantedBg = useRef(new Set<string>());
  useEffect(() => {
    let live = true;
    const near = pages.filter((p) => visible.has(p.id) || p.index === current);
    const keepBg = new Set(near.map((p) => bgKey(p)).filter(Boolean) as string[]);
    wantedBg.current = keepBg;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    // Pages furthest from the current one first, so the current page (queued last) draws first.
    const order = [...near].sort(
      (x, y) => Math.abs(y.index - current) - Math.abs(x.index - current),
    );
    const apply = (key: string, c: HTMLCanvasElement, w: number) => {
      if (!wantedBg.current.has(key) || (bgWidth.current.get(key) ?? 0) >= w) return;
      bgWidth.current.set(key, w);
      setBgs((m) => new Map(m).set(key, c));
    };
    const quick: (() => void)[] = [];
    for (const p of order) {
      if (!p.pdf) continue;
      const key = bgKey(p)!;
      const need = bucketFor(p.w * settledZoom * dpr);
      const have = bgWidth.current.get(key) ?? 0;
      if (have >= need) continue;
      const pdf = p.pdf;
      const wanted = () => wantedBg.current.has(key);
      const cached = cachedPdfPage(pdf);
      if (cached && cached.w > have) apply(key, cached.canvas, cached.w);
      // Sharp versions are queued first; the quick small ones after, so (newest first) every
      // nearby page shows something within moments and then sharpens.
      void renderPdfPage(store, pdf, need, wanted)
        .then((c) => apply(key, c, need))
        .catch(() => undefined);
      if (!have && !cached && need > 480)
        quick.push(
          () =>
            void renderPdfPage(store, pdf, 480, wanted)
              .then((c) => apply(key, c, 480))
              .catch(() => undefined),
        );
    }
    for (const q of quick) q();
    void (async () => {
      const keepImg = new Set<string>();
      for (const p of near)
        for (const e of p.elements) if (e.kind === "image") keepImg.add(e.asset);
      const needImg = [...keepImg].filter((id) => !images.has(id));
      const needBg = near.filter((p) => p.bg && !p.pdf && !bgs.has(p.bg)).map((p) => p.bg!);
      const dropBg = [...bgs.keys()].some((id) => !keepBg.has(id));
      const dropImg = images.size > 80 && [...images.keys()].some((id) => !keepImg.has(id));
      if (!needImg.length && !needBg.length && !dropBg && !dropImg) return;
      const ni = new Map(images);
      const loadedBg = new Map<string, BgSource>();
      for (const id of needImg) {
        const u = await store.assetUrl(id);
        if (u) ni.set(id, await loadImage(u).catch(() => new Image()));
      }
      for (const id of needBg) {
        const u = await store.assetUrl(id);
        if (u) loadedBg.set(id, await loadImage(u).catch(() => new Image()));
      }
      if (!live) return;
      if (dropImg) for (const id of [...ni.keys()]) if (!keepImg.has(id)) ni.delete(id);
      if (needImg.length || dropImg) setImages(ni);
      if (needBg.length || dropBg)
        setBgs((m) => {
          const n = new Map(m);
          for (const [k, v] of loadedBg) n.set(k, v);
          for (const k of [...n.keys()])
            if (!keepBg.has(k)) {
              n.delete(k);
              bgWidth.current.delete(k);
            }
          return n;
        });
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, store, visible, current, settledZoom]);

  // Track which pages are on screen (render only those) and the current page.
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const ratios = new Map<string, number>();
    const io = new IntersectionObserver(
      (entries) => {
        setVisible((v) => {
          const n = new Set(v);
          for (const en of entries) {
            const id = (en.target as HTMLElement).dataset["pid"]!;
            ratios.set(id, en.intersectionRatio);
            if (en.isIntersecting) n.add(id);
          }
          // Keep pages near the reader drawn so scrolling back and forth never flashes blank pages.
          const ids = pagesRef.current.map((x) => x.id);
          const near = new Set<number>();
          ids.forEach((id, i) => {
            if ((ratios.get(id) ?? 0) > 0) for (let k = i - 2; k <= i + 3; k++) near.add(k);
          });
          for (const id of [...n]) if (!near.has(ids.indexOf(id))) n.delete(id);
          for (const k of near) if (ids[k]) n.add(ids[k]!);
          if (n.size === v.size && [...n].every((x) => v.has(x))) return v;
          return n;
        });
        let best = -1,
          bestR = 0;
        pagesRef.current.forEach((p, i) => {
          const r = ratios.get(p.id) ?? 0;
          if (r > bestR) {
            bestR = r;
            best = i;
          }
        });
        if (best >= 0) setCurrent(best);
      },
      { root, rootMargin: "120% 0px", threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    root.querySelectorAll("[data-pid]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pages.length, layout, zoom, loaded]);

  /* ---------- Edits & history ---------- */
  const setPageElements = useCallback((pageId: string, elements: Element[], before?: Element[]) => {
    setPagesState((ps) => ps.map((p) => (p.id === pageId ? { ...p, elements } : p)));
    if (before) {
      undo.current.push({ kind: "els", pageId, before, after: elements });
      if (undo.current.length > 200) undo.current.shift();
      redo.current = [];
      force((x) => x + 1);
    }
  }, []);
  function commitPages(next: Page[]) {
    const fixed = next.map((p, i) => (p.index === i ? p : { ...p, index: i }));
    undo.current.push({ kind: "pages", before: pagesRef.current, after: fixed });
    redo.current = [];
    setPagesState(fixed);
    force((x) => x + 1);
  }
  function applyHistory(h: History, dir: "undo" | "redo") {
    if (h.kind === "els")
      setPagesState((ps) =>
        ps.map((p) =>
          p.id === h.pageId ? { ...p, elements: dir === "undo" ? h.before : h.after } : p,
        ),
      );
    else setPagesState(dir === "undo" ? h.before : h.after);
    setSelection(null);
  }
  const doUndo = () => {
    const h = undo.current.pop();
    if (!h) return;
    applyHistory(h, "undo");
    redo.current.push(h);
    force((x) => x + 1);
  };
  const doRedo = () => {
    const h = redo.current.pop();
    if (!h) return;
    applyHistory(h, "redo");
    undo.current.push(h);
    force((x) => x + 1);
  };

  const curPage = pages[current] ?? pages[0];
  function newPage(src?: Partial<Page>): Page {
    const d = nb!.defaults;
    const like = curPage;
    return {
      id: uid(),
      notebookId,
      index: 0,
      w: like?.w ?? d.w,
      h: like?.h ?? d.h,
      template: like?.bg ? d.template : (like?.template ?? d.template),
      paper: like?.paper ?? d.paper,
      bg: null,
      elements: [],
      ...src,
    };
  }
  function addPage(at = current + 1, src?: Partial<Page>) {
    const next = [...pages];
    next.splice(at, 0, newPage(src));
    commitPages(next);
    setTimeout(() => goTo(at), 60);
  }
  function duplicatePage(i: number) {
    const p = pages[i]!;
    const next = [...pages];
    next.splice(i + 1, 0, {
      ...p,
      id: uid(),
      elements: p.elements.map((e) => ({ ...e, id: uid() })),
      bookmarked: false,
    });
    commitPages(next);
  }
  function deletePage(i: number) {
    if (pages.length <= 1) {
      commitPages([newPage()]);
      return;
    }
    commitPages(pages.filter((_, j) => j !== i));
    toast("Page deleted", { action: { label: "Undo", onClick: doUndo } });
  }
  function movePage(from: number, to: number) {
    if (to < 0 || to >= pages.length || from === to) return;
    const next = [...pages];
    const [p] = next.splice(from, 1);
    next.splice(to, 0, p!);
    commitPages(next);
  }
  /* ---------- Page overview actions ---------- */
  const [overview, setOverview] = useState(false);
  const pageClip = useRef<Page[]>([]);
  const insertAt = useRef<number | null>(null);
  const copyPages = (ids: string[]) => {
    pageClip.current = pages.filter((p) => ids.includes(p.id));
    force((x) => x + 1);
    toast.success(`${ids.length} page${ids.length > 1 ? "s" : ""} copied`);
  };
  const cutPages = (ids: string[]) => {
    pageClip.current = pages.filter((p) => ids.includes(p.id));
    const rest = pages.filter((p) => !ids.includes(p.id));
    commitPages(rest.length ? rest : [newPage()]);
    setCurrent((c) => Math.min(c, Math.max(0, rest.length - 1)));
    toast(`${ids.length} page${ids.length > 1 ? "s" : ""} cut`, {
      action: { label: "Undo", onClick: doUndo },
    });
  };
  const pastePages = (afterId: string | null) => {
    if (!pageClip.current.length) return;
    const at = afterId ? pages.findIndex((p) => p.id === afterId) + 1 : pages.length;
    const copies = pageClip.current.map((p) => ({
      ...p,
      id: uid(),
      notebookId,
      elements: p.elements.map((e) => ({ ...e, id: uid() })),
    }));
    const next = [...pages];
    next.splice(at, 0, ...copies);
    commitPages(next);
    toast.success(`Pasted ${copies.length} page${copies.length > 1 ? "s" : ""}`);
  };
  const rotatePages = (ids: string[]) =>
    commitPages(
      pages.map((p) => {
        if (!ids.includes(p.id)) return p;
        // A quarter turn clockwise: the page swaps its width and height and the ink turns with it.
        const m: [number, number, number, number, number, number] = [0, 1, -1, 0, p.h, 0];
        return {
          ...p,
          w: p.h,
          h: p.w,
          rotation: ((p.rotation ?? 0) + 1) % 4,
          elements: p.elements.map((e) => transform(e, m, Math.PI / 2)),
        };
      }),
    );
  const bookmarkPages = (ids: string[]) => {
    const on = pages.filter((p) => ids.includes(p.id)).some((p) => !p.bookmarked);
    commitPages(pages.map((p) => (ids.includes(p.id) ? { ...p, bookmarked: on } : p)));
    toast.success(on ? "Bookmarked" : "Bookmarks removed");
  };
  const deletePages = (ids: string[]) => {
    const rest = pages.filter((p) => !ids.includes(p.id));
    commitPages(rest.length ? rest : [newPage()]);
    setCurrent((c) => Math.min(c, Math.max(0, rest.length - 1)));
    toast(`${ids.length} page${ids.length > 1 ? "s" : ""} deleted`, {
      action: { label: "Undo", onClick: doUndo },
    });
  };
  const extractPages = async (ids: string[]) => {
    const pick = pages.filter((p) => ids.includes(p.id));
    const id = uid();
    const now = Date.now();
    await store.putNotebook({
      ...nb!,
      id,
      title: `${nb!.title} – pages`,
      createdAt: now,
      updatedAt: now,
      openedAt: now,
      favorite: false,
      trashedAt: null,
      pageCount: pick.length,
      thumb: null,
    });
    await store.putPages(
      pick.map((p, i) => ({
        ...p,
        id: uid(),
        notebookId: id,
        index: i,
        elements: p.elements.map((e) => ({ ...e, id: uid() })),
      })),
    );
    toast.success(`Made a new notebook with ${pick.length} page${pick.length > 1 ? "s" : ""}`);
  };
  const sharePages = (ids: string[]) =>
    void (async () => {
      setBusy("Preparing PDF…");
      try {
        await exportPdf(
          store,
          nb!.title,
          pages.filter((p) => ids.includes(p.id)),
          (d, t) => setBusy(`Preparing PDF… ${d}/${t}`),
        );
      } finally {
        setBusy(null);
      }
    })();

  function patchPage(i: number, patch: Partial<Page>) {
    commitPages(pages.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  }

  function goTo(i: number) {
    const idx = Math.max(0, Math.min(pagesRef.current.length - 1, i));
    turnDir.current = idx > current ? 1 : idx < current ? -1 : 0;
    setCurrent(idx);
    if (layout === "vertical")
      scroller.current
        ?.querySelector(`[data-pid="${pagesRef.current[idx]?.id}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------- Selection actions ---------- */
  const selPage = selection ? pages.find((p) => p.id === selection.pageId) : undefined;
  const selected = selPage ? selPage.elements.filter((e) => selection!.ids.includes(e.id)) : [];
  function deleteSelection() {
    if (!selPage || !selection) return;
    setPageElements(
      selPage.id,
      selPage.elements.filter((e) => !selection.ids.includes(e.id)),
      selPage.elements,
    );
    setSelection(null);
  }
  function copySelection(cut = false) {
    if (!selected.length) return;
    clipboard.current = { elements: selected.map((e) => structuredClone(e)) };
    toast.success(cut ? "Cut" : "Copied");
    if (cut) deleteSelection();
  }
  function paste(target = curPage, at?: { x: number; y: number }) {
    const c = clipboard.current;
    if (!c || !target) return;
    const box = unionBox(c.elements)!;
    const dx = at ? at.x - box.x : 24,
      dy = at ? at.y - box.y : 24;
    const els = c.elements.map((e) => ({ ...transform(e, translate(dx, dy)), id: uid() }));
    setPageElements(target.id, [...target.elements, ...els], target.elements);
    setSelection({ pageId: target.id, ids: els.map((e) => e.id) });
    setTools({ tool: "lasso" });
    clipboard.current = { elements: els.map((e) => structuredClone(e)) };
  }
  function duplicateSelection() {
    if (!selPage) return;
    clipboard.current = { elements: selected.map((e) => structuredClone(e)) };
    paste(selPage);
  }
  function recolorSelection(color: string) {
    if (!selPage || !selection) return;
    setPageElements(
      selPage.id,
      selPage.elements.map((e) =>
        !selection.ids.includes(e.id)
          ? e
          : e.kind === "image"
            ? e
            : e.kind === "shape"
              ? { ...e, color, fill: e.fill ? color : null }
              : { ...e, color },
      ),
      selPage.elements,
    );
  }
  function reorderSelection(front: boolean) {
    if (!selPage || !selection) return;
    const ids = new Set(selection.ids);
    const sel = selPage.elements.filter((e) => ids.has(e.id)),
      rest = selPage.elements.filter((e) => !ids.has(e.id));
    setPageElements(selPage.id, front ? [...rest, ...sel] : [...sel, ...rest], selPage.elements);
  }
  async function saveSelectionAsElement() {
    if (!selected.length) return;
    const box = unionBox(selected)!;
    const els = selected.map((e) => transform(e, translate(-box.x, -box.y)));
    const assets: Record<string, Blob> = {};
    for (const e of els)
      if (e.kind === "image") {
        const b = await store.asset(e.asset);
        if (b) assets[e.asset] = b;
      }
    const name = window.prompt("Name this element", "My element") ?? "";
    if (!name) return;
    const s: SavedElement = {
      id: uid(),
      name,
      createdAt: Date.now(),
      elements: els,
      w: box.w,
      h: box.h,
      assets,
    };
    await store.putSavedElement(s);
    setSaved((v) => [...v, s]);
    toast.success("Saved to Elements");
  }
  async function insertSaved(s: SavedElement) {
    const page = curPage;
    if (!page) return;
    const remap = new Map<string, string>();
    for (const [k, b] of Object.entries(s.assets)) remap.set(k, await store.putAsset(b));
    const scale = Math.min(1, (page.w * 0.6) / Math.max(1, s.w));
    const els = s.elements.map((e) => {
      const m: [number, number, number, number, number, number] = [
        scale,
        0,
        0,
        scale,
        page.w / 2 - (s.w * scale) / 2,
        120,
      ];
      const t = transform(e, m, 0, scale);
      return {
        ...t,
        id: uid(),
        ...(t.kind === "image" ? { asset: remap.get(t.asset) ?? t.asset } : {}),
      } as Element;
    });
    setPageElements(page.id, [...page.elements, ...els], page.elements);
    setSelection({ pageId: page.id, ids: els.map((e) => e.id) });
    setTools({ tool: "lasso" });
  }
  function insertSticker(emoji: string) {
    const page = curPage;
    if (!page) return;
    const el: Element = {
      id: uid(),
      kind: "text",
      x: page.w / 2 - 40,
      y: 140,
      w: 80,
      h: 80,
      rotation: 0,
      text: emoji,
      size: 56,
      color: "#000000",
      font: "sans",
      bold: false,
      italic: false,
      align: "center",
    };
    setPageElements(page.id, [...page.elements, el], page.elements);
    setSelection({ pageId: page.id, ids: [el.id] });
    setTools({ tool: "lasso" });
  }
  async function insertLabel(l: LabelSticker) {
    const page = curPage;
    if (!page) return;
    try {
      const { blob, w, h } = await labelPng(l);
      const asset = await store.putAsset(blob);
      const el: Element = {
        id: uid(),
        kind: "image",
        x: (page.w - w) / 2,
        y: 140,
        w,
        h,
        rotation: 0,
        asset,
      };
      setPageElements(page.id, [...page.elements, el], page.elements);
      setSelection({ pageId: page.id, ids: [el.id] });
      setTools({ tool: "lasso" });
    } catch {
      toast.error("Couldn't add that sticker");
    }
  }
  async function insertImages(files: FileList | File[]) {
    const page = curPage;
    if (!page) return;
    const els: Element[] = [];
    for (const f of Array.from(files)) {
      if (!f.type.startsWith("image/")) continue;
      const { blob, w, h } = await compressImage(f);
      const asset = await store.putAsset(blob);
      const s = Math.min(1, (page.w * 0.7) / w, (page.h * 0.5) / h);
      const ew = w * s,
        eh = h * s;
      els.push({
        id: uid(),
        kind: "image",
        x: (page.w - ew) / 2 + els.length * 20,
        y: 100 + els.length * 20,
        w: ew,
        h: eh,
        rotation: 0,
        asset,
      });
    }
    if (!els.length) return;
    setPageElements(page.id, [...page.elements, ...els], page.elements);
    setSelection({ pageId: page.id, ids: els.map((e) => e.id) });
    setTools({ tool: "lasso" });
  }

  /* ---------- Import / export ---------- */
  async function addPdf(file: File) {
    setBusy("Reading PDF…");
    try {
      const ps = await importPdf(store, file, notebookId, 0, (d, t) =>
        setBusy(`Reading PDF… ${d}/${t} pages`),
      );
      const next = [...pagesRef.current];
      next.splice(insertAt.current ?? current + 1, 0, ...ps);
      insertAt.current = null;
      commitPages(next);
      toast.success(`Added ${ps.length} pages`);
    } catch (e) {
      toast.error(`Couldn't import that PDF. ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }
  async function setBackgroundImage(file: File) {
    const { blob } = await compressImage(file, 1800, 0.8);
    const asset = await store.putAsset(blob);
    if (bgTarget.current === "all")
      commitPages(pages.map((p) => ({ ...p, bg: asset, template: "blank" as TemplateId })));
    else patchPage(current, { bg: asset, template: "blank" });
  }
  async function doExportPdf(which: "all" | "current" | "bookmarked") {
    const list =
      which === "all"
        ? pages
        : which === "current"
          ? curPage
            ? [curPage]
            : []
          : pages.filter((p) => p.bookmarked);
    if (!list.length) {
      toast.error("No pages to export.");
      return;
    }
    setBusy("Preparing PDF…");
    try {
      await persist();
      await exportPdf(store, nb!.title, list, (d, t) => setBusy(`Preparing PDF… ${d}/${t}`));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  /* ---------- Audio ---------- */
  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const rec = uid();
      const start = Date.now();
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const r: Recording = {
          id: rec,
          notebookId,
          name: `Recording ${new Date(start).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`,
          createdAt: start,
          duration: (Date.now() - start) / 1000,
          blob: new Blob(chunks, { type: mr.mimeType }),
        };
        await store.putRecording(r);
        setRecordings((v) => [...v, r]);
        setSidebar("audio");
        toast.success("Recording saved in this notebook", {
          description:
            "Find it under Audio in the side panel. Play it to replay your writing in sync.",
        });
      };
      mr.start(1000);
      setRecording({ rec, start, mr });
    } catch {
      toast.error("Microphone access is needed to record audio.");
    }
  }
  const stopRecording = () => {
    recording?.mr.stop();
    setRecording(null);
  };
  const faded = useMemo(
    () =>
      playback
        ? (e: Element) => e.t?.rec === playback.rec && e.t.at > playback.time * 1000
        : undefined,
    [playback],
  );

  /* ---------- Keyboard, paste, zoom gestures ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement;
      if (tgt.closest("input, textarea, [contenteditable]")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          doRedo();
        } else {
          doUndo();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        doRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === "c") {
        copySelection();
        return;
      }
      if (mod && e.key.toLowerCase() === "x") {
        copySelection(true);
        return;
      }
      if (mod && e.key.toLowerCase() === "v" && clipboard.current) {
        paste();
        return;
      }
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicateSelection();
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selection) {
        deleteSelection();
        return;
      }
      if (e.key === "Escape") {
        setSelection(null);
        if (presenting) setPresenting(false);
        if (focus) setFocus(false);
        else if (readOnly) setReadOnly(false);
        return;
      }
      if (mod && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        zoomBy(1.15);
        return;
      }
      if (mod && e.key === "-") {
        e.preventDefault();
        zoomBy(1 / 1.15);
        return;
      }
      if (mod) return;
      const map: Record<string, ToolState["tool"]> = {
        p: "pen",
        h: "highlighter",
        e: "eraser",
        l: "lasso",
        s: "shape",
        t: "text",
        k: "tape",
        x: "laser",
        " ": "hand",
      };
      const tool = map[e.key.toLowerCase()];
      if (tool && !readOnly) {
        if (e.key === " ") e.preventDefault();
        setTools({ tool });
      }
      if (e.key === "ArrowRight" || e.key === "PageDown") goTo(current + 1);
      if (e.key === "ArrowLeft" || e.key === "PageUp") goTo(current - 1);
    };
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith("image/"),
      );
      if (files.length) {
        e.preventDefault();
        void insertImages(files);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
    };
  });
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // Trackpad pinch / Ctrl+wheel: like the finger pinch, the column is scaled on the GPU while
    // the gesture runs, and the real zoom is applied once, a moment after it stops.
    let wz: { z: number; s: number; x: number; y: number; t: number } | null = null;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const inner = content.current;
      if (!wz) {
        wz = { z: zoomRef.current, s: 1, x: e.clientX, y: e.clientY, t: 0 };
        if (inner) {
          const r = inner.getBoundingClientRect();
          inner.style.transformOrigin = `${e.clientX - r.left}px ${e.clientY - r.top}px`;
          inner.style.willChange = "transform";
        }
      }
      const w = wz;
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      w.s = Math.max(0.25 / w.z, Math.min(4 / w.z, w.s * Math.exp(-dy * 0.0055)));
      if (inner) inner.style.transform = `scale(${w.s})`;
      window.clearTimeout(w.t);
      w.t = window.setTimeout(() => {
        wz = null;
        const nz = snapZoom(Math.max(0.25, Math.min(4, w.z * w.s)));
        captureAnchor(w.x, w.y, w.x, w.y, true);
        if (Math.abs(nz - zoomRef.current) < 0.002) {
          anchor.current = null;
          if (inner)
            inner.style.transform = inner.style.transformOrigin = inner.style.willChange = "";
          return;
        }
        setZoom(nz);
      }, 140);
    };
    // Pinch is done with a GPU transform on the page column while the fingers move, so it stays
    // smooth even on long PDFs; the real zoom is set once when the fingers lift, anchored at the
    // point between them.
    let pinch: {
      d: number;
      z: number;
      sx: number;
      sy: number;
      mx: number;
      my: number;
      s: number;
    } | null = null;
    // Fingers only: the Apple Pencil also reports as a touch on iPad and must never pinch or scroll.
    const fingers = (t: TouchList) =>
      Array.from(t).filter((x) => (x as Touch & { touchType?: string }).touchType !== "stylus");
    const dist = (t: Touch[]) =>
      Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
    const endPinch = () => {
      if (!pinch) return;
      const p = pinch;
      pinch = null;
      const inner = content.current;
      const nz = snapZoom(Math.max(0.25, Math.min(4, p.z * p.s)));
      captureAnchor(p.sx, p.sy, p.mx, p.my, true);
      if (Math.abs(nz - zoomRef.current) < 0.002) {
        if (inner) {
          inner.style.transform = "";
          inner.style.transformOrigin = "";
        }
        const pan = anchor.current;
        anchor.current = null;
        if (pan) {
          el.scrollLeft -= p.mx - p.sx;
          el.scrollTop -= p.my - p.sy;
        }
        return;
      }
      setZoom(nz);
    };
    const ts = (e: TouchEvent) => {
      const f = fingers(e.touches);
      if (f.length === 2 && !penRecently()) {
        const mx = (f[0]!.clientX + f[1]!.clientX) / 2,
          my = (f[0]!.clientY + f[1]!.clientY) / 2;
        pinch = { d: dist(f), z: zoomRef.current, sx: mx, sy: my, mx, my, s: 1 };
        const inner = content.current;
        if (inner) {
          const r = inner.getBoundingClientRect();
          inner.style.transformOrigin = `${mx - r.left}px ${my - r.top}px`;
          inner.style.willChange = "transform";
        }
      }
    };
    const tm = (e: TouchEvent) => {
      const f = fingers(e.touches);
      if (penRecently()) {
        if (pinch) {
          if (content.current) content.current.style.transform = "";
          pinch = null;
        }
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (!pinch || f.length !== 2) return;
      e.preventDefault();
      pinch.mx = (f[0]!.clientX + f[1]!.clientX) / 2;
      pinch.my = (f[0]!.clientY + f[1]!.clientY) / 2;
      const raw = dist(f) / pinch.d;
      // Dead-zone: a two-finger scroll that barely changes the finger gap stays a pure pan,
      // so the page doesn't wobble in and out while you move it.
      const s =
        Math.abs(raw - 1) < 0.035 && Math.abs(pinch.s - 1) < 0.035
          ? 1
          : Math.max(0.25 / pinch.z, Math.min(4 / pinch.z, raw));
      pinch.s = s;
      const inner = content.current;
      if (inner)
        inner.style.transform = `translate3d(${pinch.mx - pinch.sx}px, ${pinch.my - pinch.sy}px, 0) scale(${s})`;
    };
    const te = (e: TouchEvent) => {
      if (fingers(e.touches).length < 2) endPinch();
      if (!e.touches.length) activeTouches.clear();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("touchstart", ts, { passive: true });
    el.addEventListener("touchmove", tm, { passive: false });
    el.addEventListener("touchend", te);
    el.addEventListener("touchcancel", te);
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("touchstart", ts);
      el.removeEventListener("touchmove", tm);
      el.removeEventListener("touchend", te);
      el.removeEventListener("touchcancel", te);
    };
  }, [loaded]);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  // Optional: toolbars fade away when the screen hasn't been touched for a moment.
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef<number | null>(null);
  const wake = useCallback(() => {
    setIdle(false);
    if (idleTimer.current) window.clearTimeout(idleTimer.current);
    if (!autoHideRef.current) return;
    idleTimer.current = window.setTimeout(() => setIdle(true), 2600);
  }, []);
  const autoHideRef = useRef(tools.autoHide);
  autoHideRef.current = tools.autoHide && !tray && !sidebar;
  useEffect(() => {
    wake();
    return () => {
      if (idleTimer.current) window.clearTimeout(idleTimer.current);
    };
  }, [tools.autoHide, tray, sidebar, wake]);
  // After a zoom, scroll so the same spot of the same page sits under the fingers / cursor.
  useLayoutEffect(() => {
    const el = scroller.current;
    const a = anchor.current;
    const inner = content.current;
    if (a?.clearTransform && inner) {
      inner.style.transform = "";
      inner.style.transformOrigin = "";
      inner.style.willChange = "";
    }
    if (!el || !a) return;
    anchor.current = null;
    const pageEl = el.querySelector<HTMLElement>(`[data-pid="${a.pid}"]`);
    if (!pageEl) return;
    const r = pageEl.getBoundingClientRect();
    el.scrollLeft += r.left + a.fx * r.width - a.tx;
    el.scrollTop += r.top + a.fy * r.height - a.ty;
  }, [zoom]);
  // Sideways movement only exists when a page is wider than the screen. When every page fits,
  // the column is locked horizontally so vertical reading never drifts left or right.
  const [fitsX, setFitsX] = useState(true);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const check = () => {
      const pw = Math.max(1, ...pagesRef.current.map((x) => x.w));
      const pad = el.clientWidth < 768 ? 12 : 32;
      const fits = pw * zoomRef.current + pad <= el.clientWidth + 1;
      setFitsX(fits);
      if (fits && el.scrollLeft !== 0) el.scrollLeft = 0;
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [zoom, loaded, pages.length]);
  // Zoomed in: once a one-finger scroll shows its direction, the other axis is held still for
  // the rest of that scroll (including its glide), like a native PDF reader.
  useEffect(() => {
    const el = scroller.current;
    if (!el || fitsX) return;
    let start: { x: number; y: number; left: number; top: number } | null = null;
    let lock: null | "x" | "y" = null;
    let hold = { left: 0, top: 0 };
    let release = 0;
    const ts = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        start = null;
        lock = null;
        return;
      }
      const t = e.touches[0]!;
      start = { x: t.clientX, y: t.clientY, left: el.scrollLeft, top: el.scrollTop };
      lock = null;
      window.clearTimeout(release);
    };
    const tm = (e: TouchEvent) => {
      if (!start || lock || e.touches.length !== 1) return;
      const t = e.touches[0]!;
      const dx = Math.abs(t.clientX - start.x),
        dy = Math.abs(t.clientY - start.y);
      if (dx + dy < 10) return;
      if (dy > dx * 1.8) lock = "y";
      else if (dx > dy * 1.8) lock = "x";
      else start = null; // a real diagonal pan: leave it free
      hold = { left: start?.left ?? el.scrollLeft, top: start?.top ?? el.scrollTop };
    };
    const onScroll = () => {
      if (!lock) return;
      if (lock === "y" && el.scrollLeft !== hold.left) el.scrollLeft = hold.left;
      if (lock === "x" && el.scrollTop !== hold.top) el.scrollTop = hold.top;
      window.clearTimeout(release);
      release = window.setTimeout(() => {
        if (!start) lock = null;
      }, 140);
    };
    const te = (e: TouchEvent) => {
      if (e.touches.length) return;
      start = null;
      window.clearTimeout(release);
      release = window.setTimeout(() => (lock = null), 140);
    };
    el.addEventListener("touchstart", ts, { passive: true });
    el.addEventListener("touchmove", tm, { passive: true });
    el.addEventListener("touchend", te, { passive: true });
    el.addEventListener("touchcancel", te, { passive: true });
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(release);
      el.removeEventListener("touchstart", ts);
      el.removeEventListener("touchmove", tm);
      el.removeEventListener("touchend", te);
      el.removeEventListener("touchcancel", te);
      el.removeEventListener("scroll", onScroll);
    };
  }, [fitsX, loaded]);
  // Opening zoom: on phones show the whole first page; on larger screens fit its width.
  // Measured after the scroller exists (it isn't rendered while the notebook loads).
  const fittedOnOpen = useRef(false);
  useLayoutEffect(() => {
    if (!loaded || fittedOnOpen.current) return;
    const el = scroller.current;
    if (!el) return;
    fittedOnOpen.current = true;
    const first = pagesRef.current[0];
    const pw = first?.w ?? 794;
    const ph = first?.h ?? 1123;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (w < 768) setZoom(Math.max(0.2, Math.min((w - 16) / pw, (h - 24) / ph)));
    else setZoom(Math.min(1.25, Math.max(0.3, (w - 32) / pw)));
  }, [loaded]);
  // Reopen exactly where the reader left off: same page, same spot on that page.
  const restored = useRef(false);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const currentRef = useRef(current);
  currentRef.current = current;
  const rememberPosition = useCallback(() => {
    if (!restored.current) return;
    const ps = pagesRef.current;
    if (scroller.current && !scroller.current.isConnected) return;
    if (!ps.length) return;
    const el = scroller.current;
    let i = currentRef.current;
    let f = 0;
    if (el && layoutRef.current === "vertical") {
      const top = el.getBoundingClientRect().top;
      const nodes = Array.from(el.querySelectorAll<HTMLElement>("[data-pid]"));
      for (const n of nodes) {
        const r = n.getBoundingClientRect();
        if (r.bottom > top + 1) {
          const k = ps.findIndex((x) => x.id === n.dataset["pid"]);
          if (k >= 0) {
            i = k;
            f = Math.max(0, Math.min(1, (top - r.top) / Math.max(1, r.height)));
          }
          break;
        }
      }
    }
    const page = ps[Math.max(0, Math.min(ps.length - 1, i))];
    if (page) saveGraphitePosition(notebookId, { pid: page.id, i, f });
  }, [notebookId]);
  useEffect(() => {
    if (!loaded || restored.current) return;
    const saved = readGraphitePosition(notebookId);
    const ps = pagesRef.current;
    const byId = saved ? ps.findIndex((x) => x.id === saved.pid) : -1;
    const i = saved ? (byId >= 0 ? byId : Math.min(saved.i, ps.length - 1)) : 0;
    if (!saved || (i <= 0 && !saved.f)) {
      restored.current = true;
      return;
    }
    // Two frames: let the opening zoom lay the pages out before scrolling to the spot.
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => {
        setCurrent(i);
        const el = scroller.current;
        const node = el?.querySelector<HTMLElement>(`[data-pid="${ps[i]?.id}"]`);
        if (el && node && layoutRef.current === "vertical") {
          const r = node.getBoundingClientRect();
          el.scrollTop += r.top - el.getBoundingClientRect().top + (saved.f || 0) * r.height;
        }
        restored.current = true;
      });
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [loaded, notebookId]);
  useEffect(() => {
    if (!loaded) return;
    const el = scroller.current;
    let t = 0;
    const later = () => {
      window.clearTimeout(t);
      t = window.setTimeout(rememberPosition, 250);
    };
    const now = () => rememberPosition();
    const onVis = () => document.visibilityState === "hidden" && now();
    el?.addEventListener("scroll", later, { passive: true });
    window.addEventListener("pagehide", now);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearTimeout(t);
      now();
      el?.removeEventListener("scroll", later);
      window.removeEventListener("pagehide", now);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loaded, rememberPosition]);
  useEffect(() => {
    if (loaded) rememberPosition();
  }, [current, layout, loaded, rememberPosition]);

  const fitWidth = () => {
    setZoom(fitWidthZoom());
    if (scroller.current) scroller.current.scrollLeft = 0;
  };
  const fitPage = () => {
    const el = scroller.current;
    if (!el || !curPage) return;
    setZoom(Math.min((el.clientWidth - 32) / curPage.w, (el.clientHeight - 32) / curPage.h));
  };

  // Opening/closing the side panel changes the space for the page: refit so
  // the page never sits underneath or behind the panel.
  const sidebarOpen = !!sidebar;
  const firstSidebar = useRef(true);
  useEffect(() => {
    if (firstSidebar.current) {
      firstSidebar.current = false;
      return;
    }
    if (mobile) return;
    const id = window.setTimeout(() => {
      const el = scroller.current;
      if (!el || !curPage) return;
      const fit = (el.clientWidth - 32) / curPage.w;
      setZoom((z) =>
        z * curPage.w > el.clientWidth - 16 || !sidebarOpen ? Math.max(0.25, fit) : z,
      );
      el.scrollLeft = 0;
    }, 320);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sidebarOpen]);

  useEffect(() => {
    if (!presenting) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      return;
    }
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    const exit = () => {
      if (!document.fullscreenElement) setPresenting(false);
    };
    document.addEventListener("fullscreenchange", exit);
    return () => document.removeEventListener("fullscreenchange", exit);
  }, [presenting]);

  if (!nb || !loaded)
    return (
      <div className="grid min-h-[70vh] place-items-center text-muted-foreground">
        Opening notebook…
      </div>
    );

  const shownPages = layout === "vertical" ? pages : pages.slice(current, current + 1);
  const bookmarkedPages = pages
    .map((p, i) => ({ p, i }))
    .filter((x) => x.p.bookmarked || x.p.title);

  const pageProps = (p: Page) => ({
    page: p,
    zoom,
    drawZoom: settledZoom,
    visible: layout === "horizontal" || visible.has(p.id),
    images,
    bg: bgs.get(bgKey(p) ?? "") ?? null,
    tools: presenting ? { ...tools, tool: "laser" as const } : tools,
    readOnly,
    faded,
    selection: selection?.pageId === p.id ? selection.ids : [],
    editingText: editing?.pageId === p.id ? editing.id : null,
    recording: recording ? { rec: recording.rec, start: recording.start } : null,
    onSelect: (pageId: string, ids: string[]) => setSelection(ids.length ? { pageId, ids } : null),
    onChange: setPageElements,
    onEditText: (pageId: string, id: string | null) => setEditing(id ? { pageId, id } : null),
    onPen: () => {
      if (tools.fingerDraw) {
        setTools({ fingerDraw: false });
        toast("Stylus detected — fingers now scroll and zoom. Change this in Settings.", {
          duration: 3500,
        });
      }
    },
    onFocus: (pageId: string) => {
      const i = pagesRef.current.findIndex((x) => x.id === pageId);
      if (i >= 0 && i !== current) setCurrent(i);
    },
    renderSelectionMenu: (box: Box) => (
      <SelectionMenu
        count={selection?.ids.length ?? 0}
        onColor={recolorSelection}
        onCopy={() => copySelection()}
        onCut={() => copySelection(true)}
        onDuplicate={duplicateSelection}
        onDelete={deleteSelection}
        onFront={() => reorderSelection(true)}
        onBack={() => reorderSelection(false)}
        onSave={() => void saveSelectionAsElement()}
        onDone={() => setSelection(null)}
        boxW={box.w}
      />
    ),
  });

  return (
    <div
      onPointerDownCapture={(e) => {
        wake();
        if (bare && e.pointerType !== "pen") showPeek();
      }}
      onPointerMoveCapture={(e) => {
        if (e.pointerType === "mouse") wake();
      }}
      onKeyDownCapture={wake}
      className={cn(
        "fixed inset-0 z-50 flex flex-col bg-[#e9f1f1] dark:bg-[#0b1516]",
        presenting && "bg-black",
        idle && "graphite-idle",
        bare && "graphite-bare",
      )}
    >
      {bare && (
        <div
          className={cn(
            "fixed right-3 top-[calc(env(safe-area-inset-top)+10px)] z-[60] transition-all duration-300",
            peek ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0",
          )}
        >
          <div className="flex items-center gap-1.5 rounded-full border bg-card/90 p-1 pl-3 text-xs font-semibold text-muted-foreground shadow-lg backdrop-blur-md animate-in fade-in zoom-in-95">
            {readOnly ? <Lock className="h-3.5 w-3.5" /> : <Focus className="h-3.5 w-3.5" />}
            {readOnly ? "Reading" : "Focus"}
            <button
              className="rounded-full bg-primary px-3 py-1.5 text-primary-foreground transition-transform active:scale-95"
              onClick={() => {
                setFocus(false);
                setReadOnly(false);
              }}
            >
              {readOnly ? "Edit" : "Exit"}
            </button>
          </div>
        </div>
      )}
      {/* Top bar */}
      {!presenting && (
        <header
          className={cn(
            // Same surface as the tool bar: one rounded, softly shadowed card language for both.
            "graphite-chrome graphite-bar flex h-12 shrink-0 items-center gap-0.5 rounded-2xl border bg-card/95 px-1 shadow-sm backdrop-blur sm:gap-1 sm:px-1.5",
            mobile
              ? "mx-2 mt-[calc(env(safe-area-inset-top)+6px)] mb-1 animate-in fade-in slide-in-from-top-2 duration-300"
              : "order-last mx-auto mb-[calc(env(safe-area-inset-bottom)+8px)] mt-0.5 w-[min(100%-1rem,72rem)] animate-in fade-in slide-in-from-bottom-2 duration-300",
          )}
        >
          <Button
            size="icon"
            variant="ghost"
            onClick={() => {
              setSelection(null);
              onClose();
            }}
            aria-label="Back to library"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <Button
            size="icon"
            variant={sidebar ? "secondary" : "ghost"}
            onClick={() => setSidebar((s) => (s ? null : "pages"))}
            aria-label="Pages"
          >
            <PanelLeft className="h-5 w-5" />
          </Button>
          <input
            className={cn(
              "w-24 min-w-0 flex-1 truncate bg-transparent px-1 font-display text-lg text-primary outline-none transition-colors focus:bg-secondary sm:w-56 sm:flex-none",
              mobile ? "rounded" : "h-9 rounded-full bg-secondary/70 px-4 text-center",
            )}
            value={nb.title}
            onChange={(e) => setNb({ ...nb, title: e.target.value })}
            onBlur={() =>
              void store.putNotebook({
                ...nb,
                title: nb.title.trim() || "Untitled",
                updatedAt: Date.now(),
              })
            }
            aria-label="Notebook title"
          />
          <div className="graphite-strip no-scrollbar ml-auto flex min-w-0 items-center gap-0.5 overflow-x-auto overflow-y-hidden">
            <Button
              size="icon"
              variant="ghost"
              onClick={() => {
                setSidebar(null);
                setFocus(true);
              }}
              aria-label="Focus mode"
              title="Focus mode: only the page, with your tool"
            >
              <Focus className="h-5 w-5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              disabled={!undo.current.length}
              onClick={doUndo}
              aria-label="Undo"
            >
              <Undo2 className="h-5 w-5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              disabled={!redo.current.length}
              onClick={doRedo}
              aria-label="Redo"
            >
              <Redo2 className="h-5 w-5" />
            </Button>
            <Button
              size="icon"
              className="hidden md:inline-flex"
              variant={sidebar === "search" ? "secondary" : "ghost"}
              onClick={() => setSidebar((s) => (s === "search" ? null : "search"))}
              aria-label="Search"
            >
              <Search className="h-5 w-5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="hidden md:inline-flex"
              onClick={() => curPage && patchPage(current, { bookmarked: !curPage.bookmarked })}
              aria-label="Bookmark page"
            >
              {curPage?.bookmarked ? (
                <BookmarkCheck className="h-5 w-5 text-accent" />
              ) : (
                <Bookmark className="h-5 w-5" />
              )}
            </Button>
            {recording ? (
              <Button size="sm" variant="destructive" onClick={stopRecording} className="gap-1">
                <StopCircle className="h-4 w-4" />
                <RecTimer start={recording.start} />
              </Button>
            ) : (
              <Button
                size="icon"
                variant="ghost"
                className="hidden md:inline-flex"
                onClick={() => void startRecording()}
                aria-label="Record audio"
              >
                <Mic className="h-5 w-5" />
              </Button>
            )}
            <Button
              size="icon"
              variant="ghost"
              className="hidden md:inline-flex"
              onClick={() => addPage()}
              aria-label="Add page"
            >
              <Plus className="h-5 w-5" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" aria-label="More">
                  <MoreHorizontal className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-[75vh] w-64 overflow-y-auto">
                <DropdownMenuLabel>
                  Page {current + 1} of {pages.length}
                </DropdownMenuLabel>
                <div className="grid grid-cols-4 gap-1 px-1 pb-1 md:hidden">
                  {(
                    [
                      [Search, "Search", () => setSidebar("search")],
                      [
                        curPage?.bookmarked ? BookmarkCheck : Bookmark,
                        curPage?.bookmarked ? "Marked" : "Mark",
                        () => curPage && patchPage(current, { bookmarked: !curPage.bookmarked }),
                      ],
                      [Mic, "Record", () => void startRecording()],
                      [Plus, "Page", () => addPage(current + 1)],
                    ] as const
                  ).map(([I, l, go]) => (
                    <DropdownMenuItem
                      key={l}
                      onClick={go}
                      className="flex-col gap-1 rounded-xl py-2 text-[11px] font-semibold"
                    >
                      <I className="h-5 w-5" />
                      {l}
                    </DropdownMenuItem>
                  ))}
                </div>
                <DropdownMenuSeparator className="md:hidden" />
                <DropdownMenuItem onClick={() => addPage(current)}>
                  <Plus /> Add page before
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => addPage(current + 1)}>
                  <Plus /> Add page after
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setPageDialog({ scope: "this" })}>
                  <LayoutGrid /> Change template…
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => duplicatePage(current)}>
                  <Copy /> Duplicate page
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    const t = window.prompt(
                      "Page title (shows in the outline)",
                      curPage?.title ?? "",
                    );
                    if (t !== null) patchPage(current, { title: t.trim() });
                  }}
                >
                  <Type /> Rename page
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    bgTarget.current = "this";
                    bgInput.current?.click();
                  }}
                >
                  <FileImage /> Image as page background…
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => curPage && setPageElements(curPage.id, [], curPage.elements)}
                >
                  <Eraser /> Clear page
                </DropdownMenuItem>
                <DropdownMenuItem className="text-destructive" onClick={() => deletePage(current)}>
                  <Trash2 /> Delete page
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => pdfInput.current?.click()}>
                  <FileText /> Insert PDF pages…
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => imgInput.current?.click()}>
                  <ImagePlus /> Insert image…
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    curPage &&
                    setPageElements(
                      curPage.id,
                      curPage.elements.map((e) =>
                        e.kind === "tape" ? { ...e, revealed: true } : e,
                      ),
                      curPage.elements,
                    )
                  }
                >
                  <Eye /> Reveal all tape
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    curPage &&
                    setPageElements(
                      curPage.id,
                      curPage.elements.map((e) =>
                        e.kind === "tape" ? { ...e, revealed: false } : e,
                      ),
                      curPage.elements,
                    )
                  }
                >
                  <EyeOff /> Hide all tape
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void doExportPdf("all")}>
                  <Download /> Export notebook as PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void doExportPdf("current")}>
                  <Download /> Export this page as PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void doExportPdf("bookmarked")}>
                  <Download /> Export bookmarked pages
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => curPage && void exportPng(store, nb.title, curPage)}
                >
                  <FileImage /> Export page as image
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => void persist().then(() => exportBackup(store, [nb.id]))}
                >
                  <Save /> Share as Graphite file
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setPresenting(true)}>
                  <Presentation /> Presentation mode
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    setSidebar(null);
                    setFocus(true);
                  }}
                >
                  <Focus /> Focus mode — only the page
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setReadOnly((r) => !r)}>
                  {readOnly ? <Unlock /> : <Lock />}{" "}
                  {readOnly ? "Turn off read-only" : "Read-only mode"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <SettingsPopover
              tools={tools}
              setTools={setTools}
              layout={layout}
              setLayout={setLayout}
              onAllTemplate={() => setPageDialog({ scope: "all" })}
              onAllBg={() => {
                bgTarget.current = "all";
                bgInput.current?.click();
              }}
            />
          </div>
        </header>
      )}

      {/* Toolbar */}
      {!presenting && !readOnly && !mobile && (
        <div className="graphite-chrome order-[9] shrink-0">
          <Toolbar
            mobile={mobile}
            tray={tray}
            setTray={setTray}
            dim={inking}
            tools={tools}
            setTools={setTools}
            onImage={() => imgInput.current?.click()}
            onSticker={insertSticker}
            onLabel={(l) => void insertLabel(l)}
            onElements={() => setSidebar((s) => (s === "elements" ? null : "elements"))}
            canPaste={!!clipboard.current}
            onPaste={() => paste()}
          />
        </div>
      )}
      {false && (
        <div className="flex items-center justify-center gap-2 border-b bg-secondary py-1.5 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5" /> Read-only — tap tape to reveal it.{" "}
          <button className="font-semibold text-accent" onClick={() => setReadOnly(false)}>
            Edit
          </button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        {sidebar && !presenting && (
          <button
            aria-label="Close panel"
            className="absolute inset-0 z-20 bg-black/40 animate-in fade-in duration-200 md:hidden"
            onClick={() => setSidebar(null)}
          />
        )}
        {sidebar && !presenting && (
          <aside className="absolute inset-y-0 left-0 z-30 flex w-[86vw] max-w-80 shrink-0 flex-col overflow-hidden border-r bg-card shadow-2xl animate-in slide-in-from-left duration-300 md:relative md:z-auto md:w-80 md:shadow-none">
            <div className="flex items-center gap-1 border-b p-2">
              <div className="grid min-w-0 flex-1 grid-cols-5 gap-0.5 rounded-xl bg-secondary/70 p-1">
                {(
                  [
                    ["pages", LayoutGrid, "Pages"],
                    ["outline", Bookmark, "Marks"],
                    ["search", Search, "Search"],
                    ["audio", Mic, "Audio"],
                    ["elements", Sticker, "Stickers"],
                  ] as const
                ).map(([t, I, l]) => (
                  <button
                    key={t}
                    onClick={() => setSidebar(t)}
                    title={l}
                    className={cn(
                      "flex min-w-0 flex-col items-center gap-0.5 rounded-lg px-0.5 py-1.5 text-[10px] font-semibold transition-all duration-200",
                      sidebar === t
                        ? "bg-card text-primary shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <I className="h-4 w-4" />
                    <span className="w-full truncate text-center">{l}</span>
                  </button>
                ))}
              </div>
              <button
                onClick={() => setSidebar(null)}
                aria-label="Close"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {sidebar === "pages" && (
                <PageList
                  store={store}
                  pages={pages}
                  current={current}
                  images={images}
                  onGo={goTo}
                  onMove={movePage}
                  onDuplicate={duplicatePage}
                  onDelete={deletePage}
                  onBookmark={(i) => patchPage(i, { bookmarked: !pages[i]!.bookmarked })}
                  onAdd={() => addPage(pages.length)}
                />
              )}
              {sidebar === "outline" &&
                (bookmarkedPages.length ? (
                  bookmarkedPages.map(({ p, i }) => (
                    <button
                      key={p.id}
                      onClick={() => goTo(i)}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-secondary"
                    >
                      {p.bookmarked ? (
                        <BookmarkCheck className="h-4 w-4 shrink-0 text-accent" />
                      ) : (
                        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                      <span className="truncate">{p.title || `Page ${i + 1}`}</span>
                      <span className="ml-auto text-xs text-muted-foreground">{i + 1}</span>
                    </button>
                  ))
                ) : (
                  <p className="p-2 text-sm text-muted-foreground">
                    Bookmark or rename pages to build an outline.
                  </p>
                ))}
              {sidebar === "search" && <SearchPanel pages={pages} onGo={goTo} />}
              {sidebar === "audio" && (
                <AudioPanel
                  recordings={recordings}
                  recording={!!recording}
                  onStart={() => void startRecording()}
                  onStop={stopRecording}
                  onPlayback={setPlayback}
                  onDelete={async (id) => {
                    await store.deleteRecording(id);
                    setRecordings((v) => v.filter((r) => r.id !== id));
                  }}
                  onRename={async (r, name) => {
                    const n = { ...r, name };
                    await store.putRecording(n);
                    setRecordings((v) => v.map((x) => (x.id === r.id ? n : x)));
                  }}
                />
              )}
              {sidebar === "elements" && (
                <ElementsPanel
                  saved={saved}
                  onInsert={(s) => void insertSaved(s)}
                  onSticker={insertSticker}
                  onLabel={(l) => void insertLabel(l)}
                  onDelete={async (id) => {
                    await store.deleteSavedElement(id);
                    setSaved((v) => v.filter((s) => s.id !== id));
                  }}
                />
              )}
            </div>
          </aside>
        )}

        <div
          ref={scroller}
          data-graphite-scroller
          onTouchStart={(e) => {
            if (layout !== "horizontal" || e.touches.length !== 1) {
              swipe.current = null;
              return;
            }
            const t = e.touches[0]!;
            swipe.current = { x: t.clientX, y: t.clientY, t: Date.now() };
          }}
          onTouchEnd={(e) => {
            const s0 = swipe.current;
            swipe.current = null;
            const el = scroller.current;
            if (
              !s0 ||
              !el ||
              layout !== "horizontal" ||
              (tools.fingerDraw && tools.tool !== "hand")
            )
              return;
            const t = e.changedTouches[0]!;
            const dx = t.clientX - s0.x,
              dy = t.clientY - s0.y;
            const atEdge =
              el.scrollWidth <= el.clientWidth + 2 ||
              (dx < 0 ? el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 : el.scrollLeft <= 2);
            if (
              atEdge &&
              Math.abs(dx) > 70 &&
              Math.abs(dx) > Math.abs(dy) * 1.6 &&
              Date.now() - s0.t < 600
            )
              goTo(current + (dx < 0 ? 1 : -1));
          }}
          onPointerDownCapture={(e) => {
            if (tray) setTray(false);
            if (
              mobile &&
              (e.target as HTMLElement).tagName === "CANVAS" &&
              (e.pointerType === "pen" || tools.fingerDraw)
            )
              setInking(true);
          }}
          onPointerUpCapture={() => setInking(false)}
          onPointerCancelCapture={() => setInking(false)}
          className={cn(
            "relative min-w-0 flex-1 overflow-auto overscroll-contain [-webkit-overflow-scrolling:touch] [scroll-behavior:auto]",
            fitsX && !presenting && "overflow-x-hidden [touch-action:pan-y]",
            presenting && "grid place-items-center",
          )}
        >
          <div
            ref={content}
            className={cn(
              "flex min-w-fit flex-col items-center gap-5 px-4 py-5",
              mobile && "gap-4 px-1.5 pb-32 pt-3",
            )}
            style={{ width: "max-content", minWidth: "100%" }}
          >
            {shownPages.map((p) => {
              const i = pages.indexOf(p);
              const paged = layout === "horizontal";
              return (
                <div
                  key={p.id}
                  data-pid={p.id}
                  className={cn(
                    "relative",
                    paged && "animate-in fade-in duration-300 ease-out motion-reduce:animate-none",
                    paged && turnDir.current > 0 && "slide-in-from-right-12",
                    paged && turnDir.current < 0 && "slide-in-from-left-12",
                  )}
                  style={
                    paged
                      ? { willChange: "transform, opacity" }
                      : {
                          contentVisibility: "auto",
                          containIntrinsicSize: `${p.w * zoom}px ${p.h * zoom}px`,
                        }
                  }
                >
                  <PageCanvas {...pageProps(p)} />
                  {!presenting && !bare && (
                    <span className="pointer-events-none absolute -bottom-4 right-0 text-[10px] text-muted-foreground">
                      {p.bookmarked && "★ "}
                      {i + 1} / {pages.length}
                    </span>
                  )}
                </div>
              );
            })}
            {layout === "vertical" && !presenting && !readOnly && (
              <button
                onClick={() => addPage(pages.length)}
                className="mb-10 flex items-center gap-2 rounded-full border border-dashed border-primary/40 px-4 py-2 text-sm font-semibold text-primary hover:bg-secondary"
              >
                <Plus className="h-4 w-4" /> Add page
              </button>
            )}
          </div>
        </div>
        {!presenting && <ApothecaryPills mobile={mobile} hidden={inking} />}
        {!presenting && (
          <div
            className={cn(
              "graphite-chrome absolute z-20 flex items-center rounded-full border bg-card/90 text-xs shadow-lg backdrop-blur transition-all duration-300 animate-in fade-in zoom-in-95",
              mobile ? "right-2 top-2" : "bottom-3 left-3",
              inking && "pointer-events-none opacity-0",
            )}
          >
            <button
              className="grid h-9 w-9 place-items-center rounded-full text-primary transition-transform active:scale-90"
              onClick={() => setOverview(true)}
              aria-label="Page overview"
              title="Page overview"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <span className="h-5 w-px bg-border" />
            <button
              className="grid h-9 w-8 place-items-center disabled:opacity-30"
              disabled={current === 0}
              onClick={() => goTo(current - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              className="px-1 font-semibold tabular-nums"
              onClick={() => setOverview(true)}
              aria-label="All pages"
            >
              {current + 1}
              <span className="font-normal text-muted-foreground"> of {pages.length}</span>
            </button>
            <button
              className="grid h-9 w-8 place-items-center disabled:opacity-30"
              disabled={current >= pages.length - 1}
              onClick={() => goTo(current + 1)}
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="h-5 w-px bg-border" />
            <button
              className="flex h-9 items-center gap-1 px-2.5 font-semibold tabular-nums"
              onClick={fitWidth}
              aria-label="Fit page width"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              {Math.round(zoom * 100)}%
            </button>
            {!mobile && (
              <>
                <button
                  className="grid h-9 w-8 place-items-center"
                  onClick={() => zoomBy(1 / 1.2)}
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  className="grid h-9 w-8 place-items-center"
                  onClick={() => zoomBy(1.2)}
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button className="h-9 rounded-r-full pl-1 pr-3 font-semibold" onClick={fitPage}>
                  Fit page
                </button>
              </>
            )}
          </div>
        )}
        {mobile && !presenting && !readOnly && !sidebar && (
          <Toolbar
            mobile={mobile}
            tray={tray}
            setTray={setTray}
            dim={inking}
            tools={tools}
            setTools={setTools}
            onImage={() => imgInput.current?.click()}
            onSticker={insertSticker}
            onLabel={(l) => void insertLabel(l)}
            onElements={() => setSidebar((s) => (s === "elements" ? null : "elements"))}
            canPaste={!!clipboard.current}
            onPaste={() => paste()}
          />
        )}
      </div>

      {/* Footer: page nav + zoom */}
      <footer
        className={cn(
          "flex h-10 shrink-0 items-center gap-1 border-t bg-card px-2 text-xs",
          !presenting && "hidden",
          presenting && "absolute inset-x-0 bottom-0 border-0 bg-black/50 text-white",
        )}
      >
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          disabled={current === 0}
          onClick={() => goTo(current - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="min-w-16 text-center tabular-nums">
          {current + 1} / {pages.length}
        </span>
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          disabled={current >= pages.length - 1}
          onClick={() => goTo(current + 1)}
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        {presenting && (
          <Button
            size="sm"
            variant="ghost"
            className="ml-2 text-white"
            onClick={() => setPresenting(false)}
          >
            <X className="h-4 w-4" /> Exit
          </Button>
        )}
        <div className="ml-auto flex items-center gap-1">
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={() => zoomBy(1 / 1.2)}
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <button className="w-12 tabular-nums" onClick={fitWidth} title="Fit width">
            {Math.round(zoom * 100)}%
          </button>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={() => zoomBy(1.2)}
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="ghost" className="h-8 px-2 text-xs" onClick={fitPage}>
            Fit page
          </Button>
        </div>
      </footer>

      {overview && (
        <PageOverview
          store={store}
          title={nb?.title ?? ""}
          pages={pages}
          current={current}
          images={images}
          canUndo={undo.current.length > 0}
          canRedo={redo.current.length > 0}
          canPaste={pageClip.current.length > 0}
          onUndo={doUndo}
          onRedo={doRedo}
          onClose={() => setOverview(false)}
          onGo={(i) => {
            setOverview(false);
            setTimeout(() => goTo(i), 40);
          }}
          onMove={movePage}
          onInsertBlank={(at) => {
            const next = [...pages];
            next.splice(at, 0, newPage());
            commitPages(next);
          }}
          onInsertPdf={() => {
            insertAt.current = null;
            pdfInput.current?.click();
          }}
          onInsertImages={() => imgInput.current?.click()}
          onCut={cutPages}
          onCopy={copyPages}
          onPaste={pastePages}
          onRotate={rotatePages}
          onBookmark={bookmarkPages}
          onDelete={deletePages}
          onExtract={(ids) => void extractPages(ids)}
          onShare={sharePages}
        />
      )}

      {busy && (
        <div className="absolute inset-0 z-[80] grid place-items-center bg-black/30">
          <div className="rounded-xl bg-card px-6 py-4 font-semibold text-primary shadow-lg">
            {busy}
          </div>
        </div>
      )}

      <input
        ref={pdfInput}
        type="file"
        accept="application/pdf"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void addPdf(f);
        }}
      />
      <input
        ref={imgInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const f = e.target.files;
          if (f) void insertImages(Array.from(f));
          e.target.value = "";
        }}
      />
      <input
        ref={bgInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void setBackgroundImage(f);
        }}
      />

      <PageSetupDialog
        open={!!pageDialog}
        scope={pageDialog?.scope ?? "this"}
        page={curPage}
        onClose={() => setPageDialog(null)}
        onApply={(patch, scope) => {
          if (scope === "all")
            commitPages(
              pages.map((p) => ({
                ...p,
                ...patch,
                ...(patch.template ? { bg: p.bg && patch.template === "blank" ? p.bg : p.bg } : {}),
              })),
            );
          else patchPage(current, patch);
          const d = {
            ...nb.defaults,
            ...(patch.template ? { template: patch.template } : {}),
            ...(patch.paper ? { paper: patch.paper } : {}),
          };
          const n = { ...nb, defaults: d };
          setNb(n);
          void store.putNotebook(n);
          setPageDialog(null);
        }}
      />
    </div>
  );
}

function RecTimer({ start }: { start: number }) {
  const [, t] = useState(0);
  useEffect(() => {
    const i = setInterval(() => t((x) => x + 1), 1000);
    return () => clearInterval(i);
  }, []);
  const s = Math.floor((Date.now() - start) / 1000);
  return (
    <span className="tabular-nums">
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </span>
  );
}

/* ---------------- Toolbar ---------------- */
/** Laser pointer: a slim pointer pen with a glowing beam dot. */
function LaserIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M3.5 20.5 12 12" strokeWidth={3.2} />
      <path d="m11 13 2.2-2.2" strokeWidth={1.6} />
      <path d="M14.2 9.8 16 8" strokeDasharray="0.1 2.6" />
      <circle cx="18.5" cy="5.5" r="2.2" fill="currentColor" stroke="none" />
      <path
        d="M18.5 1.2v1.2M22.8 5.5h-1.2M21.6 2.4l-.8.8M21.6 8.6l-.8-.8M15.4 2.4l.8.8"
        strokeWidth={1.6}
      />
    </svg>
  );
}
function ToolButton({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-all duration-200 active:scale-90 sm:h-9 sm:w-9 sm:rounded-lg",
        active
          ? "scale-105 bg-primary text-primary-foreground shadow-md shadow-primary/30"
          : "text-foreground/80 hover:-translate-y-0.5 hover:bg-secondary",
      )}
    >
      {children}
    </button>
  );
}
function Swatch({
  color,
  active,
  onClick,
  size = 26,
}: {
  color: string;
  active?: boolean;
  onClick: () => void;
  size?: number;
}) {
  const light = isLight(color);
  return (
    <button
      onClick={onClick}
      aria-label={`Colour ${color}`}
      aria-pressed={!!active}
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full transition-all duration-200 active:scale-90",
        active
          ? "scale-110 shadow-md ring-[2.5px] ring-primary ring-offset-[3px] ring-offset-card"
          : "opacity-90 ring-1 ring-black/10 hover:scale-105 hover:opacity-100",
      )}
      style={{ width: size, height: size, background: color }}
    >
      {active && (
        <Check
          className={cn(
            "h-3.5 w-3.5 animate-in zoom-in-50 duration-200",
            light ? "text-black/70" : "text-white",
          )}
          strokeWidth={3}
        />
      )}
    </button>
  );
}
function isLight(hex: string) {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1]!, 16);
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
}
/** The pen's fixed quick colours: always four different inks, never rewritten by a pick. */
const PEN_QUICK = ["#0a2e30", "#178C8E", "#2563eb", "#dc2626"];
/**
 * A fixed row of distinct quick colours plus one "custom" slot. Picking any other colour only
 * fills that single slot, so the quick colours never all turn into the colour you just chose.
 */
function QuickColors({
  quick,
  value,
  all,
  onChange,
}: {
  quick: string[];
  value: string;
  all: string[];
  onChange: (c: string) => void;
}) {
  const custom = quick.some((c) => c.toLowerCase() === value.toLowerCase()) ? null : value;
  return (
    <SwatchGroup>
      {quick.map((c) => (
        <Swatch
          key={c}
          color={c}
          active={c.toLowerCase() === value.toLowerCase()}
          onClick={() => onChange(c)}
        />
      ))}
      {custom && <Swatch key="custom" color={custom} active onClick={() => onChange(custom)} />}
      <ColorPicker value={value} colors={all} onChange={onChange} />
    </SwatchGroup>
  );
}
/** Groups swatches with even spacing so the bar reads as one palette. */
function SwatchGroup({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-2.5 rounded-full bg-secondary/60 px-2.5 py-1.5">
      {children}
    </div>
  );
}
function ToolDivider() {
  return <span className="mx-0.5 h-6 w-px shrink-0 bg-border" />;
}
/** Elixir-styled dropdown used in place of native selects. */
function ChoiceMenu<T extends string | number>({
  value,
  options,
  onChange,
  label,
  width = "w-52",
}: {
  value: T;
  options: { value: T; label: string; hint?: string; preview?: React.ReactNode }[];
  onChange: (v: T) => void;
  label: string;
  width?: string;
}) {
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o.value === value) ?? options[0]!;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          aria-label={label}
          className={cn(
            "flex h-9 shrink-0 items-center gap-1.5 rounded-xl border bg-card px-2.5 text-xs font-semibold text-foreground transition-all hover:border-primary/40 hover:bg-secondary active:scale-95",
            open && "border-primary/50 bg-secondary",
          )}
        >
          {cur.preview && (
            <span className="grid h-6 w-9 place-items-center rounded-md bg-[#fdf6ea]">
              {cur.preview}
            </span>
          )}
          <span className="whitespace-nowrap">{cur.label}</span>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-muted-foreground transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={8}
        className={cn("rounded-2xl p-1.5 shadow-xl", width)}
      >
        <p className="px-2.5 pb-1 pt-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          {label}
        </p>
        <div className="max-h-72 overflow-y-auto">
          {options.map((o, i) => {
            const on = o.value === value;
            return (
              <button
                key={String(o.value)}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                style={{ animationDelay: `${i * 30}ms` }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition-colors animate-in fade-in slide-in-from-top-1 fill-mode-both",
                  on ? "bg-primary/10 text-primary" : "hover:bg-secondary",
                )}
              >
                {o.preview && (
                  <span className="grid h-8 w-11 shrink-0 place-items-center rounded-lg border border-black/5 bg-[#fdf6ea] shadow-inner">
                    {o.preview}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{o.label}</span>
                  {o.hint && <span className="block text-xs text-muted-foreground">{o.hint}</span>}
                </span>
                {on && <Check className="h-4 w-4 shrink-0 animate-in zoom-in-50" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
function PenPreview({ kind, color }: { kind: string; color: string }) {
  const d = "M3 15 C 9 3, 15 3, 19 10 S 29 17, 35 6";
  if (kind === "brush")
    return (
      <svg viewBox="0 0 38 20" className="h-5 w-9">
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={4.5}
          strokeLinecap="round"
          opacity={0.9}
        />
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={1.5}
          strokeLinecap="round"
          transform="translate(0 1.5)"
        />
      </svg>
    );
  if (kind === "ball")
    return (
      <svg viewBox="0 0 38 20" className="h-5 w-9">
        <path d={d} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      </svg>
    );
  return (
    <svg viewBox="0 0 38 20" className="h-5 w-9">
      <path d={d} fill="none" stroke={color} strokeWidth={2.8} strokeLinecap="round" />
      <path
        d="M3 15 C 9 3, 15 3, 19 10"
        fill="none"
        stroke={color}
        strokeWidth={1.2}
        strokeLinecap="round"
        transform="translate(0 1)"
      />
    </svg>
  );
}
function StickerPicker({
  onSticker,
  onLabel,
  compact,
}: {
  onSticker: (s: string) => void;
  onLabel: (l: LabelSticker) => void;
  compact?: boolean;
}) {
  const [tab, setTab] = useState<string>("labels");
  const tabs = [
    { id: "labels", name: "Labels" },
    ...EMOJI_STICKERS.map(({ id, name }) => ({ id, name })),
  ];
  const cat = EMOJI_STICKERS.find((c) => c.id === tab);
  return (
    <div>
      <div className="no-scrollbar flex gap-1 overflow-x-auto border-b px-2 py-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-all",
              tab === t.id
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-secondary",
            )}
          >
            {t.id === "labels" ? (
              <Tags className="h-3.5 w-3.5" />
            ) : t.id === "mood" ? (
              <Smile className="h-3.5 w-3.5" />
            ) : null}
            {t.name}
          </button>
        ))}
      </div>
      <div className={cn("overflow-y-auto p-2", compact ? "max-h-[46vh]" : "max-h-80")} key={tab}>
        {tab === "labels" ? (
          <div className="flex flex-wrap gap-2">
            {LABEL_STICKERS.map((l, i) => (
              <button
                key={l.id}
                onClick={() => onLabel(l)}
                style={{ animationDelay: `${i * 20}ms` }}
                className="rounded-lg p-1 transition-all animate-in fade-in zoom-in-90 fill-mode-both hover:-translate-y-0.5 hover:bg-secondary active:scale-95"
                aria-label={l.text}
              >
                <img
                  src={labelDataUrl(l)}
                  alt={l.text}
                  className={l.shape === "burst" ? "h-14 w-auto" : "h-7 w-auto"}
                  draggable={false}
                />
              </button>
            ))}
          </div>
        ) : (
          <div className={cn("grid gap-1", compact ? "grid-cols-5" : "grid-cols-6")}>
            {cat?.items.map((e, i) => (
              <button
                key={e}
                onClick={() => onSticker(e)}
                style={{ animationDelay: `${i * 15}ms` }}
                className="grid aspect-square place-items-center rounded-xl text-2xl transition-all animate-in fade-in zoom-in-75 fill-mode-both hover:scale-110 hover:bg-secondary active:scale-95"
              >
                {e}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
function ColorPicker({
  value,
  colors,
  onChange,
}: {
  value: string;
  colors: string[];
  onChange: (c: string) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full shadow-sm transition-transform hover:scale-105 active:scale-90"
          style={{
            background:
              "conic-gradient(#ef4444,#f59e0b,#eab308,#22c55e,#14b8a6,#3b82f6,#8b5cf6,#ec4899,#ef4444)",
          }}
          aria-label="More colours"
          title="More colours"
        >
          <span className="grid h-4 w-4 place-items-center rounded-full bg-card">
            <Plus className="h-3 w-3 text-foreground" strokeWidth={3} />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 rounded-2xl p-3">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          Colours
        </p>
        <div className="grid grid-cols-6 gap-2.5 p-1">
          {colors.map((c) => (
            <Swatch key={c} color={c} active={c === value} onClick={() => onChange(c)} />
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          Custom{" "}
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="h-7 w-12 cursor-pointer rounded border"
          />
        </label>
      </PopoverContent>
    </Popover>
  );
}
function Widths({
  value,
  options,
  onChange,
}: {
  value: number;
  options: number[];
  onChange: (w: number) => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1 rounded-full bg-secondary/60 p-1">
      {options.map((w) => (
        <button
          key={w}
          onClick={() => onChange(w)}
          className={cn(
            "grid h-7 w-7 place-items-center rounded-full transition-all duration-200",
            Math.abs(value - w) < 0.01
              ? "bg-card shadow-sm ring-2 ring-primary"
              : "opacity-60 hover:bg-card/70 hover:opacity-100",
          )}
          aria-label={`Width ${w}`}
        >
          <span
            className="rounded-full bg-foreground"
            style={{
              width: Math.min(18, Math.max(3, w * (options[0]! > 6 ? 0.6 : 1.6))),
              height: Math.min(18, Math.max(3, w * (options[0]! > 6 ? 0.6 : 1.6))),
            }}
          />
        </button>
      ))}
    </div>
  );
}

function Toolbar({
  mobile,
  tray,
  setTray,
  dim,
  tools,
  setTools,
  onImage,
  onSticker,
  onLabel,
  onElements,
  canPaste,
  onPaste,
}: {
  mobile: boolean;
  tray: boolean;
  setTray: (v: boolean | ((o: boolean) => boolean)) => void;
  dim: boolean;
  tools: ToolState;
  setTools: (p: Partial<ToolState> | ((t: ToolState) => ToolState)) => void;
  onImage: () => void;
  onSticker: (s: string) => void;
  onLabel: (l: LabelSticker) => void;
  onElements: () => void;
  canPaste: boolean;
  onPaste: () => void;
}) {
  const t = tools.tool;
  const sub = (
    k: "pen" | "highlighter" | "eraser" | "lasso" | "shape" | "tape" | "text" | "laser",
    patch: object,
  ) => setTools((s) => ({ ...s, [k]: { ...s[k], ...patch } }));
  // Tap a tool to pick it; tap the active tool again to open its options (mobile).
  const pick = (k: ToolState["tool"]) => {
    if (mobile && t === k) {
      setTray((o) => !o);
      return;
    }
    setTools({ tool: k });
    setTray(false);
    if (mobile) navigator.vibrate?.(6);
  };
  const toolBtns = (
    <>
      <ToolButton active={t === "pen"} onClick={() => pick("pen")} label="Pen (P)">
        <Pen className="h-5 w-5" />
      </ToolButton>
      <ToolButton
        active={t === "highlighter"}
        onClick={() => pick("highlighter")}
        label="Highlighter (H)"
      >
        <Highlighter className="h-5 w-5" />
      </ToolButton>
      <ToolButton active={t === "eraser"} onClick={() => pick("eraser")} label="Eraser (E)">
        <Eraser className="h-5 w-5" />
      </ToolButton>
      <ToolButton active={t === "lasso"} onClick={() => pick("lasso")} label="Lasso (L)">
        <Lasso className="h-5 w-5" />
      </ToolButton>
      <ToolButton active={t === "shape"} onClick={() => pick("shape")} label="Shapes (S)">
        <Shapes className="h-5 w-5" />
      </ToolButton>
      <ToolButton active={t === "text"} onClick={() => pick("text")} label="Text (T)">
        <Type className="h-5 w-5" />
      </ToolButton>
      <ToolButton active={t === "tape"} onClick={() => pick("tape")} label="Study tape (K)">
        <Minus className="h-5 w-5 stroke-[5]" />
      </ToolButton>
      <ToolButton active={false} onClick={onImage} label="Insert image">
        <ImagePlus className="h-5 w-5" />
      </ToolButton>
      <Popover>
        <PopoverTrigger asChild>
          <button
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-secondary"
            aria-label="Stickers"
          >
            <Sticker className="h-5 w-5" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[22rem] max-w-[92vw] overflow-hidden rounded-2xl p-0">
          <StickerPicker onSticker={onSticker} onLabel={onLabel} />
          <div className="border-t p-1.5">
            <Button variant="ghost" size="sm" className="w-full" onClick={onElements}>
              <Layers className="mr-1.5 h-4 w-4" /> My elements
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <ToolButton active={t === "laser"} onClick={() => pick("laser")} label="Laser pointer (X)">
        <LaserIcon className="h-5 w-5" />
      </ToolButton>
      <ToolButton active={t === "hand"} onClick={() => pick("hand")} label="Scroll / read (Space)">
        <Hand className="h-5 w-5" />
      </ToolButton>
      {canPaste && (
        <ToolButton active={false} onClick={onPaste} label="Paste">
          <ClipboardPaste className="h-5 w-5" />
        </ToolButton>
      )}
    </>
  );
  const options = (
    <>
      {t === "pen" && (
        <>
          <ChoiceMenu
            label="Pen type"
            value={tools.pen.style}
            onChange={(v) => sub("pen", { style: v })}
            width="w-60"
            options={[
              {
                value: "fountain",
                label: "Fountain pen",
                hint: "Pressure-sensitive, elegant",
                preview: <PenPreview kind="fountain" color={tools.pen.color} />,
              },
              {
                value: "ball",
                label: "Ball pen",
                hint: "Even, crisp line",
                preview: <PenPreview kind="ball" color={tools.pen.color} />,
              },
              {
                value: "brush",
                label: "Brush pen",
                hint: "Bold, expressive strokes",
                preview: <PenPreview kind="brush" color={tools.pen.color} />,
              },
            ]}
          />
          <ToolDivider />
          <QuickColors
            quick={PEN_QUICK}
            value={tools.pen.color}
            all={INK_COLORS}
            onChange={(c) => sub("pen", { color: c })}
          />
          <ToolDivider />
          <Widths
            value={tools.pen.width}
            options={[1.2, 2.4, 4.5]}
            onChange={(w) => sub("pen", { width: w })}
          />
          <WidthSlider
            value={tools.pen.width}
            min={0.5}
            max={12}
            onChange={(w) => sub("pen", { width: w })}
          />
        </>
      )}
      {t === "highlighter" && (
        <>
          <QuickColors
            quick={HIGHLIGHT_COLORS.slice(0, 4)}
            value={tools.highlighter.color}
            all={HIGHLIGHT_COLORS}
            onChange={(c) => sub("highlighter", { color: c })}
          />
          <ToolDivider />
          <Widths
            value={tools.highlighter.width}
            options={[10, 16, 26]}
            onChange={(w) => sub("highlighter", { width: w })}
          />
          <label className="flex shrink-0 items-center gap-1 text-xs">
            <Switch
              checked={tools.highlighter.straight}
              onCheckedChange={(v) => sub("highlighter", { straight: v })}
            />{" "}
            Straight line
          </label>
        </>
      )}
      {t === "eraser" && (
        <>
          <ChoiceMenu
            label="Eraser type"
            value={tools.eraser.mode}
            onChange={(v) => sub("eraser", { mode: v })}
            width="w-60"
            options={[
              { value: "precise", label: "Precise eraser", hint: "Rubs out only what you touch" },
              { value: "stroke", label: "Stroke eraser", hint: "Removes whole strokes" },
            ]}
          />
          <Widths
            value={tools.eraser.size}
            options={[6, 12, 30]}
            onChange={(w) => sub("eraser", { size: w })}
          />
          <label className="flex shrink-0 items-center gap-1 text-xs">
            <Switch
              checked={tools.eraser.highlighterOnly}
              onCheckedChange={(v) => sub("eraser", { highlighterOnly: v })}
            />{" "}
            Highlighter only
          </label>
        </>
      )}
      {t === "lasso" && (
        <>
          {(["ink", "images", "text"] as const).map((k) => (
            <label key={k} className="flex shrink-0 items-center gap-1 text-xs capitalize">
              <Switch checked={tools.lasso[k]} onCheckedChange={(v) => sub("lasso", { [k]: v })} />{" "}
              {k === "ink" ? "Handwriting & shapes" : k}
            </label>
          ))}
        </>
      )}
      {t === "shape" && (
        <>
          {(
            [
              ["auto", Sparkle, "Draw & auto-shape"],
              ["line", Minus, "Line"],
              ["arrow", MoveRight, "Arrow"],
              ["rect", Square, "Rectangle"],
              ["ellipse", Circle, "Ellipse"],
              ["triangle", Triangle, "Triangle"],
            ] as const
          ).map(([k, I, l]) => (
            <ToolButton
              key={k}
              active={tools.shape.kind === k}
              onClick={() => sub("shape", { kind: k })}
              label={l}
            >
              <I className="h-4 w-4" />
            </ToolButton>
          ))}
          <ColorPicker
            value={tools.shape.color}
            colors={INK_COLORS}
            onChange={(c) => sub("shape", { color: c })}
          />
          <Widths
            value={tools.shape.width}
            options={[1.2, 2.4, 4.5]}
            onChange={(w) => sub("shape", { width: w })}
          />
          <label className="flex shrink-0 items-center gap-1 text-xs">
            <Switch checked={tools.shape.fill} onCheckedChange={(v) => sub("shape", { fill: v })} />{" "}
            Fill
          </label>
        </>
      )}
      {t === "tape" && (
        <>
          <SwatchGroup>
            {TAPE_COLORS.map((c) => (
              <Swatch
                key={c}
                color={c}
                active={tools.tape.color === c}
                onClick={() => sub("tape", { color: c })}
              />
            ))}
          </SwatchGroup>
          <Widths
            value={tools.tape.width}
            options={[14, 22, 34]}
            onChange={(w) => sub("tape", { width: w })}
          />
          <span className="shrink-0 text-xs text-muted-foreground">
            Cover answers · tap to reveal
          </span>
        </>
      )}
      {t === "text" && (
        <>
          <ChoiceMenu
            label="Font"
            value={tools.text.font}
            onChange={(v) => sub("text", { font: v })}
            options={[
              { value: "sans", label: "Sans" },
              { value: "serif", label: "Serif" },
              { value: "mono", label: "Mono" },
              { value: "hand", label: "Handwritten" },
            ]}
          />
          <ChoiceMenu
            label="Size"
            value={tools.text.size}
            onChange={(v) => sub("text", { size: v })}
            width="w-32"
            options={[12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64].map((n) => ({
              value: n,
              label: `${n} pt`,
            }))}
          />
          <ColorPicker
            value={tools.text.color}
            colors={INK_COLORS}
            onChange={(c) => sub("text", { color: c })}
          />
          <ToolButton
            active={tools.text.bold}
            onClick={() => sub("text", { bold: !tools.text.bold })}
            label="Bold"
          >
            <Bold className="h-4 w-4" />
          </ToolButton>
          <ToolButton
            active={tools.text.italic}
            onClick={() => sub("text", { italic: !tools.text.italic })}
            label="Italic"
          >
            <Italic className="h-4 w-4" />
          </ToolButton>
          {(
            [
              ["left", AlignLeft],
              ["center", AlignCenter],
              ["right", AlignRight],
            ] as const
          ).map(([a, I]) => (
            <ToolButton
              key={a}
              active={tools.text.align === a}
              onClick={() => sub("text", { align: a })}
              label={`Align ${a}`}
            >
              <I className="h-4 w-4" />
            </ToolButton>
          ))}
        </>
      )}
      {t === "laser" && (
        <>
          <SwatchGroup>
            {["#ef4444", "#22c55e", "#3b82f6", "#f59e0b"].map((c) => (
              <Swatch
                key={c}
                color={c}
                active={tools.laser.color === c}
                onClick={() => sub("laser", { color: c })}
              />
            ))}
          </SwatchGroup>
          <ChoiceMenu
            label="Laser"
            value={tools.laser.mode}
            onChange={(v) => sub("laser", { mode: v })}
            options={[
              { value: "trail", label: "Trail", hint: "Fading line" },
              { value: "dot", label: "Dot", hint: "Single pointer" },
            ]}
          />
        </>
      )}
      {t === "hand" && (
        <span className="shrink-0 text-xs text-muted-foreground">
          Drag to scroll · tap tape to reveal
        </span>
      )}
    </>
  );
  const styleColor =
    t === "pen"
      ? tools.pen.color
      : t === "highlighter"
        ? tools.highlighter.color
        : t === "shape"
          ? tools.shape.color
          : t === "text"
            ? tools.text.color
            : t === "tape"
              ? tools.tape.color
              : t === "laser"
                ? tools.laser.color
                : null;

  if (mobile)
    return (
      <div
        className={cn(
          "graphite-chrome pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-2 pb-[calc(env(safe-area-inset-bottom)+10px)] transition-all duration-300",
          dim && "translate-y-3 opacity-25",
        )}
      >
        {tray && (
          <div className="pointer-events-auto max-w-full rounded-2xl border bg-card/95 p-2 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-3 zoom-in-95 duration-200">
            <div className="graphite-strip no-scrollbar flex min-h-10 items-center gap-2.5 overflow-x-auto overflow-y-hidden px-1">
              {options}
            </div>
          </div>
        )}
        <div className="pointer-events-auto flex max-w-full items-center gap-1 rounded-[22px] border bg-card/95 p-1.5 shadow-2xl shadow-black/30 backdrop-blur-md animate-in fade-in slide-in-from-bottom-4 duration-300">
          <button
            onClick={() => setTray((o) => !o)}
            aria-label={tray ? "Hide tool options" : "Show tool options"}
            className={cn(
              "relative grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-all duration-200 active:scale-90",
              tray ? "bg-secondary" : "",
            )}
          >
            {styleColor ? (
              <span
                className="h-6 w-6 rounded-full ring-2 ring-white/70 ring-offset-2 ring-offset-card transition-transform"
                style={{ background: styleColor }}
              />
            ) : (
              <SlidersHorizontal className="h-5 w-5" />
            )}
            <ChevronUp
              className={cn(
                "absolute -top-1 h-3 w-3 text-muted-foreground transition-transform duration-200",
                tray && "rotate-180",
              )}
            />
          </button>
          <span className="h-7 w-px shrink-0 bg-border" />
          <div className="graphite-strip no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto overflow-y-hidden">
            {toolBtns}
          </div>
        </div>
      </div>
    );

  return (
    <div className="shrink-0">
      <div className="graphite-strip no-scrollbar overflow-x-auto overflow-y-hidden px-2 pt-1.5 pb-1">
        {/* Centred, so tools and their options sit evenly under the title bar. */}
        <div className="mx-auto flex w-max items-center gap-1 rounded-2xl border bg-card px-1.5 py-1 shadow-sm animate-in fade-in slide-in-from-top-1 duration-300">
          {toolBtns}
          <span className="mx-1 h-6 w-px shrink-0 bg-border" />
          <div
            key={t}
            className="flex items-center gap-2 animate-in fade-in slide-in-from-left-1 duration-200"
          >
            {options}
          </div>
        </div>
      </div>
    </div>
  );
}

function useIsMobile() {
  const q = "(max-width: 767px)";
  const [m, setM] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return m;
}
function WidthSlider({
  value,
  min,
  max,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="shrink-0 rounded-md px-1.5 py-1 text-xs tabular-nums text-muted-foreground hover:bg-secondary">
          {value.toFixed(1)}
          <ChevronDown className="ml-0.5 inline h-3 w-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-52 p-3">
        <Slider
          min={min}
          max={max}
          step={0.1}
          value={[value]}
          onValueChange={(v) => onChange(v[0]!)}
        />
      </PopoverContent>
    </Popover>
  );
}

function SelectionMenu(p: {
  count: number;
  boxW: number;
  onColor: (c: string) => void;
  onCopy: () => void;
  onCut: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onFront: () => void;
  onBack: () => void;
  onSave: () => void;
  onDone: () => void;
}) {
  const btn = "grid h-8 w-8 place-items-center rounded-md hover:bg-white/15";
  return (
    <div
      className="flex items-center gap-0.5 rounded-xl bg-[#0b3a3c] px-1.5 py-1 text-white shadow-lg"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Popover>
        <PopoverTrigger asChild>
          <button className={btn} aria-label="Colour">
            <span className="h-4 w-4 rounded-full bg-gradient-to-br from-red-500 via-teal-400 to-blue-600" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-52 p-2">
          <div className="grid grid-cols-6 gap-2">
            {[...INK_COLORS, ...HIGHLIGHT_COLORS.slice(0, 6)].map((c) => (
              <Swatch key={c} color={c} onClick={() => p.onColor(c)} />
            ))}
          </div>
        </PopoverContent>
      </Popover>
      <button className={btn} onClick={p.onCopy} aria-label="Copy" title="Copy">
        <Copy className="h-4 w-4" />
      </button>
      <button className={btn} onClick={p.onCut} aria-label="Cut" title="Cut">
        <Scissors className="h-4 w-4" />
      </button>
      <button className={btn} onClick={p.onDuplicate} aria-label="Duplicate" title="Duplicate">
        <Hexagon className="h-4 w-4" />
      </button>
      <button
        className={btn}
        onClick={p.onFront}
        aria-label="Bring to front"
        title="Bring to front"
      >
        <ArrowUpToLine className="h-4 w-4" />
      </button>
      <button className={btn} onClick={p.onBack} aria-label="Send to back" title="Send to back">
        <ArrowDownToLine className="h-4 w-4" />
      </button>
      <button
        className={btn}
        onClick={p.onSave}
        aria-label="Save as element"
        title="Save as element"
      >
        <Save className="h-4 w-4" />
      </button>
      <button className={btn} onClick={p.onDelete} aria-label="Delete" title="Delete">
        <Trash2 className="h-4 w-4 text-red-300" />
      </button>
      <span className="px-1 text-[10px] text-white/70">{p.count}</span>
    </div>
  );
}

function SettingsPopover({
  tools,
  setTools,
  layout,
  setLayout,
  onAllTemplate,
  onAllBg,
}: {
  tools: ToolState;
  setTools: (p: Partial<ToolState>) => void;
  layout: "vertical" | "horizontal";
  setLayout: (l: "vertical" | "horizontal") => void;
  onAllTemplate: () => void;
  onAllBg: () => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="icon" variant="ghost" aria-label="Settings">
          <Settings2 className="h-5 w-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3 p-4 text-sm">
        <p className="font-display text-lg text-primary">Notebook settings</p>
        <label className="flex items-center justify-between gap-3">
          Draw with finger
          <Switch checked={tools.fingerDraw} onCheckedChange={(v) => setTools({ fingerDraw: v })} />
        </label>
        <p className="-mt-2 text-xs text-muted-foreground">
          Off: only a stylus or mouse draws; fingers scroll and pinch-zoom (palm rejection).
        </p>
        <label className="flex items-center justify-between gap-3">
          Hide toolbars when idle
          <Switch checked={tools.autoHide} onCheckedChange={(v) => setTools({ autoHide: v })} />
        </label>
        <p className="-mt-2 text-xs text-muted-foreground">
          The toolbars fade away when you aren't touching the screen, for a clean page. Touch
          anywhere to bring them back.
        </p>
        <div className="space-y-2.5 rounded-2xl bg-muted/50 p-3">
          <p className="text-xs font-bold uppercase tracking-wider text-accent">
            Apple Pencil precision
          </p>
          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span>Stroke smoothing</span>
              <span className="font-semibold tabular-nums">{tools.pencil.smoothing}%</span>
            </div>
            <Slider
              value={[tools.pencil.smoothing]}
              min={0}
              max={100}
              step={5}
              onValueChange={([v]) => setTools({ pencil: { ...tools.pencil, smoothing: v ?? 0 } })}
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Higher steadies shaky lines; lower follows the nib exactly.
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            Pressure
            <div className="flex rounded-full bg-background p-0.5">
              {(["soft", "normal", "firm"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTools({ pencil: { ...tools.pencil, pressure: k } })}
                  className={cn(
                    "rounded-full px-2.5 py-1 font-semibold capitalize transition",
                    tools.pencil.pressure === k
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 text-xs">
            Hover preview
            <Switch
              checked={tools.pencil.hover}
              onCheckedChange={(v) => setTools({ pencil: { ...tools.pencil, hover: v } })}
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-xs">
            Tilt to shade
            <Switch
              checked={tools.pencil.tilt}
              onCheckedChange={(v) => setTools({ pencil: { ...tools.pencil, tilt: v } })}
            />
          </label>
          <p className="text-[11px] text-muted-foreground">
            Hover preview needs an iPad that supports Pencil hover. Squeeze and barrel roll aren't
            available in web apps.
          </p>
        </div>
        <label className="flex items-center justify-between gap-3">
          Draw & hold to snap shapes
          <Switch checked={tools.holdToSnap} onCheckedChange={(v) => setTools({ holdToSnap: v })} />
        </label>
        <div className="flex items-center justify-between gap-3">
          Scroll direction
          <ElixirSelect
            value={layout}
            onChange={(v) => setLayout(v)}
            ariaLabel="Scroll direction"
            className="h-8 text-xs"
            options={[
              { value: "vertical", label: "Vertical (continuous)" },
              { value: "horizontal", label: "Page by page" },
            ]}
          />
        </div>
        <Button variant="outline" size="sm" className="w-full" onClick={onAllTemplate}>
          Change template for all pages…
        </Button>
        <Button variant="outline" size="sm" className="w-full" onClick={onAllBg}>
          Image background for all pages…
        </Button>
        <p className="text-xs text-muted-foreground">
          Shortcuts: P pen · H highlighter · E eraser · L lasso · S shapes · T text · K tape · X
          laser · Space scroll · ⌘/Ctrl+Z undo · ⌘/Ctrl+C/X/V/D · ⌘/Ctrl +/− zoom.
        </p>
      </PopoverContent>
    </Popover>
  );
}

/* ---------------- Side panels ---------------- */
/** A page thumbnail. Draws only once it scrolls into view, from a small cached picture. */
function Thumb({
  store,
  page,
  images,
  width = 150,
  className,
}: {
  store: Store;
  page: Page;
  images: Map<string, HTMLImageElement>;
  width?: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [seen, setSeen] = useState(false);
  const [bg, setBg] = useState<HTMLImageElement | null>(null);
  const s = width / page.w;
  useEffect(() => {
    const c = ref.current;
    if (!c || seen) return;
    const io = new IntersectionObserver(
      (en) => {
        if (en.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(c);
    return () => io.disconnect();
  }, [seen]);
  useEffect(() => {
    if (!seen || (!page.bg && !page.pdf)) return;
    let live = true;
    void thumbBg(store, page, () => live)
      .then((b) => live && setBg(b))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [seen, store, page.bg, page.pdf?.asset, page.pdf?.page]);
  useEffect(() => {
    const c = ref.current;
    if (!c || !seen) return;
    c.width = Math.round(width * 2);
    c.height = Math.round(page.h * s * 2);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(s * 2, 0, 0, s * 2, 0, 0);
    drawPage(ctx, page, bg, { images, paper: page.paper });
  }, [page, bg, images, s, seen, width]);
  const loading = seen && (page.bg || page.pdf) && !bg;
  return (
    <span className="relative block">
      <canvas
        ref={ref}
        style={{ width, height: page.h * s }}
        className={cn(
          "block rounded-md bg-white shadow-sm ring-1 ring-black/10 transition-opacity duration-300",
          loading && "opacity-60",
          className,
        )}
      />
      {loading && (
        <span className="absolute inset-0 animate-pulse rounded-md bg-gradient-to-b from-[#eef7f7] to-white" />
      )}
    </span>
  );
}
function PageList({
  store,
  pages,
  current,
  images,
  onGo,
  onMove,
  onDuplicate,
  onDelete,
  onBookmark,
  onAdd,
}: {
  store: Store;
  pages: Page[];
  current: number;
  images: Map<string, HTMLImageElement>;
  onGo: (i: number) => void;
  onMove: (a: number, b: number) => void;
  onDuplicate: (i: number) => void;
  onDelete: (i: number) => void;
  onBookmark: (i: number) => void;
  onAdd: () => void;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  return (
    <div className="flex flex-col items-center gap-3">
      {pages.map((p, i) => (
        <div
          key={p.id}
          draggable
          onDragStart={() => setDrag(i)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => {
            if (drag !== null) onMove(drag, i);
            setDrag(null);
          }}
          className={cn(
            "group relative rounded-md p-1.5",
            i === current ? "bg-secondary ring-2 ring-primary/50" : "hover:bg-secondary/60",
          )}
        >
          <button onClick={() => onGo(i)} className="block">
            <Thumb store={store} page={p} images={images} />
          </button>
          <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="truncate">
              {p.bookmarked && "★ "}
              {p.title || `Page ${i + 1}`}
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="rounded p-0.5 hover:bg-card" aria-label="Page options">
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => onBookmark(i)}>
                  <Bookmark /> {p.bookmarked ? "Remove bookmark" : "Bookmark"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onDuplicate(i)}>
                  <Copy /> Duplicate
                </DropdownMenuItem>
                <DropdownMenuItem disabled={i === 0} onClick={() => onMove(i, i - 1)}>
                  <ArrowUpToLine /> Move up
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={i === pages.length - 1}
                  onClick={() => onMove(i, i + 1)}
                >
                  <ArrowDownToLine /> Move down
                </DropdownMenuItem>
                <DropdownMenuItem className="text-destructive" onClick={() => onDelete(i)}>
                  <Trash2 /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      ))}
      <button
        onClick={onAdd}
        className="flex h-20 w-[150px] items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground hover:bg-secondary"
      >
        <Plus className="mr-1 h-4 w-4" /> Page
      </button>
      <p className="px-2 text-center text-[10px] text-muted-foreground">
        Drag thumbnails to reorder.
      </p>
    </div>
  );
}
function SearchPanel({ pages, onGo }: { pages: Page[]; onGo: (i: number) => void }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const out: { i: number; text: string }[] = [];
    pages.forEach((p, i) => {
      if (p.title?.toLowerCase().includes(s)) out.push({ i, text: p.title });
      for (const e of p.elements)
        if (e.kind === "text" && e.text.toLowerCase().includes(s)) out.push({ i, text: e.text });
    });
    return out;
  }, [q, pages]);
  return (
    <div className="space-y-2">
      <Input
        autoFocus
        placeholder="Search typed text & page titles"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {hits.map((h, k) => (
        <button
          key={k}
          onClick={() => onGo(h.i)}
          className="block w-full rounded-md p-2 text-left text-sm hover:bg-secondary"
        >
          <span className="text-xs font-semibold text-accent">Page {h.i + 1}</span>
          <span className="line-clamp-2 block">{h.text}</span>
        </button>
      ))}
      {q.trim().length >= 2 && !hits.length && (
        <p className="text-sm text-muted-foreground">No matches.</p>
      )}
    </div>
  );
}
function AudioPanel({
  recordings,
  recording,
  onStart,
  onStop,
  onPlayback,
  onDelete,
  onRename,
}: {
  recordings: Recording[];
  recording: boolean;
  onStart: () => void;
  onStop: () => void;
  onPlayback: (p: { rec: string; time: number } | null) => void;
  onDelete: (id: string) => void;
  onRename: (r: Recording, name: string) => void;
}) {
  const [playing, setPlaying] = useState<string | null>(null);
  const urls = useMemo(
    () => new Map(recordings.map((r) => [r.id, URL.createObjectURL(r.blob)])),
    [recordings],
  );
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return (
    <div className="space-y-3">
      <Button
        className="w-full gap-2"
        variant={recording ? "destructive" : "default"}
        onClick={recording ? onStop : onStart}
      >
        {recording ? (
          <>
            <StopCircle className="h-4 w-4" /> Stop recording
          </>
        ) : (
          <>
            <Mic className="h-4 w-4" /> Record lecture
          </>
        )}
      </Button>
      <p className="text-xs text-muted-foreground">
        While you record, your writing is time-stamped. On playback, ink written later stays faded
        until the audio reaches it.
      </p>
      {recordings
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((r) => (
          <div key={r.id} className="rounded-lg border p-2">
            <div className="flex items-center gap-1">
              <input
                defaultValue={r.name}
                onBlur={(e) =>
                  e.target.value.trim() &&
                  e.target.value !== r.name &&
                  onRename(r, e.target.value.trim())
                }
                className="min-w-0 flex-1 truncate bg-transparent text-sm font-semibold outline-none"
              />
              <a
                href={urls.get(r.id)}
                download={`${r.name}.webm`}
                className="rounded p-1 hover:bg-secondary"
                aria-label="Download"
              >
                <Download className="h-3.5 w-3.5" />
              </a>
              <button
                className="rounded p-1 hover:bg-secondary"
                onClick={() => onDelete(r.id)}
                aria-label="Delete"
              >
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </button>
            </div>
            <audio
              src={urls.get(r.id)}
              controls
              className="mt-1 h-8 w-full"
              onPlay={() => setPlaying(r.id)}
              onPause={(e) => {
                onPlayback(null);
                setPlaying(null);
                void e;
              }}
              onEnded={() => {
                onPlayback(null);
                setPlaying(null);
              }}
              onTimeUpdate={(e) =>
                playing === r.id &&
                onPlayback({ rec: r.id, time: (e.target as HTMLAudioElement).currentTime })
              }
            />
            {playing === r.id ? (
              <span className="text-[10px] text-accent">
                <Play className="inline h-3 w-3" /> Replaying notes
              </span>
            ) : (
              <span className="text-[10px] text-muted-foreground">
                <Pause className="inline h-3 w-3" /> {Math.round(r.duration / 60)} min
              </span>
            )}
          </div>
        ))}
    </div>
  );
}
function ElementsPanel({
  saved,
  onInsert,
  onSticker,
  onLabel,
  onDelete,
}: {
  saved: SavedElement[];
  onInsert: (s: SavedElement) => void;
  onSticker: (s: string) => void;
  onLabel: (l: LabelSticker) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border bg-background/60">
        <StickerPicker onSticker={onSticker} onLabel={onLabel} compact />
      </div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        My elements
      </p>
      {!saved.length && (
        <p className="text-xs text-muted-foreground">
          Select anything with the lasso and tap Save to reuse it — diagrams, labels, mnemonics.
        </p>
      )}
      {saved.map((s) => (
        <div key={s.id} className="flex items-center gap-2 rounded-md border p-2">
          <button
            className="min-w-0 flex-1 truncate text-left text-sm font-semibold hover:text-accent"
            onClick={() => onInsert(s)}
          >
            {s.name}
          </button>
          <span className="text-[10px] text-muted-foreground">{s.elements.length} items</span>
          <button onClick={() => onDelete(s.id)} aria-label="Delete">
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Page setup ---------------- */
export function TemplatePreview({
  template,
  paper,
  w = 794,
  h = 1123,
  size = 64,
}: {
  template: TemplateId;
  paper: string;
  w?: number;
  h?: number;
  size?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const s = size / w;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = size * 2;
    c.height = Math.round(h * s * 2);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(s * 2, 0, 0, s * 2, 0, 0);
    drawTemplate(ctx, template, w, h, paper);
  }, [template, paper, w, h, s, size]);
  return (
    <canvas
      ref={ref}
      style={{ width: size, height: h * s }}
      className="rounded-sm shadow-sm ring-1 ring-black/10"
    />
  );
}
function PageSetupDialog({
  open,
  scope,
  page,
  onClose,
  onApply,
}: {
  open: boolean;
  scope: "new" | "this" | "all";
  page: Page | undefined;
  onClose: () => void;
  onApply: (patch: Partial<Page>, scope: "this" | "all") => void;
}) {
  const [template, setTemplate] = useState<TemplateId>(page?.template ?? "ruled-narrow");
  const [paper, setPaper] = useState(page?.paper ?? "#ffffff");
  const [size, setSize] = useState<string>("");
  const [applyAll, setApplyAll] = useState(scope === "all");
  useEffect(() => {
    if (open) {
      setTemplate(page?.template ?? "ruled-narrow");
      setPaper(page?.paper ?? "#ffffff");
      setSize("");
      setApplyAll(scope === "all");
    }
  }, [open, page, scope]);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Page template</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-4 gap-3">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              onClick={() => setTemplate(t.id)}
              className={cn(
                "flex flex-col items-center gap-1 rounded-lg p-1.5 text-[11px]",
                template === t.id ? "bg-secondary ring-2 ring-primary" : "hover:bg-secondary/60",
              )}
            >
              <TemplatePreview template={t.id} paper={paper} size={60} />
              {t.name}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">Paper</span>
          {PAPER_COLORS.map((c) => (
            <Swatch
              key={c.id}
              color={c.id}
              active={paper === c.id}
              onClick={() => setPaper(c.id)}
            />
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          Size
          <ElixirSelect
            value={size}
            onChange={(v) => setSize(v)}
            ariaLabel="Page size"
            className="flex-1 font-normal"
            options={[
              { value: "", label: "Keep current" },
              ...Object.keys(PAGE_SIZES).map((k) => ({ value: k, label: k })),
            ]}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={applyAll} onCheckedChange={setApplyAll} /> Apply to all pages
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              const sz = size ? PAGE_SIZES[size as keyof typeof PAGE_SIZES] : null;
              onApply(
                { template, paper, ...(sz ? { w: sz.w, h: sz.h } : {}) },
                applyAll ? "all" : "this",
              );
            }}
          >
            Apply
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Page overview: every page as a grid, with page actions ---------- */
function PageOverview({
  store,
  title,
  pages,
  current,
  images,
  canUndo,
  canRedo,
  canPaste,
  onUndo,
  onRedo,
  onClose,
  onGo,
  onMove,
  onInsertBlank,
  onInsertPdf,
  onInsertImages,
  onCut,
  onCopy,
  onPaste,
  onRotate,
  onBookmark,
  onDelete,
  onExtract,
  onShare,
}: {
  store: Store;
  title: string;
  pages: Page[];
  current: number;
  images: Map<string, HTMLImageElement>;
  canUndo: boolean;
  canRedo: boolean;
  canPaste: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClose: () => void;
  onGo: (i: number) => void;
  onMove: (from: number, to: number) => void;
  onInsertBlank: (at: number) => void;
  onInsertPdf: () => void;
  onInsertImages: () => void;
  onCut: (ids: string[]) => void;
  onCopy: (ids: string[]) => void;
  onPaste: (afterId: string | null) => void;
  onRotate: (ids: string[]) => void;
  onBookmark: (ids: string[]) => void;
  onDelete: (ids: string[]) => void;
  onExtract: (ids: string[]) => void;
  onShare: (ids: string[]) => void;
}) {
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [drag, setDrag] = useState<number | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [tileW, setTileW] = useState(150);
  useLayoutEffect(() => {
    const el = grid.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth;
      const cols = w < 420 ? 3 : w < 720 ? 4 : w < 1000 ? 6 : 7;
      setTileW(Math.floor((w - 16 * (cols + 1)) / cols));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Open on the page being read.
  useEffect(() => {
    const id = pages[current]?.id;
    if (id) grid.current?.querySelector(`[data-ov="${id}"]`)?.scrollIntoView({ block: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Drop selected pages that no longer exist (after cut / delete / undo).
  useEffect(() => {
    setSel((s) => {
      const ids = new Set(pages.map((p) => p.id));
      const n = new Set([...s].filter((x) => ids.has(x)));
      return n.size === s.size ? s : n;
    });
  }, [pages]);
  const ids = pages.filter((p) => sel.has(p.id)).map((p) => p.id);
  const none = !ids.length;
  const lastSel = ids[ids.length - 1] ?? null;
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const actions: {
    icon: typeof Plus;
    label: string;
    go?: () => void;
    off?: boolean;
    danger?: boolean;
    menu?: boolean;
  }[] = [
    { icon: Plus, label: "Insert", menu: true },
    { icon: Scissors, label: "Cut", go: () => onCut(ids), off: none },
    { icon: Copy, label: "Copy", go: () => onCopy(ids), off: none },
    { icon: ClipboardPaste, label: "Paste", go: () => onPaste(lastSel), off: !canPaste },
    { icon: RotateCw, label: "Rotate", go: () => onRotate(ids), off: none },
    { icon: Bookmark, label: "Bookmark", go: () => onBookmark(ids), off: none },
    { icon: Trash2, label: "Delete", go: () => onDelete(ids), off: none, danger: true },
    { icon: FileOutput, label: "Extract", go: () => onExtract(ids), off: none },
    { icon: Share2, label: "Share", go: () => onShare(ids), off: none },
  ];
  const insertAt = lastSel ? pages.findIndex((p) => p.id === lastSel) + 1 : pages.length;
  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[#e9f1f1] animate-in fade-in zoom-in-[0.98] duration-300 dark:bg-[#0b1516]">
      <header className="flex shrink-0 items-center gap-2 bg-gradient-to-r from-[#0b3a3c] to-[#0e4c4e] px-3 pb-2 pt-[calc(env(safe-area-inset-top)+8px)] text-white">
        <button
          onClick={onClose}
          aria-label="Close page overview"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 transition-all duration-200 hover:bg-white/20 active:scale-90"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="flex shrink-0 items-center rounded-full bg-white/10">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            className="grid h-10 w-10 place-items-center rounded-full transition-opacity disabled:opacity-35"
          >
            <Undo2 className="h-5 w-5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            className="grid h-10 w-10 place-items-center rounded-full transition-opacity disabled:opacity-35"
          >
            <Redo2 className="h-5 w-5" />
          </button>
        </div>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate font-display text-lg leading-tight">{title}</p>
          <p className="text-[11px] text-[#5fcfcb]">
            {selecting ? `${ids.length} selected` : `${pages.length} pages`}
          </p>
        </div>
        {selecting && (
          <button
            onClick={() =>
              setSel(ids.length === pages.length ? new Set() : new Set(pages.map((p) => p.id)))
            }
            className="hidden h-10 shrink-0 rounded-full px-3 text-sm font-semibold text-[#5fcfcb] sm:block"
          >
            {ids.length === pages.length ? "Select none" : "Select all"}
          </button>
        )}
        <button
          onClick={() => {
            setSelecting((v) => !v);
            setSel(new Set());
          }}
          className={cn(
            "h-10 shrink-0 rounded-full px-4 text-sm font-semibold transition-all duration-200 active:scale-95",
            selecting ? "bg-[#5fcfcb] text-[#0b3a3c]" : "bg-white text-[#0b3a3c]",
          )}
        >
          {selecting ? "Done" : "Select"}
        </button>
      </header>
      <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b bg-card/95 px-2 py-1.5 shadow-sm backdrop-blur sm:justify-center">
        {actions.map((a, i) => {
          const btn = (
            <button
              key={a.label}
              onClick={a.go}
              disabled={a.off}
              style={{ animationDelay: `${i * 30}ms` }}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200 animate-in fade-in slide-in-from-top-1 fill-mode-both hover:bg-secondary active:scale-95 disabled:pointer-events-none disabled:opacity-35",
                a.danger && !a.off ? "text-destructive" : "text-primary",
              )}
            >
              <a.icon className="h-4 w-4" />
              {a.label}
            </button>
          );
          return a.menu ? (
            <DropdownMenu key={a.label}>
              <DropdownMenuTrigger asChild>{btn}</DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuLabel>
                  {lastSel ? `After page ${insertAt}` : "At the end"}
                </DropdownMenuLabel>
                <DropdownMenuItem onClick={() => onInsertBlank(insertAt)}>
                  <Plus /> Blank page
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onInsertPdf}>
                  <FileText /> PDF pages…
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onInsertImages}>
                  <ImagePlus /> Image…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            btn
          );
        })}
      </div>
      {!selecting && (
        <p className="shrink-0 bg-card/60 py-1 text-center text-[11px] text-muted-foreground">
          Tap a page to open it · tap Select to pick pages{" "}
          <span className="hidden md:inline">· drag to reorder</span>
        </p>
      )}
      <div ref={grid} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div
          className="grid gap-x-4 gap-y-5 p-4 pb-[calc(env(safe-area-inset-bottom)+24px)]"
          style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${tileW}px, 1fr))` }}
        >
          {pages.map((p, i) => {
            const on = sel.has(p.id);
            return (
              <div
                key={p.id}
                data-ov={p.id}
                draggable={!selecting}
                onDragStart={() => setDrag(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (drag !== null) onMove(drag, i);
                  setDrag(null);
                }}
                className="flex flex-col items-center"
                style={{
                  contentVisibility: "auto",
                  containIntrinsicSize: `${tileW}px ${tileW * 1.5}px`,
                }}
              >
                <button
                  onClick={() => (selecting ? toggle(p.id) : onGo(i))}
                  className={cn(
                    "relative rounded-lg transition-all duration-200 active:scale-95",
                    on &&
                      "scale-[0.96] ring-[3px] ring-[#178C8E] ring-offset-2 ring-offset-[#e9f1f1] dark:ring-offset-[#0b1516]",
                    !selecting &&
                      i === current &&
                      "ring-2 ring-[#5fcfcb] ring-offset-2 ring-offset-[#e9f1f1] dark:ring-offset-[#0b1516]",
                    !selecting && "hover:-translate-y-0.5 hover:shadow-lg",
                  )}
                >
                  <Thumb store={store} page={p} images={images} width={tileW} />
                  {p.bookmarked && (
                    <BookmarkCheck className="absolute right-1 top-1 h-5 w-5 fill-[#5fcfcb] text-[#0b3a3c]" />
                  )}
                  {selecting && (
                    <span
                      className={cn(
                        "absolute bottom-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full border-2 transition-all duration-200",
                        on
                          ? "scale-100 border-[#178C8E] bg-[#178C8E] text-white"
                          : "border-white bg-black/20",
                      )}
                    >
                      {on && <Check className="h-3.5 w-3.5 animate-in zoom-in-50 duration-200" />}
                    </span>
                  )}
                </button>
                <span
                  className={cn(
                    "mt-1.5 max-w-full truncate text-xs tabular-nums",
                    i === current ? "font-semibold text-primary" : "text-muted-foreground",
                  )}
                >
                  {p.title || i + 1}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * The Apothecary focus timer and "now playing" sound control, carried into the notebook
 * so a running session and ambience stay one tap away while reading or writing.
 */
function ApothecaryPills({ mobile, hidden }: { mobile: boolean; hidden: boolean }) {
  const [playing, setPlaying] = useState(() => ambientSound?.getIsPlaying() ?? false);
  useEffect(() => {
    const sound = ambientSound;
    if (!sound) return;
    setPlaying(sound.getIsPlaying());
    return sound.subscribe(() => setPlaying(sound.getIsPlaying()));
  }, []);
  return (
    <div
      className={cn(
        "graphite-chrome absolute z-20 flex items-center gap-2 transition-all duration-300",
        mobile ? "left-2 top-2" : "bottom-3 right-3",
        hidden && "pointer-events-none opacity-0",
      )}
    >
      <FloatingMiniTimer inline />
      {playing && (
        <div className="animate-in fade-in zoom-in-95 duration-300">
          <AmbiencePopover floating />
        </div>
      )}
    </div>
  );
}
