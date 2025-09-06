// -*- coding: utf-8 -*-
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Check, X } from "lucide-react";

export default function SearchableMultiSelect({
  label, items = [], value = [], onChange, onSearch,
  placeholder = "جستجو...", getLabel = (x) => x.name, getValue = (x) => String(x.id),
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const boxRef = useRef(null);

  // close on outside click
  useEffect(() => {
    const handler = (e) => { if (open && boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    window.addEventListener("mousedown", handler);
    return () => window.removeEventListener("mousedown", handler);
  }, [open]);

  useEffect(()=>{ onSearch?.(q); }, [q, onSearch]);

  const toggle = (id) => {
    const exists = value.includes(id);
    const next = exists ? value.filter(v => v !== id) : [...value, id];
    onChange(next);
    // بدون دکمه تایید: در صورت انتخاب/حذف، منو را ببند
    setOpen(false);
  };

  const selectedChips = useMemo(() => {
    const map = new Map(items.map(it => [getValue(it), getLabel(it)]));
    return value.map(v => ({ id: v, label: map.get(v) || v }));
  }, [items, value, getLabel, getValue]);

  return (
    <div className="relative" ref={boxRef}>
      <label className="form-control min-w-[260px]">
        <div className="label pb-1 pt-0">
          <span className="label-text text-sm text-gray-500">{label}</span>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-outline justify-between disabled:opacity-60"
          onClick={() => !disabled && setOpen(o => !o)}
          disabled={disabled}
        >
          {selectedChips.length ? `${selectedChips.length} مورد` : `انتخاب ${label}`}
          <ChevronDown className="w-4 h-4" />
        </button>
      </label>

      {open && !disabled && (
        <div className="absolute z-[60] mt-2 w-[320px] bg-white rounded-xl shadow-xl border p-2">
          <input className="input input-sm input-bordered w-full mb-2"
                 placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="max-h-72 overflow-auto space-y-1">
            {items.map((it) => {
              const id = getValue(it);
              const label = getLabel(it);
              const active = value.includes(id);
              return (
                <button
                  key={id}
                  className={`w-full text-right px-3 py-2 rounded-lg hover:bg-gray-100 flex items-center justify-between ${active ? "bg-gray-50" : ""}`}
                  onClick={() => toggle(id)}
                >
                  <span className="text-sm">{label}</span>
                  {active && <Check className="w-4 h-4" />}
                </button>
              );
            })}
            {!items?.length && <div className="text-xs text-gray-500 px-2 py-3">نتیجه‌ای نیست</div>}
          </div>
        </div>
      )}

      {/* chips */}
      <div className="flex flex-wrap gap-1 mt-2">
        {selectedChips.map(ch => (
          <span key={ch.id} className="badge badge-outline gap-1">
            {ch.label}
            <button className="ml-1 text-xs" onClick={() => onChange(value.filter(v => v !== ch.id))}>
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
