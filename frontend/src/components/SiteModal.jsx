// SiteModal.js
import React, { useState, useEffect } from "react";

const DEFAULT_FORM = {
  id: null,
  name: "",
  domain: "",
  consumer_key: "",
  consumer_secret: "",
  is_active: true,
};

const SiteModal = ({ showModal, onClose, onSubmit, initialData }) => {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [error, setError] = useState(null);

  useEffect(() => {
    setForm(initialData || DEFAULT_FORM);
    setError(null);
  }, [initialData, showModal]);

  if (!showModal) return null;

  const handleChange = (field) => (e) => {
    const value =
      e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmitInternal = async (e) => {
    e.preventDefault();
    setError(null);

    try {
      await onSubmit(form);
      onClose(); // موفقیت‌آمیز: مودال بسته میشه
    } catch (err) {
      console.error("Site submission error:", err);
      setError(
        err.response?.data?.message ||
          "خطا در ذخیره اطلاعات سایت. لطفاً مقادیر را بررسی کنید."
      );
    }
  };

  const isEditing = form?.id !== null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md">
        <h2 className="text-xl font-bold mb-4 text-gray-800">
          {isEditing ? "ویرایش سایت" : "افزودن سایت جدید"}
        </h2>

        <form onSubmit={handleSubmitInternal} className="space-y-4">
          {/* نام سایت */}
          <div>
            <label className="block mb-1 text-sm font-medium text-gray-700">
              نام سایت <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={handleChange("name")}
              required
              className="w-full border border-gray-300 px-3 py-2 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              placeholder="مثال: فروشگاه من"
            />
          </div>

          {/* دامنه سایت */}
          <div>
            <label className="block mb-1 text-sm font-medium text-gray-700">
              آدرس سایت (URL) <span className="text-red-500">*</span>
            </label>
            <input
              type="url"
              value={form.domain}
              onChange={handleChange("domain")}
              required
              className="w-full border border-gray-300 px-3 py-2 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              placeholder="https://example.com"
            />
          </div>

          {/* کلید مشتری */}
          <div>
            <label className="block mb-1 text-sm font-medium text-gray-700">
              کلید مشتری (Consumer Key) <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              value={form.consumer_key}
              onChange={handleChange("consumer_key")}
              required
              className="w-full border border-gray-300 px-3 py-2 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              placeholder="ck_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            />
          </div>

          {/* کلید خصوصی */}
          <div>
            <label className="block mb-1 text-sm font-medium text-gray-700">
              کلید خصوصی (Consumer Secret){" "}
              <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              value={form.consumer_secret}
              onChange={handleChange("consumer_secret")}
              required
              className="w-full border border-gray-300 px-3 py-2 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              placeholder="cs_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            />
          </div>

          {/* فعال بودن سایت */}
          <div className="flex items-center">
            <input
              type="checkbox"
              id="is_active"
              checked={form.is_active}
              onChange={handleChange("is_active")}
              className="w-4 h-4 border-gray-300 text-blue-600 rounded focus:ring-blue-500"
            />
            <label htmlFor="is_active" className="ml-2 text-sm text-gray-700">
              سایت فعال باشد
            </label>
          </div>

          {/* خطا */}
          {error && <p className="text-sm text-red-500">{error}</p>}

          {/* دکمه‌ها */}
          <div className="flex justify-end gap-2 pt-4">
            <button
              type="button"
              onClick={() => {
                onClose();
                setError(null);
              }}
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 text-sm transition"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm transition"
            >
              {isEditing ? "ذخیره تغییرات" : "افزودن سایت"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SiteModal;
