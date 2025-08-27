// -*- coding: utf-8 -*-
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { List, Database, Users2 } from "lucide-react";
import { Toaster } from "react-hot-toast";
import axios from "../utils/axiosInstance";
import { useAuth } from "../contexts/AuthContext";

import AddItemsTab from "../components/partner-inventory/AddItemsTab";
import ManageItemsTab from "../components/partner-inventory/ManageItemsTab";
import PartnerSelectTab from "../components/partner-inventory/PartnerSelectTab";

import { clearSelectionLS } from "../components/partner-inventory/helpers";

/* =========================
   LocalStorage Management
   ========================= */
const LS_KEY_BASE = "partner_inventory.current"; // payload: { list_id, owner_id }
const lsKeyForUser = (userId) =>
  userId ? `${LS_KEY_BASE}::u${userId}` : LS_KEY_BASE;

const readLS = (userId) => {
  try {
    const raw = localStorage.getItem(lsKeyForUser(userId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeLS = (userId, payload) => {
  try {
    localStorage.setItem(lsKeyForUser(userId), JSON.stringify(payload || {}));
  } catch {}
};

const removeLS = (userId) => {
  try {
    localStorage.removeItem(lsKeyForUser(userId));
  } catch {}
};

export default function PartnerInventoryPage() {
  const { loading: authLoading, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // --- UI state ---
  const [activeTab, setActiveTab] = useState("manage"); // manage | add | partners
  const [booting, setBooting] = useState(true);
  const [loadingPartners, setLoadingPartners] = useState(false);

  // --- data state ---
  const [partners, setPartners] = useState([]);
  const [hasListMap, setHasListMap] = useState({});
  const [partnerFilter, setPartnerFilter] = useState("");
  const [list, setList] = useState(null);

  const isAdmin =
    user?.role === "admin" || user?.role === "superadmin" || user?.is_admin;

  /* پاک‌کردن پارامترهای مدیریت از URL برای تمیزی لینک‌ها */
  const clearManageParamsInUrl = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    let changed = false;
    [
      "pm",
      "sm",
      "am",
      "hp",
      "en",
      "ac",
      "pmin",
      "pmax",
      "dmin",
      "dmax",
      "ord",
      "dir",
      "ordering",
    ].forEach((k) => {
      if (next.has(k)) {
        next.delete(k);
        changed = true;
      }
    });
    if (changed) setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  /* ست کردن تب + همگام‌سازی با URL + مدیریت LS هنگام رفتن به partners */
  const setTab = useCallback(
    (tab) => {
      setActiveTab(tab);
      const next = new URLSearchParams(searchParams);
      next.set("tab", tab);
      if (tab === "partners") {
        // در تب انتخاب همکار نباید state انتخاب قبلی باقی بماند
        next.delete("list_id");
        next.delete("owner_id");
        setList(null);
        removeLS(user?.id);
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams, user?.id]
  );

  /* بارگذاری همکارها برای ادمین */
  const loadPartners = useCallback(async () => {
    setLoadingPartners(true);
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
          const has =
            !!first && Array.isArray(first.items) && first.items.length > 0;
          return [u.id, has];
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
    } finally {
      setLoadingPartners(false);
    }
  }, []);

  /* باز کردن/ساخت لیست به ازای همکار انتخاب‌شده */
  const openListForPartner = useCallback(
    async (ownerId) => {
      const listRes = await axios.post("/partner-lists/by-owner/", {
        owner_id: Number(ownerId),
      });
      const payload = listRes.data;
      setList(payload);

      // URL + LS همگام
      const next = new URLSearchParams(searchParams);
      next.set("tab", "manage");
      if (payload?.id) next.set("list_id", String(payload.id));
      next.set("owner_id", String(ownerId));
      setSearchParams(next, { replace: true });

      writeLS(user?.id, {
        list_id: payload?.id || null,
        owner_id: Number(ownerId),
      });

      clearManageParamsInUrl();
      setActiveTab("manage");
    },
    [searchParams, setSearchParams, clearManageParamsInUrl, user?.id]
  );

  /* تلاش برای بازیابی انتخاب جاری از URL یا LocalStorage */
  const tryRestoreFromUrlOrLS = useCallback(async () => {
    const urlTab = searchParams.get("tab");
    const urlListId = searchParams.get("list_id");
    const urlOwnerId = searchParams.get("owner_id");

    // ۱) تلاش از URL
    if (urlOwnerId || urlListId) {
      try {
        if (urlOwnerId) {
          const r = await axios.post("/partner-lists/by-owner/", {
            owner_id: Number(urlOwnerId),
          });
          setList(r.data);
          setActiveTab(
            urlTab && ["manage", "add", "partners"].includes(urlTab)
              ? urlTab
              : "manage"
          );
          writeLS(user?.id, {
            list_id: r.data?.id || (urlListId ? Number(urlListId) : null),
            owner_id: Number(urlOwnerId),
          });
          return true;
        } else if (urlListId) {
          try {
            const r = await axios.get(`/partner-lists/${Number(urlListId)}/`);
            setList(r.data);
            setActiveTab(
              urlTab && ["manage", "add", "partners"].includes(urlTab)
                ? urlTab
                : "manage"
            );
            writeLS(user?.id, {
              list_id: Number(urlListId),
              owner_id: r.data?.owner?.id || null,
            });
            return true;
          } catch {
            // اگر این اندپوینت نبود یا خطا داد، میریم سراغ LS
          }
        }
      } catch {
        // URL نامعتبر → ادامه با LS
      }
    }

    // ۲) تلاش از LS
    const ls = readLS(user?.id);
    if (ls) {
      try {
        if (ls.owner_id) {
          const r = await axios.post("/partner-lists/by-owner/", {
            owner_id: Number(ls.owner_id),
          });
          setList(r.data);

          const next = new URLSearchParams(searchParams);
          next.set(
            "tab",
            urlTab && ["manage", "add", "partners"].includes(urlTab)
              ? urlTab
              : "manage"
          );
          next.set("list_id", String(r.data?.id || ls.list_id || ""));
          next.set("owner_id", String(ls.owner_id));
          setSearchParams(next, { replace: true });

          return true;
        } else if (ls.list_id) {
          try {
            const r = await axios.get(`/partner-lists/${Number(ls.list_id)}/`);
            setList(r.data);

            const next = new URLSearchParams(searchParams);
            next.set(
              "tab",
              urlTab && ["manage", "add", "partners"].includes(urlTab)
                ? urlTab
                : "manage"
            );
            next.set("list_id", String(ls.list_id));
            if (r.data?.owner?.id)
              next.set("owner_id", String(r.data.owner.id));
            setSearchParams(next, { replace: true });

            return true;
          } catch {
            // بیخیال، مسیر پیش‌فرض
          }
        }
      } catch {
        // بیخیال، مسیر پیش‌فرض
      }
    }

    return false;
  }, [searchParams, setSearchParams, user?.id]);

  /* Boot sequence */
  useEffect(() => {
    if (authLoading) return;

    (async () => {
      const tabFromUrl = searchParams.get("tab");
      if (tabFromUrl && ["manage", "add", "partners"].includes(tabFromUrl)) {
        setActiveTab(tabFromUrl);
      }

      const restored = await tryRestoreFromUrlOrLS();
      if (restored) {
        // Vendor حق رفتن به partners را ندارد
        if (!isAdmin && searchParams.get("tab") === "partners") {
          const next = new URLSearchParams(searchParams);
          next.set("tab", "manage");
          setSearchParams(next, { replace: true });
          setActiveTab("manage");
        }
        return;
      }

      // اگر چیزی برای بازیابی نبود:
      if (isAdmin) {
        await loadPartners();
        const urlTab = searchParams.get("tab");
        setTab(urlTab || "partners");
        setList(null);
        // در حالت partners مطمئن شو LS پاکه
        if ((urlTab || "partners") === "partners") removeLS(user?.id);
      } else {
        // Vendor: مستقیم mine
        const r = await axios.get("/partner-lists/mine/");
        const arr = Array.isArray(r.data) ? r.data : r.data ? [r.data] : [];
        const mine = arr[0] || null;
        setList(mine);

        const next = new URLSearchParams(searchParams);
        next.set(
          "tab",
          tabFromUrl && ["manage", "add"].includes(tabFromUrl)
            ? tabFromUrl
            : "manage"
        );
        if (mine?.id) next.set("list_id", String(mine.id));
        if (mine?.owner?.id) next.set("owner_id", String(mine.owner.id));
        setSearchParams(next, { replace: true });

        writeLS(user?.id, {
          list_id: mine?.id || null,
          owner_id: mine?.owner?.id || null,
        });
      }
    })()
      .catch(() => {})
      .finally(() => setBooting(false));
  }, [
    authLoading,
    isAdmin,
    loadPartners,
    searchParams,
    setTab,
    tryRestoreFromUrlOrLS,
    setSearchParams,
    user?.id,
  ]);

  /* وقتی تب manage فعال است و لیست داریم، پارامترهای مدیریت را پاک کن تا URL تمیز بماند */
  useEffect(() => {
    if (activeTab === "manage" && list?.id) {
      clearManageParamsInUrl();
    }
  }, [activeTab, list?.id, clearManageParamsInUrl]);

  /* پاکسازی انتخاب‌های ذخیره‌شده هنگام تغییر لیست (helpers) */
  useEffect(() => () => clearSelectionLS(list?.id), [list?.id]);

  /* پاکسازی LocalStorage هنگام ترک صفحه/ریفرش و هنگام Unmount این کامپوننت */
  useEffect(() => {
    const KEY_USER_ID = user?.id;
    const cleanupLS = () => removeLS(KEY_USER_ID);

    // پاکسازی هنگام خروج از صفحه (pagehide برای رفتن به صفحه‌ی دیگر/ریفرش/close مناسب‌تر از beforeunload)
    window.addEventListener("pagehide", cleanupLS);

    // پاکسازی هنگام unmount (خارج شدن از این route)
    return () => {
      window.removeEventListener("pagehide", cleanupLS);
      cleanupLS();
    };
  }, [user?.id]);

  const listRefIds = useMemo(
    () => new Set((list?.items || []).map((x) => x?.reference?.id)),
    [list]
  );

  /* Loading guard */
  if (booting) {
    return (
      <div className="p-6 container mx-auto" dir="rtl">
        <Toaster position="bottom-right" />
        <div className="flex items-center justify-center h-40">
          <span className="loading loading-spinner loading-lg" />
        </div>
      </div>
    );
  }

  /* Render */
  return (
    <div className="p-4 md:p-6 container mx-auto space-y-6" dir="rtl">
      <Toaster position="bottom-right" />
      <h1 className="text-2xl font-bold text-center">مدیریت لیست قیمت همکار</h1>

      <div className="tabs tabs-boxed justify-center flex-wrap">
        <button
          className={`tab tab-lg ${activeTab === "manage" ? "tab-active" : ""}`}
          disabled={!list}
          onClick={() => {
            setTab("manage");
            if (list?.id) clearManageParamsInUrl();
          }}
        >
          <List className="w-5 h-5 ml-2" /> مدیریت لیست
        </button>

        <button
          className={`tab tab-lg ${activeTab === "add" ? "tab-active" : ""}`}
          onClick={() => {
            setTab("add");
            if (list?.id) clearManageParamsInUrl();
          }}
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
            onClick={() => setTab("partners")}
          >
            <Users2 className="w-5 h-5 ml-2" /> انتخاب همکار
          </button>
        )}
      </div>

      <section className="bg-white rounded-xl shadow-md p-4 md:p-6 border">
        {activeTab === "partners" && isAdmin && (
          <div>
            {loadingPartners ? (
              <div className="flex items-center justify-center h-24">
                <span className="loading loading-spinner loading-md" />
              </div>
            ) : (
              <PartnerSelectTab
                partners={partners}
                hasListMap={hasListMap}
                openListForPartner={openListForPartner}
                filterText={partnerFilter}
                setFilterText={setPartnerFilter}
              />
            )}
          </div>
        )}

        {activeTab === "manage" && list && (
          <ManageItemsTab list={list} isAdminRole={!!isAdmin} />
        )}

        {activeTab === "add" && list && (
          <AddItemsTab listId={list?.id} listRefIds={listRefIds} />
        )}

        {/* هشدارهای هدفمند */}
        {!isAdmin && !list && activeTab !== "partners" && (
          <div className="alert alert-info">
            <div>
              <div className="font-medium mb-1">لیست شما هنوز ایجاد نشده</div>
              <div className="text-sm">
                لطفاً با پشتیبانی تماس بگیرید تا لیست قیمت برای شما ساخته شود.
              </div>
            </div>
          </div>
        )}

        {isAdmin && !list && activeTab !== "partners" && (
          <div className="alert alert-warning">
            <div>
              <div className="font-medium mb-1">لیستی انتخاب نشده است.</div>
              <div className="text-sm">
                از تب «انتخاب همکار» یک همکار را انتخاب کن تا لیست ایجاد/باز
                شود.
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
