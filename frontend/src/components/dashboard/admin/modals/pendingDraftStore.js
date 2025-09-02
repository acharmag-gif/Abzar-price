// -*- coding: utf-8 -*-
// src/components/dashboard/admin/modals/pendingDraftStore.js

const LS_KEY = "mirror:pendingDrafts";

function loadAll() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return {};
    const obj = JSON.parse(raw);
    return obj && typeof obj === "object" ? obj : {};
  } catch {
    return {};
  }
}

function saveAll(all) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(all || {}));
  } catch {}
}

const listeners = new Map(); // Map<pendingId, Set<fn>>

function notify(pendingId, value) {
  const set = listeners.get(String(pendingId));
  if (!set) return;
  for (const fn of set) {
    try { fn(value); } catch {}
  }
}

/**
 * Draft schema:
 * {
 *   regular_price: string|number|null,
 *   sale_price: string|number|null,
 *   discount_percent: string|number|null,
 *   is_available: boolean|null,
 *   note: string
 * }
 */
export function getDraft(pendingId) {
  const all = loadAll();
  return all[String(pendingId)] || null;
}

export function setDraft(pendingId, patch) {
  if (!pendingId) return;
  const id = String(pendingId);
  const all = loadAll();
  const prev = all[id] || {};
  const next = { ...prev, ...(patch || {}) };
  all[id] = next;
  saveAll(all);
  notify(id, next);
  return next;
}

export function clearDraft(pendingId) {
  const id = String(pendingId);
  const all = loadAll();
  if (all[id]) {
    delete all[id];
    saveAll(all);
    notify(id, null);
  }
}

export function subscribeDraft(pendingId, fn) {
  const id = String(pendingId);
  let set = listeners.get(id);
  if (!set) {
    set = new Set();
    listeners.set(id, set);
  }
  set.add(fn);
  return () => {
    const s = listeners.get(id);
    if (!s) return;
    s.delete(fn);
    if (s.size === 0) listeners.delete(id);
  };
}
