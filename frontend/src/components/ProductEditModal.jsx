import React, { useEffect, useState } from "react";
import axios from "axios";
import InputField from "./InputField.JSX";

export default function ProductEditModal({ product, onClose }) {
  const [formData, setFormData] = useState({
    name: "",
    price: "",
    regular_price: "",
    stock_status: "instock",
    stock_quantity: "",
    status: "publish",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (product) {
      console.log("Received product object:", product); // ← اضافه کن
      const initialForm = {
        name: product.name || "",
        price: product.price !== null ? product.price.toString() : "",
        regular_price:
          product.regular_price !== null
            ? product.regular_price.toString()
            : "",
        stock_status: product.stock_status || "instock",
        stock_quantity:
          product.stock_quantity !== null
            ? product.stock_quantity.toString()
            : "",
        status: product.status || "publish",
      };
      console.log("Initialized formData:", initialForm); // ← اضافه کن
      setFormData(initialForm);
    }
  }, [product]);

  const handleChange = (e) => {
    const { name, value ,  } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
      ...(name === "stock_status" &&
        value === "outofstock" && { stock_quantity: "0" }),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const payload = {
        name: formData.name,
        price: parseInt(formData.price) || 0,
        regular_price: parseInt(formData.regular_price) || 0,
        stock_status: formData.stock_status,
        stock_quantity:
          formData.stock_status === "outofstock"
            ? 0
            : parseInt(formData.stock_quantity) || 0,
        status: formData.status,
      };

      await axios.put(
        `http://localhost:8000/api/products-update/${product.id}/`,
        payload,
        {
          headers: { "Content-Type": "application/json" },
        }
      );

      await axios.put(
        `http://localhost:8000/api/sync-woocommerce-products/${product.id}/`
      );

      onClose();
    } catch (err) {
      const serverError = err.response?.data || err.message;
      console.error("API error:", serverError);
      setError("خطا در ذخیره‌سازی محصول: " + JSON.stringify(serverError));
    } finally {
      setLoading(false);
    }
  };

  if (!product) return null;

  return (
    <div
      id="modal-backdrop"
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
      onClick={(e) => e.target.id === "modal-backdrop" && onClose()}
    >
      <div className="bg-white p-6 rounded-xl w-full max-w-md shadow-lg">
        <h2 className="text-lg font-semibold mb-4">ویرایش محصول</h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <InputField
            label="نام محصول"
            name="name"
            value={formData.name}
            disabled
          />
          <InputField
            label="قیمت فروش"
            name="price"
            value={formData.price}
            onChange={handleChange}
          />
          <InputField
            label="قیمت لیست"
            name="regular_price"
            value={formData.regular_price}
            onChange={handleChange}
          />
          <div>
            <label className="block text-sm font-medium mb-1">
              وضعیت موجودی
            </label>
            <select
              name="stock_status"
              value={formData.stock_status}
              onChange={handleChange}
              className="select select-bordered w-full"
            >
              <option value="instock">موجود</option>
              <option value="outofstock">ناموجود</option>
            </select>
          </div>
          <InputField
            label="تعداد موجودی"
            name="stock_quantity"
            value={formData.stock_quantity}
            onChange={handleChange}
            disabled={formData.stock_status === "outofstock"}
          />
          {error && <div className="text-red-500 text-sm">{error}</div>}
          <div className="flex justify-end gap-2 pt-4">
            <button
              type="submit"
              className={`btn btn-primary ${loading && "loading"}`}
            >
              {loading ? "در حال ذخیره..." : "ذخیره"}
            </button>
            <button
              type="button"
              className="btn"
              onClick={onClose}
              disabled={loading}
            >
              انصراف
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
