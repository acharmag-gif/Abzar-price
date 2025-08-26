// -*- coding: utf-8 -*-
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * useUrlSync(initialParams, {
 *   applyMode = true,
 *   debounceMs = 600,
 *   keys = [],                 // local state keys to sync
 *   urlKeyMap = {},            // map localKey -> urlKey (namespace)
 * })
 */
export function useUrlSync(
  initialParams,
  { applyMode = true, debounceMs = 600, keys = [], urlKeyMap = {} } = {}
) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [local, setLocal] = useState(() => ({ ...initialParams }));
  const isSyncingRef = useRef(false);
  const debounceRef = useRef(null);
  const allow = useRef(new Set(keys));
  const keysStr = useMemo(() => keys.join(","), [keys]);

  const k2u = (k) => urlKeyMap[k] || k; // local -> url

  const normalizeForUrl = (val) => {
    if (val === undefined || val === null) return "";
    if (typeof val === "number") return String(val);
    if (typeof val === "boolean") return val ? "1" : "0";
    return String(val).trim();
  };

  useEffect(() => {
    allow.current = new Set(keys);
  }, [keysStr]);

  // Sync URL -> local (فقط وقتی تغییر از خودمون نباشه)
  useEffect(() => {
    if (isSyncingRef.current) return;

    const next = { ...local };
    let changed = false;

    for (const k of allow.current) {
      const uk = k2u(k);
      const v = searchParams.get(uk);
      const nv = v === null ? "" : v;
      if (String(next[k] ?? "") !== nv) {
        next[k] = nv;
        changed = true;
      }
    }

    if (changed) {
      setLocal(next);
      console.log("Syncing URL to local:", next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const buildNext = (fromState, toState) => {
    const curr = new URLSearchParams(searchParams);
    const next = new URLSearchParams(curr); // حفظ سایر پارامترهای URL
    let did = false;

    for (const k of allow.current) {
      const uk = k2u(k);
      const v = normalizeForUrl(toState[k]);

      if (v !== "") {
        if (curr.get(uk) !== v) {
          next.set(uk, v);
          did = true;
        }
      } else if (curr.has(uk)) {
        next.delete(uk);
        did = true;
      }
    }

    console.log("Building next URL params:", next.toString());
    return { next, did };
  };

  const applyNow = () => {
    setLocal((prev) => {
      const { next, did } = buildNext(prev, prev);
      if (did) {
        isSyncingRef.current = true;
        setTimeout(() => {
          setSearchParams(next, { replace: true });
          isSyncingRef.current = false;
        }, 0);
      }
      return prev;
    });
  };

  const applyPatch = (patch) => {
    setLocal((prev) => {
      const merged = { ...prev, ...patch };
      const { next, did } = buildNext(prev, merged);
      if (did) {
        isSyncingRef.current = true;
        setTimeout(() => {
          setSearchParams(next, { replace: true });
          isSyncingRef.current = false;
        }, 0);
      }
      return merged;
    });
  };

  // Auto-sync در حالت تایپی (applyMode=false)
  useEffect(() => {
    if (applyMode) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => applyNow(), debounceMs);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyMode, debounceMs, keysStr, ...keys.map((k) => local[k]), local.ord, local.dir]);

  const resetAll = () => applyPatch({ ...initialParams });
  const setKey = (k, v) => {
    if (allow.current.has(String(k))) applyPatch({ [k]: v });
  };
  const clearKey = (k) => setKey(k, "");

  return { local, setLocal, applyNow, applyPatch, resetAll, setKey, clearKey };
}
