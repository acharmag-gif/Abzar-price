// -*- coding: utf-8 -*-
// src/components/mirror/BindCompareModal.jsx
import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "../../utils/axiosInstance";
import toast from "react-hot-toast";
import { useBindReference } from "../../hooks/useMirror";
import { Search, CheckCircle2 } from "lucide-react";

function Money({ v }) {
  if (v == null) return <span className="opacity-50">-</span>;
  const n = Number(v) || 0;
  return <span>{n.toLocaleString("fa-IR")}</span>;
}

/**
 * props:
 * - open: bool
 * - onClose: (changed:boolean) => void
 * - reference: { id, name, sku }
 */
export default function BindCompareModal({ open, onClose, reference }) {
  const [q, setQ] = useState("");

  const refId = reference?.id;

  // لیست آیتم‌های همکار برای این رفرنس
  const itemsQ = useQuery({
    queryKey: ["mirror", "by-ref-items", refId],
    enabled: open && !!refId,
    queryFn: async () => {
      // تلاش برای فیلتر مرسوم: ?reference_id=
      const url = `/partner-items/?reference_id=${refId}&limit=500&ordering=-updated_at`;
      const { data } = await axios.get(url);
      const arr = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
      return arr;
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  // تمام لیست‌های همکار (برای نمایش عنوان/مالک)
  const listsQ = useQuery({
    queryKey: ["mirror", "lists", "all"],
    enabled: open,
    queryFn: async () => {
      // اگر API شما زیاد است، می‌توانید به صورت صفحه‌ای بخوانید یا فیلتر id__in اضافه کنید.
      const { data } = await axios.get(`/partner-lists/?limit=1000&ordering=title`);
      return Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
    },
    staleTime: 120_000,
    refetchOnWindowFocus: false,
  });

  const bindMutation = useBindReference();

  const listsMap = useMemo(() => {
    const m = new Map();
    (listsQ.data || []).forEach((L) => m.set(Number(L.id), L));
    return m;
  }, [listsQ.data]);

  const rowsRaw = itemsQ.data || [];
  const rows = useMemo(() => {
    const trimmed = q.trim();
    if (!trimmed) return rowsRaw;
    return rowsRaw.filter((r) => {
      const L = listsMap.get(Number(r.list));
      const hay =
        [
          reference?.name,
          reference?.sku,
          L?.title,
          L?.name,
          L?.owner?.full_name,
          L?.owner?.username,
          r?.note,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
      return hay.includes(trimmed.toLowerCase());
    });
  }, [rowsRaw, q, listsMap, reference]);

  const handleBind = async (listId) => {
    try {
      await bindMutation.mutateAsync({
        reference_id: refId,
        source_list_id: listId,
        force: false,
      });
      toast.success("منبع قیمت ثبت شد (Mirror Binding).");
      onClose?.(true);
    } catch (e) {
      if (e?.response?.status === 409) {
        // قبلاً بایند شده → پیشنهاد جایگزینی
        const msg = e?.response?.data?.detail || "کانفلیکت در بایند";
        toast.error(msg);
      } else {
        toast.error(e?.response?.data?.detail || e.message || "خطا در بایند");
      }
    }
  };

  if (!open) return null;

  return (
    <div className="modal modal-open">
      <div className="modal-box max-w-5xl">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-bold text-lg">
            مقایسه‌ی قیمت‌های همکار و بایند ←{" "}
            <span className="text-base-content/70">
              {reference?.name || `#${reference?.id}`}
            </span>
            {reference?.sku ? (
              <span className="ml-2 text-xs opacity-70">SKU: {reference.sku}</span>
            ) : null}
          </h3>
        </div>

        {/* سرچ داخل مودال */}
        <div className="mt-3 mb-3">
          <div className="relative">
            <input
              className="input input-bordered w-full pr-10"
              placeholder="جستجو بین نتایج (عنوان لیست، مالک، یادداشت...)"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60" />
          </div>
        </div>

        {/* محتوا */}
        {itemsQ.isLoading || listsQ.isLoading ? (
          <div className="p-3 text-sm opacity-70">در حال بارگذاری...</div>
        ) : itemsQ.isError || listsQ.isError ? (
          <div className="p-3 text-sm text-error">خطا در دریافت داده</div>
        ) : rows.length === 0 ? (
          <div className="p-3 text-sm opacity-60">
            آیتمی برای این مرجع در لیست‌های همکار یافت نشد.
          </div>
        ) : (
          <div className="overflow-x-auto rounded border">
            <table className="w-full table-auto">
              <thead className="bg-base-200 text-xs">
                <tr>
                  <th className="p-2 text-right">لیست</th>
                  <th className="p-2 text-right">مالک</th>
                  <th className="p-2 text-right">قیمت</th>
                  <th className="p-2 text-right">% تخفیف</th>
                  <th className="p-2 text-right">قیمت فروش</th>
                  <th className="p-2 text-right">نهایی</th>
                  <th className="p-2 text-center">موجودی</th>
                  <th className="p-2 text-right">اعتبار</th>
                  <th className="p-2 text-right">آخرین بروزرسانی</th>
                  <th className="p-2 text-center">بایند</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((it) => {
                  const L = listsMap.get(Number(it.list));
                  const owner =
                    L?.owner?.full_name ||
                    L?.owner?.username ||
                    (L?.owner_id ? `#${L.owner_id}` : "-");
                  return (
                    <tr key={it.id} className="border-t">
                      <td className="p-2">
                        <div className="font-medium">{L?.title || L?.name || `#${L?.id || it.list}`}</div>
                        <div className="text-xs opacity-60">#{L?.id ?? it.list}</div>
                      </td>
                      <td className="p-2 text-xs">{owner}</td>
                      <td className="p-2"><Money v={it.regular_price} /></td>
                      <td className="p-2">{Number(it.discount_percent || 0).toLocaleString("fa-IR")}%</td>
                      <td className="p-2"><Money v={it.sale_price} /></td>
                      <td className="p-2"><Money v={it.price} /></td>
                      <td className="p-2 text-center">
                        <span className={`badge ${it.is_available ? "badge-success" : "badge-error"}`}>
                          {it.is_available ? "موجود" : "ناموجود"}
                        </span>
                      </td>
                      <td className="p-2 text-xs">
                        {it.valid_until ? new Date(it.valid_until).toLocaleDateString("fa-IR") : "-"}
                      </td>
                      <td className="p-2 text-xs">
                        {it.updated_at ? new Date(it.updated_at).toLocaleString("fa-IR") : "-"}
                      </td>
                      <td className="p-2 text-center">
                        <button
                          className="btn btn-xs btn-primary"
                          onClick={() => handleBind(Number(it.list))}
                          disabled={bindMutation.isPending}
                          title="انتخاب این لیست به‌عنوان منبع قیمت"
                        >
                          بایند
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* نکته درباره رفتار سیستم */}
        <div className="mt-3 text-xs text-base-content/70 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 mt-0.5" />
          <div>
            با بایند کردن، این لیست به‌عنوان «منبع قیمت» رفرنس تنظیم می‌شود. هر تغییری در آن
            ابتدا به‌صورت «در انتظار تأیید» در داشبورد شما ظاهر می‌شود و تا زمان تأیید،
            محصول در وردپرس «ناموجود» می‌شود (پوش صفر موجودی).
          </div>
        </div>

        <div className="modal-action">
          <button className="btn" onClick={() => onClose?.(false)}>بستن</button>
        </div>
      </div>
    </div>
  );
}
