import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Asset, Folder, Notebook, Page, Recording, SavedElement } from "./types";
import { uid } from "./types";

interface GraphiteDB extends DBSchema {
  notebooks: { key: string; value: Notebook };
  folders: { key: string; value: Folder };
  pages: { key: string; value: Page; indexes: { byNotebook: string } };
  assets: { key: string; value: Asset };
  recordings: { key: string; value: Recording; indexes: { byNotebook: string } };
  elements: { key: string; value: SavedElement };
}

const dbs = new Map<string, Promise<IDBPDatabase<GraphiteDB>>>();
/** One database per signed-in account so notes never mix between users on a shared device. */
export function graphiteDb(userId: string) {
  let db = dbs.get(userId);
  if (!db) {
    db = openDB<GraphiteDB>(`elixir-graphite-${userId}`, 1, {
      upgrade(d) {
        d.createObjectStore("notebooks", { keyPath: "id" });
        d.createObjectStore("folders", { keyPath: "id" });
        d.createObjectStore("pages", { keyPath: "id" }).createIndex("byNotebook", "notebookId");
        d.createObjectStore("assets", { keyPath: "id" });
        d.createObjectStore("recordings", { keyPath: "id" }).createIndex(
          "byNotebook",
          "notebookId",
        );
        d.createObjectStore("elements", { keyPath: "id" });
      },
    });
    dbs.set(userId, db);
    void navigator.storage?.persist?.().catch(() => undefined);
  }
  return db;
}

export type Store = ReturnType<typeof makeStore>;
export function makeStore(userId: string) {
  const db = () => graphiteDb(userId);
  const urls = new Map<string, string>();
  return {
    async notebooks() {
      return (await db()).getAll("notebooks");
    },
    async notebook(id: string) {
      return (await db()).get("notebooks", id);
    },
    async putNotebook(nb: Notebook) {
      await (await db()).put("notebooks", nb);
    },
    async folders() {
      return (await db()).getAll("folders");
    },
    async putFolder(f: Folder) {
      await (await db()).put("folders", f);
    },
    async deleteFolder(id: string) {
      await (await db()).delete("folders", id);
    },
    async pages(notebookId: string) {
      const rows = await (await db()).getAllFromIndex("pages", "byNotebook", notebookId);
      return rows.sort((a, b) => a.index - b.index);
    },
    async putPage(p: Page) {
      await (await db()).put("pages", p);
    },
    async putPages(ps: Page[]) {
      const tx = (await db()).transaction("pages", "readwrite");
      await Promise.all([...ps.map((p) => tx.store.put(p)), tx.done]);
    },
    async deletePage(id: string) {
      await (await db()).delete("pages", id);
    },
    async putAsset(blob: Blob, id = uid()) {
      await (await db()).put("assets", { id, blob });
      return id;
    },
    async asset(id: string) {
      return (await (await db()).get("assets", id))?.blob ?? null;
    },
    async deleteAsset(id: string) {
      await (await db()).delete("assets", id);
    },
    /** Object URL for an asset, cached for the session. */
    async assetUrl(id: string) {
      const hit = urls.get(id);
      if (hit) return hit;
      const blob = await this.asset(id);
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      urls.set(id, url);
      return url;
    },
    async recordings(notebookId: string) {
      return (await db()).getAllFromIndex("recordings", "byNotebook", notebookId);
    },
    async putRecording(r: Recording) {
      await (await db()).put("recordings", r);
    },
    async deleteRecording(id: string) {
      await (await db()).delete("recordings", id);
    },
    async savedElements() {
      return (await db()).getAll("elements");
    },
    async putSavedElement(e: SavedElement) {
      await (await db()).put("elements", e);
    },
    async deleteSavedElement(id: string) {
      await (await db()).delete("elements", id);
    },
    /** Permanently removes a notebook with its pages, page assets and recordings. */
    async purgeNotebook(id: string) {
      const d = await db();
      const pages = await d.getAllFromIndex("pages", "byNotebook", id);
      const recs = await d.getAllFromIndex("recordings", "byNotebook", id);
      const nb = await d.get("notebooks", id);
      const assetIds = new Set<string>();
      for (const p of pages) {
        if (p.bg) assetIds.add(p.bg);
        if (p.pdf) assetIds.add(p.pdf.asset);
        for (const e of p.elements) if (e.kind === "image") assetIds.add(e.asset);
      }
      for (const c of nb?.cards ?? []) {
        if (c.frontImg) assetIds.add(c.frontImg);
        if (c.backImg) assetIds.add(c.backImg);
      }
      if (nb?.thumb) assetIds.add(nb.thumb);
      // Copies of a notebook (duplicates, extracted pages) share the same book file and pictures:
      // keep anything another notebook still uses.
      if (assetIds.size) {
        let cur = await d.transaction("pages").store.openCursor();
        while (cur) {
          const p = cur.value;
          if (p.notebookId !== id) {
            if (p.bg) assetIds.delete(p.bg);
            if (p.pdf) assetIds.delete(p.pdf.asset);
            for (const e of p.elements) if (e.kind === "image") assetIds.delete(e.asset);
          }
          cur = await cur.continue();
        }
      }
      const tx = d.transaction(["pages", "recordings", "assets", "notebooks"], "readwrite");
      await Promise.all([
        ...pages.map((p) => tx.objectStore("pages").delete(p.id)),
        ...recs.map((r) => tx.objectStore("recordings").delete(r.id)),
        ...[...assetIds].map((a) => tx.objectStore("assets").delete(a)),
        tx.objectStore("notebooks").delete(id),
        tx.done,
      ]);
    },
    async usage() {
      const est = await navigator.storage?.estimate?.().catch(() => null);
      return est ? { used: est.usage ?? 0, quota: est.quota ?? 0 } : null;
    },
  };
}
