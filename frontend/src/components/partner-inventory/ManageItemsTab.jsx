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

const PAGE_SIZE_FALLBACK = 20;

export default function ManageItemsTab({ list, isAdminRole }) {
  const { local, setLocal, applyPatch, resetAll } = useUrlSync(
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
      keys: [
        "sm",
        "am",
        "hc",
        "pmin",
        "pmax",
        "dmin",
        "dmax",
        "ord",
        "dir",
        "pm",
      ],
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

  // slider defaults
  const priceDefaultRef = useRef([0, 100000]);
  const discDefaultRef = useRef([0, 100]);
  const statsLoadedOnceRef = useRef(false);

  // stats for ranges
  const { data: stats } = useQuery({
    queryKey: ["manage-stats", list?.id, local.sm, local.am, local.hc],
    queryFn: async () => {
      if (!list?.id) return { min_price: 0, max_price: 0 };
      const params = new URLSearchParams();
      params.set("list_id", list.id);
      if ((local.sm || "").trim().length >= 2)
        params.set("search", local.sm.trim());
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

  // build URL
  const buildUrl = useCallback(() => {
    const params = new URLSearchParams();
    params.set("page", String(pageManage));
    params.set("list_id", list?.id);

    if ((local.sm || "").trim().length >= 2)
      params.set("search", local.sm.trim());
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
  }, [pageManage, list?.id, local]);

  // fetch items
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
      local.sm,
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

  // edit mode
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

  // selections (برای عملیات گروهی - در موبایل هم نمایش می‌دهیم)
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

  // patch row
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

  // =========================
  // ✅ Apply Company (Optimistic)
  // =========================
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
      local.sm,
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
      local.sm,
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

      // Optimistic update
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

      if (isEditing) {
        setEditRows((prev) => {
          const curr = prev[rowId] ?? items.find((x) => x.id === rowId);
          if (!curr) return prev;
          const newRegular = asInt(curr.company_regular ?? 0, 0);
          const newSale = computeSaleByDiscount(
            newRegular,
            curr.discount_percent
          );
          return {
            ...prev,
            [rowId]: {
              ...curr,
              regular_price: newRegular,
              sale_price: newSale,
            },
          };
        });
      }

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

  // bulk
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

  // sort
  const toggleSortKey = useCallback(
    (key) => {
      const valid = [
        "reference__name",
        "regular_price",
        "discount_percent",
        "final_price",
      ];
      const keyNorm = valid.includes(key) ? key : "reference__name";
      const nextDir =
        local.ord === keyNorm ? (local.dir === "asc" ? "desc" : "asc") : "asc";
      if (local.ord === keyNorm && local.dir === nextDir) return;
      applyPatch({ ord: keyNorm, dir: nextDir, pm: "1" });
    },
    [local.ord, local.dir, applyPatch]
  );

  const applyAllFilters = useCallback(() => {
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
  }, [local, applyPatch]);

  const clearAll = useCallback(() => {
    resetAll();
    setIsFilterOpen(false);
  }, [resetAll]);

  const goToPage = useCallback(
    (newPage) => {
      if (newPage < 1) return;
      applyPatch({ pm: String(newPage) });
    },
    [applyPatch]
  );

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

  const mirrorOneClick = useMutation({
    mutationFn: async (row) => {
      if (!row?.reference?.id || !list?.id) {
        const e = new Error("reference_id یا list_id نامعتبر است");
        e.status = 400;
        throw e;
      }
      // 1) تلاش برای bind به لیست فعلی (list.id)
      try {
        await axios.post(`/mirror/bindings/bind/`, {
          reference_id: Number(row.reference.id),
          source_list_id: Number(list.id),
          force: false,
        });
      } catch (e) {
        // اگر قبلاً متصل بوده، بعضی کدهای خطای رایج را نادیده بگیر
        const code = e?.response?.status;
        if (![400, 409, 422].includes(code)) throw e;
      }
      // 2) apply-mirror
      await axios.post(`/partner-items/${row.id}/apply-mirror/`);
    },
    onSuccess: async () => {
      ok("میرور انجام شد (اتصال + اعمال)");
      await refetchItems();
    },
    onError: err,
  });

  // ---------- RENDER ----------
  return (
    <div className="space-y-4">
      {/* Top bar (responsive) */}
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        <div className="relative flex-1 min-w-0">
          <input
            className="input input-bordered w-full pr-10"
            placeholder="جستجو بر اساس نام (حداقل ۲ کاراکتر)..."
            value={local.sm}
            onChange={(e) => setLocal((p) => ({ ...p, sm: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter") applyAllFilters();
            }}
          />
          <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60" />
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setIsFilterOpen((v) => !v)}
          >
            <Filter className="w-4 h-4" />
          </button>

          {!isEditing && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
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
              <Download className="w-4 h-4 ml-2" />
              دریافت اکسل
            </button>
          )}

          <button
            type="button"
            className={`btn btn-sm ${
              isEditing ? "btn-warning" : "btn-outline"
            }`}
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
            <Edit className="w-4 h-4 ml-2" />
            {isEditing ? "لغو ویرایش" : "ویرایش"}
          </button>

          {isEditing && (
            <>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={saveAll}
                disabled={dirtyIds.size === 0}
              >
                <Save className="w-4 h-4 ml-2" />
                ذخیره همه
              </button>

              <div className="dropdown dropdown-end">
                <label
                  tabIndex={0}
                  className={`btn btn-sm btn-accent ${
                    selectedIds.size < 2 ? "btn-disabled" : ""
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
                className="btn btn-primary btn-sm cursor-pointer"
                title="ورود اکسل"
              >
                <Upload className="w-4 h-4 ml-2" />
                ورود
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
        </div>
      </div>

      {/* Filters panel */}
      {isFilterOpen && (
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
      )}

      {/* ========= Mobile: Cards ========= */}
      <div className="md:hidden space-y-3">
        {isLoading ? (
          <div className="text-center py-10 text-gray-500">
            در حال بارگذاری...
          </div>
        ) : isError ? (
          <div className="text-center py-10 text-red-500">
            خطا در دریافت داده
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-10 text-gray-500">آیتمی یافت نشد</div>
        ) : (
          items.map((row) => {
            const model = isEditing ? editRows[row.id] ?? row : row;
            const hasCompany = asInt(model.company_regular ?? 0) > 0;

            return (
              <div
                key={row.id}
                className="card bg-base-100 shadow-sm border p-3"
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
                            if (
                              asInt(next[row.id].discount_percent || 0, 0) > 0
                            ) {
                              next[row.id] = syncPercentToSale(next[row.id]);
                            }
                            return next;
                          });
                          markDirty(row.id);
                        }}
                      />
                    ) : (
                      <span className="badge badge-ghost">
                        {asInt(model.regular_price ?? 0).toLocaleString(
                          "fa-IR"
                        )}
                      </span>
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
                      <span className="badge badge-ghost">
                        {asInt(model.discount_percent ?? 0)}%
                      </span>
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
                        value={
                          model.sale_price == null
                            ? ""
                            : asInt(model.sale_price)
                        }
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
                      <span className="badge badge-ghost">
                        {model.sale_price == null
                          ? "-"
                          : asInt(model.sale_price).toLocaleString("fa-IR")}
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-base-content/60">قیمت شرکت</div>
                  <div className="text-left">
                    <span
                      className={`badge ${
                        hasCompany ? "badge-ghost" : "badge-outline opacity-60"
                      }`}
                    >
                      {hasCompany
                        ? asInt(model.company_regular).toLocaleString("fa-IR")
                        : "-"}
                    </span>
                  </div>

                  {isAdminRole && (
                    <>
                      <div className="text-xs text-base-content/60">اعتبار</div>
                      <div className="text-left">
                        {isEditing ? (
                          <DatePicker
                            value={
                              model.valid_until
                                ? toJalaliOrEmpty(model.valid_until)
                                : ""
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
                          <span className="badge badge-ghost">
                            {toJalaliOrEmpty(model.valid_until) || "-"}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* پایین: وضعیت + اکشن‌ها */}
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
                    {/* دکمه اعمال شرکت: همیشه نمایش بده */}
                    <button
                      type="button"
                      className="btn btn-xs btn-accent"
                      disabled={!hasCompany || applyCompany.isPending}
                      onClick={() => applyCompany.mutate(row.id)}
                      title="خواندن از لیست شرکت"
                    >
                      شرکت
                    </button>

                    {/* ✅ دکمه میرور (bind + apply) */}
                    <button
                      type="button"
                      className="btn btn-xs btn-info"
                      onClick={() => mirrorOneClick.mutate(row)}
                      disabled={mirrorOneClick.isPending}
                      title="میرور (اتصال + اعمال)"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${
                          mirrorOneClick.isPending ? "animate-spin" : ""
                        }`}
                      />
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
      <div className="hidden md:block bg-white rounded-xl shadow-md overflow-x-auto p-4">
        <table className="w-full border-collapse table-auto ">
          <thead>
            <tr>
              <th className="w-10 text-center py-3 border-b">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={headerSelectChecked}
                  onChange={(e) => toggleHeaderSelect(e.target.checked)}
                />
              </th>
              <th
                className="text-right py-3 border-b cursor-pointer select-none min-w-64"
                onClick={() => toggleSortKey("reference__name")}
                title="سورت"
              >
                نام
                {local.ord === "reference__name" &&
                  (local.dir === "asc" ? (
                    <ChevronUp className="inline w-4 h-4 mr-1" />
                  ) : (
                    <ChevronDown className="inline w-4 h-4 mr-1" />
                  ))}
              </th>
              <th
                className="text-right py-3 border-b cursor-pointer select-none"
                onClick={() => toggleSortKey("regular_price")}
              >
                قیمت
                {local.ord === "regular_price" &&
                  (local.dir === "asc" ? (
                    <ChevronUp className="inline w-4 h-4 mr-1" />
                  ) : (
                    <ChevronDown className="inline w-4 h-4 mr-1" />
                  ))}
              </th>
              <th
                className="text-right py-3 border-b cursor-pointer select-none"
                onClick={() => toggleSortKey("discount_percent")}
              >
                ٪ تخفیف
                {local.ord === "discount_percent" &&
                  (local.dir === "asc" ? (
                    <ChevronUp className="inline w-4 h-4 mr-1" />
                  ) : (
                    <ChevronDown className="inline w-4 h-4 mr-1" />
                  ))}
              </th>
              <th
                className="text-right py-3 border-b cursor-pointer select-none"
                onClick={() => toggleSortKey("final_price")}
              >
                قیمت فروش
                {local.ord === "final_price" &&
                  (local.dir === "asc" ? (
                    <ChevronUp className="inline w-4 h-4 mr-1" />
                  ) : (
                    <ChevronDown className="inline w-4 h-4 mr-1" />
                  ))}
              </th>
              <th className="text-right py-3 border-b">
                <div className="flex items-center gap-1">
                  <Factory className="w-4 h-4" />
                  شرکت
                </div>
              </th>
              {isAdminRole && (
                <th className="text-right py-3 border-b">اعتبار</th>
              )}
              <th className="text-center py-3 border-b">وضعیت</th>
              <th className="text-center py-3 border-b">اقدام</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td
                  colSpan={isAdminRole ? 10 : 9}
                  className="text-center py-10 text-gray-500"
                >
                  در حال بارگذاری...
                </td>
              </tr>
            ) : isError ? (
              <tr>
                <td
                  colSpan={isAdminRole ? 10 : 9}
                  className="text-center py-10 text-red-500"
                >
                  خطا در دریافت داده
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td
                  colSpan={isAdminRole ? 10 : 9}
                  className="text-center py-10 text-gray-500"
                >
                  آیتمی یافت نشد
                </td>
              </tr>
            ) : (
              items.map((row) => {
                const model = isEditing ? editRows[row.id] ?? row : row;
                const hasCompany = asInt(model.company_regular ?? 0) > 0;

                return (
                  <tr
                    key={row.id}
                    className={isEditing ? "hover:bg-base-100/60" : ""}
                  >
                    <td className="text-center py-2">
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={selectedIds.has(row.id)}
                        onChange={() => toggleRow(row.id)}
                      />
                    </td>
                    <td className="py-2">{model.reference?.name || "-"}</td>
                    <td className="py-2">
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
                              if (
                                asInt(next[row.id].discount_percent || 0, 0) > 0
                              )
                                next[row.id] = syncPercentToSale(next[row.id]);
                              return next;
                            });
                            markDirty(row.id);
                          }}
                        />
                      ) : (
                        <span className="px-2 py-1 rounded inline-block min-w-20 text-center bg-base-200 text-base-content/80">
                          {asInt(model.regular_price ?? 0).toLocaleString(
                            "fa-IR"
                          )}
                        </span>
                      )}
                    </td>
                    <td className="py-2">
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
                        <span className="px-2 py-1 rounded inline-block min-w-20 text-center bg-base-200 text-base-content/80">
                          {asInt(model.discount_percent ?? 0)}%
                        </span>
                      )}
                    </td>
                    <td className="py-2">
                      {isEditing ? (
                        <input
                          type="number"
                          step="1"
                          className="input input-bordered input-xs w-28"
                          placeholder="قیمت فروش"
                          value={
                            model.sale_price == null
                              ? ""
                              : asInt(model.sale_price)
                          }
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
                        <span className="px-2 py-1 rounded inline-block min-w-20 text-center bg-base-200 text-base-content/80">
                          {model.sale_price == null
                            ? "-"
                            : asInt(model.sale_price).toLocaleString("fa-IR")}
                        </span>
                      )}
                    </td>
                    <td className="py-2">
                      <span
                        className={`px-2 py-1 rounded inline-block min-w-20 text-center ${
                          hasCompany
                            ? "bg-base-200"
                            : "bg-base-300 text-base-content/50"
                        }`}
                      >
                        {hasCompany
                          ? asInt(model.company_regular).toLocaleString("fa-IR")
                          : "-"}
                      </span>
                    </td>
                    {isAdminRole && (
                      <td className="py-2">
                        {isEditing ? (
                          <DatePicker
                            value={
                              model.valid_until
                                ? toJalaliOrEmpty(model.valid_until)
                                : ""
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
                            inputClass="input input-bordered input-xs w-32"
                            format="YYYY/MM/DD"
                            containerClassName="inline-block"
                          />
                        ) : (
                          <span className="px-2 py-1 rounded inline-block min-w-20 text-center bg-base-200 text-base-content/80">
                            {toJalaliOrEmpty(model.valid_until) || "-"}
                          </span>
                        )}
                      </td>
                    )}
                    <td className="py-2 text-center">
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
                    <td className="text-center py-2">
                      <div className="flex items-center justify-center gap-2">
                        {/* دکمه اعمال شرکت: همیشه نشان داده شود */}
                        <button
                          type="button"
                          className="btn btn-xs btn-accent"
                          disabled={!hasCompany || applyCompany.isPending}
                          onClick={() => applyCompany.mutate(row.id)}
                          title="خواندن از لیست شرکت"
                        >
                          شرکت
                        </button>

                        {/* ✅ دکمه میرور (bind + apply) */}
                        <button
                          type="button"
                          className="btn btn-xs btn-info"
                          onClick={() => mirrorOneClick.mutate(row)}
                          disabled={mirrorOneClick.isPending}
                          title="میرور (اتصال + اعمال)"
                        >
                          <RefreshCw
                            className={`w-4 h-4 ${
                              mirrorOneClick.isPending ? "animate-spin" : ""
                            }`}
                          />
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
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex justify-center gap-3 mt-4">
        <button
          type="button"
          className="btn btn-sm btn-outline"
          disabled={!hasPrev || isLoading}
          onClick={() => goToPage(pageManage - 1)}
          aria-label="صفحه قبل"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${pageManage}`}</button>
        <button
          type="button"
          className="btn btn-sm btn-outline"
          disabled={!hasNext || isLoading}
          onClick={() => goToPage(pageManage + 1)}
          aria-label="صفحه بعد"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Bulk modal (responsive width) */}
      {bulkModal.open && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-sm">
            <h3 className="font-bold text-lg mb-2">تأیید عملیات گروهی</h3>
            <p className="mb-3 text-sm">
              {selectedIds.size.toLocaleString("fa-IR")} ردیف انتخاب شده‌اند.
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
    </div>
  );
}
