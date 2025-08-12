// components/vendor/FlowHeader.jsx
import React, { useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Users2,
  Boxes,
  BadgeDollarSign,
  ListOrdered,
} from "lucide-react";

const btnHover = {
  whileHover: { y: -1, scale: 1.02 },
  whileTap: { scale: 0.98 },
};

const isVendorPicked = (vendorId) =>
  vendorId === "self" ||
  (typeof vendorId === "number" && Number.isFinite(vendorId));

export default function FlowHeader({
  step, // 'vendor' | 'select' | 'build' | 'view'
  isAdmin,
  vendorId, // number | "self"
  selectedCount,
  hasPricelist, // اگر false باشد تب view نمایش داده نمیشه
  onNavigate,
  onBack,
}) {
  const vendorPicked = isVendorPicked(vendorId);
  const lockAll = isAdmin && !vendorPicked; // قفل کلی فقط تا قبل از انتخاب همکار
  const canSelect = !lockAll;
  const canBuild = !lockAll && (selectedCount > 0 || !!hasPricelist);

  // قدم اول برای محاسبه وضعیت دکمه برگشت
  const initialStep = useMemo(
    () => (isAdmin ? "vendor" : hasPricelist ? "view" : "select"),
    [isAdmin, hasPricelist]
  );
  const isFirstStep = step === initialStep;

  const reason = (id) => {
    if (lockAll && id !== "vendor") return "اول همکار را انتخاب کن";
    if (id === "build" && !canBuild) return "اول چند محصول انتخاب کن";
    return "";
  };

  const tabs = [
    ...(isAdmin
      ? [{ id: "vendor", label: "انتخاب همکار", icon: Users2, enabled: true }]
      : []),
    ...(!lockAll && hasPricelist
      ? [{ id: "view", label: "نمایش لیست", icon: ListOrdered, enabled: true }]
      : []),
    {
      id: "select",
      label: "انتخاب محصولات",
      icon: Boxes,
      enabled: canSelect,
      badge: selectedCount || 0,
    },
    {
      id: "build",
      label: "قیمت گذاری",
      icon: BadgeDollarSign,
      enabled: canBuild,
    },
  ];

  // ادمین تا وقتی همکار انتخاب نکرده به vendor هدایت میشه
  useEffect(() => {
    if (lockAll && step !== "vendor") onNavigate("vendor");
  }, [lockAll, step, onNavigate]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="flex items-center justify-between"
    >
      {/* دکمه برگشت همیشه نمایش داده میشه؛ در قدم اول غیرفعال */}
      <motion.button
        {...btnHover}
        className={`btn btn-circle btn-sm ${
          isFirstStep ? "btn-disabled" : "btn-primary text-white"
        }`}
        onClick={() => (!isFirstStep ? onBack() : null)}
        title={isFirstStep ? "در قدم اول برگشت نداریم" : "برگشت"}
        type="button"
        aria-disabled={isFirstStep}
        disabled={isFirstStep}
      >
        <ArrowRight className="h-4 w-4" />
      </motion.button>

      <div
        className="relative flex items-center gap-5 bg-white justify-center rounded-2xl shadow-sm p-1 overflow-x-auto"
        role="tablist"
        aria-label="مراحل"
      >
        {tabs.map(({ id, label, icon: Icon, enabled, badge }) => {
          const active = step === id;
          const base =
            "relative whitespace-nowrap select-none rounded-xl border px-3 py-2 md:px-4 md:py-2 text-sm flex items-center gap-2 transition";
          const clsActive = "bg-primary text-white border-primary shadow";
          const clsEnabled = "text-primary hover:bg-primary/10 cursor-pointer";
          const clsDisabled =
            "text-base-content/40 border-dashed cursor-default pointer-events-none";

          return (
            <button
              key={id}
              role="tab"
              aria-selected={active}
              aria-disabled={!enabled}
              className={`${base} ${
                active ? clsActive : enabled ? clsEnabled : clsDisabled
              }`}
              onClick={() => enabled && onNavigate(id)}
              type="button"
              disabled={!enabled}
              tabIndex={enabled ? 0 : -1}
              title={!enabled ? reason(id) : ""}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
              {badge > 0 && <span></span>}
            </button>
          );
        })}
      </div>

      <div className="hidden sm:block w-8" />
    </motion.div>
  );
}
