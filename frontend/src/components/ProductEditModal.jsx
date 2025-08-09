import React, { useEffect, useState, useRef, useCallback } from "react";
import InputField from "./microComponnet/InputField";
import { X } from "lucide-react";
import axios from "../utils/axiosInstance";

// مقایسه فرم
const areFormsEqual = (obj1, obj2) => JSON.stringify(obj1) === JSON.stringify(obj2);

// فرمت قیمت
const formatPrice = (price) => {
  if (price === null || price === undefined || price === "") return "";
  const numericPrice = parseFloat(price);
  if (isNaN(numericPrice)) return "";
  const formatted = numericPrice.toFixed(2).replace(/\.00$/, "");
  return formatted.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
};

// حذف فرمت قیمت
const unformatPrice = (formattedPrice) => formattedPrice?.toString().replace(/,/g, "") || "";

export default function ProductEditModal({ product, onClose, onUpdateSuccess }) {
  const initialData = useRef({});
  const [formData, setFormData] = useState({
    name: "",
    regular_price: "",
    sale_price: "",
    discount_percent: "",
    stock_status: "instock",
    stock_quantity: "",
    status: "publish",
    use_company_price: false,
  });
  const [companyPrice, setCompanyPrice] = useState(null); // قیمت شرکت که از API میاد
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loadingCompanyPrice, setLoadingCompanyPrice] = useState(false);
  const [companyPriceError, setCompanyPriceError] = useState("");

  // گرفتن قیمت شرکت با توجه به برند محصول
  useEffect(() => {
    if (!product?.brand) {
      setCompanyPrice(null);
      setCompanyPriceError("");
      return;
    }
    setLoadingCompanyPrice(true);
    setCompanyPriceError("");
    axios
      .get(`/company-price/${encodeURIComponent(product.brand)}`)
      .then((res) => {
        const price = res.data?.price;
        if (price !== null && price !== undefined && !isNaN(parseFloat(price))) {
          setCompanyPrice(parseFloat(price));
        } else {
          setCompanyPrice(null);
          setCompanyPriceError("قیمت شرکت برای این برند موجود نیست.");
        }
      })
      .catch(() => {
        setCompanyPrice(null);
        setCompanyPriceError("خطا در دریافت قیمت شرکت.");
      })
      .finally(() => setLoadingCompanyPrice(false));
  }, [product?.brand]);

  useEffect(() => {
    if (product) {
      const stockStatus = product.stock_status ?? "instock";
      const salePrice = product.sale_price ?? product.price ?? "";

      setFormData({
        name: product.name ?? "",
        regular_price: formatPrice(product.regular_price),
        sale_price: formatPrice(salePrice),
        discount_percent: "",
        stock_status: stockStatus,
        stock_quantity: stockStatus === "outofstock" ? "0" : (product.stock_quantity?.toString() ?? "1"),
        status: product.status ?? "publish",
        use_company_price: false,
      });
      initialData.current = {
        name: product.name ?? "",
        regular_price: formatPrice(product.regular_price),
        sale_price: formatPrice(salePrice),
        discount_percent: "",
        stock_status: stockStatus,
        stock_quantity: stockStatus === "outofstock" ? "0" : (product.stock_quantity?.toString() ?? "1"),
        status: product.status ?? "publish",
        use_company_price: false,
      };
    }
  }, [product]);

  // تغییر هندلر
  const handleChange = useCallback(
    (e) => {
      const { name, value, type, checked } = e.target;
      let newValue = type === "checkbox" ? checked : value;

      // فقط وقتی شرکت استفاده نمیشه اجازه تغییر قیمت بدیم
      if (!formData.use_company_price) {
        if (name === "regular_price" || name === "sale_price") {
          const unformatted = unformatPrice(newValue);
          const numeric = parseFloat(unformatted);
          if (!isNaN(numeric) || unformatted === "") {
            newValue = formatPrice(unformatted);
          }
        }
        if (name === "discount_percent") {
          const percent = parseFloat(value);
          if (!isNaN(percent) && percent >= 0 && percent <= 100) {
            const regPrice = parseFloat(unformatPrice(formData.regular_price));
            if (!isNaN(regPrice)) {
              const newSalePrice = regPrice - (regPrice * percent) / 100;
              setFormData((prev) => ({
                ...prev,
                discount_percent: value,
                sale_price: formatPrice(newSalePrice),
              }));
              return;
            }
          } else {
            setFormData((prev) => ({
              ...prev,
              discount_percent: value,
              sale_price: "",
            }));
            return;
          }
        }
      }

      setFormData((prev) => {
        const newState = { ...prev, [name]: newValue };
        if (name === "stock_status") {
          newState.stock_quantity = newValue === "outofstock" ? "0" : "1";
        }

        // وقتی use_company_price تغییر میکنه، قیمت عادی رو آپدیت کن
        if (name === "use_company_price") {
          if (newValue) {
            if (companyPrice !== null) {
              newState.regular_price = formatPrice(companyPrice);
              // وقتی از قیمت شرکت استفاده میشه، قیمت فروش و درصد تخفیف غیر فعال و پاک بشه
              newState.sale_price = "";
              newState.discount_percent = "";
            } else {
              // اگر قیمت شرکت نیست ولی کاربر زد، بهش خطا نشون بده
              setError("قیمت شرکت برای این برند موجود نیست.");
            }
          } else {
            // برگشت به قیمت عادی محصول
            newState.regular_price = formatPrice(product.regular_price);
          }
        }
        return newState;
      });
    },
    [formData.use_company_price, companyPrice, product.regular_price]
  );

  // ولیدیشن
  const validateForm = useCallback(() => {
    setError("");
    const hasChanged = !areFormsEqual(formData, initialData.current);
    if (!hasChanged) {
      setError("هیچ تغییری در فرم اعمال نشده است.");
      return false;
    }
    if (!formData.use_company_price) {
      const regPrice = parseFloat(unformatPrice(formData.regular_price));
      if (isNaN(regPrice) || regPrice <= 0) {
        setError("قیمت اصلی باید یک عدد مثبت باشد.");
        return false;
      }
      const salePrice = parseFloat(unformatPrice(formData.sale_price));
      if (formData.sale_price && (isNaN(salePrice) || salePrice < 0)) {
        setError("قیمت فروش باید مثبت یا خالی باشد.");
        return false;
      }
      if (salePrice > regPrice) {
        setError("قیمت فروش نمی‌تواند بیشتر از قیمت اصلی باشد.");
        return false;
      }
    }
    if (formData.stock_status === "instock" && (!formData.stock_quantity || parseInt(formData.stock_quantity) < 1)) {
      setError("تعداد موجودی باید حداقل 1 باشد.");
      return false;
    }
    return true;
  }, [formData]);

  // سابمیت
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validateForm()) return;
    setLoading(true);
    try {
      const payload = {};
      for (const key in formData) {
        if (formData[key] !== initialData.current[key]) {
          let value = formData[key];
          if (["regular_price", "sale_price"].includes(key)) {
            value = parseFloat(unformatPrice(value));
          } else if (key === "stock_quantity") {
            value = parseInt(value, 10);
          }
          payload[key] = value;
        }
      }
      payload.woo_id = product.woo_id;
      payload.site_id = product.site?.id || product.site;
      await axios.put(`/products/update-sync/`, payload);
      onUpdateSuccess?.();
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || "خطا در به‌روزرسانی");
    } finally {
      setLoading(false);
    }
  };

  if (!product) return null;

  return (
    <div
      id="modal-backdrop"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={(e) => e.target.id === "modal-backdrop" && onClose()}
    >
      <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-lg space-y-6">
        {/* هدر */}
        <div className="flex justify-between items-center border-b pb-3">
          <h2 className="text-xl font-bold">ویرایش محصول</h2>
          <button onClick={onClose}>
            <X className="w-6 h-6 text-gray-500 hover:text-gray-800" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <InputField label="نام محصول" name="name" value={formData.name} disabled />
          
          <InputField
            label="قیمت عادی"
            name="regular_price"
            value={formData.regular_price}
            onChange={handleChange}
            disabled={formData.use_company_price}
          />
          {loadingCompanyPrice && <div className="text-xs text-gray-500">در حال دریافت قیمت شرکت...</div>}
          {companyPriceError && <div className="text-xs text-red-500">{companyPriceError}</div>}

          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="use_company_price"
              checked={formData.use_company_price}
              onChange={handleChange}
              disabled={loadingCompanyPrice || companyPrice === null}
            />
            <span>خواندن قیمت از لیست شرکت</span>
          </label>

          {!formData.use_company_price && (
            <>
              <InputField
                label="درصد تخفیف (%)"
                name="discount_percent"
                value={formData.discount_percent}
                onChange={handleChange}
                type="number"
                min="0"
                max="100"
              />
              <InputField
                label="قیمت فروش"
                name="sale_price"
                value={formData.sale_price}
                onChange={handleChange}
              />
            </>
          )}

          {/* تاگل موجودی */}
          <div className="flex items-center gap-3">
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                className="sr-only peer"
                name="stock_status"
                checked={formData.stock_status === "instock"}
                onChange={(e) =>
                  handleChange({
                    target: {
                      name: "stock_status",
                      value: e.target.checked ? "instock" : "outofstock",
                    },
                  })
                }
              />
              <div className="w-11 h-6 bg-gray-300 peer-checked:bg-green-500 rounded-full peer transition-all"></div>
              <span className="ml-2">
                {formData.stock_status === "instock" ? "موجود" : "ناموجود"}
              </span>
            </label>
          </div>

          {formData.stock_status === "instock" && (
            <InputField
              label="تعداد موجودی"
              name="stock_quantity"
              type="number"
              value={formData.stock_quantity}
              onChange={handleChange}
            />
          )}

          {error && <div className="bg-red-100 text-red-700 p-3 rounded">{error}</div>}

          <div className="flex justify-end gap-3">
            <button
              type="submit"
              className={`px-5 py-2 rounded-lg text-white ${
                loading ? "bg-blue-400" : "bg-blue-600 hover:bg-blue-700"
              }`}
              disabled={loading}
            >
              {loading ? "در حال ذخیره..." : "ذخیره تغییرات"}
            </button>
            <button
              type="button"
              className="px-5 py-2 rounded-lg border"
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
