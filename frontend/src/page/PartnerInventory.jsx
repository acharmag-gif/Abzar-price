// src/page/PartnerInventory.jsx
import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import ReactDOM from "react-dom";
import axios from "../utils/axiosInstance";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "react-toastify";
import {
  Download,
  Upload,
  Percent,
  Search,
  Plus,
  List,
  Database,
  Users2,
  Edit,
  Save,
  Trash2,
  CalendarPlus,
  Factory,
  Settings2,
} from "lucide-react";
import moment from "moment-jalaali";

moment.loadPersian({ usePersianDigits: false, dialect: "persian-modern" });

/* ============== Toast helpers ============== */
const ok = (m) => toast.success(m, { position: "top-right", autoClose: 2200 });
const err = (e) => {
  const data = e?.response?.data;
  const fieldErrors =
    data && typeof data === "object" && !Array.isArray(data)
      ? Object.entries(data).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`).join(" | ")
      : null;
  const m = typeof e === "string" ? e : (fieldErrors || data?.detail || e?.message || "خطایی رخ داد");
  toast.error(m, { position: "top-right", autoClose: 5000 });
};

/* ============== تاریخ جلالی ============== */
const toGregorianOrNull = (jalaliStr) => {
  if (!jalaliStr) return null;
  const m = moment(jalaliStr, "jYYYY-jMM-jDD", true);
  if (!m.isValid()) return null;
  return m.format("YYYY-MM-DD");
};
const toJalaliOrEmpty = (gregStr) => {
  if (!gregStr) return "";
  const m = moment(gregStr, "YYYY-MM-DD", true);
  if (!m.isValid()) return "";
  return m.format("jYYYY-jMM-jDD");
};

/* ============== DatePicker جلالی پیشرفته (Years/Months/Days) + Portal ============== */
function JalaliDateInput({ valueJ, onChangeJ, disabled }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const [view, setView] = useState("days"); // "years" | "months" | "days"
  const [cursor, setCursor] = useState(() => {
    const base = valueJ && moment(valueJ, "jYYYY-jMM-jDD", true).isValid()
      ? moment(valueJ, "jYYYY-jMM-jDD")
      : moment();
    return base.clone();
  });

  useEffect(() => {
    if (valueJ && moment(valueJ, "jYYYY-jMM-jDD", true).isValid()) {
      setCursor(moment(valueJ, "jYYYY-jMM-jDD"));
    }
  }, [valueJ]);

  useEffect(() => {
    if (!open) return;
    const rect = anchorRef.current?.getBoundingClientRect();
    if (rect) setPos({ top: rect.bottom + 6, left: rect.left });
    const onScroll = () => {
      const r = anchorRef.current?.getBoundingClientRect();
      if (r) setPos({ top: r.bottom + 6, left: r.left });
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll, true);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll, true);
    };
  }, [open]);

  const yearsRange = () => {
    const y = cursor.jYear();
    const start = y - (y % 12);
    return new Array(12).fill(0).map((_, i) => start + i);
  };

  const months = ["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];

  const daysGrid = () => {
    const monthStart = cursor.clone().startOf("jMonth");
    const start = monthStart.clone().startOf("jWeek");
    const end = cursor.clone().endOf("jMonth").endOf("jWeek");
    const days = [];
    const cur = start.clone();
    while (cur.isBefore(end) || cur.isSame(end, "day")) {
      days.push(cur.clone());
      cur.add(1, "day");
    }
    return days;
  };

  return (
    <>
      <div className="relative inline-flex items-center gap-1" ref={anchorRef}>
        <input
          type="text"
          className="input input-bordered input-xs w-28"
          placeholder="jYYYY-jMM-jDD"
          value={valueJ || ""}
          readOnly
          onClick={() => !disabled && setOpen((v) => !v)}
        />
        <button
          className="btn btn-ghost btn-xs"
          disabled={disabled}
          onClick={() => !disabled && setOpen(true)}
          title="باز کردن تقویم"
        >
          <CalendarPlus className="w-4 h-4" />
        </button>
      </div>

      {open &&
        ReactDOM.createPortal(
          <div
            className="fixed z-50 p-3 bg-base-100 border rounded-xl shadow-xl w-72"
            style={{ top: pos.top, left: pos.left }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-2">
              {view === "days" && (
                <>
                  <button className="btn btn-ghost btn-xs" onClick={() => setCursor((c) => c.clone().subtract(1, "jMonth"))}>‹</button>
                  <button
                    className="font-medium btn btn-ghost btn-xs"
                    onClick={() => setView("months")}
                    title="انتخاب ماه"
                  >
                    {cursor.format("jMMMM")} {cursor.format("jYYYY")}
                  </button>
                  <button className="btn btn-ghost btn-xs" onClick={() => setCursor((c) => c.clone().add(1, "jMonth"))}>›</button>
                </>
              )}
              {view === "months" && (
                <>
                  <button className="btn btn-ghost btn-xs" onClick={() => setCursor((c) => c.clone().subtract(1, "jYear"))}>‹</button>
                  <button
                    className="font-medium btn btn-ghost btn-xs"
                    onClick={() => setView("years")}
                    title="انتخاب سال"
                  >
                    {cursor.format("jYYYY")}
                  </button>
                  <button className="btn btn-ghost btn-xs" onClick={() => setCursor((c) => c.clone().add(1, "jYear"))}>›</button>
                </>
              )}
              {view === "years" && (
                <>
                  <button className="btn btn-ghost btn-xs" onClick={() => setCursor((c) => c.clone().subtract(12, "jYear"))}>‹</button>
                  <div className="font-medium">{yearsRange()[0]}–{yearsRange()[11]}</div>
                  <button className="btn btn-ghost btn-xs" onClick={() => setCursor((c) => c.clone().add(12, "jYear"))}>›</button>
                </>
              )}
            </div>

            {/* Body */}
            {view === "days" && (
              <>
                <div className="grid grid-cols-7 gap-1 text-center text-xs text-base-content/70 mb-1">
                  {["ش","ی","د","س","چ","پ","ج"].map((d) => (<div key={d} className="py-1">{d}</div>))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {daysGrid().map((d) => {
                    const inMonth = d.jMonth() === cursor.jMonth();
                    const sel =
                      valueJ && moment(valueJ, "jYYYY-jMM-jDD", true).isValid()
                        ? d.isSame(moment(valueJ, "jYYYY-jMM-jDD"), "day")
                        : false;
                    return (
                      <button
                        key={d.format("YYYY-MM-DD")}
                        className={`btn btn-xs ${sel ? "btn-primary" : "btn-ghost"} ${inMonth ? "" : "opacity-40"}`}
                        onClick={() => {
                          const v = d.format("jYYYY-jMM-jDD");
                          onChangeJ(v);
                          setOpen(false);
                        }}
                      >
                        {d.format("jD")}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {view === "months" && (
              <div className="grid grid-cols-3 gap-2">
                {months.map((mName, idx) => (
                  <button
                    key={mName}
                    className="btn btn-sm"
                    onClick={() => {
                      setCursor((c) => c.clone().jMonth(idx));
                      setView("days");
                    }}
                  >
                    {mName}
                  </button>
                ))}
              </div>
            )}

            {view === "years" && (
              <div className="grid grid-cols-3 gap-2">
                {yearsRange().map((y) => (
                  <button
                    key={y}
                    className="btn btn-sm"
                    onClick={() => {
                      setCursor((c) => c.clone().jYear(y));
                      setView("months");
                    }}
                  >
                    {y}
                  </button>
                ))}
              </div>
            )}
          </div>,
          document.body
        )}
      {open && <div className="fixed inset-0 z-40" onMouseDown={() => setOpen(false)} aria-hidden />}
    </>
  );
}

/* ============== Diff/Sync helpers ============== */
const DIFF_KEYS = ["is_available","regular_price","discount_percent","sale_price","valid_until","note","company_price"];
const asInt = (v, fallback = 0) => {
  if (v === "" || v == null || Number.isNaN(Number(v))) return fallback;
  return Math.max(0, Math.trunc(Number(v)));
};
function buildPayloadFromRow(curr, base) {
  const payload = {};
  let changed = false;
  const norm = (x) => (x === "" ? null : x);
  const fields = {
    is_available: (v) => !!v,
    regular_price: (v) => asInt(v, 0),
    discount_percent: (v) => asInt(v, 0),
    sale_price: (v) => (v === "" || v == null ? null : asInt(v, 0)),
    valid_until: (v) => v,
    note: (v) => v ?? null,
    company_price: (v) => (v == null ? null : asInt(v, 0)),
  };
  DIFF_KEYS.forEach((k) => {
    const cv = norm(curr[k]);
    const bv = norm(base?.[k]);
    if (String(cv) !== String(bv)) {
      payload[k] = fields[k](cv);
      changed = true;
    }
  });
  return changed ? payload : null;
}
function syncPercentToSale(item) {
  const base = asInt(item.regular_price || 0);
  const dp = asInt(item.discount_percent || 0);
  if (base > 0 && dp > 0 && dp < 100) {
    return { ...item, sale_price: Math.trunc(base * (1 - dp / 100)) };
  }
  return { ...item, sale_price: null, discount_percent: 0 };
}
function syncSaleToPercent(item) {
  const base = asInt(item.regular_price || 0);
  const sp = item.sale_price === "" || item.sale_price == null ? null : asInt(item.sale_price, 0);
  if (base > 0 && sp !== null && sp < base) {
    const pct = Math.round(((base - sp) / base) * 100);
    return { ...item, discount_percent: pct, sale_price: sp };
  }
  return { ...item, discount_percent: 0, sale_price: null };
}

/* ============== تب «اضافه کردن آیتم‌ها» (بدون موجودی) ============== */
function AddItemsTab({ listId, listRefIds, onAdd }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [rows, setRows] = useState([]);
  const [dataMeta, setDataMeta] = useState({ next: false, previous: false });
  const [loading, setLoading] = useState(false);

  const buildUrl = useCallback(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("page_size", String(pageSize));
    if (q.trim()) params.set("q", q.trim());
    return `/reference-search/?${params.toString()}`;
  }, [page, q]);

  const goToPage = (p) => setPage(Math.max(1, p));

  useEffect(() => {
    const controller = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await axios.get(buildUrl(), { signal: controller.signal });
        const results = Array.isArray(res.data?.results) ? res.data.results : [];
        const count = Number(res.data?.count ?? results.length);
        setRows(results);
        setDataMeta({ previous: page > 1, next: page * pageSize < count });
      } catch (e) {
        if (e?.name !== "CanceledError") {
          err(e);
          setRows([]);
          setDataMeta({ next: false, previous: false });
        }
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => { controller.abort(); clearTimeout(t); };
  }, [buildUrl, page]);

  useEffect(() => { setPage(1); }, [q]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <input
          className="input input-bordered w-full pr-10"
          placeholder="جستجو در کاتالوگ مرجع (نام)..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60" />
      </div>

      <div className="overflow-x-auto border rounded-lg">
        <table className="table table-sm">
          <thead className="bg-base-200">
            <tr>
              <th>نام</th>
              <th className="w-24 text-center">افزودن</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={2} className="p-4 text-center">در حال بارگذاری...</td></tr>
            )}
            {!loading && rows.map((r) => {
              const exists = listRefIds.has(r.id);
              return (
                <tr key={r.id} className={exists ? "opacity-60" : ""}>
                  <td className="min-w-64">{r.name || "-"}</td>
                  <td className="text-center">
                    <button
                      className="btn btn-xs btn-success"
                      disabled={exists || !listId}
                      onClick={() => onAdd(r.id)}
                    >
                      {exists ? "در لیست است" : "افزودن"}
                    </button>
                  </td>
                </tr>
              );
            })}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={2} className="p-4 text-center text-base-content/70">موردی یافت نشد</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex justify-center gap-3 mt-4">
        <button className="btn btn-sm btn-outline" disabled={!dataMeta.previous || loading} onClick={() => goToPage(page - 1)} aria-label="صفحه قبل">«</button>
        <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${page}`}</button>
        <button className="btn btn-sm btn-outline" disabled={!dataMeta.next || loading} onClick={() => goToPage(page + 1)} aria-label="صفحه بعد">»</button>
      </div>
    </div>
  );
}

