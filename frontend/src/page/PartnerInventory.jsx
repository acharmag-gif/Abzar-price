// src/page/PartnerInventoryPage.jsx
import React, {
  useEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
} from "react";
import { createPortal } from "react-dom";
import axios from "../utils/axiosInstance";
import { useAuth } from "../contexts/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast, { Toaster } from "react-hot-toast";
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
  Factory,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import moment from "moment-jalaali";
import DatePicker from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import "rc-slider/assets/index.css";
import Slider from "rc-slider";

moment.loadPersian({ usePersianDigits: false, dialect: "persian-modern" });

/* ------------------------- Utils ------------------------- */
const ok = (m) => toast.success(m, { duration: 1800 });
const err = (e) => {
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
const addJDaysFromNow = (days) =>
  moment().add(days, "jDay").format("jYYYY-jMM-jDD");
const asInt = (v, fallback = 0) => {
  if (v === "" || v == null || Number.isNaN(Number(v))) return fallback;
  return Math.max(0, Math.trunc(Number(v)));
};
const effectivePrice = (row) => {
  if (row?.sale_price != null) return asInt(row.sale_price, 0);
  return asInt(row?.regular_price ?? 0, 0);
};

/* ---------- LocalStorage helpers (persist selection per list) ---------- */
const selKey = (listId) => (listId ? `pi_sel_${listId}` : "pi_sel_null");
const saveSelectionLS = (listId, set) => {
  try {
    localStorage.setItem(selKey(listId), JSON.stringify(Array.from(set || [])));
  } catch {}
};
const loadSelectionLS = (listId) => {
  try {
    const raw = localStorage.getItem(selKey(listId));
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr) : new Set();
  } catch {
    return new Set();
  }
};
const clearSelectionLS = (listId) => {
  try {
    localStorage.removeItem(selKey(listId));
  } catch {}
};

/* ------------------------- Diff & Sync helpers ------------------------- */
const DIFF_KEYS = [
  "is_available",
  "regular_price",
  "discount_percent",
  "sale_price",
  "valid_until",
  "note",
];
function buildPayloadFromRow(curr, base, isAdminRole) {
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
  };
  DIFF_KEYS.forEach((k) => {
    const cv = norm(curr[k]);
    const bv = norm(base?.[k]);
    if (String(cv) !== String(bv)) {
      payload[k] = fields[k](cv);
      changed = true;
    }
  });
  if (!isAdminRole && changed && !payload.valid_until) {
    payload.valid_until = toGregorianOrNull(addJDaysFromNow(14));
  }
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

