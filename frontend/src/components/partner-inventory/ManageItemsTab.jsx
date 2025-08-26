// -*- coding: utf-8 -*-
import React, { useEffect, useRef, useState, useCallback } from "react";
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
      keys: ["sm", "am", "hc", "pmin", "pmax", "dmin", "dmax", "ord", "dir", "pm"],
      // همه کلیدهای این تب روی URL با پیشوند mg_ ذخیره می‌شن تا با تب‌های دیگر تداخل نکنن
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

  // حدود اسلایدرها
  const priceDefaultRef = useRef([0, 100000]);
  const discDefaultRef = useRef([0, 100]);
  const statsLoadedOnceRef = useRef(false);

  // لاگ برای دیباگ
  useEffect(() => {
    console.log(
      "Current URL params:",
      new URLSearchParams(window.location.search).toString()
    );
    console.log("Local state:", local);
  }, [local]);

  // آمار بازه قیمت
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

  // ساخت URL بک‌اند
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
        final_price: "price", // نگاشت به price برای بک‌اند
      };
      const orderKey = mapping[local.ord] || "reference__name";
      const ord = (local.dir === "desc" ? "-" : "") + orderKey;
      params.set("ordering", ord);
    } else {
      params.set("ordering", "reference__name");
    }

    const url = `/partner-items/?${params.toString()}`;
    console.log("Built URL:", url);
    return url;
  }, [pageManage, list?.id, local]);

  // واکشی آیتم‌ها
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
      console.log("Fetching URL:", url);
      try {
        const response = await axios.get(url);
        console.log("Fetch response:", response);
        return response.data;
      } catch (error) {
        console.error(
          "Fetch error:",
          error.response?.status,
          error.response?.headers
        );
        throw error;
      }
    },
    enabled: !!list?.id,
    keepPreviousData: true,
    staleTime: 300000,
    refetchOnWindowFocus: false,
    onError: () => err("دریافت آیتم‌ها با خطا مواجه شد"),
  });

  // نرمال‌سازی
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

  // ویرایش ایزوله
  const [isEditing, setIsEditing] = useState(false);
  const [editRows, setEditRows] = useState({});

  // baseline برای ساخت payload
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

  // انتخاب‌ها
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

  // PATCH یک ردیف
  const patchRow = useMutation({
    mutationFn: ({ id, payload }) =>
      axios.patch(`/partner-items/${id}/`, payload),
    onError: err,
  });

  // ذخیره همه تغییرات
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

  // عملیات گروهی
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

  // سورت (با جلوگیری از تغییرات بی‌اثر)
  const toggleSortKey = useCallback(
    (key) => {
      const validKeys = [
        "reference__name",
        "regular_price",
        "discount_percent",
        "final_price",
      ];
      const keyNorm = validKeys.includes(key) ? key : "reference__name";
      const nextDir =
        local.ord === keyNorm ? (local.dir === "asc" ? "desc" : "asc") : "asc";

      // اگر هیچ تغییری اتفاق نمی‌افتد، skip
      if (local.ord === keyNorm && local.dir === nextDir) return;

      console.log("Sorting by:", keyNorm, "Direction:", nextDir);
      applyPatch({
        ord: keyNorm,
        dir: nextDir,
        pm: "1",
      });
    },
    [local.ord, local.dir, applyPatch]
  );

  // اعمال/پاک کردن فیلترها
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

  // صفحه‌بندی
  const goToPage = useCallback(
    (newPage) => {
      if (newPage < 1) return;
      applyPatch({ pm: String(newPage) });
    },
    [applyPatch]
  );

  // مقادیر اسلایدرها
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

  return (
    <div className="space-y-4">
      {/* نوار سرچ و کنترل‌ها */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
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

        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setIsFilterOpen((v) => !v)}
        >
          <Filter className="w-4 h-4" />
        </button>

        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={clearAll}
        >
          پاک‌کردن همه
        </button>
      </div>

      {/* پنل فیلترها */}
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

      {/* نوار بالا */}
      <div className="flex flex-wrap items-center gap-3">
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
            title="دریافت اکسل"
          >
            <Download className="w-4 h-4 ml-2" />
            دریافت اکسل
          </button>
        )}

        <button
          type="button"
          className={`btn btn-sm ${isEditing ? "btn-warning" : "btn-outline"}`}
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

            <div className="dropdown">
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
                      {
                        headers: { "Content-Type": "multipart/form-data" },
                      }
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

      {/* جدول دسکتاپ */}
      <div className="hidden md:block bg-white rounded-xl shadow-md overflow-x-auto">
        <table className="w-full border-collapse table-auto">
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
                قیمت اصلی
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
                قیمت نهایی
                {local.ord === "final_price" &&
                  (local.dir === "asc" ? (
                    <ChevronUp className="inline w-4 h-4 mr-1" />
                  ) : (
                    <ChevronDown className="inline w-4 h-4 mr-1" />
                  ))}
              </th>

              <th className="text-right py-3 border-b">
                <div className="flex items-center gap-1">
                  <Factory className="w-4 h-4" /> قیمت شرکت
                </div>
              </th>

              {isAdminRole && (
                <th className="text-right py-3 border-b">اعتبار (جلالی)</th>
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
                              ) {
                                next[row.id] = syncPercentToSale(next[row.id]);
                              }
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
                        {isEditing && (
                          <button
                            type="button"
                            className="btn btn-xs btn-accent"
                            onClick={async () => {
                              try {
                                await axios.post(
                                  `/partner-items/${row.id}/apply-company-price/`,
                                  { discount_percent: null }
                                );
                                ok("قیمت شرکت اعمال شد");
                                await refetchItems();
                              } catch (e) {
                                err(e);
                              }
                            }}
                            title="خواندن از لیست شرکت"
                          >
                            شرکت
                          </button>
                        )}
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

      {/* صفحه‌بندی */}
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

      {/* Modal گروهی */}
      {bulkModal.open && (
        <div className="modal modal-open">
          <div className="modal-box">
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
                    className="input input-bordered w-48 pr-10"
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
