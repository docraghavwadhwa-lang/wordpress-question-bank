import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ElixirSelect } from "@/components/ui/elixir-pickers";
import {
  BookOpen,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FilePlus2,
  FileText,
  Folder as FolderIcon,
  FolderInput,
  FolderPlus,
  Grid2X2,
  HardDrive,
  ImagePlus,
  Layers,
  List,
  MoreVertical,
  NotebookPen,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Star,
  StickyNote,
  Trash2,
  Upload,
  X,
  Zap,
  BookMarked,
  Inbox,
  ArrowUpDown,
  Check,
  ChevronLeft,
  MoreHorizontal,
  SquarePen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { Store } from "@/lib/graphite/store";
import type { Cover, Folder, Notebook, NotebookKind, Page, TemplateId } from "@/lib/graphite/types";
import { COVER_COLORS, FOLDER_COLORS, PAGE_SIZES, PAPER_COLORS, uid } from "@/lib/graphite/types";
import { TEMPLATES } from "@/lib/graphite/render";
import {
  compressImage,
  exportBackup,
  exportPdf,
  importBackup,
  importPdf,
  renderPageCanvas,
  toBlob,
} from "@/lib/graphite/io";
import { CoverArt } from "./Cover";
import { TemplatePreview } from "./Editor";

type View =
  | { kind: "folder"; id: string | null }
  | { kind: "unfiled" }
  | { kind: "favorites" }
  | { kind: "recent" }
  | { kind: "books" }
  | { kind: "trash" }
  | { kind: "search"; q: string };
type Sort = "updated" | "created" | "name";

export function Library({ store, onOpen }: { store: Store; onOpen: (nb: Notebook) => void }) {
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [view, setView] = useState<View>({ kind: "folder", id: null });
  const [sort, setSort] = useState<Sort>(
    () => (localStorage.getItem("graphite-sort") as Sort) || "updated",
  );
  const [grid, setGrid] = useState(() => localStorage.getItem("graphite-grid") !== "list");
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [textHits, setTextHits] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState<NotebookKind | null>(null);
  const [coverFor, setCoverFor] = useState<Notebook | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const pdfIn = useRef<HTMLInputElement>(null);
  const imgIn = useRef<HTMLInputElement>(null);
  const backupIn = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    setNotebooks(await store.notebooks());
    setFolders(await store.folders());
    setUsage(await store.usage());
  }, [store]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    localStorage.setItem("graphite-sort", sort);
    localStorage.setItem("graphite-grid", grid ? "grid" : "list");
  }, [sort, grid]);

  // Search also looks inside typed text and flashcards.
  useEffect(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) {
      setTextHits(new Set());
      if (view.kind === "search") setView({ kind: "folder", id: null });
      return;
    }
    setView({ kind: "search", q: s });
    let live = true;
    const t = setTimeout(async () => {
      const hits = new Set<string>();
      for (const nb of notebooks) {
        if (nb.trashedAt) continue;
        if (nb.cards?.some((c) => `${c.front} ${c.back}`.toLowerCase().includes(s))) {
          hits.add(nb.id);
          continue;
        }
        const ps = await store.pages(nb.id);
        if (
          ps.some(
            (p) =>
              p.title?.toLowerCase().includes(s) ||
              p.elements.some((e) => e.kind === "text" && e.text.toLowerCase().includes(s)),
          )
        )
          hits.add(nb.id);
      }
      if (live) setTextHits(hits);
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, notebooks, store]);

  const folderId = view.kind === "folder" ? view.id : null;
  const sorter = (
    a: { title?: string; name?: string; updatedAt?: number; createdAt: number },
    b: typeof a,
  ) =>
    sort === "name"
      ? (a.title ?? a.name ?? "").localeCompare(b.title ?? b.name ?? "")
      : sort === "created"
        ? b.createdAt - a.createdAt
        : (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt);
  const items = useMemo(() => {
    const live = notebooks.filter((n) => !n.trashedAt);
    switch (view.kind) {
      case "folder":
        return {
          folders: folders
            .filter((f) => !f.trashedAt && f.parentId === view.id)
            .sort((a, b) => a.name.localeCompare(b.name)),
          notebooks: live.filter((n) => n.folderId === view.id).sort(sorter),
        };
      case "unfiled":
        return { folders: [], notebooks: live.filter((n) => !n.folderId).sort(sorter) };
      case "favorites":
        return {
          folders: folders.filter((f) => f.favorite && !f.trashedAt),
          notebooks: live.filter((n) => n.favorite).sort(sorter),
        };
      case "recent":
        return {
          folders: [],
          notebooks: [...live].sort((a, b) => b.openedAt - a.openedAt).slice(0, 30),
        };
      case "books":
        return { folders: [], notebooks: live.filter((n) => n.kind === "pdf").sort(sorter) };
      case "trash":
        return {
          folders: [],
          notebooks: notebooks
            .filter((n) => n.trashedAt)
            .sort((a, b) => b.trashedAt! - a.trashedAt!),
        };
      case "search":
        return {
          folders: folders.filter((f) => !f.trashedAt && f.name.toLowerCase().includes(view.q)),
          notebooks: live
            .filter((n) => n.title.toLowerCase().includes(view.q) || textHits.has(n.id))
            .sort(sorter),
        };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, notebooks, folders, sort, textHits]);

  const crumbs = useMemo(() => {
    const out: Folder[] = [];
    let id = folderId;
    while (id) {
      const f = folders.find((x) => x.id === id);
      if (!f) break;
      out.unshift(f);
      id = f.parentId;
    }
    return out;
  }, [folderId, folders]);

  async function put(nb: Notebook) {
    await store.putNotebook(nb);
    setNotebooks((v) =>
      v.some((x) => x.id === nb.id) ? v.map((x) => (x.id === nb.id ? nb : x)) : [...v, nb],
    );
  }
  function baseNotebook(
    kind: NotebookKind,
    title: string,
    patch: Partial<Notebook> = {},
  ): Notebook {
    const now = Date.now();
    return {
      id: uid(),
      title,
      kind,
      folderId,
      cover: { color: COVER_COLORS[Math.floor(Math.random() * 6)]!, pattern: "solid" },
      createdAt: now,
      updatedAt: now,
      openedAt: now,
      favorite: view.kind === "favorites",
      trashedAt: null,
      pageCount: 1,
      defaults: { template: "ruled-narrow", paper: "#ffffff", ...PAGE_SIZES["A4 portrait"] },
      ...patch,
    };
  }
  async function createNotebook(opts: {
    title: string;
    cover: Cover;
    template: TemplateId;
    paper: string;
    size: keyof typeof PAGE_SIZES;
  }) {
    const sz = PAGE_SIZES[opts.size];
    const nb = baseNotebook("notebook", opts.title || "Untitled notebook", {
      cover: opts.cover,
      defaults: { template: opts.template, paper: opts.paper, w: sz.w, h: sz.h },
    });
    await store.putPage({
      id: uid(),
      notebookId: nb.id,
      index: 0,
      w: sz.w,
      h: sz.h,
      template: opts.template,
      paper: opts.paper,
      elements: [],
    });
    await put(nb);
    setCreating(null);
    onOpen(nb);
  }
  async function quickNote() {
    const nb = baseNotebook(
      "quicknote",
      `Quick note · ${new Date().toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`,
      { defaults: { template: "ruled-narrow", paper: "#fbf6e9", ...PAGE_SIZES["A4 portrait"] } },
    );
    await store.putPage({
      id: uid(),
      notebookId: nb.id,
      index: 0,
      ...PAGE_SIZES["A4 portrait"],
      template: "ruled-narrow",
      paper: "#fbf6e9",
      elements: [],
    });
    await put(nb);
    onOpen(nb);
  }
  async function newDeck(title: string) {
    const nb = baseNotebook("flashcards", title || "Flashcards", {
      cards: [],
      pageCount: 0,
      cover: { color: "#178C8E", pattern: "dots" },
    });
    await put(nb);
    setCreating(null);
    onOpen(nb);
  }
  async function onPdfs(files: File[]) {
    for (const f of files) {
      setBusy(`Importing ${f.name}…`);
      try {
        const nb = baseNotebook("pdf", f.name.replace(/\.pdf$/i, ""), {
          cover: { color: "#e2e8f0", pattern: "solid" },
        });
        const ps = await importPdf(store, f, nb.id, 0, (d, t) =>
          setBusy(`Reading ${f.name}… ${d}/${t} pages`),
        );
        await store.putPages(ps);
        nb.pageCount = ps.length;
        nb.thumb = null;
        if (ps[0])
          try {
            const c = await renderPageCanvas(store, ps[0], 0.32);
            nb.thumb = await store.putAsset(await toBlob(c, "image/webp", 0.7));
          } catch {
            /* the cover picture is optional */
          }
        nb.defaults = {
          ...nb.defaults,
          template: "blank",
          w: ps[0]?.w ?? 794,
          h: ps[0]?.h ?? 1123,
        };
        await put(nb);
        if (files.length === 1) onOpen(nb);
      } catch (e) {
        toast.error(`Couldn't import ${f.name}: ${(e as Error).message}`);
      }
    }
    setBusy(null);
  }
  async function onImages(files: File[]) {
    setBusy("Importing images…");
    const nb = baseNotebook(
      "notebook",
      files.length === 1 ? files[0]!.name.replace(/\.[^.]+$/, "") : "Imported images",
      { cover: { color: "#0e5557", pattern: "linen" } },
    );
    const pages: Page[] = [];
    for (const [i, f] of files.entries()) {
      const { blob, w, h } = await compressImage(f, 1800);
      const asset = await store.putAsset(blob);
      const pw = w > h ? 1123 : 794;
      pages.push({
        id: uid(),
        notebookId: nb.id,
        index: i,
        w: pw,
        h: Math.round(pw * (h / w)),
        template: "blank",
        paper: "#ffffff",
        bg: asset,
        elements: [],
      });
    }
    await store.putPages(pages);
    nb.pageCount = pages.length;
    await put(nb);
    setBusy(null);
    onOpen(nb);
  }
  async function duplicate(nb: Notebook) {
    const copy = {
      ...nb,
      id: uid(),
      title: `${nb.title} copy`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      favorite: false,
      thumb: null,
    };
    const ps = await store.pages(nb.id);
    await store.putPages(ps.map((p) => ({ ...p, id: uid(), notebookId: copy.id })));
    await put(copy);
    toast.success("Duplicated");
  }
  async function newFolder(parentId: string | null) {
    const name = window.prompt("Folder name", "New folder")?.trim();
    if (!name) return;
    const f: Folder = {
      id: uid(),
      name,
      parentId,
      color: FOLDER_COLORS[folders.length % FOLDER_COLORS.length]!,
      createdAt: Date.now(),
      favorite: false,
      trashedAt: null,
    };
    await store.putFolder(f);
    setFolders((v) => [...v, f]);
  }
  async function putFolder(f: Folder) {
    await store.putFolder(f);
    setFolders((v) => v.map((x) => (x.id === f.id ? f : x)));
  }
  async function deleteFolder(f: Folder) {
    if (!window.confirm(`Delete "${f.name}"? Notebooks inside move to Trash.`)) return;
    const ids = new Set<string>([f.id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const x of folders)
        if (x.parentId && ids.has(x.parentId) && !ids.has(x.id)) {
          ids.add(x.id);
          grew = true;
        }
    }
    for (const nb of notebooks)
      if (nb.folderId && ids.has(nb.folderId))
        await store.putNotebook({ ...nb, folderId: null, trashedAt: Date.now() });
    for (const id of ids) await store.deleteFolder(id);
    await refresh();
  }
  async function emptyTrash() {
    if (!window.confirm("Permanently delete everything in Trash?")) return;
    for (const nb of notebooks.filter((n) => n.trashedAt)) await store.purgeNotebook(nb.id);
    await refresh();
  }

  const live = notebooks.filter((n) => !n.trashedAt);
  const liveFolders = folders.filter((f) => !f.trashedAt);
  const countIn = (id: string) => {
    const ids = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const x of liveFolders)
        if (x.parentId && ids.has(x.parentId) && !ids.has(x.id)) {
          ids.add(x.id);
          grew = true;
        }
    }
    return live.filter((n) => n.folderId && ids.has(n.folderId)).length;
  };
  const nav = [
    {
      label: "All notes",
      icon: BookOpen,
      count: live.length,
      active: view.kind === "folder" && !view.id,
      go: () => setView({ kind: "folder", id: null }),
    },
    {
      label: "Unfiled",
      icon: Inbox,
      count: live.filter((n) => !n.folderId).length,
      active: view.kind === "unfiled",
      go: () => setView({ kind: "unfiled" }),
    },
    {
      label: "Favourites",
      icon: Star,
      count: live.filter((n) => n.favorite).length,
      active: view.kind === "favorites",
      go: () => setView({ kind: "favorites" }),
    },
    {
      label: "Recent",
      icon: Clock,
      count: null,
      active: view.kind === "recent",
      go: () => setView({ kind: "recent" }),
    },
    {
      label: "Books",
      icon: BookMarked,
      count: live.filter((n) => n.kind === "pdf").length,
      active: view.kind === "books",
      go: () => setView({ kind: "books" }),
    },
    {
      label: "Trash",
      icon: Trash2,
      count: notebooks.length - live.length,
      active: view.kind === "trash",
      go: () => setView({ kind: "trash" }),
    },
  ];
  const fmt = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);
  const title =
    view.kind === "folder"
      ? (crumbs[crumbs.length - 1]?.name ?? "All notes")
      : view.kind === "unfiled"
        ? "Unfiled"
        : view.kind === "favorites"
          ? "Favourites"
          : view.kind === "recent"
            ? "Recent"
            : view.kind === "books"
              ? "Books & PDFs"
              : view.kind === "trash"
                ? "Trash"
                : "Search results";
  const curFolder = crumbs[crumbs.length - 1];
  const goFolder = (id: string | null) => {
    setQ("");
    setSearchOpen(false);
    setView({ kind: "folder", id });
  };

  // What makes sense to create from the section you're looking at.
  const canCreateHere = view.kind !== "trash" && view.kind !== "search";
  const scopedOptions = {
    notes: view.kind !== "books",
    folder: view.kind === "folder",
    books: true,
    tools: false,
  };
  const newMenu = (trigger: React.ReactNode, scoped = false) => {
    const o = scoped ? scopedOptions : { notes: true, folder: true, books: true, tools: true };
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align={scoped ? "start" : "end"} className="w-56">
          {scoped && (
            <p className="px-2 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Add to {title}
            </p>
          )}
          {o.notes && (
            <>
              <DropdownMenuItem onClick={() => setCreating("notebook")}>
                <NotebookPen /> Notebook
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void quickNote()}>
                <Zap /> Quick note
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setCreating("flashcards")}>
                <Layers /> Flashcard deck
              </DropdownMenuItem>
            </>
          )}
          {o.folder && (
            <DropdownMenuItem onClick={() => void newFolder(folderId)}>
              <FolderPlus /> {folderId ? "Folder inside" : "Folder"}
            </DropdownMenuItem>
          )}
          {o.notes && o.books && <DropdownMenuSeparator />}
          {o.books && (
            <>
              <DropdownMenuItem onClick={() => pdfIn.current?.click()}>
                <FileText /> Import books
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => imgIn.current?.click()}>
                <ImagePlus /> Import images / scans
              </DropdownMenuItem>
            </>
          )}
          {o.tools && (
            <>
              <DropdownMenuItem onClick={() => backupIn.current?.click()}>
                <Upload /> Open Graphite file
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void exportBackup(store)}>
                <Download /> Back up all notes
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };
  /** "+" tile that sits inside the current section, first in its grid or list. */
  const newTile = (big = false) =>
    newMenu(
      <button
        aria-label={`Add to ${title}`}
        className={cn(
          "graphite-new-tile group text-left animate-in fade-in zoom-in-95 fill-mode-both duration-300",
          big
            ? "mx-auto flex w-full max-w-xs flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-accent/40 bg-accent/5 px-6 py-10 text-center transition-colors hover:border-accent hover:bg-accent/10"
            : grid
              ? "block w-full"
              : "flex w-full items-center gap-3 py-2.5",
        )}
      >
        <span
          className={cn(
            "grid place-items-center border-2 border-dashed border-accent/45 text-accent transition-all duration-300 group-hover:border-accent group-hover:bg-accent/10 group-active:scale-95",
            big
              ? "h-16 w-16 rounded-full border-solid bg-gradient-to-br from-[#0b3a3c] to-[#178C8E] text-white shadow-xl shadow-[#178C8E]/30"
              : grid
                ? "aspect-[3/4] w-full rounded-xl bg-accent/[0.04]"
                : "h-11 w-11 shrink-0 rounded-xl",
          )}
        >
          <Plus
            className={cn(
              "graphite-new-plus transition-transform duration-300 group-hover:rotate-90",
              big ? "h-8 w-8" : grid ? "h-9 w-9" : "h-5 w-5",
            )}
          />
        </span>
        {big ? (
          <span>
            <span className="block font-semibold text-primary">Nothing here yet</span>
            <span className="mt-1 block text-xs text-muted-foreground">
              Tap + to add {view.kind === "books" ? "a book or scans" : "a notebook, note, deck or book"}
            </span>
          </span>
        ) : (
          <span className={cn("block font-semibold text-accent", grid ? "mt-2 text-sm" : "text-sm")}>
            New
          </span>
        )}
      </button>,
      true,
    );

  const folderRow = (f: Folder, depth: number): React.ReactNode => {
    const kids = liveFolders
      .filter((x) => x.parentId === f.id)
      .sort((a, b) => a.name.localeCompare(b.name));
    const open = expanded.has(f.id);
    const active = folderId === f.id && view.kind === "folder";
    return (
      <div key={f.id}>
        <div
          className={cn(
            "group flex items-center rounded-xl pr-1.5 transition-colors duration-200",
            active ? "bg-primary/10 text-primary" : "hover:bg-secondary/70",
          )}
          style={{ paddingLeft: 6 + depth * 14 }}
        >
          <button
            onClick={() =>
              setExpanded((s) => {
                const n = new Set(s);
                if (n.has(f.id)) n.delete(f.id);
                else n.add(f.id);
                return n;
              })
            }
            aria-label={open ? "Collapse" : "Expand"}
            className={cn(
              "grid h-7 w-5 shrink-0 place-items-center text-muted-foreground",
              !kids.length && "invisible",
            )}
          >
            <ChevronRight
              className={cn("h-3.5 w-3.5 transition-transform duration-200", open && "rotate-90")}
            />
          </button>
          <button
            onClick={() => goFolder(f.id)}
            className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-sm"
          >
            <FolderIcon
              className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110"
              style={{ color: f.color }}
              fill={f.color}
              fillOpacity={0.25}
            />
            <span className={cn("truncate", active && "font-semibold")}>{f.name}</span>
          </button>
          <span className="text-xs tabular-nums text-muted-foreground">{countIn(f.id)}</span>
        </div>
        {open && kids.length > 0 && (
          <div className="animate-in fade-in slide-in-from-top-1 duration-200">
            {kids.map((k) => folderRow(k, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-2 pb-28 pt-3 sm:px-4">
      <div className="flex min-h-[calc(100vh-9rem)] overflow-hidden rounded-3xl border bg-card shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-500">
        {/* Sidebar (tablet & desktop) */}
        <aside className="hidden w-64 shrink-0 flex-col border-r bg-secondary/30 md:flex">
          <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#0b3a3c] to-[#178C8E] text-[#5fcfcb] shadow-md shadow-[#178C8E]/30">
              <NotebookPen className="h-4.5 w-4.5" />
            </span>
            <span className="font-display text-2xl leading-none text-primary">Graphite</span>
          </div>
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            <p className="px-2.5 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Notebooks
            </p>
            {nav.map((n, i) => (
              <button
                key={n.label}
                onClick={() => {
                  setQ("");
                  setSearchOpen(false);
                  n.go();
                }}
                style={{ animationDelay: `${i * 40}ms` }}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-all duration-200 animate-in fade-in slide-in-from-left-2 fill-mode-both",
                  n.active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-foreground/85 hover:bg-secondary/80",
                )}
              >
                <n.icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 truncate font-medium">{n.label}</span>
                {n.count !== null && (
                  <span
                    className={cn(
                      "text-xs tabular-nums",
                      n.active ? "text-primary-foreground/80" : "text-muted-foreground",
                    )}
                  >
                    {n.count}
                  </span>
                )}
              </button>
            ))}
            <div className="mx-2.5 my-3 h-px bg-border" />
            <p className="flex items-center justify-between px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Folders
              <button
                onClick={() => void newFolder(null)}
                aria-label="New folder"
                className="grid h-6 w-6 place-items-center rounded-full transition-colors hover:bg-secondary hover:text-primary"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </p>
            {liveFolders.filter((f) => !f.parentId).length ? (
              liveFolders
                .filter((f) => !f.parentId)
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((f) => folderRow(f, 0))
            ) : (
              <button
                onClick={() => void newFolder(null)}
                className="mx-1 mt-1 w-[calc(100%-0.5rem)] rounded-xl border border-dashed px-3 py-2 text-left text-xs text-muted-foreground hover:border-accent hover:text-accent"
              >
                + Make a folder for each subject
              </button>
            )}
          </div>
          <div className="border-t px-4 py-3 text-[11px] text-muted-foreground">
            {usage && (
              <p className="flex items-center gap-1.5">
                <HardDrive className="h-3.5 w-3.5" /> {fmt(usage.used)} used on this device
              </p>
            )}
            <button
              onClick={() => void exportBackup(store)}
              className="mt-1 flex items-center gap-1.5 font-semibold text-accent"
            >
              <Download className="h-3.5 w-3.5" /> Back up all notes
            </button>
          </div>
        </aside>

        {/* Main */}
        <section className="relative flex min-w-0 flex-1 flex-col">
          <div className="flex h-14 shrink-0 items-center gap-1 border-b px-2 sm:px-3">
            {view.kind === "folder" && curFolder ? (
              <Button
                size="icon"
                variant="ghost"
                className="rounded-full"
                aria-label="Back"
                onClick={() => goFolder(curFolder.parentId)}
              >
                <ChevronLeft className="h-5 w-5" />
              </Button>
            ) : (
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#0b3a3c] to-[#178C8E] text-[#5fcfcb] md:hidden">
                <NotebookPen className="h-4 w-4" />
              </span>
            )}
            {searchOpen ? (
              <div className="relative min-w-0 flex-1 animate-in fade-in slide-in-from-right-2 duration-200">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  autoFocus
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search titles, typed text and flashcards"
                  className="h-10 rounded-full bg-secondary/60 pl-10 pr-9"
                />
                <button
                  onClick={() => {
                    setQ("");
                    setSearchOpen(false);
                  }}
                  aria-label="Close search"
                  className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-secondary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="ml-1 min-w-0 flex-1 md:hidden">
                <p className="font-display text-xl leading-none text-primary">Graphite</p>
                <p className="text-[11px] text-muted-foreground">{live.length} notes</p>
              </div>
            )}
            {!searchOpen && <div className="hidden flex-1 md:block" />}
            {!searchOpen && (
              <Button
                size="icon"
                variant="ghost"
                className="rounded-full"
                onClick={() => setSearchOpen(true)}
                aria-label="Search"
              >
                <Search className="h-5 w-5" />
              </Button>
            )}
            <Button
              size="icon"
              variant="ghost"
              className="rounded-full"
              onClick={() => setGrid((g) => !g)}
              aria-label={grid ? "List view" : "Grid view"}
            >
              {grid ? <List className="h-5 w-5" /> : <Grid2X2 className="h-5 w-5" />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" className="rounded-full" aria-label="Sort">
                  <ArrowUpDown className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Sort by</DropdownMenuLabel>
                {(
                  [
                    ["updated", "Last edited"],
                    ["created", "Date created"],
                    ["name", "Name"],
                  ] as const
                ).map(([v, l]) => (
                  <DropdownMenuItem key={v} onClick={() => setSort(v)}>
                    <Check className={cn("h-4 w-4", sort !== v && "opacity-0")} /> {l}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {view.kind === "trash" && items.notebooks.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="rounded-full text-destructive"
                onClick={() => void emptyTrash()}
              >
                Empty
              </Button>
            )}
            {newMenu(
              <Button size="icon" variant="ghost" className="rounded-full" aria-label="New">
                <SquarePen className="h-5 w-5" />
              </Button>,
            )}
          </div>

          {/* Phone: sections as chips */}
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b px-3 py-2 md:hidden">
            {nav.map((n) => (
              <button
                key={n.label}
                onClick={() => {
                  setQ("");
                  setSearchOpen(false);
                  n.go();
                }}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-95",
                  n.active ? "bg-primary text-primary-foreground shadow-sm" : "bg-secondary/70 text-foreground/80",
                )}
              >
                <n.icon className="h-3.5 w-3.5" />
                {n.label}
                {!!n.count && <span className="opacity-70">{n.count}</span>}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-10 pt-4 sm:px-5">
            <div
              key={`${view.kind}-${folderId}`}
              className="mb-4 flex items-center gap-2 animate-in fade-in slide-in-from-left-2 duration-300"
            >
              {view.kind === "folder" && curFolder ? (
                <FolderIcon
                  className="h-7 w-7 shrink-0"
                  style={{ color: curFolder.color }}
                  fill={curFolder.color}
                  fillOpacity={0.25}
                />
              ) : (
                (() => {
                  const I = nav.find((n) => n.active)?.icon ?? Search;
                  return <I className="h-6 w-6 shrink-0 text-accent" />;
                })()
              )}
              <h2 className="min-w-0 truncate font-display text-2xl text-primary sm:text-3xl">{title}</h2>
            </div>
            {view.kind === "folder" && crumbs.length > 1 && (
              <div className="-mt-2 mb-4 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                <button className="hover:text-primary" onClick={() => goFolder(null)}>
                  All notes
                </button>
                {crumbs.slice(0, -1).map((c) => (
                  <span key={c.id} className="flex items-center gap-1">
                    <ChevronRight className="h-3 w-3" />
                    <button className="hover:text-primary" onClick={() => goFolder(c.id)}>
                      {c.name}
                    </button>
                  </span>
                ))}
              </div>
            )}

            {!items.folders.length &&
              !items.notebooks.length &&
              (view.kind === "folder" && !folderId && !live.length ? (
                <EmptyState
                  onNotebook={() => setCreating("notebook")}
                  onQuick={() => void quickNote()}
                  onPdf={() => pdfIn.current?.click()}
                  onDeck={() => setCreating("flashcards")}
                />
              ) : (
                canCreateHere ? (
                  <div className="py-6">{newTile(true)}</div>
                ) : (
                  <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground animate-in fade-in duration-300">
                    {view.kind === "trash" ? "Trash is empty." : "Nothing matches."}
                  </p>
                )
              ))}

            {items.folders.length > 0 && (
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Folders
              </p>
            )}
            <div
              className={cn(
                "mb-6",
                grid
                  ? "grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-5"
                  : "divide-y",
                !items.folders.length && "hidden",
              )}
            >
            {items.folders.map((f, i) => (
              <div
                key={f.id}
                style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}
                className={cn(
                  "group relative animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-300",
                  !grid && "flex items-center gap-3 py-2.5",
                )}
              >
                <button
                  onClick={() => goFolder(f.id)}
                  className={
                    grid ? "block w-full" : "flex min-w-0 flex-1 items-center gap-3 text-left"
                  }
                >
                  {grid ? (
                    <div
                      className="relative grid aspect-[4/3] place-items-center rounded-2xl ring-1 ring-black/5 transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-xl"
                      style={{ background: `linear-gradient(160deg, ${f.color}33, ${f.color}12)` }}
                    >
                      <FolderIcon
                        className="h-14 w-14 transition-transform duration-300 group-hover:scale-110"
                        style={{ color: f.color }}
                        fill={f.color}
                        fillOpacity={0.35}
                      />
                    </div>
                  ) : (
                    <span
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl"
                      style={{ background: `${f.color}1f` }}
                    >
                      <FolderIcon className="h-5 w-5" style={{ color: f.color }} fill={f.color} fillOpacity={0.3} />
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className={cn("block truncate font-semibold", grid && "mt-2 text-sm")}>
                      {f.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {countIn(f.id)} notes
                      {liveFolders.some((x) => x.parentId === f.id) &&
                        ` · ${liveFolders.filter((x) => x.parentId === f.id).length} folders`}
                    </span>
                  </span>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className={cn(
                        "grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary",
                        grid && "absolute right-1 top-1 bg-card/90 shadow-sm",
                      )}
                      aria-label="Folder options"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem
                      onClick={() => {
                        const n = window.prompt("Rename folder", f.name)?.trim();
                        if (n) void putFolder({ ...f, name: n });
                      }}
                    >
                      <Pencil /> Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => void newFolder(f.id)}>
                      <FolderPlus /> New folder inside
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => void putFolder({ ...f, favorite: !f.favorite })}
                    >
                      <Star /> {f.favorite ? "Unfavourite" : "Favourite"}
                    </DropdownMenuItem>
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>
                        <Palette className="mr-2 h-4 w-4" /> Colour
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent>
                        <div className="grid grid-cols-4 gap-2 p-2">
                          {FOLDER_COLORS.map((c) => (
                            <button
                              key={c}
                              className={cn(
                                "h-6 w-6 rounded-full ring-offset-2 ring-offset-popover",
                                f.color === c && "ring-2 ring-primary",
                              )}
                              style={{ background: c }}
                              onClick={() => void putFolder({ ...f, color: c })}
                            />
                          ))}
                        </div>
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                    <MoveMenu
                      folders={folders.filter((x) => x.id !== f.id)}
                      onMove={(id) => void putFolder({ ...f, parentId: id })}
                    />
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive"
                      onClick={() => void deleteFolder(f)}
                    >
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
            </div>
            {(items.notebooks.length > 0 || (canCreateHere && items.folders.length > 0)) && (
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Notebooks
              </p>
            )}
            <div
              className={
                grid
                  ? "grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-5"
                  : "divide-y"
              }
            >
            {canCreateHere && (items.notebooks.length > 0 || items.folders.length > 0) && newTile()}
            {items.notebooks.map((nb, i) => (
              <NotebookTile
                key={nb.id}
                index={i}
                store={store}
                nb={nb}
                grid={grid}
                folders={folders}
                trash={view.kind === "trash"}
                onOpen={() => onOpen(nb)}
                onPut={(n) => void put(n)}
                onDuplicate={() => void duplicate(nb)}
                onCover={() => setCoverFor(nb)}
                onPurge={async () => {
                  if (window.confirm(`Permanently delete "${nb.title}"?`)) {
                    await store.purgeNotebook(nb.id);
                    await refresh();
                  }
                }}
                onExportPdf={async () => {
                  setBusy("Preparing PDF…");
                  try {
                    await exportPdf(store, nb.title, await store.pages(nb.id), (d, t) =>
                      setBusy(`Preparing PDF… ${d}/${t}`),
                    );
                  } finally {
                    setBusy(null);
                  }
                }}
                onShare={() => void exportBackup(store, [nb.id])}
              />
            ))}
            </div>
          </div>

        </section>
      </div>

      <input
        ref={pdfIn}
        type="file"
        accept="application/pdf"
        multiple
        hidden
        onChange={(e) => {
          const f = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (f.length) void onPdfs(f);
        }}
      />
      <input
        ref={imgIn}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const f = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (f.length) void onImages(f);
        }}
      />
      <input
        ref={backupIn}
        type="file"
        accept=".graphite,application/json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setBusy("Opening file…");
          try {
            const n = await importBackup(store, f);
            toast.success(`Imported ${n} notebook${n === 1 ? "" : "s"}`);
            await refresh();
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            setBusy(null);
          }
        }}
      />

      <NewNotebookDialog
        open={creating === "notebook"}
        onClose={() => setCreating(null)}
        onCreate={(o) => void createNotebook(o)}
      />
      <Dialog open={creating === "flashcards"} onOpenChange={(o) => !o && setCreating(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>New flashcard deck</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void newDeck(String(new FormData(e.currentTarget).get("t") ?? ""));
            }}
            className="space-y-3"
          >
            <Input name="t" autoFocus placeholder="e.g. Pharmacology – antiepileptics" />
            <Button type="submit" className="w-full">
              Create deck
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <CoverDialog
        nb={coverFor}
        onClose={() => setCoverFor(null)}
        onSave={(c) => {
          if (coverFor) void put({ ...coverFor, cover: c });
          setCoverFor(null);
        }}
      />
      {busy && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/30">
          <div className="rounded-xl bg-card px-6 py-4 font-semibold text-primary shadow-lg">
            {busy}
          </div>
        </div>
      )}
    </div>
  );
}

function MoveMenu({ folders, onMove }: { folders: Folder[]; onMove: (id: string | null) => void }) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <FolderInput className="mr-2 h-4 w-4" /> Move to
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
        <DropdownMenuItem onClick={() => onMove(null)}>All notes (top level)</DropdownMenuItem>
        {folders
          .filter((f) => !f.trashedAt)
          .map((f) => (
            <DropdownMenuItem key={f.id} onClick={() => onMove(f.id)}>
              <FolderIcon style={{ color: f.color }} /> {f.name}
            </DropdownMenuItem>
          ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

function NotebookTile({
  index = 0,
  store,
  nb,
  grid,
  folders,
  trash,
  onOpen,
  onPut,
  onDuplicate,
  onCover,
  onPurge,
  onExportPdf,
  onShare,
}: {
  index?: number;
  store: Store;
  nb: Notebook;
  grid: boolean;
  folders: Folder[];
  trash: boolean;
  onOpen: () => void;
  onPut: (n: Notebook) => void;
  onDuplicate: () => void;
  onCover: () => void;
  onPurge: () => void;
  onExportPdf: () => void;
  onShare: () => void;
}) {
  const [thumb, setThumb] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (nb.thumb && nb.kind !== "notebook")
      void store.assetUrl(nb.thumb).then((u) => live && setThumb(u));
    return () => {
      live = false;
    };
  }, [store, nb.thumb, nb.kind]);
  const sub =
    nb.kind === "flashcards"
      ? `${nb.cards?.length ?? 0} cards`
      : `${nb.pageCount} page${nb.pageCount === 1 ? "" : "s"}`;
  const when = new Date(nb.updatedAt).toLocaleDateString([], {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const art =
    nb.kind === "notebook" || nb.kind === "flashcards" || !thumb ? (
      <div className="relative">
        {nb.kind === "flashcards" ? (
          <div className="relative aspect-[3/4]">
            <span className="absolute inset-0 translate-x-2 -translate-y-2 rotate-3 rounded-lg bg-[#5fcfcb]/40" />
            <CoverArt cover={nb.cover} title={nb.title} className="absolute inset-0" />
            <Layers className="absolute bottom-3 right-3 h-5 w-5 text-white/80" />
          </div>
        ) : nb.kind === "notebook" ? (
          <CoverArt cover={nb.cover} title={nb.title} className="aspect-[3/4]" />
        ) : (
          <div
            className="relative aspect-[3/4] overflow-hidden rounded-xl bg-[#fbfdfd] shadow ring-1 ring-black/10"
            style={{
              backgroundImage:
                "repeating-linear-gradient(to bottom, transparent 0 13px, rgba(23,140,142,0.18) 13px 14px)",
              backgroundPosition: "0 22px",
            }}
          >
            <span className="absolute inset-y-0 left-[18%] w-px bg-rose-300/70" />
            <span className="absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-[#0b3a3c] text-[#5fcfcb] shadow">
              {nb.kind === "pdf" ? (
                <FileText className="h-4 w-4" />
              ) : (
                <StickyNote className="h-4 w-4" />
              )}
            </span>
          </div>
        )}
      </div>
    ) : (
      <img
        src={thumb}
        alt=""
        className="aspect-[3/4] w-full rounded-md bg-white object-cover object-top shadow ring-1 ring-black/10"
      />
    );
  return (
    <div
      style={{ animationDelay: `${Math.min(index, 14) * 35}ms` }}
      className={cn(
        "group relative animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-300",
        !grid && "flex items-center gap-3 py-2.5",
      )}
    >
      <button
        onClick={trash ? undefined : onOpen}
        className={
          grid ? "block w-full text-left" : "flex min-w-0 flex-1 items-center gap-3 text-left"
        }
        disabled={trash}
      >
        <div
          className={
            grid
              ? "rounded-xl transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-xl group-active:scale-[0.98]"
              : "w-11 shrink-0 transition-transform duration-200 group-hover:-rotate-2 group-hover:scale-105"
          }
        >
          {art}
        </div>
        <span className="min-w-0">
          <span
            className={cn("flex items-center gap-1 truncate font-semibold", grid && "mt-2 text-sm")}
          >
            {nb.favorite && <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />}
            <span className="truncate">{nb.title}</span>
          </span>
          <span className="block text-xs text-muted-foreground">
            {sub} · {when}
          </span>
        </span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className={cn(
              "grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary",
              grid && "absolute right-1 top-1 bg-card/90 shadow-sm",
            )}
            aria-label="Options"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {trash ? (
            <>
              <DropdownMenuItem onClick={() => onPut({ ...nb, trashedAt: null })}>
                <RotateCcw /> Restore
              </DropdownMenuItem>
              <DropdownMenuItem className="text-destructive" onClick={onPurge}>
                <Trash2 /> Delete forever
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem onClick={onOpen}>
                <BookOpen /> Open
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  const t = window.prompt("Rename", nb.title)?.trim();
                  if (t) onPut({ ...nb, title: t });
                }}
              >
                <Pencil /> Rename
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onPut({ ...nb, favorite: !nb.favorite })}>
                <Star /> {nb.favorite ? "Unfavourite" : "Favourite"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onCover}>
                <Palette /> Change cover
              </DropdownMenuItem>
              <MoveMenu folders={folders} onMove={(id) => onPut({ ...nb, folderId: id })} />
              {nb.kind !== "flashcards" && (
                <DropdownMenuItem onClick={onDuplicate}>
                  <Copy /> Duplicate
                </DropdownMenuItem>
              )}
              {nb.kind !== "flashcards" && (
                <DropdownMenuItem onClick={onExportPdf}>
                  <Download /> Export PDF
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={onShare}>
                <FilePlus2 /> Share as Graphite file
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive"
                onClick={() => onPut({ ...nb, trashedAt: Date.now() })}
              >
                <Trash2 /> Move to Trash
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function EmptyState({
  onNotebook,
  onQuick,
  onPdf,
  onDeck,
}: {
  onNotebook: () => void;
  onQuick: () => void;
  onPdf: () => void;
  onDeck: () => void;
}) {
  const tiles = [
    { icon: NotebookPen, title: "New notebook", text: "Choose a cover and paper", go: onNotebook },
    { icon: Zap, title: "Quick note", text: "Start writing instantly", go: onQuick },
    { icon: FileText, title: "Import books", text: "Books, PDFs, notes, slides and papers", go: onPdf },
    { icon: Layers, title: "Flashcards", text: "Spaced-repetition revision", go: onDeck },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {tiles.map((t) => (
        <button
          key={t.title}
          onClick={t.go}
          style={{ animationDelay: `${tiles.indexOf(t) * 70}ms` }}
          className="flex items-center gap-3 rounded-2xl border bg-card p-4 text-left shadow-sm transition-all duration-200 animate-in fade-in slide-in-from-bottom-3 fill-mode-both hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-md active:scale-[0.98]"
        >
          <span className="grid h-11 w-11 place-items-center rounded-lg bg-secondary text-accent">
            <t.icon className="h-5 w-5" />
          </span>
          <span>
            <span className="block font-display text-lg text-primary">{t.title}</span>
            <span className="text-xs text-muted-foreground">{t.text}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

const PATTERNS: Cover["pattern"][] = ["solid", "stripes", "dots", "grid", "linen"];
function CoverPicker({
  cover,
  setCover,
  title,
}: {
  cover: Cover;
  setCover: (c: Cover) => void;
  title: string;
}) {
  return (
    <div className="flex gap-4">
      <CoverArt cover={cover} title={title} className="aspect-[3/4] w-24 shrink-0" />
      <div className="space-y-2">
        <div className="grid grid-cols-7 gap-1.5">
          {COVER_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setCover({ ...cover, color: c })}
              className={cn(
                "h-6 w-6 rounded-full ring-offset-2",
                cover.color === c ? "ring-2 ring-primary" : "ring-1 ring-black/10",
              )}
              style={{ background: c }}
              aria-label={c}
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {PATTERNS.map((p) => (
            <button
              key={p}
              onClick={() => setCover({ ...cover, pattern: p })}
              className={cn(
                "rounded-md border px-2 py-0.5 text-xs capitalize",
                cover.pattern === p && "border-primary bg-secondary font-semibold",
              )}
            >
              {p}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
function CoverDialog({
  nb,
  onClose,
  onSave,
}: {
  nb: Notebook | null;
  onClose: () => void;
  onSave: (c: Cover) => void;
}) {
  const [cover, setCover] = useState<Cover>(nb?.cover ?? { color: "#178C8E", pattern: "solid" });
  useEffect(() => {
    if (nb) setCover(nb.cover);
  }, [nb]);
  return (
    <Dialog open={!!nb} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Cover</DialogTitle>
        </DialogHeader>
        <CoverPicker cover={cover} setCover={setCover} title={nb?.title ?? ""} />
        <Button onClick={() => onSave(cover)}>Save</Button>
      </DialogContent>
    </Dialog>
  );
}

function NewNotebookDialog({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (o: {
    title: string;
    cover: Cover;
    template: TemplateId;
    paper: string;
    size: keyof typeof PAGE_SIZES;
  }) => void;
}) {
  const [title, setTitle] = useState("");
  const [cover, setCover] = useState<Cover>({ color: "#0b3a3c", pattern: "solid" });
  const [template, setTemplate] = useState<TemplateId>("ruled-narrow");
  const [paper, setPaper] = useState("#ffffff");
  const [size, setSize] = useState<keyof typeof PAGE_SIZES>("A4 portrait");
  useEffect(() => {
    if (open) {
      setTitle("");
      setCover({
        color: COVER_COLORS[Math.floor(Math.random() * COVER_COLORS.length)]!,
        pattern: "solid",
      });
    }
  }, [open]);
  const sz = PAGE_SIZES[size];
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New notebook</DialogTitle>
        </DialogHeader>
        <Input
          autoFocus
          placeholder="Title, e.g. Medicine – Cardiology"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <p className="text-sm font-semibold">Cover</p>
        <CoverPicker cover={cover} setCover={setCover} title={title} />
        <p className="text-sm font-semibold">Paper</p>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              onClick={() => setTemplate(t.id)}
              className={cn(
                "flex flex-col items-center gap-1 rounded-lg p-1 text-[10px]",
                template === t.id ? "bg-secondary ring-2 ring-primary" : "hover:bg-secondary/60",
              )}
            >
              <TemplatePreview template={t.id} paper={paper} w={sz.w} h={sz.h} size={56} />
              {t.name}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PAPER_COLORS.map((c) => (
            <button
              key={c.id}
              onClick={() => setPaper(c.id)}
              title={c.name}
              className={cn(
                "h-7 w-7 rounded-full ring-offset-2",
                paper === c.id ? "ring-2 ring-primary" : "ring-1 ring-black/15",
              )}
              style={{ background: c.id }}
            />
          ))}
          <ElixirSelect
            value={size as string}
            onChange={(v) => setSize(v as keyof typeof PAGE_SIZES)}
            className="ml-auto"
            ariaLabel="Page size"
            options={Object.keys(PAGE_SIZES).map((k) => ({ value: k, label: k }))}
          />
        </div>
        <Button onClick={() => onCreate({ title: title.trim(), cover, template, paper, size })}>
          Create
        </Button>
      </DialogContent>
    </Dialog>
  );
}
