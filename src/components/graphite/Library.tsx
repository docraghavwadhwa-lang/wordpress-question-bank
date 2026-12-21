import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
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
  Zap, BookMarked
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { compressImage, exportBackup, exportPdf, importBackup, importPdf } from "@/lib/graphite/io";
import { CoverArt } from "./Cover";
import { TemplatePreview } from "./Editor";

type View =
  | { kind: "folder"; id: string | null }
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
      favorite: false,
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
          setBusy(`Importing ${f.name}… ${d}/${t}`),
        );
        await store.putPages(ps);
        nb.pageCount = ps.length;
        if (ps[0]?.bg) nb.thumb = null;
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

  const nav = [
    {
      label: "All notes",
      icon: BookOpen,
      active: view.kind === "folder" && !view.id,
      go: () => setView({ kind: "folder", id: null }),
    },
    {
      label: "Favourites",
      icon: Star,
      active: view.kind === "favorites",
      go: () => setView({ kind: "favorites" }),
    },
    {
      label: "Recent",
      icon: Clock,
      active: view.kind === "recent",
      go: () => setView({ kind: "recent" }),
    },
    {
      label: "Books",
      icon: BookMarked,
      active: view.kind === "books",
      go: () => setView({ kind: "books" }),
    },
    {
      label: "Trash",
      icon: Trash2,
      active: view.kind === "trash",
      go: () => setView({ kind: "trash" }),
    },
  ];
  const fmt = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);
  const title =
    view.kind === "folder"
      ? (crumbs[crumbs.length - 1]?.name ?? "All notes")
      : view.kind === "favorites"
        ? "Favourites"
        : view.kind === "recent"
          ? "Recent"
          : view.kind === "books"
            ? "Books & PDFs"
            : view.kind === "trash"
            ? "Trash"
            : "Search results";

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-4">
      {/* Hero */}
      <div className="relative mb-4 flex items-center gap-3 overflow-hidden rounded-3xl border border-[#2aa3a4]/40 bg-gradient-to-br from-[#0b3a3c] via-[#0e4c4e] to-[#178C8E] p-4 text-white shadow-lg shadow-black/20 animate-in fade-in slide-in-from-top-3 duration-500 sm:p-6">
        <span className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-[#5fcfcb]/20 blur-3xl motion-safe:animate-pulse" />
        <span className="pointer-events-none absolute -bottom-20 left-1/3 h-40 w-40 rounded-full bg-[#2aa3a4]/20 blur-3xl" />
        <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/25 backdrop-blur sm:h-14 sm:w-14">
          <NotebookPen className="h-6 w-6 text-[#5fcfcb] sm:h-7 sm:w-7" />
        </span>
        <div className="relative min-w-0 flex-1">
          <h1 className="font-display text-3xl leading-none sm:text-4xl">Graphite</h1>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#5fcfcb]">
            {notebooks.filter((n) => !n.trashedAt).length} notes
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="relative h-11 gap-2 rounded-full bg-[#5fcfcb] px-5 font-semibold text-[#0b3a3c] shadow-md transition-transform hover:scale-105 hover:bg-[#5fcfcb]/90 active:scale-95">
              <Plus className="h-4 w-4" /> New
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={() => setCreating("notebook")}>
              <NotebookPen /> Notebook
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void quickNote()}>
              <Zap /> Quick note
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setCreating("flashcards")}>
              <Layers /> Flashcard deck
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void newFolder(folderId)}>
              <FolderPlus /> Folder
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => pdfIn.current?.click()}>
              <FileText /> Import books
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => imgIn.current?.click()}>
              <ImagePlus /> Import images / scans
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => backupIn.current?.click()}>
              <Upload /> Open Graphite file
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void exportBackup(store)}>
              <Download /> Back up all notes
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Quick actions */}
      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0">
        {[
          { icon: NotebookPen, label: "Notebook", go: () => setCreating("notebook") },
          { icon: Zap, label: "Quick note", go: () => void quickNote() },
          { icon: FileText, label: "Import books", go: () => pdfIn.current?.click() },
          { icon: Layers, label: "Flashcards", go: () => setCreating("flashcards") },
        ].map((a, i) => (
          <button
            key={a.label}
            onClick={a.go}
            style={{ animationDelay: `${i * 60}ms` }}
            className="group flex shrink-0 items-center gap-2.5 rounded-2xl border bg-card px-4 py-3 text-sm font-semibold text-primary shadow-sm transition-all duration-200 animate-in fade-in slide-in-from-bottom-2 fill-mode-both hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-md active:scale-95"
          >
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-secondary text-accent transition-transform group-hover:rotate-6">
              <a.icon className="h-4 w-4" />
            </span>
            {a.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-4 md:flex-row">
        {/* Sidebar */}
        <aside className="md:w-52 md:shrink-0">
          <nav className="no-scrollbar flex gap-1 overflow-x-auto md:flex-col">
            {nav.map((n) => (
              <button
                key={n.label}
                onClick={() => {
                  setQ("");
                  n.go();
                }}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition-all duration-200 md:rounded-xl",
                  n.active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "border bg-card text-foreground/80 hover:bg-secondary md:border-transparent md:bg-transparent",
                )}
              >
                <n.icon className="h-4 w-4" />
                {n.label}
              </button>
            ))}
          </nav>
          <div className="mt-4 hidden md:block">
            <p className="mb-1 flex items-center justify-between px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Folders{" "}
              <button onClick={() => void newFolder(null)} aria-label="New folder">
                <Plus className="h-3.5 w-3.5" />
              </button>
            </p>
            {folders
              .filter((f) => !f.parentId && !f.trashedAt)
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    setQ("");
                    setView({ kind: "folder", id: f.id });
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm",
                    folderId === f.id
                      ? "bg-secondary font-semibold text-primary"
                      : "hover:bg-secondary/60",
                  )}
                >
                  <FolderIcon
                    className="h-4 w-4 shrink-0"
                    style={{ color: f.color }}
                    fill={f.color}
                    fillOpacity={0.25}
                  />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
          </div>
          {usage && (
            <p className="mt-4 hidden items-center gap-1.5 px-3 text-[11px] text-muted-foreground md:flex">
              <HardDrive className="h-3.5 w-3.5" /> {fmt(usage.used)} used on this device
            </p>
          )}
          <button
            onClick={() => void exportBackup(store)}
            className="mt-1 hidden items-center gap-1.5 px-3 text-[11px] font-semibold text-accent md:flex"
          >
            <Download className="h-3.5 w-3.5" /> Back up all notes
          </button>
        </aside>

        {/* Main */}
        <section className="min-w-0 flex-1">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-1 text-sm">
              {view.kind === "folder" && crumbs.length > 0 ? (
                <>
                  <button
                    className="text-muted-foreground hover:text-primary"
                    onClick={() => setView({ kind: "folder", id: null })}
                  >
                    All notes
                  </button>
                  {crumbs.map((c) => (
                    <span key={c.id} className="flex items-center gap-1">
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                      <button
                        className="truncate font-semibold text-primary"
                        onClick={() => setView({ kind: "folder", id: c.id })}
                      >
                        {c.name}
                      </button>
                    </span>
                  ))}
                </>
              ) : (
                <h2 className="font-display text-2xl text-primary">{title}</h2>
              )}
            </div>
            <div className="relative order-last w-full sm:order-none sm:w-64">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search notes"
                className="h-10 rounded-full bg-card pl-10 pr-9"
              />
              {q && (
                <button
                  onClick={() => setQ("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-secondary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="h-10 rounded-full border bg-card px-3 text-sm"
              aria-label="Sort"
            >
              <option value="updated">Last edited</option>
              <option value="created">Date created</option>
              <option value="name">Name</option>
            </select>
            <Button
              size="icon"
              variant="outline"
              onClick={() => setGrid((g) => !g)}
              aria-label="Toggle view"
            >
              {grid ? <List className="h-4 w-4" /> : <Grid2X2 className="h-4 w-4" />}
            </Button>
            {view.kind === "folder" && (
              <Button
                size="icon"
                variant="outline"
                onClick={() => void newFolder(folderId)}
                aria-label="New folder"
              >
                <FolderPlus className="h-4 w-4" />
              </Button>
            )}
            {view.kind === "trash" && items.notebooks.length > 0 && (
              <Button
                variant="outline"
                className="text-destructive"
                onClick={() => void emptyTrash()}
              >
                Empty trash
              </Button>
            )}
          </div>

          {!items.folders.length &&
            !items.notebooks.length &&
            (view.kind === "folder" && !folderId && !notebooks.some((n) => !n.trashedAt) ? (
              <EmptyState
                onNotebook={() => setCreating("notebook")}
                onQuick={() => void quickNote()}
                onPdf={() => pdfIn.current?.click()}
                onDeck={() => setCreating("flashcards")}
              />
            ) : (
              <p className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
                {view.kind === "trash"
                  ? "Trash is empty."
                  : view.kind === "search"
                    ? "Nothing matches."
                    : "Nothing here yet."}
              </p>
            ))}

          <div
            className={
              grid
                ? "grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4"
                : "divide-y overflow-hidden rounded-2xl border bg-card"
            }
          >
            {items.folders.map((f) => (
              <div
                key={f.id}
                className={cn(
                  "group relative animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-300",
                  !grid && "flex items-center gap-3 px-3 py-2",
                )}
              >
                <button
                  onClick={() => {
                    setQ("");
                    setView({ kind: "folder", id: f.id });
                  }}
                  className={
                    grid ? "block w-full" : "flex min-w-0 flex-1 items-center gap-3 text-left"
                  }
                >
                  {grid ? (
                    <div
                      className="relative grid aspect-[3/4] place-items-center rounded-2xl ring-1 ring-white/5 transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-xl"
                      style={{ background: `linear-gradient(160deg, ${f.color}33, ${f.color}12)` }}
                    >
                      <FolderIcon
                        className="h-16 w-16 transition-transform duration-300 group-hover:scale-110"
                        style={{ color: f.color }}
                        fill={f.color}
                        fillOpacity={0.35}
                      />
                    </div>
                  ) : (
                    <FolderIcon className="h-6 w-6" style={{ color: f.color }} />
                  )}
                  <span className={cn("block truncate font-semibold", grid && "mt-2 text-sm")}>
                    {f.name}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {notebooks.filter((n) => n.folderId === f.id && !n.trashedAt).length +
                      folders.filter((x) => x.parentId === f.id).length}{" "}
                    items
                  </span>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className={cn(
                        "rounded-full bg-card/90 p-1 shadow-sm",
                        grid && "absolute right-1 top-1",
                      )}
                      aria-label="Folder options"
                    >
                      <MoreVertical className="h-4 w-4" />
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
                              className="h-6 w-6 rounded-full"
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
            {items.notebooks.map((nb) => (
              <NotebookTile
                key={nb.id}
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
      className={cn(
        "group relative animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-300",
        !grid && "flex items-center gap-3 px-3 py-2",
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
              : "w-10 shrink-0"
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
              "rounded-full bg-card/90 p-1 shadow-sm",
              grid && "absolute right-1 top-1",
            )}
            aria-label="Options"
          >
            <MoreVertical className="h-4 w-4" />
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
          <select
            value={size}
            onChange={(e) => setSize(e.target.value as keyof typeof PAGE_SIZES)}
            className="ml-auto h-9 rounded-md border bg-card px-2 text-sm"
          >
            {Object.keys(PAGE_SIZES).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        <Button onClick={() => onCreate({ title: title.trim(), cover, template, paper, size })}>
          Create
        </Button>
      </DialogContent>
    </Dialog>
  );
}
