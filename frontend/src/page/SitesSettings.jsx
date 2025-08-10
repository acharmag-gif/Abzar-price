// src/pages/SitesSettings.jsx

import React, { useEffect, useState, useCallback } from "react";
import axios from "../utils/axiosInstance";
import GenericTable from "../components/GenericTable";
import SiteModal from "../components/SiteModal";
import { Plus } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

export default function SitesSettings() {
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [formState, setFormState] = useState(null);
  const [loadingSiteId, setLoadingSiteId] = useState(null);
  const [alertMessage, setAlertMessage] = useState(null);

  const initialFormState = {
    id: null,
    name: "",
    domain: "",
    consumer_key: "",
    consumer_secret: "",
    is_active: true,
    is_reference: false,
  };

  const fetchSites = useCallback(async () => {
    setLoading(true);
    setAlertMessage(null);
    try {
      const res = await axios.get("/sites/");
      setSites(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      console.error("خطا در دریافت سایت‌ها", error);
      setAlertMessage({ type: "error", text: "خطا در دریافت لیست سایت‌ها" });
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSubmit = async (form) => {
    try {
      if (form.id) {
        await axios.put(`/sites/${form.id}/`, form);
      } else {
        await axios.post("/sites/", form);
      }
      setShowModal(false);
      setAlertMessage({
        type: "success",
        text: "اطلاعات سایت با موفقیت ذخیره شد.",
      });
      fetchSites();
    } catch (error) {
      console.error("خطا در ذخیره سایت", error);
      const errorMessage =
        error.response?.data?.message ||
        "خطا در ذخیره اطلاعات سایت. لطفاً مقادیر را بررسی کنید.";
      setAlertMessage({ type: "error", text: errorMessage });
    }
  };

  const handleEdit = useCallback((site) => {
    setFormState({ ...site });
    setShowModal(true);
  }, []);

  const handleCreateNew = useCallback(() => {
    setFormState(initialFormState);
    setShowModal(true);
  }, []);

  const handleFetchProducts = useCallback(async (siteId) => {
    setLoadingSiteId(siteId);
    setAlertMessage(null);
    try {
      const res = await axios.get(
        `/get-woocommerce-products/?site_id=${siteId}`
      );
      setAlertMessage({
        type: "success",
        text: "محصولات با موفقیت دریافت و همگام‌سازی شدند!",
      });
      console.log("محصولات دریافت شده:", res.data);
    } catch (err) {
      console.error("خطا در دریافت محصولات", err);
      const errorMessage =
        err.response?.data?.message ||
        "خطا در دریافت محصولات. لطفاً از صحت کلیدهای API اطمینان حاصل کنید.";
      setAlertMessage({ type: "error", text: errorMessage });
    } finally {
      setLoadingSiteId(null);
    }
  }, []);

  useEffect(() => {
    fetchSites();
  }, [fetchSites]);

  // نمایش پیام‌ها به صورت Toast در پایین سمت راست
  useEffect(() => {
    if (!alertMessage) return;

    if (alertMessage.type === "success") {
      toast.success(alertMessage.text);
    } else if (alertMessage.type === "error") {
      toast.error(alertMessage.text);
    }
  }, [alertMessage]);

  const columns = [
    { header: "نام سایت", accessor: "name" },
    {
      header: "دامنه",
      render: (site) => (
        <a
          href={site.domain}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-600 hover:underline"
        >
          {site.domain}
        </a>
      ),
    },
    {
      header: "وضعیت",
      render: (site) => (
        <span
          className={`px-2 py-1 rounded-full text-xs font-medium ${
            site.is_active
              ? "bg-green-100 text-green-800"
              : "bg-red-100 text-red-800"
          }`}
        >
          {site.is_active ? "فعال" : "غیرفعال"}
        </span>
      ),
    },
    {
      header: "سایت مرجع",
      render: (site) => (
        <span
          className={`px-2 py-1 rounded-full text-xs font-medium ${
            site.is_reference
              ? "bg-blue-100 text-blue-800"
              : "bg-gray-100 text-gray-600"
          }`}
        >
          {site.is_reference ? "بله" : "خیر"}
        </span>
      ),
    },
    {
      header: "عملیات",
      render: (site) => (
        <div className="flex gap-2 justify-center">
          <button
            onClick={() => handleEdit(site)}
            className="px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 transition text-sm"
          >
            ویرایش
          </button>
          <button
            onClick={() => handleFetchProducts(site.id)}
            disabled={loadingSiteId === site.id}
            className={`px-3 py-1 bg-green-500 text-white rounded hover:bg-green-600 transition text-sm flex items-center justify-center ${
              loadingSiteId === site.id ? "opacity-75" : ""
            }`}
          >
            {loadingSiteId === site.id ? (
              <span className="animate-spin h-4 w-4 border-2 border-white rounded-full border-t-transparent"></span>
            ) : (
              "دریافت محصولات"
            )}
          </button>
        </div>
      ),
    },
  ];

  const hasReferenceSite = sites.some((site) => site.is_reference);

  return (
    <div className="p-6">
      <Toaster position="bottom-right" />
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900">
            مدیریت سایت‌های ووکامرس
          </h1>
          <button
            onClick={handleCreateNew}
            className="btn btn-primary flex items-center gap-2"
          >
            <Plus className="h-5 w-5" />
            افزودن سایت جدید
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <span className="loading loading-spinner loading-lg text-primary"></span>
          </div>
        ) : (
          <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
            <GenericTable
              data={sites}
              columns={columns}
              emptyMessage="هیچ سایتی ثبت نشده است."
            />
          </div>
        )}

        {showModal && formState && (
          <SiteModal
            showModal={showModal}
            onClose={() => setShowModal(false)}
            onSubmit={handleSubmit}
            initialData={formState}
            disableReferenceOption={hasReferenceSite && !formState.is_reference}
          />
        )}
      </div>
    </div>
  );
}
