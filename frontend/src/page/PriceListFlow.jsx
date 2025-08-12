// pages/PriceListFlow.jsx
import React, { useEffect, useRef, useState, useCallback } from "react";
import axios from "../utils/axiosInstance";
import { useAuth } from "../contexts/AuthContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import VendorPicker from "../components/vendor/VendorPicker";
import SelectProducts from "../components/vendor/SelectProducts";
import BuildPriceList from "../components/vendor/BuildPriceList";
import ViewPriceList from "../components/vendor/ViewPriceList";
import { Toaster, toast } from "react-hot-toast";
import { motion } from "framer-motion";
import FlowHeader from "../components/vendor/FlowHeader";

export const qk = {
  vendors: ["vendors"],
  pricelist: (vendorId) => ["pricelist", vendorId],
  selectedCount: (vendorId) => ["vendor-selected-count", vendorId],
};

const isVendorPicked = (vendorId) =>
  vendorId === "self" ||
  (typeof vendorId === "number" && Number.isFinite(vendorId));

async function fetchPricelist(vendorId, isAdmin) {
  const params = new URLSearchParams();
  if (isAdmin && typeof vendorId === "number" && Number.isFinite(vendorId)) {
    params.set("vendor_id", String(vendorId));
  }
  const url = params.toString()
    ? `/pricelistsvendor/?${params.toString()}`
    : `/pricelistsvendor/`;
  const { data } = await axios.get(url);
  if (!data) return null;
  if (Array.isArray(data?.results)) return data.results[0] || null;
  if (Array.isArray(data)) return data[0] || null;
  if (data && data.id) return data;
  return null;
}

async function fetchSelectedCount(vendorId, isAdmin) {
  if (isAdmin && !isVendorPicked(vendorId)) return 0;
  const params = new URLSearchParams();
  if (isAdmin && typeof vendorId === "number" && Number.isFinite(vendorId)) {
    params.set("vendor_id", String(vendorId));
  }
  const url = params.toString()
    ? `/vendor-selected-products/?${params.toString()}`
    : `/vendor-selected-products/`;
  const { data } = await axios.get(url);
  return Array.isArray(data) ? data.length : 0;
}