/* ------------------------- Add Items Tab ------------------------- */
function AddItemsTab({ listId, listRefIds }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const pageAdd = parseInt(searchParams.get("pa") || "1", 10);
  const searchAdd = searchParams.get("sa") || "";

  const [searchText, setSearchText] = useState(searchAdd);
  const queryClient = useQueryClient();

  const buildUrl = useCallback(() => {
    const params = new URLSearchParams();
    params.set("page", pageAdd.toString());
    const s = (searchAdd || "").trim();
    if (s.length >= 2) params.set("q", s);
    return `/reference-search/?${params.toString()}`;
  }, [pageAdd, searchAdd]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["add-items", pageAdd, searchAdd],
    queryFn: async () => (await axios.get(buildUrl())).data,
    keepPreviousData: true,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    onError: () => err("دریافت مرجع محصولات با خطا مواجه شد"),
  });

  useEffect(() => {
    const t = setTimeout(() => {
      const next = {};
      if (searchText.trim().length >= 2) next.sa = searchText.trim();
      setSearchParams({
        ...Object.fromEntries(searchParams),
        pa: "1",
        ...next,
      });
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const goToPage = (newPage) => {
    if (newPage < 1) return;
    const next = new URLSearchParams(searchParams);
    next.set("pa", String(newPage));
    setSearchParams(next);
  };

  const [selected, setSelected] = useState(new Set());
  useEffect(() => setSelected(new Set()), [pageAdd, searchAdd]);

  const toggleSel = (id) =>
    setSelected((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const addOne = useMutation({
    mutationFn: (reference_id) =>
      axios.post("/partner-items/", {
        reference_id,
        list_id: listId,
        is_available: true,
      }),
    onSuccess: () => {
      ok("اضافه شد");
      queryClient.invalidateQueries({ queryKey: ["manage-items"] });
    },
    onError: err,
  });

  const rows = Array.isArray(data?.results)
    ? data.results
    : Array.isArray(data)
    ? data
    : [];
  const hasNext = !!data?.next;
  const hasPrev = !!data?.previous;

  return (
    <div className="space-y-4">
      {/* Search */}
      <div className="relative">
        <input
          className="input input-bordered w-full pr-10"
          placeholder="جستجو (حداقل ۲ کاراکتر)..."
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60" />
      </div>

      {/* Cards for mobile, table for desktop */}
      <div className="md:hidden space-y-4">
        {isLoading ? (
          <div className="text-center py-10 text-gray-500">در حال بارگذاری...</div>
        ) : isError ? (
          <div className="text-center py-10 text-red-500">خطا در دریافت داده</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-10 text-gray-500">موردی یافت نشد</div>
        ) : (
          rows.map((r) => {
            const exists = listRefIds.has(r.id);
            return (
              <div key={r.id} className={`card bg-base-100 shadow-md p-4 ${exists ? "opacity-60" : ""}`}>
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
                  className="btn btn-sm btn-success w-full mt-4"
                  disabled={exists || !listId}
                  onClick={() => addOne.mutate(r.id)}
                >
                  {exists ? "در لیست است" : "افزودن"}
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Table for desktop */}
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
                const exists = listRefIds.has(r.id);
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
                        className="btn btn-xs btn-success"
                        disabled={exists || !listId}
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

      {/* Pagination */}
      <div className="flex justify-center gap-3 mt-4">
        <button
          className="btn btn-sm btn-outline"
          disabled={!hasPrev || isLoading}
          onClick={() => goToPage(pageAdd - 1)}
          aria-label="صفحه قبل"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${pageAdd}`}</button>
        <button
          className="btn btn-sm btn-outline"
          disabled={!hasNext || isLoading}
          onClick={() => goToPage(pageAdd + 1)}
          aria-label="صفحه بعد"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/* ------------------------- Manage Items Tab ------------------------- */
function ManageItemsTab({ list, isAdminRole }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const pageManage = parseInt(searchParams.get("pm") || "1", 10);

  // filters from URL
  const searchManage = searchParams.get("sm") || "";
  const availManage = searchParams.get("am") || "all"; // all|yes|no  (toggle tri-state)
  const hasPriceParam = searchParams.get("hp") || "all"; // all|with|without

  const pminParam = searchParams.get("pmin");
  const pmaxParam = searchParams.get("pmax");
  const dminParam = searchParams.get("dmin");
  const dmaxParam = searchParams.get("dmax");

  // ordering
  const orderingParam = searchParams.get("ord") || "reference__name"; // comma-separated
  const orderingDirParam = searchParams.get("dir") || "asc"; // asc|desc

  // local states
  const [searchText, setSearchText] = useState(searchManage);
  const [filterAvail, setFilterAvail] = useState(availManage); // tri-state
  const [filterHasPrice, setFilterHasPrice] = useState(hasPriceParam); // tri-state

  const [orderingKeys, setOrderingKeys] = useState(
    orderingParam ? orderingParam.split(",").filter(Boolean) : []
  );
  const [orderingDir, setOrderingDir] = useState(orderingDirParam);

  // price/discount ranges
  const [bounds, setBounds] = useState([0, 100000]);
  const [rangeValue, setRangeValue] = useState([
    pminParam ? asInt(pminParam) : null,
    pmaxParam ? asInt(pmaxParam) : null,
  ]);

  const [discBounds, setDiscBounds] = useState([0, 100]);
  const [discRange, setDiscRange] = useState([
    dminParam ? asInt(dminParam) : null,
    dmaxParam ? asInt(dmaxParam) : null,
  ]);

  const [isEditing, setIsEditing] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  // selection (persist across pages)
  const [selectedIds, setSelectedIds] = useState(() =>
    loadSelectionLS(list?.id)
  );
  useEffect(() => {
    setSelectedIds(loadSelectionLS(list?.id));
  }, [list?.id]);
  useEffect(() => {
    saveSelectionLS(list?.id, selectedIds);
  }, [list?.id, selectedIds]);
  useEffect(
    () => () => {
      clearSelectionLS(list?.id);
    },
    [list?.id]
  );

  const toggleRow = (id) =>
    setSelectedIds((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  // dirty tracking
  const [dirtyIds, setDirtyIds] = useState(new Set());
  const markDirty = (id) => setDirtyIds((prev) => new Set([...prev, id]));

  // stats (min/max)
  const { data: stats } = useQuery({
    queryKey: [
      "manage-stats",
      list?.id,
      searchManage,
      availManage,
      hasPriceParam,
    ],
    queryFn: async () => {
      if (!list?.id)
        return {
          min_price: 0,
          max_price: 0,
          min_discount: 0,
          max_discount: 100,
        };
      const params = new URLSearchParams();
      params.set("list_id", list.id);
      if (searchManage.trim().length >= 2)
        params.set("search", searchManage.trim());
      if (availManage !== "all") params.set("available", availManage);
      if (hasPriceParam !== "all")
        params.set("has_price", hasPriceParam === "with" ? "yes" : "no");
      const res = await axios.get(`/partner-items/stats/?${params.toString()}`);
      return {
        min_price: 0,
        max_price: 0,
        min_discount: 0,
        max_discount: 100,
        ...(res.data || {}),
      };
    },
    enabled: !!list?.id,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    const minP = asInt(stats?.min_price ?? 0, 0);
    const maxP = asInt(stats?.max_price ?? 0, 0);
    const safeMax = Math.max(minP, maxP, 1000);
    setBounds([minP, safeMax]);
    setRangeValue((prev) => {
      const [pvmin, pvmax] = prev || [];
      return [
        pvmin == null ? minP : Math.max(minP, pvmin),
        pvmax == null ? safeMax : Math.min(safeMax, pvmax),
      ];
    });
    const dmin = asInt(stats?.min_discount ?? 0, 0);
    const dmax = asInt(stats?.max_discount ?? 100, 100);
    setDiscBounds([dmin, dmax]);
    setDiscRange((prev) => {
      const [dvmin, dvmax] = prev || [];
      return [
        dvmin == null ? dmin : Math.max(dmin, dvmin),
        dvmax == null ? dmax : Math.min(dmax, dvmax),
      ];
    });
  }, [
    stats?.min_price,
    stats?.max_price,
    stats?.min_discount,
    stats?.max_discount,
  ]);

  // build URL
  const buildUrl = useCallback(() => {
    const params = new URLSearchParams();
    params.set("page", pageManage.toString());
    params.set("list_id", list?.id);

    if (searchManage.trim().length >= 2)
      params.set("search", searchManage.trim());
    if (availManage !== "all") params.set("available", availManage);
    if (hasPriceParam !== "all")
      params.set("has_price", hasPriceParam === "with" ? "yes" : "no");

    const [rmin, rmax] = rangeValue || [];
    if (rmin != null) params.set("price_min", String(rmin));
    if (rmax != null) params.set("price_max", String(rmax));

    const [dmin, dmax] = discRange || [];
    if (dmin != null) params.set("discount_min", String(dmin));
    if (dmax != null) params.set("discount_max", String(dmax));

    if (orderingKeys.length > 0) {
      const [first, ...rest] = orderingKeys;
      const ordParts = [(orderingDir === "desc" ? "-" : "") + first, ...rest];
      params.set("ordering", ordParts.join(","));
    }
    return `/partner-items/?${params.toString()}`;
  }, [
    pageManage,
    list?.id,
    searchManage,
    availManage,
    hasPriceParam,
    rangeValue,
    discRange,
    orderingKeys,
    orderingDir,
  ]);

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
      searchManage,
      availManage,
      hasPriceParam,
      rangeValue?.[0],
      rangeValue?.[1],
      discRange?.[0],
      discRange?.[1],
      orderingKeys.join(","),
      orderingDir,
    ],
    queryFn: async () => {
      if (!list?.id) return { results: [], count: 0 };
      return (await axios.get(buildUrl())).data;
    },
    enabled: !!list?.id,
    keepPreviousData: true,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    onError: () => err("دریافت آیتم‌ها با خطا مواجه شد"),
  });

  const items = Array.isArray(data?.results)
    ? data.results
    : Array.isArray(data)
    ? data
    : [];
  const count = typeof data?.count === "number" ? data.count : items.length;
  const hasNext = !!data?.next;
  const hasPrev = !!data?.previous;

  // baseline for diff
  const baselineRef = useRef({});
  useEffect(() => {
    const m = {};
    items.forEach((r) => (m[r.id] = { ...r }));
    baselineRef.current = m;
  }, [items]);

  const queryClient = useQueryClient();

  const patchRow = useMutation({
    mutationFn: ({ id, payload }) =>
      axios.patch(`/partner-items/${id}/`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["manage-items"] });
    },
    onError: err,
  });

  const saveAll = async () => {
    const idsToSave = Array.from(dirtyIds);
    for (const id of idsToSave) {
      const curr = items.find((x) => x.id === id);
      const base = baselineRef.current[id];
      const payload = buildPayloadFromRow(curr, base, isAdminRole);
      if (payload && Object.keys(payload).length > 0) {
        try {
          await patchRow.mutateAsync({ id, payload });
        } catch (e) {}
      }
    }
    if (dirtyIds.size > 0) {
      setDirtyIds(new Set());
      clearSelectionLS(list?.id);
      await refetchItems();
    }
  };

  /* ----------------- Bulk actions with confirmation modal ----------------- */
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
      setIsEditing(false); // خروج از حالت ویرایش بعد از تأیید و اجرای عملیات
    },
    onError: err,
  });

  const openBulk = (action) => {
    if (selectedIds.size === 0) return err("هیچ ردیفی انتخاب نشده است.");
    setBulkModal({ open: true, action });
  };

  const runBulk = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return err("هیچ ردیفی انتخاب نشده است.");
    const extra =
      bulkModal.action === "apply_company"
        ? {
            discount_percent:
              bulkDiscount === "" ? null : asInt(bulkDiscount, 0),
          }
        : bulkModal.action === "set_available_true"
        ? { value: true }
        : bulkModal.action === "set_available_false"
        ? { value: false }
        : {};
    await bulkAction.mutateAsync({ action: bulkModal.action, ids, extra });
    clearSelectionLS(list?.id);
  };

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

  const goToPage = (newPage) => {
    if (newPage < 1) return;
    const next = new URLSearchParams(searchParams);
    next.set("pm", String(newPage));
    setSearchParams(next);
  };

  // sync filter/sort to URL
  useEffect(() => {
    const t = setTimeout(() => {
      const next = new URLSearchParams(searchParams);

      if (searchText.trim().length >= 2) next.set("sm", searchText.trim());
      else next.delete("sm");

      next.set("am", filterAvail); // availability tri-state
      next.set("hp", filterHasPrice); // has price tri-state

      const [rmin, rmax] = rangeValue || [];
      rmin != null ? next.set("pmin", String(rmin)) : next.delete("pmin");
      rmax != null ? next.set("pmax", String(rmax)) : next.delete("pmax");

      const [dmin, dmax] = discRange || [];
      dmin != null ? next.set("dmin", String(dmin)) : next.delete("dmin");
      dmax != null ? next.set("dmax", String(dmax)) : next.delete("dmax");

      next.set("ord", orderingKeys.join(",") || "");
      next.set("dir", orderingDir);
      next.set("pm", "1");
      setSearchParams(next);
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    searchText,
    filterAvail,
    filterHasPrice,
    rangeValue?.[0],
    rangeValue?.[1],
    discRange?.[0],
    discRange?.[1],
    orderingKeys.join(","),
    orderingDir,
  ]);

  const cycleTriState = (val, values = ["all", "yes", "no"]) => {
    const idx = values.indexOf(val);
    return values[(idx + 1) % values.length];
  };

  const toggleSortKey = (key) => {
    if (orderingKeys[0] === key) {
      if (orderingDir === "asc") {
        setOrderingDir("desc");
      } else {
        // desc -> remove key (no sort)
        setOrderingKeys((ks) => ks.filter((k) => k !== key));
        setOrderingDir("asc");
      }
      return;
    }
    const others = orderingKeys.filter((k) => k !== key);
    setOrderingKeys([key, ...others]);
    setOrderingDir("asc");
  };

  const badge = "px-2 py-1 rounded inline-block min-w-20 text-center";
  const badgeRead = "bg-base-200 text-base-content/80";
  const editInput = "input input-bordered input-xs";

  return (
    <div className="space-y-4">
      <Toaster position="bottom-right" />

      {/* Search and Filter Toggle */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <input
            className="input input-bordered w-full pr-10"
            placeholder="جستجو بر اساس نام (حداقل ۲ کاراکتر)..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60" />
        </div>
        <button
          className="btn btn-outline btn-sm"
          onClick={() => setShowFilters(!showFilters)}
        >
          <Filter className="w-4 h-4" />
        </button>
      </div>

      {/* Filters - Collapsible */}
      {showFilters && (
        <div className="card bg-base-100 shadow-md p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* availability tri-toggle */}
            <div>
              <label className="label p-0 pb-1">
                <span className="label-text">موجودی</span>
              </label>
              <select
                className="select select-bordered w-full"
                value={filterAvail}
                onChange={(e) => setFilterAvail(e.target.value)}
              >
                <option value="all">همه</option>
                <option value="yes">موجود</option>
                <option value="no">ناموجود</option>
              </select>
            </div>

            {/* has price tri-toggle */}
            <div>
              <label className="label p-0 pb-1">
                <span className="label-text">قیمت</span>
              </label>
              <select
                className="select select-bordered w-full"
                value={filterHasPrice}
                onChange={(e) => setFilterHasPrice(e.target.value)}
              >
                <option value="all">همه</option>
                <option value="with">دارای قیمت</option>
                <option value="without">بدون قیمت</option>
              </select>
            </div>

            {/* price range */}
            <div>
              <label className="label p-0 pb-1">
                <span className="label-text">بازه قیمت نهایی</span>
              </label>
              <Slider
                range
                min={bounds[0]}
                max={bounds[1]}
                value={[
                  rangeValue?.[0] ?? bounds[0],
                  rangeValue?.[1] ?? bounds[1],
                ]}
                onChange={(vals) => {
                  const [v1, v2] = vals;
                  setRangeValue([asInt(v1), asInt(v2)]);
                }}
                allowCross={false}
                step={1}
              />
              <div className="flex justify-between text-xs mt-2 text-base-content/70">
                <span>{(rangeValue?.[0] ?? bounds[0]).toLocaleString("fa-IR")}</span>
                <span>{(rangeValue?.[1] ?? bounds[1]).toLocaleString("fa-IR")}</span>
              </div>
            </div>

            {/* discount range */}
            <div>
              <label className="label p-0 pb-1">
                <span className="label-text">بازه ٪ تخفیف</span>
              </label>
              <Slider
                range
                min={discBounds[0]}
                max={discBounds[1]}
                value={[
                  discRange?.[0] ?? discBounds[0],
                  discRange?.[1] ?? discBounds[1],
                ]}
                onChange={(vals) => {
                  const [v1, v2] = vals;
                  setDiscRange([asInt(v1), asInt(v2)]);
                }}
                allowCross={false}
                step={1}
              />
              <div className="flex justify-between text-xs mt-2 text-base-content/70">
                <span>{(discRange?.[0] ?? discBounds[0]).toLocaleString("fa-IR")}%</span>
                <span>{(discRange?.[1] ?? discBounds[1]).toLocaleString("fa-IR")}%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top bar */}
      <div className="flex flex-wrap items-center gap-3">
        {!isEditing && (
          <button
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
          className={`btn btn-sm ${isEditing ? "btn-warning" : "btn-outline"}`}
          onClick={() => setIsEditing((v) => !v)}
        >
          <Edit className="w-4 h-4 ml-2" />
          {isEditing ? "لغو ویرایش" : "ویرایش"}
        </button>

        {isEditing && (
          <>
            <button
              className="btn btn-sm btn-primary"
              onClick={saveAll}
              disabled={dirtyIds.size === 0}
            >
              <Save className="w-4 h-4 ml-2" />
              ذخیره همه
            </button>

            {/* bulk dropdown */}
            <div className="dropdown">
              <label tabIndex={0} className="btn btn-sm btn-accent">
                عملیات گروهی
              </label>
              <ul
                tabIndex={0}
                className="dropdown-content menu p-2 shadow bg-base-100 rounded-box w-64 z-50"
              >
                <li>
                  <button onClick={() => openBulk("apply_company")}>
                    اعمال قیمت شرکت (اختیاری: درصد)
                  </button>
                </li>
                <li>
                  <button onClick={() => openBulk("delete")}>
                    حذف انتخاب‌شده‌ها
                  </button>
                </li>
                <li>
                  <button onClick={() => openBulk("set_available_true")}>
                    موجود کردن
                  </button>
                </li>
                <li>
                  <button onClick={() => openBulk("set_available_false")}>
                    ناموجود کردن
                  </button>
                </li>
              </ul>
            </div>

            {/* import xlsx */}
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

      {/* Cards for mobile */}
      <div className="md:hidden space-y-4">
        {isLoading ? (
          <div className="text-center py-10 text-gray-500">در حال بارگذاری...</div>
        ) : isError ? (
          <div className="text-center py-10 text-red-500">خطا در دریافت داده</div>
        ) : items.length === 0 ? (
          <div className="text-center py-10 text-gray-500">آیتمی یافت نشد</div>
        ) : (
          items.map((it) => {
            const hasCompany = asInt(it.company_price ?? 0) > 0;
            const eff = effectivePrice(it);
            const isDirty = dirtyIds.has(it.id);

            return (
              <div
                key={it.id}
                className={`card bg-base-100 shadow-md p-4 ${isEditing ? "hover:bg-base-100/60" : ""} ${isDirty ? "border border-primary" : ""}`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium truncate">{it.reference?.name || "-"}</span>
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={selectedIds.has(it.id)}
                    onChange={() => toggleRow(it.id)}
                  />
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span>قیمت اصلی:</span>
                    {isEditing ? (
                      <input
                        type="number"
                        step="1"
                        className={`${editInput} w-24`}
                        value={asInt(it.regular_price ?? 0)}
                        onChange={(e) => {
                          const val = asInt(e.target.value, 0);
                          it.regular_price = val;
                          if (asInt(it.discount_percent || 0, 0) > 0)
                            Object.assign(it, syncPercentToSale(it));
                          markDirty(it.id);
                        }}
                      />
                    ) : (
                      <span>{asInt(it.regular_price ?? 0).toLocaleString("fa-IR")}</span>
                    )}
                  </div>
                  <div className="flex justify-between">
                    <span>٪ تخفیف:</span>
                    {isEditing ? (
                      <input
                        type="number"
                        step="1"
                        className={`${editInput} w-20`}
                        value={asInt(it.discount_percent ?? 0)}
                        onChange={(e) => {
                          const val = asInt(e.target.value, 0);
                          Object.assign(
                            it,
                            syncPercentToSale({
                              ...it,
                              discount_percent: val,
                            })
                          );
                          markDirty(it.id);
                        }}
                      />
                    ) : (
                      <span>{asInt(it.discount_percent ?? 0)}%</span>
                    )}
                  </div>
                  <div className="flex justify-between">
                    <span>قیمت نهایی:</span>
                    {isEditing ? (
                      <input
                        type="number"
                        step="1"
                        className={`${editInput} w-24`}
                        placeholder="قیمت نهایی"
                        value={it.sale_price == null ? "" : asInt(it.sale_price)}
                        onChange={(e) => {
                          const raw = e.target.value;
                          Object.assign(
                            it,
                            syncSaleToPercent({
                              ...it,
                              sale_price: raw === "" ? null : asInt(raw, 0),
                            })
                          );
                          markDirty(it.id);
                        }}
                      />
                    ) : (
                      <span>
                        {it.sale_price == null
                          ? "-"
                          : asInt(it.sale_price).toLocaleString("fa-IR")}
                      </span>
                    )}
                  </div>
                  <div className="flex justify-between">
                    <span>قیمت شرکت:</span>
                    <span className={hasCompany ? "" : "text-base-content/50"}>
                      {hasCompany
                        ? asInt(it.company_price).toLocaleString("fa-IR")
                        : "-"}
                    </span>
                  </div>
                  {isAdminRole && (
                    <div className="flex justify-between">
                      <span>اعتبار (جلالی):</span>
                      {isEditing ? (
                        <DatePicker
                          value={
                            it.valid_until
                              ? moment(it.valid_until, "YYYY-MM-DD").format("jYYYY-jMM-jDD")
                              : ""
                          }
                          onChange={(v) => {
                            const j = Array.isArray(v) ? v?.[0] : v;
                            const valueJ =
                              j?.format?.("YYYY/MM/DD") ||
                              (typeof j === "string" ? j : null);
                            it.valid_until = toGregorianOrNull(valueJ);
                            markDirty(it.id);
                          }}
                          calendar={persian}
                          locale={persian_fa}
                          calendarPosition="bottom-right"
                          inputClass="input input-bordered input-xs w-24"
                          format="YYYY/MM/DD"
                          containerClassName="inline-block"
                        />
                      ) : (
                        <span>{toJalaliOrEmpty(it.valid_until) || "-"}</span>
                      )}
                    </div>
                  )}
                  {isEditing && (
                    <div className="flex justify-between items-center">
                      <span>وضعیت:</span>
                      <div className="inline-flex rounded-full overflow-hidden border">
                        <button
                          type="button"
                          className={`px-2 py-0.5 text-xs ${
                            it.is_available
                              ? "bg-success text-success-content"
                              : "bg-base-100 text-base-content/70"
                          }`}
                          onClick={() => {
                            it.is_available = true;
                            markDirty(it.id);
                          }}
                        >
                          موجود
                        </button>
                        <button
                          type="button"
                          className={`px-2 py-0.5 text-xs ${
                            !it.is_available
                              ? "bg-error text-error-content"
                              : "bg-base-100 text-base-content/70"
                          }`}
                          onClick={() => {
                            it.is_available = false;
                            markDirty(it.id);
                          }}
                        >
                          ناموجود
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex gap-2 mt-4">
                  {isEditing && (
                    <button
                      className="btn btn-xs btn-accent flex-1"
                      onClick={async () => {
                        try {
                          await axios.post(
                            `/partner-items/${it.id}/apply-company-price/`,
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
                    className="btn btn-xs btn-error flex-1"
                    onClick={async () => {
                      try {
                        await axios.delete(`/partner-items/${it.id}/`);
                        ok("حذف شد");
                        await refetchItems();
                      } catch (e) {
                        err(e);
                      }
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                    حذف
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Table for desktop */}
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

              {/* name */}
              <th
                className="text-right py-3 border-b cursor-pointer select-none min-w-64"
                onClick={() => toggleSortKey("reference__name")}
                title="سورت"
              >
                نام
                {orderingKeys[0] === "reference__name" &&
                  (orderingDir === "asc" ? (
                    <ChevronUp className="inline w-4 h-4 mr-1" />
                  ) : (
                    <ChevronDown className="inline w-4 h-4 mr-1" />
                  ))}
              </th>

              {/* regular */}
              <th
                className="text-right py-3 border-b cursor-pointer select-none"
                onClick={() => toggleSortKey("regular_price")}
              >
                قیمت اصلی
                {orderingKeys[0] === "regular_price" &&
                  (orderingDir === "asc" ? (
                    <ChevronUp className="inline w-4 h-4 mr-1" />
                  ) : (
                    <ChevronDown className="inline w-4 h-4 mr-1" />
                  ))}
              </th>

              {/* discount */}
              <th
                className="text-right py-3 border-b cursor-pointer select-none"
                onClick={() => toggleSortKey("discount_percent")}
              >
                ٪ تخفیف
                {orderingKeys[0] === "discount_percent" &&
                  (orderingDir === "asc" ? (
                    <ChevronUp className="inline w-4 h-4 mr-1" />
                  ) : (
                    <ChevronDown className="inline w-4 h-4 mr-1" />
                  ))}
              </th>

              {/* final price */}
              <th
                className="text-right py-3 border-b cursor-pointer select-none"
                onClick={() => toggleSortKey("price")}
              >
                قیمت نهایی
                {orderingKeys[0] === "price" &&
                  (orderingDir === "asc" ? (
                    <ChevronUp className="inline w-4 h-4 mr-1" />
                  ) : (
                    <ChevronDown className="inline w-4 h-4 mr-1" />
                  ))}
              </th>

              {/* company (نمایشی) */}
              <th className="text-right py-3 border-b">
                <div className="flex items-center gap-1">
                  <Factory className="w-4 h-4" />
                  قیمت شرکت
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
              items.map((it) => {
                const hasCompany = asInt(it.company_price ?? 0) > 0;
                const eff = effectivePrice(it);

                return (
                  <tr
                    key={it.id}
                    className={isEditing ? "hover:bg-base-100/60" : ""}
                  >
                    <td className="text-center py-2">
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={selectedIds.has(it.id)}
                        onChange={() => toggleRow(it.id)}
                      />
                    </td>

                    <td className="py-2">
                      {it.reference?.name || "-"}
                    </td>

                    <td className="py-2">
                      {isEditing ? (
                        <input
                          type="number"
                          step="1"
                          className={`${editInput} w-28`}
                          value={asInt(it.regular_price ?? 0)}
                          onChange={(e) => {
                            const val = asInt(e.target.value, 0);
                            it.regular_price = val;
                            if (asInt(it.discount_percent || 0, 0) > 0)
                              Object.assign(it, syncPercentToSale(it));
                            markDirty(it.id);
                          }}
                        />
                      ) : (
                        <span className={`${badge} ${badgeRead}`}>
                          {asInt(it.regular_price ?? 0).toLocaleString("fa-IR")}
                        </span>
                      )}
                    </td>

                    <td className="py-2">
                      {isEditing ? (
                        <input
                          type="number"
                          step="1"
                          className={`${editInput} w-20`}
                          value={asInt(it.discount_percent ?? 0)}
                          onChange={(e) => {
                            const val = asInt(e.target.value, 0);
                            Object.assign(
                              it,
                              syncPercentToSale({
                                ...it,
                                discount_percent: val,
                              })
                            );
                            markDirty(it.id);
                          }}
                        />
                      ) : (
                        <span className={`${badge} ${badgeRead}`}>
                          {asInt(it.discount_percent ?? 0)}%
                        </span>
                      )}
                    </td>

                    <td className="py-2">
                      {isEditing ? (
                        <input
                          type="number"
                          step="1"
                          className={`${editInput} w-28`}
                          placeholder="قیمت نهایی"
                          value={
                            it.sale_price == null ? "" : asInt(it.sale_price)
                          }
                          onChange={(e) => {
                            const raw = e.target.value;
                            Object.assign(
                              it,
                              syncSaleToPercent({
                                ...it,
                                sale_price: raw === "" ? null : asInt(raw, 0),
                              })
                            );
                            markDirty(it.id);
                          }}
                        />
                      ) : (
                        <span className={`${badge} ${badgeRead}`}>
                          {it.sale_price == null
                            ? "-"
                            : asInt(it.sale_price).toLocaleString("fa-IR")}
                        </span>
                      )}
                    </td>

                    <td className="py-2">
                      <span
                        className={`${badge} ${
                          hasCompany
                            ? "bg-base-200"
                            : "bg-base-300 text-base-content/50"
                        }`}
                      >
                        {hasCompany
                          ? asInt(it.company_price).toLocaleString("fa-IR")
                          : "-"}
                      </span>
                    </td>

                    {isAdminRole && (
                      <td className="py-2">
                        {isEditing ? (
                          <DatePicker
                            value={
                              it.valid_until
                                ? moment(it.valid_until, "YYYY-MM-DD").format(
                                    "jYYYY-jMM-jDD"
                                  )
                                : ""
                            }
                            onChange={(v) => {
                              const j = Array.isArray(v) ? v?.[0] : v;
                              const valueJ =
                                j?.format?.("YYYY/MM/DD") ||
                                (typeof j === "string" ? j : null);
                              it.valid_until = toGregorianOrNull(valueJ);
                              markDirty(it.id);
                            }}
                            calendar={persian}
                            locale={persian_fa}
                            calendarPosition="bottom-right"
                            inputClass="input input-bordered input-xs w-32"
                            format="YYYY/MM/DD"
                            containerClassName="inline-block"
                          />
                        ) : (
                          <span className={`${badge} ${badgeRead}`}>
                            {toJalaliOrEmpty(it.valid_until) || "-"}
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
                              it.is_available
                                ? "bg-success text-success-content"
                                : "bg-base-100 text-base-content/70"
                            }`}
                            onClick={() => {
                              it.is_available = true;
                              markDirty(it.id);
                            }}
                          >
                            موجود
                          </button>
                          <button
                            type="button"
                            className={`px-2 py-0.5 text-xs ${
                              !it.is_available
                                ? "bg-error text-error-content"
                                : "bg-base-100 text-base-content/70"
                            }`}
                            onClick={() => {
                              it.is_available = false;
                              markDirty(it.id);
                            }}
                          >
                            ناموجود
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`badge ${
                            it.is_available ? "badge-success" : "badge-error"
                          }`}
                        >
                          {it.is_available ? "موجود" : "ناموجود"}
                        </span>
                      )}
                    </td>

                    <td className="text-center py-2">
                      <div className="flex items-center justify-center gap-2">
                        {isEditing && (
                          <button
                            className="btn btn-xs btn-accent"
                            onClick={async () => {
                              try {
                                await axios.post(
                                  `/partner-items/${it.id}/apply-company-price/`,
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
                          className="btn btn-xs btn-error"
                          onClick={async () => {
                            try {
                              await axios.delete(`/partner-items/${it.id}/`);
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
          className="btn btn-sm btn-outline"
          disabled={!hasPrev || isLoading}
          onClick={() => goToPage(pageManage - 1)}
          aria-label="صفحه قبل"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${pageManage}`}</button>
        <button
          className="btn btn-sm btn-outline"
          disabled={!hasNext || isLoading}
          onClick={() => goToPage(pageManage + 1)}
          aria-label="صفحه بعد"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Bulk modal (confirm) */}
      {bulkModal.open &&
        createPortal(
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
                      className="input input-bordered w-48 pl-10"
                      value={bulkDiscount}
                      onChange={(e) => setBulkDiscount(e.target.value)}
                    />
                    <Percent className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60" />
                  </div>
                  <div className="text-xs text-base-content/60 mt-2">
                    ردیف‌هایی که قیمت شرکت ندارند نادیده گرفته می‌شوند.
                  </div>
                </div>
              )}

              <div className="modal-action">
                <button
                  className="btn"
                  onClick={() => setBulkModal({ open: false, action: null })}
                >
                  انصراف
                </button>
                <button
                  className="btn btn-primary"
                  onClick={runBulk}
                  disabled={selectedIds.size === 0 || bulkAction.isLoading}
                >
                  تأیید
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

/* ------------------------- Partner Select (Admin) ------------------------- */
function PartnerSelectTab({
  partners,
  openListForPartner,
  hasListMap,
  filterText,
  setFilterText,
}) {
  const filtered = partners.filter(
    (u) =>
      (u.username || "").toLowerCase().includes(filterText.toLowerCase()) ||
      (u.email || "").toLowerCase().includes(filterText.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="relative max-w-md w-full mx-auto">
        <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-base-content/60" />
        <input
          type="text"
          placeholder="جستجو بر اساس نام کاربری یا ایمیل..."
          className="input input-bordered w-full pr-10"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.length === 0 && (
          <div className="col-span-full text-center text-base-content/60">
            همکاری یافت نشد
          </div>
        )}
        {filtered.map((u) => {
          const hasList = !!hasListMap[u.id];
          return (
            <div
              key={u.id}
              className="card bg-base-100 shadow-md border p-4"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="font-semibold truncate">{u.username}</div>
                <span className={`badge ${hasList ? "badge-success" : "badge-warning"}`}>
                  {hasList ? "دارای لیست" : "بدون لیست"}
                </span>
              </div>
              <div className="text-sm text-base-content/70 truncate mb-4">
                {u.email || "-"}
              </div>
              <button
                className="btn btn-sm w-full"
                onClick={() => openListForPartner(u.id)}
              >
                {hasList ? "مشاهده لیست" : "ایجاد و مشاهده لیست"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------- Main Page ------------------------- */
export default function PartnerInventoryPage() {
  const { loading: authLoading, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState("manage"); // manage | add | partners
  const [partners, setPartners] = useState([]);
  const [hasListMap, setHasListMap] = useState({});
  const [partnerFilter, setPartnerFilter] = useState("");
  const [list, setList] = useState(null);

  const isAdmin =
    user?.role === "admin" || user?.role === "superadmin" || user?.is_admin;

  const loadPartners = useCallback(async () => {
    try {
      const res = await axios.get("/users/");
      const arr = Array.isArray(res.data) ? res.data : [];
      const vendors = arr.filter((u) => u.role === "vendor");
      setPartners(vendors);

      const entries = await Promise.allSettled(
        vendors.map(async (u) => {
          const r = await axios.get("/partner-lists/", {
            params: { owner_id: u.id },
          });
          const arr = Array.isArray(r.data) ? r.data : [];
          const first = arr[0] || null;
          const has = !!(
            first &&
            Array.isArray(first.items) &&
            first.items.length > 0
          );
          return [u.id, has, first];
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
      setActiveTab("partners");
    } catch (e) {
      err(e);
    }
  }, []);

  const openListForPartner = async (partnerId) => {
    try {
      const listRes = await axios.post("/partner-lists/by-owner/", {
        owner_id: Number(partnerId),
      });
      setList(listRes.data);
      setActiveTab("manage");
      const next = new URLSearchParams(searchParams);
      next.set("pm", "1");
      next.set("pa", "1");
      setSearchParams(next);
    } catch (e) {
      err(e);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    (async () => {
      if (isAdmin) {
        await loadPartners();
      } else {
        try {
          const r = await axios.get("/partner-lists/mine/");
          setList(r.data || null);
          setActiveTab("manage");
        } catch (e) {
          err(e);
        }
      }
    })();
  }, [authLoading, isAdmin, loadPartners]);

  const listRefIds = useMemo(
    () => new Set((list?.items || []).map((x) => x?.reference?.id)),
    [list]
  );

  // پاکسازی انتخاب‌ها در ترک صفحه
  useEffect(
    () => () => {
      clearSelectionLS(list?.id);
    },
    [list?.id]
  );

  return (
    <div className="p-4 md:p-6 container mx-auto space-y-6" dir="rtl">
      <Toaster position="bottom-right" />
      <h1 className="text-2xl font-bold text-center">مدیریت لیست قیمت همکار</h1>

      <div className="tabs tabs-boxed justify-center flex-wrap">
        <button
          className={`tab tab-lg ${activeTab === "manage" ? "tab-active" : ""}`}
          onClick={() => setActiveTab("manage")}
        >
          <List className="w-5 h-5 ml-2" /> مدیریت لیست
        </button>
        <button
          className={`tab tab-lg ${activeTab === "add" ? "tab-active" : ""}`}
          onClick={() => setActiveTab("add")}
          disabled={!list}
          title={!list ? "ابتدا یک لیست برای همکار انتخاب/ایجاد کنید" : ""}
        >
          <Database className="w-5 h-5 ml-2" /> اضافه کردن آیتم‌ها
        </button>
        {isAdmin && (
          <button
            className={`tab tab-lg ${
              activeTab === "partners" ? "tab-active" : ""
            }`}
            onClick={() => setActiveTab("partners")}
          >
            <Users2 className="w-5 h-5 ml-2" /> انتخاب همکار
          </button>
        )}
      </div>

      <section className="bg-white rounded-xl shadow-md p-4 md:p-6 border">
        {activeTab === "partners" && isAdmin && (
          <PartnerSelectTab
            partners={partners}
            hasListMap={hasListMap}
            openListForPartner={openListForPartner}
            filterText={partnerFilter}
            setFilterText={setPartnerFilter}
          />
        )}

        {activeTab === "manage" && list && (
          <ManageItemsTab list={list} isAdminRole={!!isAdmin} />
        )}

        {activeTab === "add" && list && (
          <AddItemsTab listId={list?.id} listRefIds={listRefIds} />
        )}

        {!list && activeTab !== "partners" && (
          <div className="alert alert-warning">
            <div>
              <div className="font-medium mb-1">لیستی انتخاب نشده است.</div>
              <div className="text-sm">
                لطفاً از تب «انتخاب همکار» یک همکار را انتخاب کنید تا لیست
                ایجاد/باز شود.
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}