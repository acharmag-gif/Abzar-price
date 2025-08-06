import React, { useState, useEffect } from "react";
import PropTypes from "prop-types";

const DEFAULT_FORM = {
  id: null,
  name: "",
  domain: "",
  consumer_key: "",
  consumer_secret: "",
  is_active: true,
  is_reference: false,
};

const SiteModal = ({
  showModal,
  onClose,
  onSubmit,
  initialData,
  disableReferenceOption,
}) => {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [error, setError] = useState(null);

  // اعتبارسنجی URL
  const isValidUrl = (url) => {
    const pattern =
      /^(https?:\/\/)?([\w\d-]+\.)+[\w\d]{2,}(:\d+)?([\/-a-z\d%_.~+]*)*(\?[;&a-z\d%_.~+=-]*)?(#[-a-z\d_]*)?$/i;
    return pattern.test(url);
  };

  useEffect(() => {
    setForm({
      ...DEFAULT_FORM,
      ...initialData,
      is_active: initialData?.is_active ?? true,
      is_reference: initialData?.is_reference ?? false,
    });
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

    // اعتبارسنجی URL
    const isValidUrl = (url) => {
      const pattern =
        /^(https?:\/\/)?([\w\d-]+\.)+[\w\d]{2,}(:\d+)?([\/-a-z\d%_.~+]*)*(\?[;&a-z\d%_.~+=-]*)?(#[-a-z\d_]*)?$/i;
      return pattern.test(url);
    };

    if (!isValidUrl(form.domain)) {
      setError("لطفاً یک آدرس سایت معتبر (مثل https://example.com) وارد کنید.");
      return;
    }

    // هشدار برای غیرمرجع کردن
    if (initialData?.is_reference && !form.is_reference) {
      const confirm = window.confirm(
        "با غیرفعال کردن سایت مرجع، هیچ سایتی به عنوان مرجع باقی نخواهد ماند. ادامه می‌دهید؟"
      );
      if (!confirm) return;
    }

    try {
      await onSubmit(form);
      onClose();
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      role="dialog"
      aria-labelledby="modal-title"
      aria-modal="true"
    >
      <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md">
        <h2 id="modal-title" className="text-xl font-bold mb-4 text-gray-800">
          {isEditing ? "ویرایش سایت" : "افزودن سایت جدید"}
        </h2>

        <form onSubmit={handleSubmitInternal} className="space-y-4">
          {/* نام سایت */}
          <div>
            <label
              htmlFor="name"
              className="block mb-1 text-sm font-medium text-gray-700"
            >
              نام سایت <span className="text-red-500">*</span>
            </label>
            <input
              id="name"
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
            <label
              htmlFor="domain"
              className="block mb-1 text-sm font-medium text-gray-700"
            >
              آدرس سایت (URL) <span className="text-red-500">*</span>
            </label>
            <input
              id="domain"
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
            <label
              htmlFor="consumer_key"
              className="block mb-1 text-sm font-medium text-gray-700"
            >
              کلید مشتری (Consumer Key) <span className="text-red-500">*</span>
            </label>
            <input
              id="consumer_key"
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
            <label
              htmlFor="consumer_secret"
              className="block mb-1 text-sm font-medium text-gray-700"
            >
              کلید خصوصی (Consumer Secret){" "}
              <span className="text-red-500">*</span>
            </label>
            <input
              id="consumer_secret"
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

          {/* سایت مرجع */}
          <div className="flex items-center">
            <input
              type="checkbox"
              id="is_reference"
              checked={form.is_reference}
              onChange={handleChange("is_reference")}
              disabled={disableReferenceOption}
              className="w-4 h-4 border-gray-300 text-blue-600 rounded focus:ring-blue-500 disabled:opacity-50"
            />
            <label
              htmlFor="is_reference"
              className="ml-2 text-sm text-gray-700"
            >
              سایت مرجع باشد
            </label>
          </div>

          {/* خطا */}
          {error && (
            <p className="text-sm text-red-500" role="alert">
              {error}
            </p>
          )}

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

SiteModal.propTypes = {
  showModal: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
  initialData: PropTypes.shape({
    id: PropTypes.number,
    name: PropTypes.string,
    domain: PropTypes.string,
    consumer_key: PropTypes.string,
    consumer_secret: PropTypes.string,
    is_active: PropTypes.bool,
    is_reference: PropTypes.bool,
  }),
  disableReferenceOption: PropTypes.bool,
};

export default SiteModal;
