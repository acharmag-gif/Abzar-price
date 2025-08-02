import React, { useEffect, useState } from "react";
import InputField from "./microComponnet/InputField";
import { X } from "lucide-react";
import axios from "../utils/axiosInstance";

export default function ProductEditModal({ product, onClose }) {
  const [formData, setFormData] = useState({
    name: "",
    regular_price: "",
    sale_price: "",
    stock_status: "instock",
    stock_quantity: "1",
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
        ? { stock_quantity: value === "outofstock" ? "0" : "1" }
        : {}),
    }));
  };

  const validateForm = () => {
    if (!formData.name) return setError("نام محصول الزامی است.");
    if (
      !formData.regular_price ||
      isNaN(parseFloat(formData.regular_price)) ||
      parseFloat(formData.regular_price) <= 0
    )
      return setError("قیمت اصلی باید یک عدد مثبت باشد.");
    if (
      formData.sale_price &&
      (isNaN(parseFloat(formData.sale_price)) ||
        parseFloat(formData.sale_price) < 0)
    )
      return setError("قیمت فروش باید یک عدد مثبت یا خالی باشد.");
    if (
      formData.stock_quantity &&
      (isNaN(parseInt(formData.stock_quantity)) ||
        parseInt(formData.stock_quantity) < 0)
    )
      return setError("تعداد موجودی باید عدد صحیح مثبت باشد.");
    return true;
  };

  const getCookie = (name) => {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(";").shift();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validateForm()) return;

    setLoading(true);

    try {
      const payload = {
        name: formData.name,
        regular_price: formData.regular_price.toString(),
        sale_price: formData.sale_price ? formData.sale_price.toString() : "",
        stock_status: formData.stock_status,
        stock_quantity:
          formData.stock_status === "outofstock"
            ? 0
            : parseInt(formData.stock_quantity) || 1,
        status: formData.status,
        woo_id: product.woo_id,
        site_id: product.site?.id || product.site || 1,
        type: product.type || "simple",
        sku: product.sku || "",
      };

      // تنظیم timeout برای جلوگیری از انتظار طولانی
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const response = await axios.put(
        `http://localhost:8000/api/products/${product.id}/update-sync/`,
        payload,
        {
          headers: {
            "Content-Type": "application/json",
          },
          signal: controller.signal,
          withCredentials: true,
        }
      );

      clearTimeout(timeoutId);

      console.log("Update successful:", response.data);
      onClose();
    } catch (err) {
      clearTimeout(timeoutId);
      console.error("Update error:", err);

      if (err.code === "ERR_NETWORK") {
        setError("خطا در ارتباط با سرور. لطفاً اتصال شبکه را بررسی کنید.");
      } else if (err.response) {
        if (err.response.status === 403) {
          setError("دسترسی غیرمجاز. لطفاً وارد سیستم شوید.");
        } else {
          setError(`خطای سرور: ${err.response.status}`);
        }
      } else if (err.code === "ECONNABORTED") {
        setError("زمان درخواست به پایان رسید. سرور پاسخ نمی‌دهد.");
      } else if (err.message.includes("ERR_EMPTY_RESPONSE")) {
        setError(
          "سرور پاسخ خالی ارسال کرده است. ممکن است سرور crash کرده باشد."
        );
      } else {
        setError("خطای ناشناخته رخ داده است.");
      }
    } finally {
      setLoading(false);
    }
  };

  if (!product) return null;

  return (
    <div
      id="modal-backdrop"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center"
      onClick={(e) => e.target.id === "modal-backdrop" && onClose()}
    >
      <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-lg animate-fade-in">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold">ویرایش محصول</h2>
          <button onClick={onClose} className="btn btn-sm btn-ghost">
            <X className="w-5 h-5" />
          </button>
        </div>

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
            <label className="block text-sm font-medium mb-1">موجودی</label>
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

          {error && (
            <div className="text-red-600 text-sm bg-red-100 p-2 rounded-md">
              {error}
            </div>
          )}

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
              className="btn btn-ghost"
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