export default function PriceListFlow() {
  const { user, role, loading } = useAuth();
  const isAdmin = role === "admin" || role === "superadmin";
  const qc = useQueryClient();

  // حالت شروع
  const [step, setStep] = useState("vendor"); // برای ادمین
  const [vendorId, setVendorId] = useState(null); // number | "self" | null

  // راه‌اندازی بر اساس نقش
  useEffect(() => {
    if (loading || !user) return;
    if (isAdmin) {
      setVendorId(null);
      setStep("vendor");
    } else {
      setVendorId("self");
      // قدم بعدی بعد از لود داده تعیین میشود
    }
  }, [loading, user, isAdmin]);

  const vendorPicked = isVendorPicked(vendorId);
  const lockAll = isAdmin && !vendorPicked;

  // داده‌ها
  const {
    data: latestList,
    isLoading: listLoading,
    refetch: refetchList,
  } = useQuery({
    queryKey: qk.pricelist(vendorId),
    queryFn: () => fetchPricelist(vendorId, isAdmin),
    enabled:
      vendorId !== null && vendorId !== undefined && (!isAdmin || vendorPicked),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const { data: selectedCount = 0 } = useQuery({
    queryKey: qk.selectedCount(vendorId),
    queryFn: () => fetchSelectedCount(vendorId, isAdmin),
    enabled:
      vendorId !== null && vendorId !== undefined && (!isAdmin || vendorPicked),
    staleTime: 30_000,
  });

  const hasPricelist = !!(
    latestList &&
    Array.isArray(latestList.items) &&
    latestList.items.length > 0
  );

  // بوت فقط یکبار برای هر vendor
  const bootRef = useRef(false);

  useEffect(() => {
    bootRef.current = false;
  }, [vendorId]);

  useEffect(() => {
    if (loading || listLoading) return;

    // ادمین تا قبل از انتخاب همکار فقط روی vendor
    if (lockAll) {
      if (step !== "vendor") setStep("vendor");
      return;
    }

    // بوت اولیه
    if (!bootRef.current) {
      setStep(hasPricelist ? "view" : "select");
      bootRef.current = true;
      return;
    }

    // اگر کاربر روی view است ولی لیست حذف شد
    if (step === "view" && !hasPricelist) setStep("select");
  }, [loading, listLoading, lockAll, hasPricelist, step]);

  // ناوبری دستی
  const onNavigate = useCallback(
    (next) => {
      const canSelect = !lockAll;
      const canBuild = !lockAll && (selectedCount > 0 || hasPricelist);
      const canView = !lockAll && hasPricelist;

      if (next === "vendor") {
        if (isAdmin) {
          setVendorId(null);
          setStep("vendor");
        }
        return;
      }
      if (next === "select") {
        if (!canSelect) {
          toast("اول همکار را انتخاب کن");
          return;
        }
        setStep("select");
        return;
      }
      if (next === "build") {
        if (!canBuild) {
          toast("اول چند محصول انتخاب کن");
          setStep("select");
          return;
        }
        setStep("build");
        return;
      }
      if (next === "view") {
        if (!canView) {
          toast("لیست موجود نیست");
          return;
        }
        setStep("view");
        return;
      }
    },
    [lockAll, selectedCount, hasPricelist, isAdmin]
  );

  // انتخاب همکار توسط ادمین
  const handlePickVendor = useCallback(
    async (id) => {
      const vid = Number(id);
      setVendorId(Number.isFinite(vid) ? vid : null);
      try {
        const list = await fetchPricelist(vid, true);
        if (list && Array.isArray(list.items) && list.items.length > 0) {
          setStep("view");
        } else {
          setStep("select");
        }
      } finally {
        qc.invalidateQueries({ queryKey: qk.pricelist(vid) });
        qc.invalidateQueries({ queryKey: qk.selectedCount(vid) });
      }
    },
    [qc]
  );

  // ادامه برای رفتن به ساخت
  const tryCreateFlow = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (
        isAdmin &&
        typeof vendorId === "number" &&
        Number.isFinite(vendorId)
      ) {
        params.set("vendor_id", String(vendorId));
      }
      const url = params.toString()
        ? `/vendor-selected-products/?${params.toString()}`
        : `/vendor-selected-products/`;
      const { data } = await axios.get(url);
      const selected = Array.isArray(data) ? data : [];
      if (selected.length > 0) setStep("build");
      else {
        toast("اول چند محصول انتخاب کن");
        setStep("select");
      }
    } catch {
      toast.error("گرفتن محصولات انتخاب شده ناموفق بود");
    }
  }, [vendorId, isAdmin]);

  // برگشت
  const handleBack = useCallback(() => {
    if (step === "build") {
      setStep("select");
      return;
    }
    if (step === "select") {
      if (hasPricelist) {
        setStep("view");
        return;
      }
      if (
        isAdmin &&
        typeof vendorId === "number" &&
        Number.isFinite(vendorId)
      ) {
        setVendorId(null);
        setStep("vendor");
        return;
      }
      window.history.back();
      return;
    }
    if (step === "view") {
      if (isAdmin) {
        setVendorId(null);
        setStep("vendor");
        return;
      }
      window.history.back();
      return;
    }
    window.history.back();
  }, [step, isAdmin, vendorId, hasPricelist]);

  if (loading || listLoading)
    return <div className="p-6 animate-pulse">در حال بارگذاری...</div>;
  if (!user) return <div className="p-6">نیاز به ورود</div>;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35 }}
      className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4"
    >
      <Toaster position="top-left" />

      <FlowHeader
        step={step}
        isAdmin={isAdmin}
        vendorId={vendorId}
        selectedCount={selectedCount}
        hasPricelist={hasPricelist}
        onNavigate={onNavigate}
        onBack={handleBack}
      />

      {isAdmin && (!vendorPicked || step === "vendor") ? (
        <VendorPicker onPick={handlePickVendor} />
      ) : step === "view" ? (
        <ViewPriceList
          vendorId={vendorId}
          isAdmin={isAdmin}
          pricelist={latestList}
          onEdit={tryCreateFlow}
          onGoSelect={() => setStep("select")}
        />
      ) : step === "select" ? (
        <SelectProducts
          vendorId={vendorId}
          isAdmin={isAdmin}
          onContinue={tryCreateFlow}
          onBack={handleBack}
        />
      ) : (
        <BuildPriceList
          vendorId={vendorId}
          isAdmin={isAdmin}
          pricelist={latestList || null}
          onBack={() => setStep("select")}
          onSaved={async () => {
            await refetchList();
            setStep("view"); // بعد از ذخیره → view
          }}
        />
      )}
    </motion.div>
  );
}
