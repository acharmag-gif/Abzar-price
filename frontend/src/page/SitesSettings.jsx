import React, { useEffect, useState } from "react";
import axios from "../utils/axiosInstance";
import ProductTable from "../components/ProductTable";
import SiteModal from "../components/SiteModal";

export default function SitesSettings() {
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    id: null,
    name: "",
    domain: "",
    consumer_key: "",
    consumer_secret: "",
    is_active: true,
  });
  const [loadingSiteId, setLoadingSiteId] = useState(null);

  const fetchSites = async () => {
    try {
      const res = await axios.get("http://localhost:8000/api/sites/");
      setSites(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      console.error("خطا در دریافت سایت‌ها", error);
      alert("خطا در دریافت لیست سایت‌ها");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (form.id) {
        // ویرایش سایت موجود
        await axios.put(`http://localhost:8000/api/sites/${form.id}/`, form);
      } else {
        // ایجاد سایت جدید
        await axios.post("http://localhost:8000/api/sites/", form);
      }
      setShowModal(false);
      resetForm();
      fetchSites();
    } catch (error) {
      console.error("خطا در ذخیره سایت", error);
      alert(
        error.response?.data?.message ||
          "خطا در ذخیره اطلاعات سایت. لطفا مقادیر را بررسی کنید."
      );
    }
  };

  const resetForm = () => {
    setForm({
      id: null,
      name: "",
      domain: "",
      consumer_key: "",
      consumer_secret: "",
      is_active: true,
    });
  };

  const handleEdit = (site) => {
    setForm({
      id: site.id,
      name: site.name,
      domain: site.domain,
      consumer_key: site.consumer_key,
      consumer_secret: site.consumer_secret,
      is_active: site.is_active,
    });
    setShowModal(true);
  };

  const handleFetchProducts = async (siteId) => {
    setLoadingSiteId(siteId);
    try {
      const res = await axios.get(
        `http://localhost:8000/api/Get-woocommerce-products/?site_id=${siteId}`
      );
      alert("محصولات با موفقیت دریافت شدند!");
      console.log("محصولات دریافت شده:", res.data);
    } catch (err) {
      console.error("خطا در دریافت محصولات", err);
      alert(
        err.response?.data?.message ||
          "خطا در دریافت محصولات. لطفا از صحت کلیدهای API اطمینان حاصل کنید."
      );
    } finally {
      setLoadingSiteId(null);
    }
  };

  useEffect(() => {
    fetchSites();
  }, []);

  const columns = [
    {
      header: "نام سایت",
      accessor: "name",
    },
    {
      header: "دامنه",
      accessor: "domain",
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
          className={`px-2 py-1 rounded-full text-xs ${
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
            className={`px-3 py-1 bg-green-500 text-white rounded hover:bg-green-600 transition text-sm ${
              loadingSiteId === site.id ? "opacity-75" : ""
            }`}
          >
            {loadingSiteId === site.id ? "در حال دریافت..." : "دریافت محصولات"}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-xl font-bold">مدیریت سایت‌های ووکامرس</h1>
        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition flex items-center gap-2"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-5 w-5"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z"
              clipRule="evenodd"
            />
          </svg>
          افزودن سایت جدید
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
        </div>
      ) : (
        <ProductTable
          products={sites}
          columns={columns}
          emptyMessage="هیچ سایتی ثبت نشده است"
        />
      )}

      <SiteModal
        showModal={showModal}
        setShowModal={setShowModal}
        form={form}
        setForm={setForm}
        handleSubmit={handleSubmit}
        isEditing={!!form.id}
      />
    </div>
  );
}