/* ============== جدول مدیریت آیتم‌ها ============== */
function ManageItemsTab({
  isEditing, setIsEditing, list, items, setItems, baselineRef,
  onPatch, onDelete, onApplyCompany, onExport, onImport, onBulkApply,
}) {
  const [dirtyIds, setDirtyIds] = useState(new Set());
  const [q, setQ] = useState("");
  const [confirmId, setConfirmId] = useState(null);

  // دراپ‌داون عملیات گروهی + مودال درصد
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkDiscount, setBulkDiscount] = useState("");
  const fileRef = useRef(null);

  // صفحه‌بندی کلاینتی
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const updateLocal = (id, updater) => {
    setItems((prev) => prev.map((row) => (row.id === id ? updater({ ...row }) : row)));
    setDirtyIds((prev) => new Set([...prev, id]));
  };

  const saveAll = async () => {
    const ids = Array.from(dirtyIds);
    for (const id of ids) {
      const curr = items.find((x) => x.id === id);
      // اگر تاریخ خالی باشد، ۱۴ روز آینده ست می‌شود
      let next = { ...curr };
      if (!next.valid_until) {
        const j = moment().add(14, "jDay").format("jYYYY-jMM-jDD");
        next.valid_until = toGregorianOrNull(j);
      }
      const base = baselineRef.current[id];
      const payload = buildPayloadFromRow(next, base);
      if (payload && Object.keys(payload).length > 0) {
        try {
          const res = await onPatch(id, payload);
          baselineRef.current[id] = { ...res };
          setItems((prev) => prev.map((r) => (r.id === id ? res : r)));
        } catch (e) { err(e); }
      }
    }
    if (dirtyIds.size > 0) ok("تغییرات ذخیره شد");
    setDirtyIds(new Set());
    setIsEditing(false);
  };

  const filtered = items.filter((it) =>
    (it.reference?.name || "").toLowerCase().includes(q.trim().toLowerCase())
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize);

  useEffect(() => { setPage(1); }, [q, items.length]);

  const readBadge = "px-2 py-1 rounded bg-base-200 text-base-content/80 inline-block min-w-20 text-center";
  const editInput = "input input-bordered input-xs";

  return (
    <div className="space-y-4">
      {/* نوار بالا */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-grow">
          <input
            className="input input-bordered w-full pr-10"
            placeholder="جستجو نام..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60" />
        </div>

        {/* حالت نمایش: فقط دریافت اکسل */}
        {!isEditing && (
          <button className="btn btn-outline btn-sm" onClick={onExport} disabled={!list?.id} title="دریافت اکسل">
            <Download className="w-4 h-4 ml-2" />
            دریافت اکسل
          </button>
        )}

        {/* سوییچ ویرایش */}
        <button className={`btn btn-sm ${isEditing ? "btn-warning" : ""}`} onClick={() => setIsEditing((v) => !v)}>
          <Edit className="w-4 h-4 ml-2" />
          {isEditing ? "لغو ویرایش" : "ویرایش"}
        </button>

        {/* حالت ویرایش: ذخیره + دراپ‌داون عملیات گروهی */}
        {isEditing && (
          <>
            <button className="btn btn-sm btn-primary" onClick={saveAll} disabled={dirtyIds.size === 0}>
              <Save className="w-4 h-4 ml-2" />
              ذخیره همه
            </button>

            <div className="dropdown dropdown-end">
              <label tabIndex={0} className="btn btn-sm btn-accent gap-2">
                <Settings2 className="w-4 h-4" />
                عملیات گروهی
              </label>
              <ul tabIndex={0} className="dropdown-content z-[60] menu p-2 shadow bg-base-100 rounded-box w-60">
                <li>
                  <button onClick={() => setBulkModalOpen(true)}>
                    اعمال قیمت شرکت (درصد اختیاری)
                  </button>
                </li>
                <li>
                  <button onClick={() => fileRef.current?.click()}>
                    خواندن از اکسل
                  </button>
                </li>
              </ul>
            </div>

            {/* ورودی فایل پنهان برای خواندن از اکسل */}
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={async (e) => {
                await onImport(e);
                if (fileRef.current) fileRef.current.value = "";
              }}
            />
          </>
        )}
      </div>

      <div className="overflow-x-auto border rounded-lg">
        <table className="table table-sm">
          <thead className="bg-base-200">
            <tr>
              <th className="text-center">موجود</th>
              <th>نام</th>
              <th>قیمت اصلی</th>
              <th>٪ تخفیف</th>
              <th>قیمت نهایی</th>
              <th>
                <div className="flex items-center gap-1">
                  <Factory className="w-4 h-4" />
                  قیمت شرکت
                </div>
              </th>
              <th>اعتبار (جلالی)</th>
              <th className="w-40 text-center">اقدام</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((it) => {
              const jalaliStr = toJalaliOrEmpty(it.valid_until);
              const hasCompany = !!asInt(it.company_price ?? 0);

              return (
                <tr key={it.id} className={isEditing ? "bg-base-100/60" : "hover:bg-base-100"}>
                  {/* موجود/ناموجود: فقط در ویرایش قابل تغییر */}
                  <td className="text-center">
                    {isEditing ? (
                      <input
                        type="checkbox"
                        className="toggle toggle-sm"
                        checked={!!it.is_available}
                        onChange={(e) => updateLocal(it.id, (r) => ({ ...r, is_available: e.target.checked }))}
                      />
                    ) : (
                      <span className={`${readBadge} ${it.is_available ? "bg-success/20 text-success" : "bg-error/20 text-error"}`}>
                        {it.is_available ? "موجود" : "ناموجود"}
                      </span>
                    )}
                  </td>

                  <td className="min-w-64">{it.reference?.name || "-"}</td>

                  <td>
                    {isEditing ? (
                      <input
                        type="number" step="1" className={`${editInput} w-28`}
                        value={asInt(it.regular_price ?? 0)}
                        onChange={(e) => {
                          const val = asInt(e.target.value, 0);
                          updateLocal(it.id, (r) => {
                            r.regular_price = val;
                            if (asInt(r.discount_percent || 0, 0) > 0) r = syncPercentToSale(r);
                            return r;
                          });
                        }}
                      />
                    ) : (
                      <span className={readBadge}>{asInt(it.regular_price ?? 0)}</span>
                    )}
                  </td>

                  <td>
                    {isEditing ? (
                      <input
                        type="number" step="1" className={`${editInput} w-20`}
                        value={asInt(it.discount_percent ?? 0)}
                        onChange={(e) => {
                          const val = asInt(e.target.value, 0);
                          updateLocal(it.id, (r) => syncPercentToSale({ ...r, discount_percent: val }));
                        }}
                      />
                    ) : (
                      <span className={readBadge}>{asInt(it.discount_percent ?? 0)}%</span>
                    )}
                  </td>

                  <td>
                    {isEditing ? (
                      <input
                        type="number" step="1" className={`${editInput} w-28`}
                        placeholder="قیمت نهایی"
                        value={it.sale_price == null ? "" : asInt(it.sale_price)}
                        onChange={(e) => {
                          const raw = e.target.value;
                          updateLocal(it.id, (r) => {
                            const sale = raw === "" ? null : asInt(raw, 0);
                            return syncSaleToPercent({ ...r, sale_price: sale });
                          });
                        }}
                      />
                    ) : (
                      <span className={readBadge}>{it.sale_price == null ? "-" : asInt(it.sale_price)}</span>
                    )}
                  </td>

                  <td>
                    <span className={`${readBadge} ${hasCompany ? "bg-base-200" : "bg-base-300 text-base-content/50"}`}>
                      {hasCompany ? asInt(it.company_price) : "-"}
                    </span>
                  </td>

                  <td>
                    <div className="flex items-center gap-2">
                      {isEditing ? (
                        <JalaliDateInput
                          valueJ={jalaliStr}
                          onChangeJ={(j) => {
                            const g = toGregorianOrNull(j);
                            updateLocal(it.id, (r) => ({ ...r, valid_until: g }));
                          }}
                          disabled={false}
                        />
                      ) : (
                        <span className={readBadge}>{jalaliStr || "-"}</span>
                      )}
                    </div>
                  </td>

                  <td className="text-center">
                    <div className="flex items-center justify-center gap-1">
                      {/* دکمه شرکت: فقط در حالت ویرایش و وقتی قیمت شرکت > 0 */}
                      {isEditing && (
                        <button
                          className="btn btn-xs btn-accent"
                          disabled={!hasCompany}
                          title={hasCompany ? "خواندن از لیست شرکت" : "برای این آیتم قیمت شرکت موجود نیست"}
                          onClick={async () => {
                            try {
                              const res = await onApplyCompany(it.id, null);
                              setItems((prev) => prev.map((r) => (r.id === it.id ? res : r)));
                              baselineRef.current[it.id] = { ...res };
                              ok("قیمت شرکت اعمال شد");
                            } catch (e) { err(e); }
                          }}
                        >
                          شرکت
                        </button>
                      )}
                      <button className="btn btn-xs btn-error" onClick={() => setConfirmId(it.id)}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}

            {filtered.length === 0 && (
              <tr><td colSpan={8} className="text-center p-6 text-base-content/60">لیست خالی است. از تب «اضافه کردن آیتم‌ها» محصول اضافه کنید.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* صفحه‌بندی پایین جدول مدیریت */}
      <div className="flex justify-center gap-3 mt-4">
        <button className="btn btn-sm btn-outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label="صفحه قبل">«</button>
        <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${page} از ${totalPages}`}</button>
        <button className="btn btn-sm btn-outline" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} aria-label="صفحه بعد">»</button>
      </div>

      {/* مودال درصد اعمال قیمت شرکت (گروهی) */}
      {bulkModalOpen && (
        <div className="modal modal-open">
          <div className="modal-box">
            <h3 className="font-bold text-lg mb-2">اعمال قیمت شرکت (گروهی)</h3>
            <p className="text-sm text-base-content/70 mb-3">
              اگر می‌خواهید درصد تخفیف کلی تنظیم شود، وارد کنید. در غیر این صورت خالی بگذارید.
            </p>
            <div className="relative mb-4">
              <input
                type="number"
                inputMode="numeric"
                placeholder="درصد تخفیف کلی (اختیاری)"
                className="input input-bordered w-full pl-10"
                value={bulkDiscount}
                onChange={(e) => setBulkDiscount(e.target.value)}
              />
              <Percent className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60" />
            </div>
            <div className="modal-action">
              <button
                className="btn btn-info"
                onClick={async () => {
                  try {
                    await onBulkApply(bulkDiscount === "" ? "" : asInt(bulkDiscount, 0));
                    ok("قیمت شرکت به‌صورت گروهی اعمال شد");
                    setBulkModalOpen(false);
                  } catch (e) { err(e); }
                }}
              >
                اعمال
              </button>
              <button className="btn" onClick={() => setBulkModalOpen(false)}>بستن</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete modal */}
      {confirmId && (
        <div className="modal modal-open">
          <div className="modal-box">
            <h3 className="font-bold text-lg">حذف آیتم</h3>
            <p className="py-4">آیا از حذف این ردیف مطمئن هستید؟</p>
            <div className="modal-action">
              <button className="btn btn-error" onClick={async () => {
                try { await onDelete(confirmId); ok("حذف شد"); } catch (e) { err(e); }
                setConfirmId(null);
              }}>حذف</button>
              <button className="btn" onClick={() => setConfirmId(null)}>لغو</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============== تب انتخاب همکار (استایل متفاوت + دکمه ایجاد/مشاهده) ============== */
function PartnerSelectTab({ partners, hasListMap, onView, onCreate }) {
  const [filterText, setFilterText] = useState("");

  const filtered = partners.filter(
    (u) =>
      (u.username || "").toLowerCase().includes(filterText.toLowerCase()) ||
      (u.email || "").toLowerCase().includes(filterText.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="relative max-w-md w-full mx-auto">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
        <input
          type="text"
          placeholder="جستجو بر اساس نام کاربری یا ایمیل..."
          className="input input-bordered w-full pl-10 pr-4 py-2 rounded-lg"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
      </div>

      <ul className="w-full max-w-3xl mx-auto rounded-box shadow-md divide-y divide-base-300">
        {filtered.length === 0 ? (
          <li className="p-4 text-center text-gray-500">هیچ همکاری یافت نشد.</li>
        ) : (
          filtered.map((u) => {
            const hasList = !!hasListMap[u.id];
            return (
              <li
                key={u.id}
                className={`flex items-center gap-4 p-4 transition-all ${
                  hasList
                    ? "bg-base-100 hover:bg-base-200 border-r-4 border-success"
                    : "bg-base-200 hover:bg-base-300 border-r-4 border-warning"
                }`}
              >
                <div className="flex-grow min-w-0">
                  <p className="font-semibold truncate">{u.username}</p>
                  <p className="text-sm text-gray-500 truncate">{u.email}</p>
                  <p className="text-xs text-gray-500">نقش: {u.role}</p>
                </div>

                {hasList ? (
                  <button className="btn btn-sm btn-primary" onClick={() => onView(u.id)}>
                    مشاهده لیست
                  </button>
                ) : (
                  <button className="btn btn-sm btn-outline btn-warning" onClick={() => onCreate(u.id)}>
                    ایجاد لیست
                  </button>
                )}
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

/* ============== صفحه اصلی ============== */
export default function PartnerInventoryPage() {
  const { loading: authLoading, user } = useAuth();

  const [list, setList] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState("manage"); // manage | add | partners
  const [partners, setPartners] = useState([]);
  const [selectedPartner, setSelectedPartner] = useState("");
  const [hasListMap, setHasListMap] = useState({});
  const [isEditing, setIsEditing] = useState(false);

  const baselineRef = useRef({});

  const isAdmin = user?.role === "admin" || user?.role === "superadmin" || user?.is_admin;

  const listRefIds = useMemo(() => new Set(items.map((x) => x?.reference?.id)), [items]);

  const setBaselineFromItems = (arr) => {
    const map = {};
    (arr || []).forEach((r) => { map[r.id] = { ...r }; });
    baselineRef.current = map;
  };

  const loadPartners = useCallback(async () => {
    try {
      const res = await axios.get("/users/");
      const arr = Array.isArray(res.data) ? res.data : [];
      const vendors = arr.filter((u) => u.role === "vendor");
      setPartners(vendors);

      // وضعیت داشتن لیست برای هر vendor
      const entries = await Promise.allSettled(
        vendors.map(async (u) => {
          const r = await axios.get("/partner-lists/", { params: { owner_id: u.id } });
          const data = Array.isArray(r.data) ? r.data : [];
          return [u.id, data.length > 0];
        })
      );
      const map = {};
      entries.forEach((e) => {
        if (e.status === "fulfilled") {
          const [id, has] = e.value;
          map[id] = has;
        }
      });
      setHasListMap(map);
    } catch (e) { err(e); }
  }, []);

  const loadList = useCallback(async (partnerId) => {
    setLoading(true);
    try {
      if (isAdmin) {
        if (!partnerId) {
          setList(null); setItems([]); baselineRef.current = {};
        } else {
          const res = await axios.get("/partner-lists/", { params: { owner_id: Number(partnerId) } });
          const arr = Array.isArray(res.data) ? res.data : [];
          const lst = arr[0] || null;
          setList(lst);
          setItems(lst?.items || []);
          setBaselineFromItems(lst?.items || []);
        }
      } else {
        const res = await axios.get("/partner-lists/mine/");
        setList(res.data || null);
        setItems(res.data?.items || []);
        setBaselineFromItems(res.data?.items || []);
      }
    } catch (e) {
      setList(null); setItems([]); baselineRef.current = {}; err(e);
    } finally { setLoading(false); }
  }, [isAdmin]);

  // bootstrap
  useEffect(() => {
    if (authLoading) return;
    (async () => {
      if (isAdmin) {
        await loadPartners();
        setLoading(false);
        setActiveTab("partners");
      } else {
        await loadList();
      }
    })();
  }, [authLoading, isAdmin, loadList, loadPartners]);

  useEffect(() => {
    if (isAdmin && selectedPartner) {
      loadList(selectedPartner);
      setActiveTab("manage");
    }
  }, [isAdmin, selectedPartner, loadList]);

  // CRUD handlers
  const createListFor = async (ownerId) => {
    try {
      await axios.post("/partner-lists/by-owner/", { owner_id: Number(ownerId) });
      ok("لیست ایجاد شد");
      setHasListMap((m) => ({ ...m, [ownerId]: true }));
      setSelectedPartner(ownerId);
      await loadList(ownerId);
      setActiveTab("manage");
    } catch (e) { err(e); }
  };

  const createListMine = async () => {
    try {
      const res = await axios.post("/partner-lists/", {});
      setList(res.data);
      setItems(res.data?.items || []);
      setBaselineFromItems(res.data?.items || []);
      ok("لیست ایجاد شد");
      setActiveTab("add");
    } catch (e) { err(e); }
  };

  const onPatch = async (id, payload) => {
    const res = await axios.patch(`/partner-items/${id}/`, payload);
    setItems((prev) => prev.map((x) => (x.id === id ? res.data : x)));
    return res.data;
  };
  const onDelete = async (id) => {
    await axios.delete(`/partner-items/${id}/`);
    setItems((prev) => prev.filter((x) => x.id !== id));
    delete baselineRef.current[id];
  };
  const onApplyCompany = async (id, discount) => {
    const res = await axios.post(`/partner-items/${id}/apply-company-price/`, { discount_percent: discount });
    return res.data;
  };
  const onAdd = async (reference_id) => {
    try {
      if (!list?.id) return err("ابتدا لیست را ایجاد کنید.");
      const payload = { reference_id, list_id: list.id };
      const res = await axios.post("/partner-items/", payload);
      setItems((prev) => [res.data, ...prev]);
      baselineRef.current[res.data.id] = { ...res.data };
      ok("اضافه شد");
    } catch (e) { err(e); }
  };
  const bulkApply = async (discountVal) => {
    try {
      const discount = discountVal === "" ? null : Math.max(0, Math.trunc(Number(discountVal)));
      await axios.post("/partner-items/bulk-from-company-price/", { list_id: list?.id, discount_percent: discount });
      await loadList(isAdmin ? selectedPartner : undefined);
      ok("قیمت شرکت روی همه اعمال شد");
    } catch (e) { err(e); }
  };
  const exportExcel = async () => {
    if (!list?.id) return;
    try {
      const res = await axios.post(`/partner-lists/${list.id}/export-xlsx/`, {}, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url; a.setAttribute("download", `partner_list_${list.id}.xlsx`);
      document.body.appendChild(a); a.click(); a.remove();
      window.URL.revokeObjectURL(url);
      ok("خروجی اکسل دانلود شد");
    } catch (e) { err(e); }
  };
  const importExcel = async (e) => {
    if (!list?.id) return;
    const f = e.target.files?.[0]; if (!f) return;
    const fd = new FormData(); fd.append("file", f);
    try {
      await axios.post(`/partner-lists/${list.id}/import-xlsx/`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      e.target.value = "";
      await loadList(isAdmin ? selectedPartner : undefined);
      ok("ورود اکسل انجام شد");
    } catch (e2) { err(e2); }
  };

  // UI
  if (authLoading || loading) {
    return (
      <div className="p-6 text-center text-base-content/70" dir="rtl">
        <span className="loading loading-spinner loading-lg"></span> در حال بارگذاری...
      </div>
    );
  }

  const partnerTitle = isAdmin
    ? ` (${partners.find((p) => p.id === Number(selectedPartner))?.username || ""})`
    : "";

  return (
    <div className="p-5 container mx-auto space-y-6" dir="rtl">
      <h1 className="text-2xl font-bold text-center">مدیریت لیست قیمت همکار{partnerTitle}</h1>

      {/* هشدار ایجاد لیست: فقط بیرون از تب انتخاب همکار */}
      {activeTab !== "partners" && !list && (
        <div className="alert alert-warning">
          <div className="flex items-center justify-between w-full">
            <div>
              <div className="font-medium mb-1">لیست قیمت هنوز ایجاد نشده است.</div>
              <div className="text-sm">برای شروع، لیست را ایجاد کنید.</div>
            </div>
            {!isAdmin ? (
              <button className="btn btn-primary" onClick={createListMine}>
                <Plus className="w-4 h-4 ml-2" /> ایجاد لیست
              </button>
            ) : null}
          </div>
        </div>
      )}

      <div className="tabs tabs-boxed justify-center">
        <button className={`tab tab-lg ${activeTab === "manage" ? "tab-active" : ""}`} onClick={() => setActiveTab("manage")}>
          <List className="w-5 h-5 ml-2" /> مدیریت لیست
        </button>
        <button className={`tab tab-lg ${activeTab === "add" ? "tab-active" : ""}`} onClick={() => setActiveTab("add")} disabled={!list} title={!list ? "ابتدا لیست را ایجاد کنید" : ""}>
          <Database className="w-5 h-5 ml-2" /> اضافه کردن آیتم‌ها
        </button>
        {isAdmin && (
          <button className={`tab tab-lg ${activeTab === "partners" ? "tab-active" : ""}`} onClick={() => setActiveTab("partners")}>
            <Users2 className="w-5 h-5 ml-2" /> انتخاب همکار
          </button>
        )}
      </div>

      <section className="card bg-base-100 p-6 border">
        {activeTab === "manage" && (
          <ManageItemsTab
            isEditing={isEditing} setIsEditing={setIsEditing}
            list={list} items={items} setItems={setItems} baselineRef={baselineRef}
            onPatch={onPatch} onDelete={onDelete} onApplyCompany={onApplyCompany}
            onExport={exportExcel}
            onImport={importExcel}
            onBulkApply={bulkApply}
          />
        )}
        {activeTab === "add" && (
          <AddItemsTab listId={list?.id} listRefIds={listRefIds} onAdd={onAdd} />
        )}
        {activeTab === "partners" && isAdmin && (
          <PartnerSelectTab
            partners={partners}
            hasListMap={hasListMap}
            onView={async (id) => { setSelectedPartner(id); await loadList(id); setActiveTab("manage"); }}
            onCreate={createListFor}
          />
        )}
      </section>
    </div>
  );
}
