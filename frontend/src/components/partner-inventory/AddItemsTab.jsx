// -*- coding: utf-8 -*-
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "../../utils/axiosInstance";
import { Search } from "lucide-react";
import toast from "react-hot-toast";
import { ok as okFn, err as errFn } from "./helpers";
import { useUrlSync } from "../../hooks/useUrlSync";
import Pagination from "../../components/partner-inventory/manage/Pagination";

const PAGE_SIZE = 20;

export default function AddItemsTab({ listId, listRefIds }) {
  // فقط همین دو کلید در URL
  const { local, setLocal, applyPatch } = useUrlSync(
    { sa: "", pa: "1" },
    { applyMode: true, keys: ["sa", "pa"] }
  );

  const pageAdd = Math.max(1, parseInt(local.pa || "1", 10));
  const searchAdd = (local.sa || "").trim();

  const queryClient = useQueryClient();
  const ok = okFn(toast);
  const err = errFn(toast);

  // ====== نگهداشت آیتم‌های افزوده‌شده به‌صورت خوش‌بینانه (optimistic) ======
  const [optimisticallyAdded, setOptimisticallyAdded] = useState(
    () => new Set()
  );
  useEffect(() => {
    // اگر لیست عوض شد (یا کاربر دیگری) optimistic را ریست کن
    setOptimisticallyAdded(new Set());
  }, [listId]);

  // وجود آیتم در لیست = مرجع‌هایی که از والد آمده + مرجع‌هایی که همین الان افزودیم
  const existsSet = useMemo(() => {
    const s = new Set(listRefIds ? Array.from(listRefIds) : []);
    optimisticallyAdded.forEach((id) => s.add(id));
    return s;
  }, [listRefIds, optimisticallyAdded]);

  // ====== ساخت URL ======
  const buildUrl = useCallback(() => {
    const params = new URLSearchParams();
    params.set("limit", String(PAGE_SIZE));
    params.set("offset", String((pageAdd - 1) * PAGE_SIZE));
    if (searchAdd.length >= 2) params.set("q", searchAdd);
    return `/reference-search/?${params.toString()}`;
  }, [pageAdd, searchAdd]);

  // ====== واکشی با کش مناسب ======
  const { data, isLoading, isError } = useQuery({
    queryKey: ["add-items", pageAdd, searchAdd],
    queryFn: async () => (await axios.get(buildUrl())).data,
    keepPreviousData: true, // نگه داشتن داده‌ی صفحه‌ی قبلی
    staleTime: 5 * 60 * 1000, // 5 دقیقه داده «تازه» حساب می‌شود
    cacheTime: 10 * 60 * 1000, // 10 دقیقه در کش بماند
    refetchOnWindowFocus: false,
    onError: () => err("دریافت مرجع محصولات با خطا مواجه شد"),
  });

  const total = Number.isFinite(data?.count) ? data.count : 0;
  const rows = Array.isArray(data?.results)
    ? data.results
    : Array.isArray(data)
    ? data
    : [];
  const maxPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasNext = pageAdd < maxPage;
  const hasPrev = pageAdd > 1;

  const goToPage = (newPage) => {
    if (newPage < 1 || newPage > maxPage) return;
    applyPatch({ pa: String(newPage) }); // فقط pa را تغییر بده؛ باعث پاک شدن params نمی‌شود
  };

  // انتخاب‌های لوکال (برای تیک‌ها)
  const [selected, setSelected] = useState(new Set());
  useEffect(() => setSelected(new Set()), [pageAdd, searchAdd]);

  const toggleSel = (id) =>
    setSelected((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  // ====== افزودن آیتم (Optimistic) ======
  const addOne = useMutation({
    mutationFn: async (reference_id) =>
      axios.post("/partner-items/", {
        reference_id,
        list_id: listId, // برای ادمین لازم است؛ سمت سرور برای وندور نادیده گرفته شود
        is_available: true,
      }),
    onMutate: async (reference_id) => {
      // هر گونه واکشی مرتبط را متوقف کن
      await queryClient.cancelQueries({ queryKey: ["manage-items"] });
      // Optimistic: همین حالا در UI «در لیست است»
      setOptimisticallyAdded((prev) => {
        const next = new Set(prev);
        next.add(reference_id);
        return next;
      });
      return { reference_id };
    },
    onError: (e, _refId, ctx) => {
      // بازگردانی در صورت خطا
      if (ctx?.reference_id) {
        setOptimisticallyAdded((prev) => {
          const next = new Set(prev);
          next.delete(ctx.reference_id);
          return next;
        });
      }
      err(e);
    },
    onSuccess: () => {
      ok("اضافه شد");
    },
    onSettled: () => {
      // هم صفحه مدیریت و هم خود سرچ را به‌روزرسانی کن (ولی کش هم داریم)
      queryClient.invalidateQueries({ queryKey: ["manage-items"] });
      queryClient.invalidateQueries({ queryKey: ["add-items"] });
      queryClient.invalidateQueries({ queryKey: ["partner-list"] });
    },
  });

  return (
    <div className="space-y-4">
      {/* سرچ */}
      <div className="relative flex gap-2">
        <div className="relative flex-1">
          <input
            className="input input-bordered w-full pr-10"
            placeholder="جستجو (حداقل ۲ کاراکتر)..."
            value={local.sa}
            onChange={(e) => setLocal((p) => ({ ...p, sa: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                // فقط همین‌جا URL را آپدیت کن و صفحه را به 1 برگردان
                applyPatch({ sa: e.currentTarget.value, pa: "1" });
              }
            }}
          />
          <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60" />
        </div>
      </div>

      {/* موبایل */}
      <div className="md:hidden space-y-4">
        {isLoading ? (
          <div className="text-center py-10 text-gray-500">
            در حال بارگذاری...
          </div>
        ) : isError ? (
          <div className="text-center py-10 text-red-500">
            خطا در دریافت داده
          </div>
        ) : rows.length === 0 ? (
          <div className="text-center py-10 text-gray-500">موردی یافت نشد</div>
        ) : (
          rows.map((r) => {
            const exists = existsSet.has(r.id);
            return (
              <div
                key={r.id}
                className={`card bg-base-100 shadow-md p-4 ${
                  exists ? "opacity-60" : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{r.name || "-"}</span>
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={exists ? true : selected.has(r.id)}
                    disabled={exists}
                    onChange={() => toggleSel(r.id)}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-success w-full mt-4"
                  disabled={exists || !listId || addOne.isLoading}
                  onClick={() => addOne.mutate(r.id)}
                >
                  {exists ? "در لیست است" : "افزودن"}
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* دسکتاپ */}
      <div className="hidden md:block bg-white rounded-xl shadow-md overflow-x-auto">
        <table className="w-full border-collapse table-auto">
          <thead>
            <tr>
              <th className="w-10 text-center py-3 border-b"></th>
              <th className="text-right py-3 border-b">نام</th>
              <th className="w-24 text-center py-3 border-b">افزودن</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={3} className="text-center py-10 text-gray-500">
                  در حال بارگذاری...
                </td>
              </tr>
            ) : isError ? (
              <tr>
                <td colSpan={3} className="text-center py-10 text-red-500">
                  خطا در دریافت داده
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={3} className="text-center py-10 text-gray-500">
                  موردی یافت نشد
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const exists = existsSet.has(r.id);
                return (
                  <tr key={r.id} className={exists ? "opacity-60" : ""}>
                    <td className="text-center py-2">
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={exists ? true : selected.has(r.id)}
                        disabled={exists}
                        onChange={() => toggleSel(r.id)}
                      />
                    </td>
                    <td className="py-2">{r.name || "-"}</td>
                    <td className="text-center py-2">
                      <button
                        type="button"
                        className="btn btn-xs btn-success"
                        disabled={exists || !listId || addOne.isLoading}
                        onClick={() => addOne.mutate(r.id)}
                      >
                        {exists ? "در لیست است" : "افزودن"}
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
      <Pagination
        page={pageAdd}
        hasPrev={hasPrev}
        hasNext={hasNext}
        isLoading={isLoading}
        goToPage={goToPage}
      />
    </div>
  );
}
