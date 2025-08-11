// src/page/PriceListFlow.jsx
import React, { useEffect, useMemo, useState } from "react";
import axios from "../utils/axiosInstance";
import { useAuth } from "../contexts/AuthContext";
import SelectProducts from "../components/vendor/SelectProducts";
import BuildPriceList from "../components/vendor/BuildPriceList";

export default function PriceListFlow() {
  const { user, role, loading } = useAuth();
  const isAdmin = role === "admin" || role === "superadmin";

  // vendorId: برای vendor خودکار "self" است. برای admin تا وقتی انتخاب نکند null می‌ماند.
  const [vendorId, setVendorId] = useState(null);
  const [vendors, setVendors] = useState([]);
  const [step, setStep] = useState(1);
  const [probing, setProbing] = useState(false);

  // وقتی نقش مشخص شد: اگر vendor بود، vendorId را self کن
  useEffect(() => {
    if (loading) return;
    if (!user) return;
    if (!isAdmin) {
      setVendorId("self");
    }
  }, [loading, user, isAdmin]);

  // لیست vendor ها فقط برای admin
  useEffect(() => {
    if (!isAdmin) return;
    (async () => {
      try {
        const { data } = await axios.get("/users/");
        const onlyVendors = (Array.isArray(data) ? data : []).filter(
          (u) => u.role === "vendor"
        );
        setVendors(onlyVendors);
      } catch (e) {
        console.error("خطا در دریافت لیست همکارها", e);
        setVendors([]);
      }
    })();
  }, [isAdmin]);

  // هر زمان vendorId تغییر کرد، بررسی کن آیا انتخابی دارد تا مرحله را تعیین کند
  useEffect(() => {
    if (isAdmin && (vendorId === null || vendorId === undefined)) {
      setStep(1);
      return; // ادمین هنوز انتخاب نکرده → هیچ درخواست نزن
    }
    if (vendorId === null) return;
    setProbing(true);
    (async () => {
      try {
        const url =
          vendorId === "self"
            ? "/vendor-selected-products/"
            : `/vendor-selected-products/?vendor_id=${Number(vendorId)}`;
        const { data } = await axios.get(url);
        const hasAny = Array.isArray(data) && data.length > 0;
        setStep(hasAny ? 2 : 1);
      } catch (e) {
        console.error(e);
        setStep(1);
      } finally {
        setProbing(false);
      }
    })();
  }, [vendorId, isAdmin]);

  const headerRight = useMemo(() => {
    if (loading || !user) return null;
    if (!isAdmin) return <span className="badge">همکار</span>;
    return (
      <div className="flex items-center gap-2">
        <select
          className="select select-bordered select-sm w-64"
          value={vendorId ?? ""}
          onChange={(e) => {
            const v = e.target.value;
            setVendorId(v ? Number(v) : null);
          }}
        >
          <option value="">انتخاب همکار</option>
          {vendors.map((v) => (
            <option key={v.id} value={v.id}>
              {v.username} {[(v.first_name || ""), (v.last_name || "")]
                .filter(Boolean)
                .join(" ")}
            </option>
          ))}
        </select>
      </div>
    );
  }, [loading, user, isAdmin, vendors, vendorId]);

  if (loading) return <div className="p-6">در حال بارگذاری...</div>;
  if (!user) return <div className="p-6">نیاز به ورود</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">انتخاب محصول و ساخت لیست قیمت</h1>
          <div className="breadcrumbs text-sm">
            <ul>
              <li className={step === 1 ? "font-bold" : ""}>انتخاب محصولات</li>
              <li className={step === 2 ? "font-bold" : ""}>ساخت لیست قیمت</li>
            </ul>
          </div>
        </div>
        {headerRight}
      </div>

      {isAdmin && (vendorId === null || vendorId === undefined) ? (
        <div className="alert">
          <span>ابتدا یک همکار انتخاب کن</span>
        </div>
      ) : probing ? (
        <div className="p-6">در حال بررسی وضعیت انتخاب‌ها...</div>
      ) : step === 1 ? (
        <SelectProducts
          vendorId={vendorId}
          isAdmin={isAdmin}
          onContinue={() => setStep(2)}
        />
      ) : (
        <BuildPriceList
          vendorId={vendorId}
          isAdmin={isAdmin}
          onBack={() => setStep(1)}
        />
      )}
    </div>
  );
}
