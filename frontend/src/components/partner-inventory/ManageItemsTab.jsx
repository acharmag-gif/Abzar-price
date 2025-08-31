// -*- coding: utf-8 -*-
// src/components/partner-inventory/ManageItemsTab.jsx
import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  useMemo,
} from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "../../utils/axiosInstance";
import toast from "react-hot-toast";
import {
  Download,
  Upload,
  Percent,
  Search,
  Factory,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  Edit,
  Save,
  Trash2,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import DatePicker from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import "rc-slider/assets/index.css";

import {
  ok as okFn,
  err as errFn,
  asInt,
  clamp,
  buildPayloadFromRow,
  syncPercentToSale,
  syncSaleToPercent,
  toGregorianOrNull,
  toJalaliOrEmpty,
  loadSelectionLS,
  saveSelectionLS,
  clearSelectionLS,
} from "./helpers";
import { useUrlSync } from "../../hooks/useUrlSync";
import FiltersPanel from "../../components/partner-inventory/manage/FiltersPanel";

/* -------------------------------------------
   UI helpers (ری‌اکت خام — بدون وابستگی جدید)
----------------------------------------------*/

// دکمه نوار ابزار با آیکن و اندازه یکنواخت
function ToolbarButton({ children, icon: Icon, className = "", ...props }) {
  return (
    <button
      type="button"
      className={`btn btn-sm rounded-xl gap-2 ${className}`}
      {...props}
    >
      {Icon ? <Icon className="w-4 h-4" /> : null}
      <span className="text-sm">{children}</span>
    </button>
  );
}

// سلول عددی راست‌چین، فونت مونو و LTR
function NumberChip({ value, dash = false, tone = "neutral" }) {
  const tones = {
    neutral: "bg-base-200 text-base-content/80",
    weak: "bg-base-300 text-base-content/60",
    good: "bg-emerald-50 text-emerald-700 border border-emerald-200",
    warn: "bg-amber-50 text-amber-700 border border-amber-200",
  };
  return (
    <span
      className={`inline-flex min-w-20 justify-center items-center px-2 py-1 rounded ${tones[tone]} font-mono`}
      dir="ltr"
    >
      {value ?? (dash ? "-" : 0)}
    </span>
  );
}

// وضعیت خالی/خطا/لودینگ
function EmptyState({ icon: Icon, title, desc, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      {Icon ? <Icon className="w-10 h-10 opacity-40" /> : null}
      <div className="mt-3 text-base font-medium">{title}</div>
      {desc ? (
        <div className="mt-1 text-sm text-base-content/60 max-w-sm">{desc}</div>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

function SkeletonRow({ cols }) {
  return (
    <tr className="animate-pulse">
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="py-3">
          <div className="h-4 w-24 bg-base-300 rounded" />
        </td>
      ))}
    </tr>
  );
}

// دی‌بونس ساده برای سرچ
function useDebouncedValue(value, delay = 400) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

const PAGE_SIZE_FALLBACK = 20;

// عدد فارسی با fallback امن
const formatFa = (value, fallbackDash = false) => {
  if (fallbackDash && (value === null || value === undefined)) return "-";
  const n = Number.isFinite(value) ? value : asInt(value ?? 0, 0);
  try {
    return new Intl.NumberFormat("fa-IR").format(n);
  } catch {
    return String(n);
  }
};

/* ============================
   Mirror source state helpers
============================ */
function getMirrorState(row, currentListId) {
  const mb = row?.mirror_binding || null;
  const isActive = !!mb && !!mb.enabled && !mb.paused;

  if (isActive && Number(mb.source_list_id) === Number(currentListId)) {
    return {
      key: "source_this",
      btn: { disabled: true, title: "منبع میرور همین لیست است", text: "میرور فعال" },
      otherTitle: null,
    };
  }

  if (isActive && Number(mb.source_list_id) !== Number(currentListId)) {
    const otherTitle =
      (mb?.source_list_title && String(mb.source_list_title).trim()) ||
      `#${mb?.source_list_id ?? "?"}`;
    return {
      key: "source_other",
      btn: {
        disabled: false,
        title: `سوییچ منبع میرور از ${otherTitle} به این لیست`,
        text: `سوییچ از ${otherTitle}`,
      },
      otherTitle,
    };
  }

  return {
    key: "no_source",
    btn: { disabled: false, title: "تنظیم این لیست به عنوان منبع میرور", text: "تنظیم میرور" },
    otherTitle: null,
  };
}

/* ========= NEW: Mirror UI mapper (3 ranks) ========= */
function getMirrorUI(row, currentListId) {
  const st = getMirrorState(row, currentListId);
  const variants = {
    source_this: {
      rank: 1,
      badgeClass: "border border-emerald-200 bg-emerald-50 text-emerald-700",
      actionText: "فعال",
      btnClass: "btn-success",
    },
    source_other: {
      rank: 2,
      badgeClass: "border border-amber-200 bg-amber-50 text-amber-700",
      actionText: "سوییچ منبع",
      btnClass: "btn-warning",
    },
    no_source: {
      rank: 3,
      badgeClass: "border border-slate-200 bg-slate-50 text-slate-700",
      label: "بدون منبع",
      btnClass: "btn-info",
    },
  };
  const v = variants[st.key] || variants.no_source;
  return { ...st, ...v };
}

/* ========= MirrorButton: badge+action as one button ========= */
function MirrorButton({ row, listId, isAdminRole, onAction, isLoading }) {
  if (!isAdminRole) return null;
  const ui = getMirrorUI(row, listId);

  const disabled = ui.btn.disabled || isLoading;
  // همان پالت بج قبلی، اما روی خود دکمه
  const toneClass =
    ui.rank === 1
      ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
      : ui.rank === 2
      ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100";

  const handleClick = () => {
    if (disabled) return;
    if (ui.key === "source_other") {
      onAction?.({ mode: "confirm-switch", row });
    } else if (ui.key === "no_source") {
      onAction?.({ mode: "bind-apply", row });
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      title={ui.btn.title}
      className={`inline-flex items-center rounded-full border px-3 py-1.5 transition ${
        disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
      } ${toneClass}`}
      style={{ fontSize: 12, lineHeight: "16px" }}
    >
      {/* متن وضعیت */}
      <span className="whitespace-nowrap pl-2">{ui.label}</span>
      {/* آیکن + متن اکشن */}
      <span className="inline-flex items-center gap-1">
        <span className="text-[12px]">{ui.actionText}</span>
        <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
        
      </span>
    </button>
  );
}

export default function ManageItemsTab({ list, isAdminRole }) {
  /* ---------- URL/Toast/QueryClient ---------- */
  const { local, setLocal, applyPatch } = useUrlSync(
    {
      sm: "",
      am: "all",
      hc: "all",
      pmin: "",
      pmax: "",
      dmin: "",
      dmax: "",
      ord: "reference__name",
      dir: "asc",
      pm: "1",
    },
    {
      applyMode: true,
      keys: ["sm", "am", "hc", "pmin", "pmax", "dmin", "dmax", "ord", "dir", "pm"],
      urlKeyMap: {
        sm: "mg_sm",
        am: "mg_am",
        hc: "mg_hc",
        pmin: "mg_pmin",
        pmax: "mg_pmax",
        dmin: "mg_dmin",
        dmax: "mg_dmax",
        ord: "mg_ord",
        dir: "mg_dir",
        pm: "mg_pm",
      },
    }
  );
  const pageManage = Math.max(1, parseInt(local.pm || "1", 10));
  const ok = okFn(toast);
  const err = errFn(toast);
  const queryClient = useQueryClient();
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // سرچ با دی‌بونس برای کاهش درخواست‌ها
  const debouncedSearch = useDebouncedValue(local.sm, 400);

  /* ---------- Slider defaults ---------- */
  const priceDefaultRef = useRef([0, 100000]);
  const discDefaultRef = useRef([0, 100]);
  const statsLoadedOnceRef = useRef(false);

  /* ---------- Stats (for ranges) ---------- */
  const { data: stats } = useQuery({
    queryKey: ["manage-stats", list?.id, debouncedSearch, local.am, local.hc],
    queryFn: async () => {
      if (!list?.id) return { min_price: 0, max_price: 0 };
      const params = new URLSearchParams();
      params.set("list_id", list.id);
      if ((debouncedSearch || "").trim().length >= 2)
        params.set("search", debouncedSearch.trim());
      if (local.am !== "all") params.set("available", local.am);
      if (local.hc !== "all") params.set("has_company", local.hc);
      const res = await axios.get(`/partner-items/stats/?${params.toString()}`);
      return { min_price: 0, max_price: 0, ...(res.data || {}) };
    },
    enabled: !!list?.id,
    staleTime: 120000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!list?.id || !stats || statsLoadedOnceRef.current) return;
    const minP = asInt(stats.min_price ?? 0, 0);
    const maxP = asInt(stats.max_price ?? 0, 0);
    const safeMax = Math.max(minP, maxP, 1000);
    priceDefaultRef.current = [minP, safeMax];
    discDefaultRef.current = [0, 100];
    statsLoadedOnceRef.current = true;
  }, [list?.id, stats]);

  /* ---------- Build URL ---------- */
  const buildUrl = useCallback(() => {
    const params = new URLSearchParams();
    params.set("page", String(pageManage));
    params.set("list_id", list?.id);

    if ((debouncedSearch || "").trim().length >= 2)
      params.set("search", debouncedSearch.trim());
    if (local.am && local.am !== "all") params.set("available", local.am);
    if (local.hc && local.hc !== "all") params.set("has_company", local.hc);
    if (local.pmin) params.set("price_min", local.pmin);
    if (local.pmax) params.set("price_max", local.pmax);
    if (local.dmin) params.set("discount_min", local.dmin);
    if (local.dmax) params.set("discount_max", local.dmax);

    if (local.ord) {
      const mapping = {
        reference__name: "reference__name",
        regular_price: "regular_price",
        discount_percent: "discount_percent",
        final_price: "price",
      };
      const orderKey = mapping[local.ord] || "reference__name";
      const ord = (local.dir === "desc" ? "-" : "") + orderKey;
      params.set("ordering", ord);
    } else {
      params.set("ordering", "reference__name");
    }
    return `/partner-items/?${params.toString()}`;
  }, [pageManage, list?.id, debouncedSearch, local]);

  /* ---------- Fetch items ---------- */
  const {
    data,
    isLoading,
    isError,
    refetch: refetchItems,
  } = useQuery({
    queryKey: [
      "manage-items",
      list?.id,
      pageManage,
      debouncedSearch,
      local.am,
      local.hc,
      local.pmin,
      local.pmax,
      local.dmin,
      local.dmax,
      local.ord,
      local.dir,
    ],
    queryFn: async () => {
      if (!list?.id)
        return { results: [], count: 0, next: null, previous: null };
      const url = buildUrl();
      const response = await axios.get(url);
      return response.data;
    },
    enabled: !!list?.id,
    keepPreviousData: true,
    staleTime: 300000,
    refetchOnWindowFocus: false,
    onError: () => err("دریافت آیتم‌ها با خطا مواجه شد"),
  });

  const items = Array.isArray(data?.results)
    ? data.results
    : Array.isArray(data)
    ? data
    : [];
  const count = Number.isFinite(data?.count) ? data.count : null;

  let hasNext = false,
    hasPrev = false;
  if (count !== null && count >= 0) {
    const pageSize = items.length || PAGE_SIZE_FALLBACK;
    const totalPages = Math.max(1, Math.ceil(count / pageSize));
    hasPrev = pageManage > 1;
    hasNext = pageManage < totalPages;
  } else {
    hasPrev = pageManage > 1;
    hasNext = items.length === PAGE_SIZE_FALLBACK;
  }

  /* ---------- Edit mode ---------- */
  const [isEditing, setIsEditing] = useState(false);
  const [editRows, setEditRows] = useState({});
  const baselineRef = useRef({});
  useEffect(() => {
    const m = {};
    items.forEach((r) => (m[r.id] = { ...r }));
    baselineRef.current = m;
  }, [items]);

  useEffect(() => {
    if (!isEditing) return;
    setEditRows((prev) => {
      const next = { ...prev };
      items.forEach((r) => {
        if (!next[r.id]) next[r.id] = { ...r };
      });
      Object.keys(next).forEach((id) => {
        if (!items.find((x) => String(x.id) === String(id))) delete next[id];
      });
      return next;
    });
  }, [isEditing, items]);

  const [dirtyIds, setDirtyIds] = useState(new Set());
  const markDirty = (id) => setDirtyIds((prev) => new Set([...prev, id]));

  /* ---------- Selections ---------- */
  const [selectedIds, setSelectedIds] = useState(() =>
    loadSelectionLS(list?.id)
  );
  useEffect(() => {
    setSelectedIds(loadSelectionLS(list?.id));
  }, [list?.id]);
  useEffect(() => {
    saveSelectionLS(list?.id, selectedIds);
  }, [list?.id, selectedIds]);
  useEffect(() => () => clearSelectionLS(list?.id), [list?.id]);

  const toggleRow = (id) =>
    setSelectedIds((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const headerSelectChecked =
    items.length > 0 && items.every((r) => selectedIds.has(r.id));
  const toggleHeaderSelect = (checked) => {
    setSelectedIds((prev) => {
      const n = new Set(prev);
      if (checked) items.forEach((r) => n.add(r.id));
      else items.forEach((r) => n.delete(r.id));
      return n;
    });
  };

  /* ---------- Bulk state & actions ---------- */
  const [bulkModal, setBulkModal] = useState({ open: false, action: null });
  const [bulkDiscount, setBulkDiscount] = useState("");

  const bulkAction = useMutation({
    mutationFn: ({ action, ids, extra }) =>
      axios.post("/partner-items/bulk-action/", {
        list_id: list?.id,
        action,
        ids,
        extra,
      }),
    onSuccess: async () => {
      ok("عملیات گروهی انجام شد");
      setSelectedIds(new Set());
      setBulkModal({ open: false, action: null });
      setBulkDiscount("");
      await refetchItems();
      setIsEditing(false);
    },
    onError: err,
  });

  const openBulk = (action) => {
    if (selectedIds.size < 2)
      return err("برای عملیات گروهی باید حداقل دو ردیف انتخاب شود.");
    setBulkModal({ open: true, action });
  };

  const runBulk = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length < 2)
      return err("برای عملیات گروهی باید حداقل دو ردیف انتخاب شود.");
    const extra =
      bulkModal.action === "apply_company"
        ? {
            discount_percent:
              bulkDiscount === "" ? null : asInt(bulkDiscount, 0),
          }
        : {};
    await bulkAction.mutateAsync({ action: bulkModal.action, ids, extra });
    clearSelectionLS(list?.id);
  };

  /* ---------- Sliders values ---------- */
  const [pminDefault, pmaxDefault] = priceDefaultRef.current;
  const priceSliderValue = [
    clamp(
      local.pmin ? asInt(local.pmin) : pminDefault,
      pminDefault,
      pmaxDefault
    ),
    clamp(
      local.pmax ? asInt(local.pmax) : pmaxDefault,
      pminDefault,
      pmaxDefault
    ),
  ];
  const [dminDefault, dmaxDefault] = discDefaultRef.current;
  const discSliderValue = [
    clamp(
      local.dmin ? asInt(local.dmin) : dminDefault,
      dminDefault,
      dmaxDefault
    ),
    clamp(
      local.dmax ? asInt(local.dmax) : dmaxDefault,
      dminDefault,
      dmaxDefault
    ),
  ];

  /* ---------- Patch row ---------- */
  const patchRow = useMutation({
    mutationFn: ({ id, payload }) =>
      axios.patch(`/partner-items/${id}/`, payload),
    onError: err,
  });

  const saveAll = async () => {
    const idsToSave = Array.from(dirtyIds);
    for (const id of idsToSave) {
      const curr = editRows[id] ?? items.find((x) => x.id === id);
      const base = baselineRef.current[id];
      const payload = buildPayloadFromRow(curr, base, isAdminRole);
      if (payload && Object.keys(payload).length > 0) {
        try {
          await patchRow.mutateAsync({ id, payload });
        } catch {}
      }
    }
    if (dirtyIds.size > 0) {
      setDirtyIds(new Set());
      clearSelectionLS(list?.id);
      await refetchItems();
      setIsEditing(false);
      ok("تغییرات با موفقیت ذخیره شد");
    }
  };

  /* ---------- Apply Company (Optimistic) ---------- */
  const computeSaleByDiscount = (regular, discountPercent) => {
    const reg = asInt(regular ?? 0, 0);
    const dp = asInt(discountPercent ?? 0, 0);
    if (!reg) return null;
    if (!dp) return null;
    return Math.max(0, Math.round(reg * (1 - dp / 100)));
  };

  const currentQueryKey = useMemo(
    () => [
      "manage-items",
      list?.id,
      pageManage,
      debouncedSearch,
      local.am,
      local.hc,
      local.pmin,
      local.pmax,
      local.dmin,
      local.dmax,
      local.ord,
      local.dir,
    ],
    [
      list?.id,
      pageManage,
      debouncedSearch,
      local.am,
      local.hc,
      local.pmin,
      local.pmax,
      local.dmin,
      local.dmax,
      local.ord,
      local.dir,
    ]
  );

  const applyCompany = useMutation({
    mutationFn: (rowId) =>
      axios.post(`/partner-items/${rowId}/apply-company-price/`, {
        discount_percent: null,
      }),
    onMutate: async (rowId) => {
      await queryClient.cancelQueries({ queryKey: currentQueryKey });
      const previous = queryClient.getQueryData(currentQueryKey);

      // optimistic
      queryClient.setQueryData(currentQueryKey, (old) => {
        if (!old) return old;
        const hasResults = Array.isArray(old.results);
        const listArr = hasResults ? old.results : old;
        if (!Array.isArray(listArr)) return old;

        const mapped = listArr.map((r) => {
          if (r.id !== rowId) return r;
          const newRegular = asInt(r.company_regular ?? 0, 0);
          const newSale = computeSaleByDiscount(newRegular, r.discount_percent);
          return {
            ...r,
            regular_price: newRegular,
            sale_price: newSale,
          };
        });

        return hasResults ? { ...old, results: mapped } : mapped;
      });

      return { previous };
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(currentQueryKey, ctx.previous);
      }
      err(e);
    },
    onSuccess: () => {
      ok("قیمت شرکت اعمال شد");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: currentQueryKey });
    },
  });

  /* ---------- Mirror (bind + apply) ---------- */
  const mirrorOneClick = useMutation({
    mutationFn: async (payload) => {
      const row = payload?.row;
      const forceBind = !!payload?.forceBind;
      if (!row?.id || !list?.id) {
        const e = new Error("شناسه آیتم یا لیست نامعتبر است");
        e.status = 400;
        throw e;
      }

      // 1) bind منبع میرور به لیست فعلی (در صورت نیاز)
      const referenceId = row?.reference?.id;
      const bindBody = {
        source_list_id: Number(list.id),
        force: forceBind,
      };
      if (referenceId) bindBody.reference_id = Number(referenceId);

      await axios.post(`/mirror/bindings/bind/`, bindBody).catch((e) => {
        const code = e?.response?.status;
        if (![400, 409, 422].includes(code)) throw e; // خطاهای قابل صرف‌نظر
      });

      // 2) اعمال میرور روی همین آیتم
      await axios.post(`/partner-items/${row.id}/apply-mirror/`);
    },
    onSuccess: async () => {
      ok("میرور انجام شد");
      closeMirrorModal();
      await refetchItems();
    },
    onError: (e) => {
      err(e);
      closeMirrorModal();
    },
  });

  /* ---------- Mirror switch modal state ---------- */
  const [mirrorModal, setMirrorModal] = useState({
    open: false,
    row: null,
    otherTitle: null,
  });

  const openMirrorModal = (row, otherTitle) => {
    setMirrorModal({ open: true, row, otherTitle: otherTitle || null });
  };

  const closeMirrorModal = () => {
    setMirrorModal({ open: false, row: null, otherTitle: null });
  };

  /* ---------- RENDER ---------- */
  return (
    <div className="space-y-4">
      {/* Top bar */}
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        {/* Search */}
        <div className="relative flex-1 min-w-0">
          <input
            className="input input-bordered w-full pr-10 rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/30"
            placeholder="جستجو بر اساس نام (حداقل ۲ کاراکتر)..."
            value={local.sm}
            onChange={(e) => setLocal((p) => ({ ...p, sm: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter") applyAllFilters();
            }}
          />
          <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60" />
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2">
          <ToolbarButton
            icon={Filter}
            className="btn-outline"
            onClick={() => setIsFilterOpen((v) => !v)}
            title="فیلترها"
          >
            فیلترها
          </ToolbarButton>

          {!isEditing && (
            <ToolbarButton
              icon={Download}
              className="btn-outline"
              onClick={async () => {
                try {
                  const res = await axios.post(
                    `/partner-lists/${list.id}/export-xlsx/`,
                    {},
                    { responseType: "blob" }
                  );
                  const url = window.URL.createObjectURL(new Blob([res.data]));
                  const a = document.createElement("a");
                  a.href = url;
                  a.setAttribute("download", `partner_list_${list.id}.xlsx`);
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  window.URL.revokeObjectURL(url);
                  ok("خروجی اکسل دانلود شد");
                } catch (e) {
                  err(e);
                }
              }}
              disabled={!list?.id}
            >
              دریافت اکسل
            </ToolbarButton>
          )}

          <ToolbarButton
            icon={Edit}
            className={isEditing ? "btn-warning" : "btn-outline"}
            onClick={() => {
              if (!isEditing) {
                const snap = {};
                items.forEach((r) => (snap[r.id] = { ...r }));
                setEditRows(snap);
                setDirtyIds(new Set());
              }
              setIsEditing((v) => !v);
            }}
          >
            {isEditing ? "لغو ویرایش" : "ویرایش"}
          </ToolbarButton>

          {isEditing && (
            <>
              <ToolbarButton
                icon={Save}
                className="btn-primary"
                onClick={saveAll}
                disabled={dirtyIds.size === 0}
              >
                ذخیره همه
              </ToolbarButton>

              <div className="dropdown dropdown-end">
                <label
                  tabIndex={0}
                  className={`btn btn-sm rounded-xl ${
                    selectedIds.size < 2 ? "btn-disabled" : "btn-accent"
                  }`}
                >
                  عملیات گروهی
                </label>
                <ul
                  tabIndex={0}
                  className="dropdown-content menu p-2 shadow bg-base-100 rounded-box w-64 z-50"
                >
                  <li>
                    <button
                      type="button"
                      onClick={() => openBulk("apply_company")}
                    >
                      اعمال قیمت شرکت (اختیاری: درصد)
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => openBulk("delete")}>
                      حذف انتخاب‌شده‌ها
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => openBulk("set_available_true")}
                    >
                      موجود کردن
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => openBulk("set_available_false")}
                    >
                      ناموجود کردن
                    </button>
                  </li>
                </ul>
              </div>

              <label
                className="btn btn-primary btn-sm rounded-xl cursor-pointer"
                title="ورود اکسل"
              >
                <Upload className="w-4 h-4" />
                <span>ورود</span>
                <input
                  type="file"
                  accept=".xlsx"
                  className="hidden"
                  onChange={async (e) => {
                    if (!list?.id) return;
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const fd = new FormData();
                    fd.append("file", f);
                    try {
                      await axios.post(
                        `/partner-lists/${list.id}/import-xlsx/`,
                        fd,
                        { headers: { "Content-Type": "multipart/form-data" } }
                      );
                      e.target.value = "";
                      await refetchItems();
                      ok("ورود اکسل انجام شد");
                    } catch (e2) {
                      err(e2);
                    }
                  }}
                />
              </label>
            </>
          )}

          {/* شمارنده انتخاب‌ها (بازخورد فوری) */}
          <span className="inline-flex items-center px-3 py-1 rounded-xl bg-base-200 text-sm">
            انتخاب‌شده: {formatFa(selectedIds.size)}
          </span>
        </div>
      </div>

      {/* Filters panel */}
      {isFilterOpen && (
        <div className="rounded-2xl border bg-base-100 p-3">
          <FiltersPanel
            local={local}
            setLocal={setLocal}
            priceSliderValue={priceSliderValue}
            discSliderValue={discSliderValue}
            pminDefault={pminDefault}
            pmaxDefault={pmaxDefault}
            dminDefault={dminDefault}
            dmaxDefault={dmaxDefault}
          />
          <div className="mt-3 flex justify-end gap-2">
            <ToolbarButton
              className="btn-outline"
              onClick={() =>
                setLocal((p) => ({
                  ...p,
                  pmin: "",
                  pmax: "",
                  dmin: "",
                  dmax: "",
                }))
              }
            >
              پاک‌سازی فیلترها
            </ToolbarButton>
            <ToolbarButton className="btn-primary" onClick={applyAllFilters}>
              اعمال فیلترها
            </ToolbarButton>
          </div>
        </div>
      )}

      {/* ========= Mobile: Cards ========= */}
      <div className="md:hidden space-y-3">
        {isLoading ? (
          <EmptyState title="در حال بارگذاری..." />
        ) : isError ? (
          <EmptyState
            icon={AlertTriangle}
            title="خطا در دریافت داده"
            desc="لطفاً اتصال خود را بررسی کنید و دوباره تلاش کنید."
            action={
              <ToolbarButton className="btn-outline" onClick={refetchItems}>
                تلاش مجدد
              </ToolbarButton>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            title="آیتمی یافت نشد"
            desc="فیلترها یا عبارت جستجو را تغییر دهید."
          />
        ) : (
          items.map((row) => {
            const model = isEditing ? editRows[row.id] ?? row : row;
            const hasCompany = asInt(model.company_regular ?? 0) > 0;
            return (
              <div
                key={row.id}
                className="card bg-base-100 shadow-sm border p-3 rounded-2xl"
              >
                {/* بالا: نام + انتخاب */}
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium leading-6 break-words">
                    {model.reference?.name || "-"}
                  </div>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-sm"
                      checked={selectedIds.has(row.id)}
                      onChange={() => toggleRow(row.id)}
                    />
                  </label>
                </div>

                {/* میانی: قیمت‌ها */}
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div className="text-xs text-base-content/60">قیمت</div>
                  <div className="text-left">
                    {isEditing ? (
                      <input
                        type="number"
                        step="1"
                        className="input input-bordered input-xs w-full"
                        value={asInt(model.regular_price ?? 0)}
                        onChange={(e) => {
                          const val = asInt(e.target.value, 0);
                          setEditRows((prev) => {
                            const next = {
                              ...prev,
                              [row.id]: { ...model, regular_price: val },
                            };
                            if (asInt(next[row.id].discount_percent || 0, 0) > 0) {
                              next[row.id] = syncPercentToSale(next[row.id]);
                            }
                            return next;
                          });
                          markDirty(row.id);
                        }}
                      />
                    ) : (
                      <NumberChip value={formatFa(model.regular_price)} />
                    )}
                  </div>

                  <div className="text-xs text-base-content/60">% تخفیف</div>
                  <div className="text-left">
                    {isEditing ? (
                      <input
                        type="number"
                        step="1"
                        className="input input-bordered input-xs w-full"
                        value={asInt(model.discount_percent ?? 0)}
                        onChange={(e) => {
                          const val = asInt(e.target.value, 0);
                          setEditRows((prev) => ({
                            ...prev,
                            [row.id]: syncPercentToSale({
                              ...model,
                              discount_percent: val,
                            }),
                          }));
                          markDirty(row.id);
                        }}
                      />
                    ) : (
                      <NumberChip value={`${asInt(model.discount_percent ?? 0)}%`} />
                    )}
                  </div>

                  <div className="text-xs text-base-content/60">قیمت فروش</div>
                  <div className="text-left">
                    {isEditing ? (
                      <input
                        type="number"
                        step="1"
                        className="input input-bordered input-xs w-full"
                        placeholder="قیمت نهایی"
                        value={model.sale_price == null ? "" : asInt(model.sale_price)}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setEditRows((prev) => ({
                            ...prev,
                            [row.id]: syncSaleToPercent({
                              ...model,
                              sale_price: raw === "" ? null : asInt(raw, 0),
                            }),
                          }));
                          markDirty(row.id);
                        }}
                      />
                    ) : (
                      <NumberChip value={formatFa(model.sale_price, true)} dash />
                    )}
                  </div>

                  <div className="text-xs text-base-content/60">قیمت شرکت</div>
                  <div className="text-left">
                    <NumberChip
                      value={hasCompany ? formatFa(model.company_regular) : "-"}
                      dash
                      tone={hasCompany ? "neutral" : "weak"}
                    />
                  </div>

                  {/* Mirror button (یکپارچه) */}
                  <div className="text-xs text-base-content/60">میرور</div>
                  <div className="text-left">
                    <MirrorButton
                      row={model}
                      listId={list?.id}
                      isAdminRole={isAdminRole}
                      isLoading={mirrorOneClick.isPending}
                      onAction={({ mode, row }) => {
                        if (mode === "confirm-switch") {
                          openMirrorModal(
                            row,
                            getMirrorState(row, list?.id)?.otherTitle
                          );
                        } else if (mode === "bind-apply") {
                          mirrorOneClick.mutate({ row, forceBind: false });
                        }
                      }}
                    />
                  </div>

                  {isAdminRole && (
                    <>
                      <div className="text-xs text-base-content/60">اعتبار</div>
                      <div className="text-left">
                        {isEditing ? (
                          <DatePicker
                            value={
                              model.valid_until ? toJalaliOrEmpty(model.valid_until) : ""
                            }
                            onChange={(v) => {
                              const j = Array.isArray(v) ? v?.[0] : v;
                              const valueJ =
                                j?.format?.("YYYY/MM/DD") ||
                                (typeof j === "string" ? j : null);
                              setEditRows((prev) => ({
                                ...prev,
                                [row.id]: {
                                  ...model,
                                  valid_until: toGregorianOrNull(valueJ),
                                },
                              }));
                              markDirty(row.id);
                            }}
                            calendar={persian}
                            locale={persian_fa}
                            calendarPosition="bottom-center"
                            inputClass="input input-bordered input-xs w-full"
                            format="YYYY/MM/DD"
                            containerClassName="inline-block w/full"
                          />
                        ) : (
                          <NumberChip
                            value={toJalaliOrEmpty(model.valid_until) || "-"}
                            dash
                          />
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* پایین: وضعیت + اکشن‌های دیگر */}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div>
                    {isEditing ? (
                      <div className="inline-flex rounded-full overflow-hidden border">
                        <button
                          type="button"
                          className={`px-2 py-0.5 text-xs ${
                            model.is_available
                              ? "bg-success text-success-content"
                              : "bg-base-100 text-base-content/70"
                          }`}
                          onClick={() => {
                            setEditRows((p) => ({
                              ...p,
                              [row.id]: { ...model, is_available: true },
                            }));
                            markDirty(row.id);
                          }}
                        >
                          موجود
                        </button>
                        <button
                          type="button"
                          className={`px-2 py-0.5 text-xs ${
                            !model.is_available
                              ? "bg-error text-error-content"
                              : "bg-base-100 text-base-content/70"
                          }`}
                          onClick={() => {
                            setEditRows((p) => ({
                              ...p,
                              [row.id]: { ...model, is_available: false },
                            }));
                            markDirty(row.id);
                          }}
                        >
                          ناموجود
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`badge ${
                          model.is_available ? "badge-success" : "badge-error"
                        }`}
                      >
                        {model.is_available ? "موجود" : "ناموجود"}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {/* اعمال شرکت */}
                    <button
                      type="button"
                      className="btn btn-xs btn-accent"
                      disabled={!hasCompany || applyCompany.isPending}
                      onClick={() => applyCompany.mutate(row.id)}
                      title="خواندن از لیست شرکت"
                    >
                      شرکت
                    </button>

                    {/* حذف */}
                    <button
                      type="button"
                      className="btn btn-xs btn-error"
                      onClick={async () => {
                        try {
                          await axios.delete(`/partner-items/${row.id}/`);
                          ok("حذف شد");
                          await refetchItems();
                        } catch (e) {
                          err(e);
                        }
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ========= Desktop: Table ========= */}
      <div className="hidden md:block bg-white rounded-2xl shadow-md overflow-x-auto">
        <table className="w-full border-separate border-spacing-0">
          <thead className="sticky top-0 bg-white/90 backdrop-blur z-10">
            <tr>
              <th className="w-10 text-center py-3 border-b">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={headerSelectChecked}
                  onChange={(e) => toggleHeaderSelect(e.target.checked)}
                />
              </th>
              <SortableTh
                label="نام"
                activeKey={local.ord}
                myKey="reference__name"
                dir={local.dir}
                onClick={toggleSortKey}
                extraClass="min-w-64 text-right"
              />
              <SortableTh
                label="قیمت"
                activeKey={local.ord}
                myKey="regular_price"
                dir={local.dir}
                onClick={toggleSortKey}
                extraClass="text-right"
              />
              <SortableTh
                label="٪ تخفیف"
                activeKey={local.ord}
                myKey="discount_percent"
                dir={local.dir}
                onClick={toggleSortKey}
                extraClass="text-right"
              />
              <SortableTh
                label="قیمت فروش"
                activeKey={local.ord}
                myKey="final_price"
                dir={local.dir}
                onClick={toggleSortKey}
                extraClass="text-right"
              />
              <th className="text-right py-3 border-b">
                <div className="flex items-center gap-1">
                  <Factory className="w-4 h-4" />
                  شرکت
                </div>
              </th>
              {isAdminRole && <th className="text-right py-3 border-b">اعتبار</th>}
              {isAdminRole && <th className="text-right py-3 border-b">میرور</th>}
              <th className="text-center py-3 border-b">وضعیت</th>
              <th className="text-center py-3 border-b">اقدام</th>
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 6 }).map((_, i) => (
                  <SkeletonRow key={i} cols={isAdminRole ? 10 : 8} />
                ))
              : isError
              ? (
                <tr>
                  <td colSpan={isAdminRole ? 10 : 8}>
                    <EmptyState
                      icon={AlertTriangle}
                      title="خطا در دریافت داده"
                      desc="برای بارگیری مجدد تلاش کنید."
                      action={
                        <ToolbarButton className="btn-outline" onClick={refetchItems}>
                          تلاش مجدد
                        </ToolbarButton>
                      }
                    />
                  </td>
                </tr>
              )
              : items.length === 0
              ? (
                <tr>
                  <td colSpan={isAdminRole ? 10 : 8}>
                    <EmptyState
                      title="آیتمی یافت نشد"
                      desc="فیلترها یا عبارت جستجو را تغییر دهید."
                    />
                  </td>
                </tr>
              )
              : items.map((row, idx) => {
                  const model = isEditing ? editRows[row.id] ?? row : row;
                  const hasCompany = asInt(model.company_regular ?? 0) > 0;

                  return (
                    <tr
                      key={row.id}
                      className={`${
                        isEditing ? "hover:bg-base-100/60" : ""
                      } ${idx % 2 === 0 ? "bg-white" : "bg-base-50"}`}
                    >
                      <td className="text-center py-2 border-b">
                        <input
                          type="checkbox"
                          className="checkbox"
                          checked={selectedIds.has(row.id)}
                          onChange={() => toggleRow(row.id)}
                        />
                      </td>

                      <td className="py-2 border-b">
                        <div className="truncate">{model.reference?.name || "-"}</div>
                      </td>

                      <td className="py-2 border-b">
                        {isEditing ? (
                          <input
                            type="number"
                            step="1"
                            className="input input-bordered input-xs w-28"
                            value={asInt(model.regular_price ?? 0)}
                            onChange={(e) => {
                              const val = asInt(e.target.value, 0);
                              setEditRows((prev) => {
                                const next = {
                                  ...prev,
                                  [row.id]: { ...model, regular_price: val },
                                };
                                if (asInt(next[row.id].discount_percent || 0, 0) > 0)
                                  next[row.id] = syncPercentToSale(next[row.id]);
                                return next;
                              });
                              markDirty(row.id);
                            }}
                          />
                        ) : (
                          <NumberChip value={formatFa(model.regular_price)} />
                        )}
                      </td>

                      <td className="py-2 border-b">
                        {isEditing ? (
                          <input
                            type="number"
                            step="1"
                            className="input input-bordered input-xs w-20"
                            value={asInt(model.discount_percent ?? 0)}
                            onChange={(e) => {
                              const val = asInt(e.target.value, 0);
                              setEditRows((prev) => ({
                                ...prev,
                                [row.id]: syncPercentToSale({
                                  ...model,
                                  discount_percent: val,
                                }),
                              }));
                              markDirty(row.id);
                            }}
                          />
                        ) : (
                          <NumberChip value={`${asInt(model.discount_percent ?? 0)}%`} />
                        )}
                      </td>

                      <td className="py-2 border-b">
                        {isEditing ? (
                          <input
                            type="number"
                            step="1"
                            className="input input-bordered input-xs w-28"
                            placeholder="قیمت فروش"
                            value={model.sale_price == null ? "" : asInt(model.sale_price)}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setEditRows((prev) => ({
                                ...prev,
                                [row.id]: syncSaleToPercent({
                                  ...model,
                                  sale_price: raw === "" ? null : asInt(raw, 0),
                                }),
                              }));
                              markDirty(row.id);
                            }}
                          />
                        ) : (
                          <NumberChip value={formatFa(model.sale_price, true)} dash />
                        )}
                      </td>

                      <td className="py-2 border-b">
                        <NumberChip
                          value={hasCompany ? formatFa(model.company_regular) : "-"}
                          dash
                          tone={hasCompany ? "neutral" : "weak"}
                        />
                      </td>

                      {isAdminRole && (
                        <td className="py-2 border-b">
                          {isEditing ? (
                            <DatePicker
                              value={
                                model.valid_until ? toJalaliOrEmpty(model.valid_until) : ""
                              }
                              onChange={(v) => {
                                const j = Array.isArray(v) ? v?.[0] : v;
                                const valueJ =
                                  j?.format?.("YYYY/MM/DD") ||
                                  (typeof j === "string" ? j : null);
                                setEditRows((prev) => ({
                                  ...prev,
                                  [row.id]: {
                                    ...model,
                                    valid_until: toGregorianOrNull(valueJ),
                                  },
                                }));
                                markDirty(row.id);
                              }}
                              calendar={persian}
                              locale={persian_fa}
                              calendarPosition="bottom-right"
                              inputClassName="input input-bordered input-xs w-32"
                              inputClass="input input-bordered input-xs w-32"
                              format="YYYY/MM/DD"
                              containerClassName="inline-block"
                            />
                          ) : (
                            <NumberChip
                              value={toJalaliOrEmpty(model.valid_until) || "-"}
                              dash
                            />
                          )}
                        </td>
                      )}

                      {isAdminRole && (
                        <td className="py-2 border-b">
                          <MirrorButton
                            row={model}
                            listId={list?.id}
                            isAdminRole={isAdminRole}
                            isLoading={mirrorOneClick.isPending}
                            onAction={({ mode, row }) => {
                              if (mode === "confirm-switch") {
                                openMirrorModal(
                                  row,
                                  getMirrorState(row, list?.id)?.otherTitle
                                );
                              } else if (mode === "bind-apply") {
                                mirrorOneClick.mutate({ row, forceBind: false });
                              }
                            }}
                          />
                        </td>
                      )}

                      <td className="py-2 text-center border-b">
                        {isEditing ? (
                          <div className="inline-flex rounded-full overflow-hidden border">
                            <button
                              type="button"
                              className={`px-2 py-0.5 text-xs ${
                                model.is_available
                                  ? "bg-success text-success-content"
                                  : "bg-base-100 text-base-content/70"
                              }`}
                              onClick={() => {
                                setEditRows((prev) => ({
                                  ...prev,
                                  [row.id]: { ...model, is_available: true },
                                }));
                                markDirty(row.id);
                              }}
                            >
                              موجود
                            </button>
                            <button
                              type="button"
                              className={`px-2 py-0.5 text-xs ${
                                !model.is_available
                                  ? "bg-error text-error-content"
                                  : "bg-base-100 text-base-content/70"
                              }`}
                              onClick={() => {
                                setEditRows((prev) => ({
                                  ...prev,
                                  [row.id]: { ...model, is_available: false },
                                }));
                                markDirty(row.id);
                              }}
                            >
                              ناموجود
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`badge ${
                              model.is_available ? "badge-success" : "badge-error"
                            }`}
                          >
                            {model.is_available ? "موجود" : "ناموجود"}
                          </span>
                        )}
                      </td>

                      <td className="text-center py-2 border-b">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            className="btn btn-xs btn-accent"
                            disabled={!hasCompany || applyCompany.isPending}
                            onClick={() => applyCompany.mutate(row.id)}
                            title="خواندن از لیست شرکت"
                          >
                            شرکت
                          </button>

                          <button
                            type="button"
                            className="btn btn-xs btn-error"
                            onClick={async () => {
                              try {
                                await axios.delete(`/partner-items/${row.id}/`);
                                ok("حذف شد");
                                await refetchItems();
                              } catch (e) {
                                err(e);
                              }
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>

      {/* Pagination (چسبیده پایین با فضای تنفسی) */}
      <div className="flex justify-center gap-3 mt-4">
        <button
          type="button"
          className="btn btn-sm btn-outline rounded-xl"
          disabled={!hasPrev || isLoading}
          onClick={() => goToPage(pageManage - 1)}
          aria-label="صفحه قبل"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <span className="btn btn-sm btn-disabled rounded-xl cursor-default">
          صفحه {formatFa(pageManage)}
        </span>
        <button
          type="button"
          className="btn btn-sm btn-outline rounded-xl"
          disabled={!hasNext || isLoading}
          onClick={() => goToPage(pageManage + 1)}
          aria-label="صفحه بعد"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Bulk modal */}
      {bulkModal.open && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-sm">
            <h3 className="font-bold text-lg mb-2">تأیید عملیات گروهی</h3>
            <p className="mb-3 text-sm">
              {formatFa(selectedIds.size)} ردیف انتخاب شده‌اند.
            </p>
            {bulkModal.action === "apply_company" && (
              <div className="mb-4">
                <label className="label p-0 pb-1">
                  <span className="label-text">درصد تخفیف کلی (اختیاری)</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    inputMode="numeric"
                    placeholder="مثلاً 10"
                    className="input input-bordered w-full pr-10"
                    value={bulkDiscount}
                    onChange={(e) => setBulkDiscount(e.target.value)}
                  />
                  <Percent className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-base-content/60" />
                </div>
                <div className="text-xs text-base-content/60 mt-2">
                  ردیف‌هایی که قیمت شرکت ندارند نادیده گرفته می‌شوند.
                </div>
              </div>
            )}
            <div className="modal-action">
              <button
                type="button"
                className="btn"
                onClick={() => setBulkModal({ open: false, action: null })}
              >
                انصراف
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={runBulk}
                disabled={selectedIds.size < 2 || bulkAction.isLoading}
              >
                تأیید
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mirror switch modal */}
      {mirrorModal.open && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-sm">
            <div className="flex items-start gap-3">
              <div className="mt-1">
                <AlertTriangle className="w-6 h-6 text-warning" />
              </div>
              <div>
                <h3 className="font-bold text-lg">هشدار سوییچ منبع میرور</h3>
                <p className="mt-2 text-sm leading-6">
                  منبع میرور این محصول روی{" "}
                  <strong>
                    {mirrorModal.otherTitle ? mirrorModal.otherTitle : "لیست دیگری"}
                  </strong>{" "}
                  است. با تأیید، منبع به{" "}
                  <strong>همین لیست</strong> تغییر می‌کند و قیمت/موجودی بر اساس
                  میرور این لیست اعمال می‌شود. آیا مطمئن هستید؟
                </p>
              </div>
            </div>

            <div className="modal-action">
              <button
                type="button"
                className="btn"
                onClick={closeMirrorModal}
                disabled={mirrorOneClick.isPending}
              >
                انصراف
              </button>
              <button
                type="button"
                className={`btn btn-warning ${
                  mirrorOneClick.isPending ? "loading" : ""
                }`}
                onClick={() =>
                  mirrorOneClick.mutate({ row: mirrorModal.row, forceBind: true })
                }
              >
                تأیید سوییچ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  /* ---------- Helpers ---------- */
  function applyAllFilters() {
    applyPatch({
      sm: local.sm,
      am: local.am,
      hc: local.hc,
      pmin: local.pmin,
      pmax: local.pmax,
      dmin: local.dmin,
      dmax: local.dmax,
      ord: local.ord,
      dir: local.dir,
      pm: "1",
    });
  }

  function toggleSortKey(key) {
    applyPatch({
      ord: key,
      dir: local.ord === key ? (local.dir === "asc" ? "desc" : "asc") : "asc",
      pm: "1",
    });
  }

  function goToPage(newPage) {
    if (newPage < 1) return;
    applyPatch({ pm: String(newPage) });
  }
}

/* --- Sortable TH with chevrons --- */
function SortableTh({ label, myKey, activeKey, dir, onClick, extraClass = "" }) {
  const active = activeKey === myKey;
  return (
    <th
      className={`py-3 border-b cursor-pointer select-none ${extraClass}`}
      onClick={() => onClick(myKey)}
      title="سورت"
    >
      <span className="inline-flex items-center gap-1">
        <span>{label}</span>
        {active ? (
          dir === "asc" ? (
            <ChevronUp className="inline w-4 h-4" />
          ) : (
            <ChevronDown className="inline w-4 h-4" />
          )
        ) : (
          <span className="opacity-30">
            <ChevronUp className="inline w-4 h-4" />
          </span>
        )}
      </span>
    </th>
  );
}
