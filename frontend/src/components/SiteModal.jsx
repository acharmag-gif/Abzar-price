import React, { useState } from "react";

const SiteModal = ({
  showModal,
  setShowModal,
  form,
  setForm,
  handleSubmit,
  isEditing,
}) => {
  const [error, setError] = useState(null);

  if (!showModal) return null;

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(null); // ریست خطاها قبل از ارسال
    try {
      await handleSubmit(e); // فراخوانی تابع handleSubmit از props
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "خطا در ذخیره اطلاعات سایت. لطفاً مقادیر را بررسی کنید."
      );
    }
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/50 z-50">
      <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md">
        <h2 className="text-xl font-bold mb-4 text-gray-800">
          {isEditing ? "ویرایش سایت" : "افزودن سایت جدید"}
        </h2>
        <form onSubmit={onSubmit} className="space-y-4">
          {/* فیلد نام سایت */}
          <div>
            <label className="block mb-1 text-sm font-medium text-gray-700">
              نام سایت <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              className="w-full border border-gray-300 px-3 py-2 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              placeholder="مثال: فروشگاه من"
            />
          </div>

          {/* فیلد دامنه */}
          <div>
            <label className="block mb-1 text-sm font-medium text-gray-700">
              آدرس سایت (URL) <span className="text-red-500">*</span>
            </label>
            <input
              type="url"
              className="w-full border border-gray-300 px-3 py-2 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.domain}
              onChange={(e) => setForm({ ...form, domain: e.target.value })}
              required
              placeholder="https://example.com"
            />
          </div>

          {/* فیلد کلید مشتری */}
          <div>
            <label className="block mb-1 text-sm font-medium text-gray-700">
              کلید مشتری (Consumer Key) <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              className="w-full border border-gray-300 px-3 py-2 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.consumer_key}
              onChange={(e) => setForm({ ...form, consumer_key: e.target.value })}
              required
              placeholder="ck_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            />
          </div>

          {/* فیلد کلید خصوصی */}
          <div>
            <label className="block mb-1 text-sm font-medium text-gray-700">
              کلید خصوصی (Consumer Secret) <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              className="w-full border border-gray-300 px-3 py-2 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.consumer_secret}
              onChange={(e) => setForm({ ...form, consumer_secret: e.target.value })}
              required
              placeholder="cs_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            />
          </div>

          {/* وضعیت فعال/غیرفعال */}
          <div className="flex items-center">
            <input
              type="checkbox"
              id="is_active"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="is_active" className="ml-2 text-sm text-gray-700">
              سایت فعال باشد
            </label>
          </div>

          {/* نمایش خطا */}
          {error && <p className="text-red-500 text-sm">{error}</p>}

          {/* دکمه‌های اقدام */}
          <div className="flex justify-end gap-2 pt-4">
            <button
              type="button"
              onClick={() => {
                setShowModal(false);
                setError(null); // ریست خطا هنگام بستن
              }}
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 transition text-sm"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition text-sm"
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