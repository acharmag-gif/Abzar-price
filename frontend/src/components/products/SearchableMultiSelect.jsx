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
  const btnRef = useRef(null);

  // خارج کلیک
  useEffect(() => {
    const handler = (e) => { if (open && boxRef.current && !boxRef.current.contains(e.target) && !btnRef.current.contains(e.target)) setOpen(false); };
    window.addEventListener("mousedown", handler);
    return () => window.removeEventListener("mousedown", handler);
  }, [open]);

  useEffect(()=>{ onSearch?.(q); }, [q, onSearch]);

  const toggle = (id) => {
    const exists = value.includes(id);
    const next = exists ? value.filter(v => v !== id) : [...value, id];
    onChange(next);
    setOpen(false);
  };

  const selectedChips = useMemo(() => {
    const map = new Map(items.map(it => [getValue(it), getLabel(it)]));
    return value.map(v => ({ id: v, label: map.get(v) || v }));
  }, [items, value, getLabel, getValue]);

  return (
    <div className="relative">
      <label className="form-control">
        <div className="label pb-1 pt-0">
          <span className="label-text text-[12px] text-slate-500">{label}</span>
        </div>

        {/* فیلد کنترل با چیپ‌های داخلی */}
        <button
          ref={btnRef}
          type="button"
          className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-right text-[13px] flex flex-wrap gap-1 items-center hover:border-sky-300"
          onClick={() => !disabled && setOpen(o => !o)}
          disabled={disabled}
        >
          {selectedChips.length === 0 && <span className="text-slate-400">{`انتخاب ${label}`}</span>}
          {selectedChips.map(ch => (
            <span key={ch.id} className="inline-flex items-center gap-1 rounded-full bg-sky-50 text-sky-700 border border-sky-100 px-2 py-0.5">
              <span className="truncate max-w-[140px]">{ch.label}</span>
              <button
                className="text-sky-700/70 hover:text-sky-800"
                onClick={(e)=>{e.stopPropagation(); onChange(value.filter(v => v !== ch.id));}}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          <ChevronDown className="ms-auto w-4 h-4 text-slate-400" />
        </button>
      </label>

      {/* منو: z بالا تا زیر جدول نره */}
      {open && !disabled && (
        <div ref={boxRef} className="absolute z-[90] mt-2 w-[min(360px,90vw)] bg-white rounded-xl shadow-xl border border-slate-200 p-2">
          <input
            className="input input-sm input-bordered w-full mb-2"
            placeholder={placeholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="max-h-72 overflow-auto space-y-1">
            {items.map((it) => {
              const id = getValue(it);
              const labelText = getLabel(it);
              const active = value.includes(id);
              return (
                <button
                  key={id}
                  className={`w-full text-right px-3 py-2 rounded-lg hover:bg-slate-100 flex items-center justify-between ${active ? "bg-slate-50" : ""}`}
                  onClick={() => toggle(id)}
                >
                  <span className="text-sm truncate">{labelText}</span>
                  {active && <Check className="w-4 h-4" />}
                </button>
              );
            })}
            {!items?.length && <div className="text-xs text-slate-500 px-2 py-3">نتیجه‌ای نیست</div>}
          </div>
        </div>
      )}
    </div>
  );
}
