import React, { useState, useEffect } from "react";

export default function SelectorConfigModal({
  showModal,
  onClose,
  onSubmit,
  initialData,
}) {
  const [form, setForm] = useState(initialData || {});

  useEffect(() => {
    setForm(initialData || {});
  }, [initialData]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(form);
  };

  if (!showModal) return null;

  return (
    <div className="modal modal-open">
      <div className="modal-box w-11/12 max-w-2xl">
        <h3 className="font-bold text-lg text-gray-900">
          {form.id ? "ویرایش سلکتور" : "افزودن سلکتور جدید"}
        </h3>
        <form onSubmit={handleSubmit}>
          <div className="py-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="mb-4">
                <label className="block text-gray-700 font-bold mb-2">
                  نام فروشگاه
                </label>
                <input
                  type="text"
                  name="shop_name"
                  value={form.shop_name || ""}
                  onChange={handleChange}
                  className="input input-bordered w-full"
                  required
                />
              </div>
              <div className="mb-4">
                <label className="block text-gray-700 font-bold mb-2">
                  الگوی URL
                </label>
                <input
                  type="text"
                  name="url_pattern"
                  value={form.url_pattern || ""}
                  onChange={handleChange}
                  className="input input-bordered w-full"
                  required
                />
              </div>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="mb-4">
                <label className="block text-gray-700 font-bold mb-2">
                  سلکتور عنوان
                </label>
                <input
                  type="text"
                  name="title_selector"
                  value={form.title_selector || ""}
                  onChange={handleChange}
                  className="input input-bordered w-full"
                  required
                />
              </div>
              <div className="mb-4">
                <label className="block text-gray-700 font-bold mb-2">
                  سلکتور قیمت اصلی
                </label>
                <input
                  type="text"
                  name="price_selector"
                  value={form.price_selector || ""}
                  onChange={handleChange}
                  className="input input-bordered w-full"
                  required
                />
              </div>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="mb-4 col-span-2">
                <label className="block text-gray-700 font-bold mb-2">
                  سلکتور قیمت تخفیف
                </label>
                <input
                  type="text"
                  name="sale_price_selector"
                  value={form.sale_price_selector || ""}
                  onChange={handleChange}
                  className="input input-bordered w-full"
                />
              </div>
            </div>
          </div>
          <div className="modal-action">
            <button type="button" className="btn btn-neutral" onClick={onClose}>
              انصراف
            </button>
            <button type="submit" className="btn btn-primary">
              {form.id ? "به‌روزرسانی" : "ذخیره"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}