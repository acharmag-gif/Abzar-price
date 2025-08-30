// -*- coding: utf-8 -*-
// src/components/mirror/PendingChangesWidget.jsx
import React from "react";
import {
  useMirrorPendings,
  useApprovePending,
  useRejectPending,
} from "../../hooks/useMirror";
import toast from "react-hot-toast";

function CellMoney({ v }) {
  if (v == null) return <span className="opacity-50">-</span>;
  const n = Number(v) || 0;
  return <span>{n.toLocaleString("fa-IR")}</span>;
}

export default function PendingChangesWidget() {
  const { data, isLoading, isError, refetch } = useMirrorPendings(
    "status=pending&ordering=-detected_at",
    true
  );
  const approve = useApprovePending();
  const reject = useRejectPending();

  const rows = Array.isArray(data?.results) ? data.results : [];

  const onApprove = async (refId) => {
    try {
      await approve.mutateAsync({ reference_id: refId });
      toast.success("تغییر تأیید شد. قیمت اصلی به‌روزرسانی و به وردپرس پوش شد.");
      await refetch();
    } catch (e) {
      toast.error(e?.response?.data?.detail || e.message || "خطا در تأیید");
    }
  };
  const onReject = async (refId) => {
    try {
      await reject.mutateAsync({ reference_id: refId });
      toast("تغییر رد شد.");
      await refetch();
    } catch (e) {
      toast.error(e?.response?.data?.detail || e.message || "خطا در رد");
    }
  };

  return (
    <div className="rounded-2xl border overflow-hidden">
      <div className="p-4 border-b font-semibold">تغییرات منتظر تأیید</div>
      {isLoading ? (
        <div className="p-4 text-sm opacity-70">در حال بارگذاری...</div>
      ) : isError ? (
        <div className="p-4 text-sm text-error">خطا در دریافت پندینگ‌ها</div>
      ) : rows.length === 0 ? (
        <div className="p-4 text-sm opacity-60">موردی نیست.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full table-auto">
            <thead className="bg-base-200 text-xs">
              <tr>
                <th className="p-2 text-right">مرجع</th>
                <th className="p-2 text-right">منبع</th>
                <th className="p-2 text-right">قیمت</th>
                <th className="p-2 text-right">% تخفیف</th>
                <th className="p-2 text-right">فروش</th>
                <th className="p-2 text-right">موجودی</th>
                <th className="p-2 text-right w-40">زمان کشف</th>
                <th className="p-2 text-center w-40">اقدام</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.reference?.id}-${r.detected_at}`} className="border-t">
                  <td className="p-2">
                    <div className="font-medium">
                      {r.reference?.name || `#${r.reference}`}
                    </div>
                    <div className="text-xs opacity-60">
                      {r.reference?.sku ? `SKU: ${r.reference.sku}` : ""}
                    </div>
                  </td>
                  <td className="p-2 text-xs">
                    {r.source_list?.title || r.source_list?.name || "-"}
                  </td>
                  <td className="p-2">
                    <CellMoney v={r.regular_price} />
                  </td>
                  <td className="p-2">
                    {(Number(r.discount_percent) || 0).toLocaleString("fa-IR")}%
                  </td>
                  <td className="p-2">
                    <CellMoney v={r.sale_price} />
                  </td>
                  <td className="p-2">
                    <span
                      className={`badge ${
                        r.is_available ? "badge-success" : "badge-error"
                      }`}
                    >
                      {r.is_available ? "موجود" : "ناموجود"}
                    </span>
                  </td>
                  <td className="p-2 text-xs">
                    {r.detected_at
                      ? new Date(r.detected_at).toLocaleString("fa-IR")
                      : "-"}
                  </td>
                  <td className="p-2 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        className="btn btn-xs btn-success"
                        disabled={approve.isPending || reject.isPending}
                        onClick={() => onApprove(r.reference?.id)}
                      >
                        تأیید
                      </button>
                      <button
                        className="btn btn-xs btn-error"
                        disabled={approve.isPending || reject.isPending}
                        onClick={() => onReject(r.reference?.id)}
                      >
                        رد
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
