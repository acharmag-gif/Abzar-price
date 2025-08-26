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

  const clearManageParamsInUrl = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    let changed = false;
    [
      "pm","sm","am","hp","en","ac",
      "pmin","pmax","dmin","dmax",
      "ord","dir","ordering"   // 👈 اینجا اضافه شد
    ].forEach((k) => {
      if (next.has(k)) { next.delete(k); changed = true; }
    });
    if (changed) setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);


  const loadPartners = useCallback(async () => {
    const res = await axios.get("/users/");
    const arr = Array.isArray(res.data) ? res.data : [];
    const vendors = arr.filter((u) => u.role === "vendor");
    setPartners(vendors);

    const entries = await Promise.allSettled(
      vendors.map(async (u) => {
        const r = await axios.get("/partner-lists/", { params: { owner_id: u.id } });
        const arr = Array.isArray(r.data) ? r.data : [];
        const first = arr[0] || null;
        const has = !!(first && Array.isArray(first.items) && first.items.length > 0);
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
  }, []);

  const openListForPartner = async (partnerId) => {
    const listRes = await axios.post("/partner-lists/by-owner/", {
      owner_id: Number(partnerId),
    });
    setList(listRes.data);
    clearManageParamsInUrl();
    setActiveTab("manage");
  };

  useEffect(() => {
    if (authLoading) return;
    (async () => {
      if (isAdmin) {
        await loadPartners();
      } else {
        const r = await axios.get("/partner-lists/mine/");
        const arr = Array.isArray(r.data) ? r.data : r.data ? [r.data] : [];
        setList(arr[0] || null);
        setActiveTab("manage");
      }
    })().catch(() => {});
  }, [authLoading, isAdmin, loadPartners]);

  useEffect(() => {
    if (activeTab === "manage" && list?.id) {
      clearManageParamsInUrl();
    }
  }, [activeTab, list?.id, clearManageParamsInUrl]);

  const listRefIds = useMemo(
    () => new Set((list?.items || []).map((x) => x?.reference?.id)),
    [list]
  );

  useEffect(() => () => clearSelectionLS(list?.id), [list?.id]);

  return (
    <div className="p-4 md:p-6 container mx-auto space-y-6" dir="rtl">
      <Toaster position="bottom-right" />
      <h1 className="text-2xl font-bold text-center">مدیریت لیست قیمت همکار</h1>

      <div className="tabs tabs-boxed justify-center flex-wrap">
        <button
          className={`tab tab-lg ${activeTab === "manage" ? "tab-active" : ""}`}
          onClick={() => { setActiveTab("manage"); if (list?.id) clearManageParamsInUrl(); }}
        >
          <List className="w-5 h-5 ml-2" /> مدیریت لیست
        </button>

        <button
          className={`tab tab-lg ${activeTab === "add" ? "tab-active" : ""}`}
          onClick={() => { setActiveTab("add"); if (list?.id) clearManageParamsInUrl(); }}
          disabled={!list}
          title={!list ? "ابتدا یک لیست برای همکار انتخاب/ایجاد کنید" : ""}
        >
          <Database className="w-5 h-5 ml-2" /> اضافه کردن آیتم‌ها
        </button>

        {isAdmin && (
          <button
            className={`tab tab-lg ${activeTab === "partners" ? "tab-active" : ""}`}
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
              <div className="text-sm">از تب «انتخاب همکار» یک همکار را انتخاب کن تا لیست ایجاد/باز شود.</div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
