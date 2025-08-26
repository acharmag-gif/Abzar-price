// -*- coding: utf-8 -*-
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "../../utils/axiosInstance";
import { Search, ChevronLeft, ChevronRight, ChevronUp, ChevronDown } from "lucide-react";
import toast from "react-hot-toast";
import { ok as okFn, err as errFn } from "./helpers";
import { useUrlSync } from "../../hooks/useUrlSync";

const PAGE_SIZE = 20;

export default function AddItemsTab({ listId, listRefIds }) {
  const { local, setLocal, applyPatch } = useUrlSync(
    { sa: "", pa: "1", ord: "name", dir: "asc" },
    { applyMode: true, keys: ["sa", "pa", "ord", "dir"] }
  );

  const pageAdd = Math.max(1, parseInt(local.pa || "1", 10));
  const searchAdd = (local.sa || "").trim();
  const orderKey = (local.ord || "name");
  const orderDir = (local.dir || "asc");

  const queryClient = useQueryClient();
  const ok = okFn(toast);
  const err = errFn(toast);

  // ✅ آیتم‌های اضافه‌شده (Optimistic UI) + سینک با prop
  const [addedIds, setAddedIds] = useState(() =>
    listRefIds instanceof Set ? new Set(listRefIds) : new Set()
  );
  useEffect(() => {
    if (!(listRefIds instanceof Set)) return;
    setAddedIds((prev) => {
      const n = new Set(prev);
      listRefIds.forEach((id) => n.add(id));
      return n;
    });
  }, [listRefIds]);

  // 🔎 دیباونس سرچ و اعمال روی URL
  useEffect(() => {
    const t = setTimeout(() => {
      applyPatch({ sa: local.sa, pa: "1" });
    }, 400);
    return () => clearTimeout(t);
  }, [local.sa, applyPatch]);

  // URL برای یک صفحهٔ دلخواه (برای prefetch هم استفاده می‌شود)
  const buildUrlFor = useCallback(
    (page) => {
      const params = new URLSearchParams();
      params.set("limit", String(PAGE_SIZE));
      params.set("offset", String((page - 1) * PAGE_SIZE));
      if (searchAdd.length >= 2) params.set("q", searchAdd);

      // اگر بک‌اند پشتیبانی کند:
      if (orderKey) {
        const ord = (orderDir === "desc" ? "-" : "") + orderKey;
        params.set("ordering", ord);
      }
      return `/reference-search/?${params.toString()}`;
    },
    [searchAdd, orderKey, orderDir]
  );

  const queryKey = ["add-items", pageAdd, searchAdd, orderKey, orderDir];

  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey,
    queryFn: async ({ signal }) =>
      (await axios.get(buildUrlFor(pageAdd), { signal })).data,
    placeholderData: () => queryClient.getQueryData(queryKey),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    keepPreviousData: false,
    onError: () => err("دریافت مرجع محصولات با خطا مواجه شد"),
  });

  // ▶️ Prefetch صفحهٔ قبل/بعد
  useEffect(() => {
    const neighbors = [pageAdd - 1, pageAdd + 1].filter((p) => p >= 1);
    neighbors.forEach((p) => {
      const k = ["add-items", p, searchAdd, orderKey, orderDir];
      if (queryClient.getQueryData(k)) return;
      queryClient.prefetchQuery({
        queryKey: k,
        queryFn: async () => (await axios.get(buildUrlFor(p))).data,
        staleTime: 5 * 60 * 1000,
        gcTime: 30 * 60 * 1000,
      });
    });
  }, [pageAdd, searchAdd, orderKey, orderDir, queryClient, buildUrlFor]);

  const total = Number.isFinite(data?.count) ? data.count : 0;
  const rowsRaw = Array.isArray(data?.results)
    ? data.results
    : Array.isArray(data)
    ? data
    : [];

  // 🧭 مرتب‌سازی سمت کلاینت (اگر سرور بی‌اثر بود، حداقل صفحه فعلی مرتب شود)
  const rows = useMemo(() => {
    const arr = [...rowsRaw];
    if (orderKey === "name") {
      arr.sort((a, b) =>
        String(a.name || "").localeCompare(String(b.name || ""), "fa-IR", {
          sensitivity: "base",
          numeric: true,
        })
      );
      if (orderDir === "desc") arr.reverse();
    }
    return arr;
  }, [rowsRaw, orderKey, orderDir]);

  const maxPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasNext = pageAdd < maxPage;
  const hasPrev = pageAdd > 1;

  const goToPage = (newPage) => {
    if (newPage < 1 || newPage > maxPage) return;
    applyPatch({ pa: String(newPage) });
  };

  // 🔁 سوییچر سورت
  const toggleSortKey = (key) => {
    if (orderKey === key) {
      applyPatch({ dir: orderDir === "asc" ? "desc" : "asc", pa: "1" });
    } else {
      applyPatch({ ord: key, dir: "asc", pa: "1" });
    }
  };

  const addOne = useMutation({
    mutationFn: ({ reference_id }) =>
      axios.post("/partner-items/", {
        reference_id,
        list_id: listId,
        is_available: true,
      }),
    onMutate: async ({ reference_id }) => {
      await queryClient.cancelQueries({ queryKey });
      setAddedIds((prev) => {
        const n = new Set(prev);
        n.add(reference_id);
        return n;
      });
      return { reference_id };
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.reference_id) {
        setAddedIds((prev) => {
          const n = new Set(prev);
          if (!(listRefIds instanceof Set) || !listRefIds.has(ctx.reference_id)) {
            n.delete(ctx.reference_id);
          }
          return n;
        });
      }
      err(e);
    },
    onSuccess: () => {
      ok("اضافه شد");
      queryClient.invalidateQueries({ queryKey: ["manage-items"] });
      queryClient.invalidateQueries({ queryKey: ["partner-list"] });
    },
  });

  const isAddingThis = (id) =>
    addOne.isPending && addOne.variables?.reference_id === id;

  // 🔽 UI
  return (
    <div className="space-y-4" dir="rtl">
      {/* سرچ؛ بدون دکمه */}
      <div className="relative">
        <input
          className="input input-bordered w-full pr-10"
          placeholder="جستجو (حداقل ۲ کاراکتر)..."
          value={local.sa}
          onChange={(e) => setLocal((p) => ({ ...p, sa: e.target.value }))}
          onKeyDown={(e) => {
            if (e.key === "Enter") applyPatch({ sa: e.currentTarget.value, pa: "1" });
          }}
        />
        <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60" />
      </div>

      {/* موبایل: کنترل سورت ساده */}
      <div className="md:hidden flex items-center justify-between gap-2">
        <div className="text-sm text-base-content/70">مرتب‌سازی</div>
        <div className="join">
          <button
            className={`btn btn-xs join-item ${orderKey === "name" && orderDir === "asc" ? "btn-primary" : "btn-outline"}`}
            onClick={() => applyPatch({ ord: "name", dir: "asc", pa: "1" })}
            title="الف تا ی"
          >
            نام <ChevronUp className="w-3.5 h-3.5 mr-1" />
          </button>
          <button
            className={`btn btn-xs join-item ${orderKey === "name" && orderDir === "desc" ? "btn-primary" : "btn-outline"}`}
            onClick={() => applyPatch({ ord: "name", dir: "desc", pa: "1" })}
            title="ی تا الف"
          >
            نام <ChevronDown className="w-3.5 h-3.5 mr-1" />
          </button>
        </div>
      </div>

      {/* موبایل: کارت‌ها */}
      <div className="md:hidden space-y-4">
        {isLoading && !data ? (
          <div className="text-center py-10 text-gray-500">در حال بارگذاری...</div>
        ) : isError ? (
          <div className="text-center py-10 text-red-500">خطا در دریافت داده</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-10 text-gray-500">موردی یافت نشد</div>
        ) : (
          rows.map((r) => {
            const exists = addedIds.has(r.id);
            const adding = isAddingThis(r.id);
            return (
              <div key={r.id} className={`card bg-base-100 shadow-md p-4 ${exists ? "opacity-60" : ""}`}>
                <div className="flex items-center justify-between">
                  <span className="font-medium whitespace-normal break-words">{r.name || "-"}</span>
                </div>
                <button
                  className="btn btn-sm btn-success w-full mt-4"
                  disabled={exists || !listId || adding}
                  onClick={() => addOne.mutate({ reference_id: r.id })}
                >
                  {exists ? "در لیست است" : adding ? "در حال افزودن..." : "افزودن"}
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* دسکتاپ: جدول با آیکن سورت کنار هدرها */}
      <div className="hidden md:block bg-white rounded-xl shadow-md overflow-x-auto">
        <table className="w-full border-collapse table-auto">
          <thead>
            <tr>
              <th
                className="text-right py-3 border-b cursor-pointer select-none"
                onClick={() => toggleSortKey("name")}
                title="مرتب‌سازی بر اساس نام"
              >
                <span className="inline-flex items-center gap-1">
                  نام
                  {(orderKey === "name") && (
                    orderDir === "asc"
                      ? <ChevronUp className="inline w-4 h-4" />
                      : <ChevronDown className="inline w-4 h-4" />
                  )}
                  {orderKey !== "name" && <ChevronUp className="inline w-4 h-4 opacity-30" />} {/* آیکن محو برای «همه‌ی سطرها» */}
                </span>
              </th>

              {/* ستون اقدام - فقط نمایش آیکن محو برای حفظ یکدستی بصری */}
              <th className="w-24 text-center py-3 border-b select-none text-base-content/60">
                <span className="inline-flex items-center gap-1">
                  افزودن
                  <ChevronUp className="inline w-4 h-4 opacity-20" />
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading && !data ? (
              <tr><td colSpan={2} className="text-center py-10 text-gray-500">در حال بارگذاری...</td></tr>
            ) : isError ? (
              <tr><td colSpan={2} className="text-center py-10 text-red-500">خطا در دریافت داده</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={2} className="text-center py-10 text-gray-500">موردی یافت نشد</td></tr>
            ) : (
              rows.map((r) => {
                const exists = addedIds.has(r.id);
                const adding = isAddingThis(r.id);
                return (
                  <tr key={r.id} className={exists ? "opacity-60" : ""}>
                    <td className="py-2">{r.name || "-"}</td>
                    <td className="text-center py-2">
                      <button
                        className="btn btn-xs btn-success"
                        disabled={exists || !listId || adding}
                        onClick={() => addOne.mutate({ reference_id: r.id })}
                      >
                        {exists ? "در لیست است" : adding ? "..." : "افزودن"}
                      </button>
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
          className="btn btn-sm btn-outline"
          disabled={!hasPrev || isFetching}
          onClick={() => goToPage(pageAdd - 1)}
          aria-label="صفحه قبل"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${pageAdd}`}</button>
        <button
          className="btn btn-sm btn-outline"
          disabled={!hasNext || isFetching}
          onClick={() => goToPage(pageAdd + 1)}
          aria-label="صفحه بعد"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
