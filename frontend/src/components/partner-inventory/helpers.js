// -*- coding: utf-8 -*-
import moment from "moment-jalaali";
moment.loadPersian({ usePersianDigits: false, dialect: "persian-modern" });

/** توست‌های آماده */
export const ok = (toast) => (m) => toast.success(m, { duration: 1800 });

export const err = (toast) => (e) => {
  const data = e?.response?.data;
  const fieldErrors =
    data && typeof data === "object" && !Array.isArray(data)
      ? Object.entries(data)
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`)
          .join(" | ")
      : null;
  toast.error(
    typeof e === "string"
      ? e
      : fieldErrors || data?.detail || e?.message || "خطایی رخ داد",
    { duration: 5000 }
  );
};

/** تاریخ جلالی→میلادی (YYYY-MM-DD) */
export const toGregorianOrNull = (jalaliStr) => {
  if (!jalaliStr) return null;
  const m = moment(jalaliStr, "jYYYY-jMM-jDD", true);
  if (!m.isValid()) return null;
  return m.format("YYYY-MM-DD");
};

/** تاریخ میلادی→جلالی (jYYYY-jMM-jDD) */
export const toJalaliOrEmpty = (gregStr) => {
  if (!gregStr) return "";
  const m = moment(gregStr, "YYYY-MM-DD", true);
  if (!m.isValid()) return "";
  return m.format("jYYYY-jMM-jDD");
};

/** افزودن n روز جلالی به امروز */
export const addJDaysFromNow = (days) =>
  moment().add(days, "jDay").format("jYYYY-jMM-jDD");

/** اعداد کمکی */
export const asInt = (v, fallback = 0) => {
  if (v === "" || v == null || Number.isNaN(Number(v))) return fallback;
  return Math.max(0, Math.trunc(Number(v)));
};

export const clamp = (val, lo, hi) =>
  val == null ? null : Math.min(Math.max(val, lo), hi);

/** LocalStorage برای انتخاب‌ها */
const selKey = (listId) => (listId ? `pi_sel_${listId}` : "pi_sel_null");

export const saveSelectionLS = (listId, set) => {
  try {
    localStorage.setItem(selKey(listId), JSON.stringify(Array.from(set || [])));
  } catch {}
};

export const loadSelectionLS = (listId) => {
  try {
    const raw = localStorage.getItem(selKey(listId));
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr) : new Set();
  } catch {
    return new Set();
  }
};

export const clearSelectionLS = (listId) => {
  try {
    localStorage.removeItem(selKey(listId));
  } catch {}
};

/** فیلدهایی که در PATCH نگاه می‌کنیم */
export const DIFF_KEYS = [
  "is_available",
  "regular_price",
  "discount_percent",
  "sale_price",
  "valid_until",
  "valid_until_jalali",
  "note",
];

/** ساخت payload از تفاوت‌ها */
export function buildPayloadFromRow(curr, base, isAdminRole) {
  const payload = {};
  let changed = false;
  const norm = (x) => (x === "" ? null : x);
  const fields = {
    is_available: (v) => !!v,
    regular_price: (v) => asInt(v, 0),
    discount_percent: (v) => asInt(v, 0),
    sale_price: (v) => (v === "" || v == null ? null : asInt(v, 0)),
    valid_until: (v) => v,
    valid_until_jalali: (v) => v,
    note: (v) => v ?? null,
  };
  DIFF_KEYS.forEach((k) => {
    const cv = norm(curr[k]);
    const bv = norm(base?.[k]);
    if (String(cv) !== String(bv)) {
      payload[k] = fields[k](cv);
      changed = true;
    }
  });
  // اگر vendor تاریخ را نگذاشته، می‌توانی این خط را فعال کنی:
  // if (!isAdminRole && changed && !payload.valid_until && !payload.valid_until_jalali) {
  //   payload.valid_until_jalali = addJDaysFromNow(14);
  // }
  return changed ? payload : null;
}

/** سنکرون درصد↔قیمت نهایی */
export function syncPercentToSale(item) {
  const base = asInt(item.regular_price || 0);
  const dp = asInt(item.discount_percent || 0);
  if (base > 0 && dp > 0 && dp < 100) {
    return { ...item, sale_price: Math.trunc(base * (1 - dp / 100)) };
  }
  return { ...item, sale_price: null, discount_percent: 0 };
}

export function syncSaleToPercent(item) {
  const base = asInt(item.regular_price || 0);
  const sp =
    item.sale_price === "" || item.sale_price == null
      ? null
      : asInt(item.sale_price, 0);
  if (base > 0 && sp !== null && sp < base) {
    const pct = Math.round(((base - sp) / base) * 100);
    return { ...item, discount_percent: pct, sale_price: sp };
  }
  return { ...item, discount_percent: 0, sale_price: null };
}
