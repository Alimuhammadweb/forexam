"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { TITLE_MAX, CONTENT_MAX } from "@/lib/note-types";
import type { LocalNoteInput } from "@/lib/note-validation";

export class ApiFailure extends Error {}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers }, cache: "no-store" });
  } catch { throw new ApiFailure("Serverga ulanib bo‘lmadi. Internet aloqasini tekshirib, qayta urinib ko‘ring."); }
  let data: unknown = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw new ApiFailure((data as { error?: string } | null)?.error ?? "Kutilmagan xatolik yuz berdi.");
  return data as T;
}

/** GET helper with loading / error state; `url = null` disables it. */
export function useFetch<T>(url: string | null) {
  const [state, setState] = useState<{ url: string | null; data: T | null; error: string | null }>({ url: null, data: null, error: null });
  const [tick, setTick] = useState(0);
  const seq = useRef(0);
  useEffect(() => {
    if (!url) return;
    const my = ++seq.current;
    api<T>(url).then(
      (data) => { if (my === seq.current) setState({ url, data, error: null }); },
      (e: unknown) => { if (my === seq.current) setState({ url, data: null, error: e instanceof Error ? e.message : "Xatolik" }); },
    );
  }, [url, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const loading = !!url && state.url !== url;
  return { data: state.url === url ? state.data : null, error: state.url === url ? state.error : null, loading, reload };
}

export { TITLE_MAX, CONTENT_MAX };

/* ---------- notes written before the database existed (browser storage, key uniprep:notes:v1) ---------- */
export const LEGACY_KEY = "uniprep:notes:v1";
export const LEGACY_MIGRATED_KEY = "uniprep:notes:v1:migrated";

/** Read-only and tolerant: returns the valid legacy notes. The browser copy is never modified or deleted. */
export function readLegacyNotes(): LocalNoteInput[] {
  try {
    if (window.localStorage.getItem(LEGACY_MIGRATED_KEY)) return [];
    const json: unknown = JSON.parse(window.localStorage.getItem(LEGACY_KEY) ?? "null");
    const list = (json as { notes?: unknown } | null)?.notes;
    if (!Array.isArray(list)) return [];
    const seen = new Set<string>(); const out: LocalNoteInput[] = [];
    for (const n of list) {
      const o = n as Record<string, unknown>;
      if (typeof n === "object" && n && typeof o.id === "string" && o.id && typeof o.title === "string" && typeof o.content === "string" && typeof o.createdAt === "string" && typeof o.updatedAt === "string" && !seen.has(o.id)) {
        seen.add(o.id); out.push({ id: o.id, title: o.title, content: o.content, subjectId: typeof o.subjectId === "string" ? o.subjectId : null, createdAt: o.createdAt, updatedAt: o.updatedAt });
      }
    }
    return out;
  } catch { return []; }
}
export function markLegacyMigrated() { try { window.localStorage.setItem(LEGACY_MIGRATED_KEY, new Date().toISOString()); } catch { /* ignore */ } }
