import React, { useState, useEffect, useCallback } from "react";
import axios from "../utils/axiosInstance";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import ProductTable from "../components/ProductTable";
import SelectorConfigModal from "../components/SelectorConfigModal";
import { Plus } from "lucide-react";

const initialFormState = {
  id: null,
  url_pattern: "",
  title_selector: "",
  price_selector: "",
  sale_price_selector: "",
};

export default function SelectorConfigPage() {
  const [selectorConfigs, setSelectorConfigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [modalForm, setModalForm] = useState(initialFormState);

  const fetchSelectorConfigs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get("/selector/configs/");
      setSelectorConfigs(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      console.error("خطا در دریافت سلکتورها:", error);
      toast.error("خطا در دریافت لیست سلکتورها");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCreateNew = useCallback(() => {
    setModalForm(initialFormState);
    setShowModal(true);
  }, []);

  const handleEdit = useCallback((config) => {
    setModalForm(config);
    setShowModal(true);
  }, []);

  const handleSubmit = async (form) => {
    try {
      if (form.id) {
        await axios.put(`/selector/configs/${form.id}/`, form);
        toast.success("سلکتور با موفقیت به‌روزرسانی شد!");
      } else {
        await axios.post("/selector/configs/", form);
        toast.success("سلکتور با موفقیت ایجاد شد!");
      }
      setShowModal(false);
      fetchSelectorConfigs();
    } catch (error) {
      console.error("خطا در ذخیره سلکتور:", error);
      const msg =
        error.response?.data?.detail ||
        "خطا در ذخیره اطلاعات. لطفاً مقادیر را بررسی کنید.";
      toast.error(msg);
    }
  };

  const handleDelete = async (configId) => {
    if (window.confirm("آیا از حذف این سلکتور مطمئن هستید؟")) {
      try {
        await axios.delete(`/selector/configs/${configId}/`);
        toast.success("سلکتور با موفقیت حذف شد.");
        fetchSelectorConfigs();
      } catch (error) {
        console.error("خطا در حذف سلکتور:", error);
        toast.error("خطا در حذف سلکتور");
      }
    }
  };

  useEffect(() => {
    fetchSelectorConfigs();
  }, [fetchSelectorConfigs]);

  const columns = [
    {
      header: "الگوی URL",
      accessor: "url_pattern",
      render: (row) => (
        <span
          className="block max-w-xs truncate text-sm"
          title={row.url_pattern}
        >
          {row.url_pattern}
        </span>
      ),
    },
    {
      header: "سلکتور عنوان",
      accessor: "title_selector",
      render: (row) => (
        <span
          className="block max-w-xs truncate text-sm"
          title={row.title_selector}
        >
          {row.title_selector}
        </span>
      ),
    },
    {
      header: "سلکتور قیمت اصلی",
      accessor: "price_selector",
      render: (row) => (
        <span
          className="block max-w-xs truncate text-sm"
          title={row.price_selector}
        >
          {row.price_selector}
        </span>
      ),
    },
    {
      header: "سلکتور قیمت تخفیف",
      accessor: "sale_price_selector",
      render: (row) => (
        <span
          className="block max-w-xs truncate text-sm"
          title={row.sale_price_selector}
        >
          {row.sale_price_selector}
        </span>
      ),
    },
    {
      header: "عملیات",
      render: (config) => (
        <div className="flex gap-2 justify-center">
          <button
            onClick={() => handleEdit(config)}
            className="px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
          >
            ویرایش
          </button>
          <button
            onClick={() => handleDelete(config.id)}
            className="px-3 py-1 bg-red-500 text-white rounded hover:bg-red-600 text-sm"
          >
            حذف
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="p-6">
      <ToastContainer position="bottom-left" />
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-800">
            مدیریت سلکتورهای وب‌اسکرپینگ
          </h1>
          <button
            onClick={handleCreateNew}
            className="btn btn-primary flex items-center gap-2"
          >
            <Plus className="h-5 w-5" />
            افزودن سلکتور جدید
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <span className="loading loading-spinner loading-lg text-primary" />
          </div>
        ) : (
          <div className="bg-white rounded-2xl shadow overflow-hidden">
            <ProductTable
              products={selectorConfigs}
              columns={columns}
              emptyMessage="هیچ سلکتوری ثبت نشده است."
            />
          </div>
        )}

        {showModal && (
          <SelectorConfigModal
            showModal={showModal}
            onClose={() => setShowModal(false)}
            onSubmit={handleSubmit}
            initialData={modalForm || initialFormState}
          />
        )}
      </div>
    </div>
  );
}
