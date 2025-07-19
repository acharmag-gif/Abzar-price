import React, { useState, useEffect } from "react";
import axios from "axios";

export default function ProductEditModal({ product, onClose }) {
  const [formData, setFormData] = useState({
    name: "",
    price: "",
    regular_price: "",
    stock_status: "instock",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (product) {
      setFormData({
        name: product.name || "",
        price: product.price || "",
        regular_price: product.regular_price || "",
        stock_status: product.stock_status || "instock",
      });
      setError("");
    }
  }, [product]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await axios.patch(
        `http://localhost:8000/api/products-update/${product.id}/`,
        formData
      );
      onClose();
    } catch (err) {
      console.error(err);
      setError("خطا در ذخیره تغییرات");
    } finally {
      setSaving(false);
    }
  };

  const handleBackdropClick = (e) => {
    if (e.target.id === "modal-backdrop") onClose();
  };

  if (!product) return null;

  return (
    <div
      id="modal-backdrop"
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
      onClick={handleBackdropClick}
    >
      <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-lg transform transition-all duration-300 ease-out scale-95 opacity-100">
        <h2 className="text-lg font-semibold mb-4">ویرایش محصول</h2>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            name="name"
            value={formData.name}
            onChange={handleChange}
            className="input input-bordered w-full"
            placeholder="نام محصول"
            disabled
          />
          <input
            type="number"
            name="price"
            value={formData.price}
            onChange={handleChange}
            className="input input-bordered w-full"
            placeholder="قیمت فروش"
          />
          <input
            type="number"
            name="regular_price"
            value={formData.regular_price}
            onChange={handleChange}
            className="input input-bordered w-full"
            placeholder="قیمت لیست"
          />
          <select
            name="stock_status"
            value={formData.stock_status}
            onChange={handleChange}
            className="select select-bordered w-full"
          >
            <option value="instock">موجود</option>
            <option value="outofstock">ناموجود</option>
          </select>

          {error && <p className="text-red-500 text-sm">{error}</p>}

          <div className="flex justify-end gap-2 pt-4">
            <button
              type="submit"
              className={`btn btn-primary ${saving ? "loading" : ""}`}
              disabled={saving}
            >
              ذخیره
            </button>
            <button type="button" className="btn" onClick={onClose}>
              انصراف
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
