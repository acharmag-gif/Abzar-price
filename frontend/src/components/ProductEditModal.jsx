import React, { useEffect, useState, useRef, useCallback } from "react";
import InputField from "./microComponnet/InputField";
import { X } from "lucide-react";
import axios from "../utils/axiosInstance";

// تابع کمکی برای مقایسه آبجکت‌ها
const areFormsEqual = (obj1, obj2) => {
  return JSON.stringify(obj1) === JSON.stringify(obj2);
};

// تابع کمکی برای فرمت‌دهی قیمت
const formatPrice = (price) => {
  if (price === null || price === undefined || price === "") return "";
  const numericPrice = parseFloat(price);
  if (isNaN(numericPrice)) return "";
  
  // تبدیل به رشته و حذف اعشار .00
  const formatted = numericPrice.toFixed(2).replace(/\.00$/, "");
  return formatted.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
};

// تابع کمکی برای حذف فرمت‌دهی قیمت
const unformatPrice = (formattedPrice) => {
  if (!formattedPrice) return "";
  return formattedPrice.toString().replace(/,/g, "");
};

export default function ProductEditModal({ product, onClose, onUpdateSuccess }) {
  const initialData = useRef({});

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
      const stockStatus = product.stock_status ?? "instock";
      const salePrice = product.sale_price ?? product.price ?? "";
      
      const newFormData = {
        name: product.name ?? "",
        regular_price: formatPrice(product.regular_price),
        sale_price: formatPrice(salePrice),
        stock_status: stockStatus,
        stock_quantity: stockStatus === "outofstock" ? "0" : (product.stock_quantity?.toString() ?? "1"),
        status: product.status ?? "publish",
      };
      
      setFormData(newFormData);
      initialData.current = newFormData;
    }
  }, [product]);

  const handleChange = useCallback((e) => {
    const { name, value } = e.target;
    let newValue = value;

    // فرمت‌دهی خودکار برای قیمت‌ها
    if (name === "regular_price" || name === "sale_price") {
      const unformattedValue = unformatPrice(newValue);
      const numericValue = parseFloat(unformattedValue);
      if (!isNaN(numericValue) || unformattedValue === "") {
        newValue = formatPrice(unformattedValue);
      }
    }

    setFormData(prev => {
      const newState = { ...prev, [name]: newValue };
      if (name === "stock_status") {
        newState.stock_quantity = value === "outofstock" ? "0" : "1";
      }
      return newState;
    });
  }, []);

  const validateForm = useCallback(() => {
    const hasChanged = !areFormsEqual(formData, initialData.current);
    if (!hasChanged) {
      setError("هیچ تغییری در فرم اعمال نشده است.");
      return false;
    }

    const unformattedRegPrice = unformatPrice(formData.regular_price);
    const regPrice = parseFloat(unformattedRegPrice);
    if (isNaN(regPrice) || regPrice <= 0) {
      setError("قیمت اصلی باید یک عدد مثبت باشد.");
      return false;
    }

    const unformattedSalePrice = unformatPrice(formData.sale_price);
    const salePrice = parseFloat(unformattedSalePrice);
    if (unformattedSalePrice !== "" && (isNaN(salePrice) || salePrice < 0)) {
      setError("قیمت فروش باید یک عدد مثبت یا خالی باشد.");
      return false;
    }
    
    if (salePrice > regPrice) {
      setError("قیمت فروش نمی‌تواند بیشتر از قیمت اصلی باشد.");
      return false;
    }

    if (formData.stock_status === "instock" && (!formData.stock_quantity || parseInt(formData.stock_quantity) < 1)) {
      setError("تعداد موجودی باید حداقل 1 باشد.");
      return false;
    }

    return true;
  }, [formData, initialData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validateForm()) return;
    
    setLoading(true);
    const controller = new AbortController();
    let timeoutId;

    try {
      const payload = {};
      for (const key in formData) {
        if (formData[key] !== initialData.current[key]) {
          let value = formData[key];
          if (key === "regular_price" || key === "sale_price") {
            value = parseFloat(unformatPrice(value));
          } else if (key === "stock_quantity") {
            value = parseInt(value, 10);
          }
          if (value !== "" && !isNaN(value)) {
            payload[key] = value;
          } else if (value === "") {
            payload[key] = null;
          } else {
             payload[key] = value;
          }
        }
      }

      if (Object.keys(payload).length === 0) {
        setLoading(false);
        setError("هیچ تغییری برای ذخیره وجود ندارد.");
        return;
      }

      payload.woo_id = product.woo_id;
      payload.site_id = product.site?.id || product.site;

      timeoutId = setTimeout(() => controller.abort(), 10000);

      await axios.put(`/products/update-sync/`, payload, { signal: controller.signal });

      clearTimeout(timeoutId);
      
      if (onUpdateSuccess) {
        onUpdateSuccess();
      }
      onClose();
    } catch (err) {
      clearTimeout(timeoutId);
      console.error("Update error:", err);
      const responseData = err.response?.data;
      if (responseData) {
        if (responseData.detail) {
          setError(responseData.detail);
        } else if (typeof responseData === 'object') {
          const errorMessages = Object.keys(responseData).map(key => {
            const messages = Array.isArray(responseData[key]) ? responseData[key].join(", ") : responseData[key];
            return `${key}: ${messages}`;
          }).join(" | ");
          setError(errorMessages);
        } else {
          setError(responseData.message || responseData.failed || "خطایی در به‌روزرسانی رخ داده است.");
        }
      } else if (err.name === "AbortError") {
        setError("زمان درخواست به پایان رسید. سرور پاسخ نمی‌دهد.");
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
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 transition-opacity duration-300"
      onClick={(e) => e.target.id === "modal-backdrop" && onClose()}
    >
      <div className="bg-white rounded-3xl shadow-2xl p-8 w-full max-w-xl max-h-[90vh] overflow-y-auto animate-fade-in transform transition-transform duration-300 scale-95">
        <div className="flex justify-between items-center mb-6 border-b pb-4">
          <h2 className="text-2xl font-bold text-gray-800">ویرایش محصول</h2>
          <button onClick={onClose} className="btn btn-sm btn-ghost p-1 rounded-full text-gray-500 hover:text-gray-900 transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <InputField
            label="نام محصول"
            name="name"
            value={formData.name}
            disabled
          />
          <InputField
            label="قیمت عادی (تومان)"
            name="regular_price"
            value={formData.regular_price}
            onChange={handleChange}
          />
          <InputField
            label="قیمت فروش (تومان)"
            name="sale_price"
            value={formData.sale_price}
            onChange={handleChange}
          />

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">موجودی</label>
            <select
              name="stock_status"
              value={formData.stock_status}
              onChange={handleChange}
              className="select select-bordered w-full rounded-xl"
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
            type="number"
          />

          {error && (
            <div className="bg-red-100 text-red-700 p-4 rounded-xl text-sm leading-relaxed">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4">
            <button
              type="submit"
              className={`btn btn-primary px-6 py-2 rounded-xl font-semibold transition-colors relative overflow-hidden ${loading ? "bg-blue-400 text-white cursor-not-allowed" : "bg-blue-600 text-white hover:bg-blue-700"}`}
              disabled={loading}
            >
                <span className={`${loading ? 'invisible' : 'visible'}`}>ذخیره تغییرات</span>
                {loading && (
                    <span className="loading-spinner absolute inset-0 flex items-center justify-center">
                        <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                    </span>
                )}
            </button>
            <button
              type="button"
              className="btn btn-ghost px-6 py-2 rounded-xl font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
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