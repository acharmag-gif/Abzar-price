import React, { useEffect, useState } from "react";
import axios from "axios";
import InputField from "./microComponnet/InputField";

export default function ProductEditModal({ product, onClose }) {
  const [formData, setFormData] = useState({
    name: "",
    regular_price: "",
    sale_price: "",
    stock_status: "instock",
    stock_quantity: "",
    status: "publish",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (product) {
      const stockStatus = product.stock_status || "instock";
      setFormData({
        name: product.name || "",
        regular_price:
          product.regular_price !== null && product.regular_price !== undefined
            ? product.regular_price.toString()
            : "",
        sale_price:
          product.sale_price !== null && product.sale_price !== undefined
            ? product.sale_price.toString()
            : product.price?.toString() || "",
        stock_status: stockStatus,
        stock_quantity:
          stockStatus === "outofstock"
            ? "0"
            : product.stock_quantity?.toString() || "1",
        status: product.status || "publish",
      });
    }
  }, [product]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
      ...(name === "stock_status"
        ? {
            stock_quantity: value === "outofstock" ? "0" : "1",
          }
        : {}),
    }));
  };

  const validateForm = () => {
    if (!formData.name) {
      setError("نام محصول الزامی است.");
      return false;
    }
    if (
      !formData.regular_price ||
      isNaN(parseFloat(formData.regular_price)) ||
      parseFloat(formData.regular_price) < 0
    ) {
      setError("قیمت اصلی باید یک عدد مثبت باشد.");
      return false;
    }
    if (
      formData.sale_price &&
      (isNaN(parseFloat(formData.sale_price)) ||
        parseFloat(formData.sale_price) < 0)
    ) {
      setError("قیمت فروش باید یک عدد مثبت یا خالی باشد.");
      return false;
    }
    if (
      formData.stock_quantity &&
      (isNaN(parseInt(formData.stock_quantity)) ||
        parseInt(formData.stock_quantity) < 0)
    ) {
      setError("تعداد موجودی باید یک عدد صحیح مثبت یا خالی باشد.");
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setLoading(true);
    setError("");

    try {
      const form = new FormData();
      form.append("name", formData.name);
      form.append("regular_price", formData.regular_price);
      form.append("sale_price", formData.sale_price || "");
      form.append("stock_status", formData.stock_status);
      form.append(
        "stock_quantity",
        formData.stock_status === "outofstock"
          ? "0"
          : formData.stock_quantity || "0"
      );
      form.append("status", formData.status);

      await axios.put(
        `http://localhost:8000/api/products/${product.id}/update-sync/`,
        form,
        {
          headers: { Authorization: "Bearer your_token_here" },
        }
      );
      onClose();
    } catch (err) {
      setError(
        "خطا در ذخیره‌سازی محصول: " + (err.response?.data || err.message)
      );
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
            label="قیمت عادی"
            name="regular_price"
            value={formData.regular_price}
            onChange={handleChange}
          />
          <InputField
            label="قیمت فروش"
            name="sale_price"
            value={formData.sale_price}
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
              className={`btn btn-primary ${loading ? "loading" : ""}`}
              disabled={loading}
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
