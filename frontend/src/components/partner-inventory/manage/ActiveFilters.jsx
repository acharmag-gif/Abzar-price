// -*- coding: utf-8 -*-
import React from "react";
import {
  X as XIcon,
  Search,
  CheckCircle2,
  Factory,
  CircleDollarSign,
  Percent,
} from "lucide-react";

/**
 * چیپِ فیلتر شیک با آیکن، گرادیان ملایم، هاور و کلید ضربدر.
 * روی ضربدر کلیک بشه: stopPropagation + preventDefault تا فقط پاک‌سازی انجام بشه.
 */
function FilterChip({ icon, label, onClear, gradient, ring }) {
  const handleClear = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClear?.();
  };

  return (
    <span
      className={[
        "inline-flex items-center gap-1",
        "text-sm rounded-full px-2.5 py-1",
        "shadow-sm transition",
        "bg-gradient-to-r", gradient,
        "ring-1", ring,
        "hover:shadow-md hover:brightness-[1.03]",
      ].join(" ")}
    >
      {icon && <span className="inline-flex">{icon}</span>}

      <span className="leading-none">{label}</span>

      <button
        type="button"
        onClick={handleClear}
        title="پاک کردن"
        className="ml-1 inline-flex items-center justify-center rounded-full p-0.5
                   bg-base-100/60 hover:bg-base-100/90 transition ring-1 ring-base-300/50"
        aria-label="پاک کردن فیلتر"
      >
        <XIcon className="w-3 h-3" />
      </button>
    </span>
  );
}

export default function ActiveFilters({ local, clearOne }) {
  // هلسپر برای پاک‌کردن چند کلید (مثل pmin/pmax یا dmin/dmax)
  const clearMany = (keys) => () => keys.forEach((k) => clearOne(k));

  const chips = [];

  // جستجو (sm)
  const smText = (local.sm || "").trim();
  if (smText.length >= 2) {
    chips.push({
      key: "sm",
      label: `جستجو: «${smText}»`,
      icon: <Search className="w-3.5 h-3.5" />,
      onClear: () => clearOne("sm"),
      gradient: "from-sky-50 to-sky-100 dark:from-sky-900/10 dark:to-sky-800/20",
      ring: "ring-sky-400/40",
    });
  }

  // موجودی (am)
  if (local.am !== "all") {
    chips.push({
      key: "am",
      label: `موجودی: ${local.am === "yes" ? "موجود" : "ناموجود"}`,
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
      onClear: () => clearOne("am"),
      gradient: "from-emerald-50 to-emerald-100 dark:from-emerald-900/10 dark:to-emerald-800/20",
      ring: "ring-emerald-400/40",
    });
  }

  // قیمت شرکت (hc)
  if (local.hc !== "all") {
    chips.push({
      key: "hc",
      label: `قیمت شرکت: ${local.hc === "yes" ? "دارد" : "ندارد"}`,
      icon: <Factory className="w-3.5 h-3.5" />,
      onClear: () => clearOne("hc"),
      gradient: "from-violet-50 to-violet-100 dark:from-violet-900/10 dark:to-violet-800/20",
      ring: "ring-violet-400/40",
    });
  }

  // بازه قیمت نهایی (pmin/pmax)
  if (local.pmin || local.pmax) {
    chips.push({
      key: "price-range",
      label: `قیمت نهایی: ${local.pmin || "۰"} تا ${local.pmax || "∞"}`,
      icon: <CircleDollarSign className="w-3.5 h-3.5" />,
      onClear: clearMany(["pmin", "pmax"]),
      gradient: "from-amber-50 to-amber-100 dark:from-amber-900/10 dark:to-amber-800/20",
      ring: "ring-amber-400/40",
    });
  }

  // بازه درصد تخفیف (dmin/dmax) — فعلاً UI
  if (local.dmin || local.dmax) {
    chips.push({
      key: "disc-range",
      label: `٪تخفیف: ${local.dmin || "۰"} تا ${local.dmax || "۱۰۰"}`,
      icon: <Percent className="w-3.5 h-3.5" />,
      onClear: clearMany(["dmin", "dmax"]),
      gradient: "from-rose-50 to-rose-100 dark:from-rose-900/10 dark:to-rose-800/20",
      ring: "ring-rose-400/40",
    });
  }

  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {chips.map(({ key, label, icon, onClear, gradient, ring }) => (
        <FilterChip
          key={key}
          icon={icon}
          label={label}
          onClear={onClear}
          gradient={gradient}
          ring={ring}
        />
      ))}
    </div>
  );
}
