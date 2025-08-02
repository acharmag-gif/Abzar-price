import React from "react";

const SiteModal = ({
  showModal,
  setShowModal,
  form,
  setForm,
  handleSubmit,
  isEditing,
}) => {
  if (!showModal) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/30 z-50">
      <div className="bg-white p-6 rounded shadow-md w-full max-w-md">
        <h2 className="text-lg font-semibold mb-4">
          {isEditing ? "ویرایش سایت" : "افزودن سایت جدید"}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* فیلد نام سایت */}
          <div>
            <label className="block mb-1 text-sm font-medium">نام سایت</label>
            <input
              type="text"
              className="w-full border px-3 py-2 rounded text-sm"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              placeholder="مثال: فروشگاه من"
            />
          </div>

          {/* فیلد دامنه */}
          <div>
            <label className="block mb-1 text-sm font-medium">آدرس سایت (URL)</label>
            <input
              type="url"
              className="w-full border px-3 py-2 rounded text-sm"
              value={form.domain}
              onChange={(e) => setForm({ ...form, domain: e.target.value })}
              required
              placeholder="https://example.com"
            />
          </div>

          {/* فیلد کلید مشتری (Consumer Key) */}
          <div>
            <label className="block mb-1 text-sm font-medium">
              کلید مشتری (Consumer Key)
              <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              className="w-full border px-3 py-2 rounded text-sm"
              value={form.consumer_key}
              onChange={(e) => setForm({ ...form, consumer_key: e.target.value })}
              required
              placeholder="ck_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            />
          </div>

          {/* فیلد کلید خصوصی (Consumer Secret) */}
          <div>
            <label className="block mb-1 text-sm font-medium">
              کلید خصوصی (Consumer Secret)
              <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              className="w-full border px-3 py-2 rounded text-sm"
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
              checked={form.is_active || true}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="is_active" className="mr-2 text-sm text-gray-700">
              سایت فعال باشد
            </label>
          </div>

          {/* دکمه‌های اقدام */}
          <div className="flex justify-end gap-2 pt-4">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 transition text-sm"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition text-sm"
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