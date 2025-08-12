import React, { useEffect, useState, useRef, useCallback } from "react";
import InputField from "./microComponnet/InputField";
import { X, Percent, Tag } from "lucide-react";
import axios from "../utils/axiosInstance";

/* ----------------------------- helpers ----------------------------- */

// فقط رشته‌ی عددی صحیح خروجی بده
export function formatPrice(price) {
  if (price === undefined || price === null || isNaN(price)) return "";
  const n = Number(price);
  if (isNaN(n)) return "";
  return String(Math.round(n));
}

// حذف جداکننده‌ها از رشته‌ی قیمت
const unformatPrice = (str) => str?.toString().replace(/,/g, "") || "";

// پارس به عدد صحیح امن (خروجی NaN نمیده)
const toInt = (val) => {
  const n = parseFloat(unformatPrice(val));
  if (isNaN(n)) return 0;
  return Math.round(n);
};

// محاسبه درصد تخفیف (خروجی تا دو رقم اعشار به‌صورت رشته)
const calcDiscountPercent = (regular, sale) => {
  const reg = toInt(regular);
  const sal = toInt(sale);
  if (!reg || isNaN(reg) || isNaN(sal)) return "0";
  const percent = ((reg - sal) / reg) * 100;
  const s = percent.toFixed(2).replace(/\.00$/, "");
  return isFinite(percent) ? s : "0";
};

// مقایسه بدون در نظر گرفتن discount_percent
const areFormsEqual = (obj1, obj2) => {
  const clean1 = { ...obj1 };
  const clean2 = { ...obj2 };
  delete clean1.discount_percent;
  delete clean2.discount_percent;
  return JSON.stringify(clean1) === JSON.stringify(clean2);
};

/* ------------------------- component ------------------------- */

export default function ProductEditModal({
  product,
  onClose,
  onUpdateSuccess,
}) {
  const initialData = useRef({});

  const [formData, setFormData] = useState({
    name: "",
    regular_price: "",
    sale_price: "",
    stock_status: "instock",
    stock_quantity: "",
    status: "publish",
    use_company_price: false,
    discount_percent: "0",
  });

  const [companyPrice, setCompanyPrice] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [companyPriceError, setCompanyPriceError] = useState("");

  // ورودی‌های کنترل‌شده برای قیمت‌ها (فقط ارقام)
  const [regularPriceRaw, setRegularPriceRaw] = useState("");
  const [salePriceRaw, setSalePriceRaw] = useState("");

  /* ---------------------- init from product ---------------------- */
  useEffect(() => {
    if (!product) return;

    const stockStatus = product.stock_status ?? "instock";
    const regularPrice = product.regular_price ?? product.price ?? "";
    const salePrice = product.sale_price ?? "";

    let latestCompanyPrice = null;
    if (product.latest_company_price) {
      if (
        typeof product.latest_company_price === "object" &&
        product.latest_company_price.price
      ) {
        latestCompanyPrice = toInt(product.latest_company_price.price);
      } else if (!isNaN(parseFloat(product.latest_company_price))) {
        latestCompanyPrice = toInt(product.latest_company_price);
      }
    }

    if (latestCompanyPrice !== null && !isNaN(latestCompanyPrice)) {
      setCompanyPrice(latestCompanyPrice);
      setCompanyPriceError("");
    } else {
      setCompanyPrice(null);
      setCompanyPriceError("قیمت شرکت برای این برند موجود نیست.");
    }

    const regInt = regularPrice === "" ? "" : formatPrice(regularPrice);
    const saleInt = salePrice === "" ? "" : formatPrice(salePrice);

    setRegularPriceRaw(regInt);
    setSalePriceRaw(saleInt);

    const initial = {
      name: product.name ?? "",
      regular_price: regInt,
      sale_price: saleInt,
      stock_status: stockStatus,
      stock_quantity:
        stockStatus === "outofstock"
          ? "0"
          : product.stock_quantity?.toString() ?? "1",
      status: product.status ?? "publish",
      use_company_price: product.use_company_price ?? false,
      discount_percent:
        product.discount_percent !== undefined && product.discount_percent !== null
          ? product.discount_percent.toString()
          : "0",
    };

    setFormData(initial);
    initialData.current = initial;
  }, [product]);

  /* -------------------------- handlers -------------------------- */

  // تغییرات عمومی
  const handleChange = useCallback(
    (e) => {
      const { name, value, type, checked } = e.target;
      const newValue = type === "checkbox" ? checked : value;

      setFormData((prev) => {
        const newState = { ...prev, [name]: newValue };

        // سینک موجودی با وضعیت انبار
        if (name === "stock_status") {
          newState.stock_quantity = newValue === "outofstock" ? "0" : "1";
        }

        // استفاده از قیمت شرکت
        if (name === "use_company_price") {
          if (newValue && companyPrice !== null) {
            const reg = toInt(companyPrice);
            newState.regular_price = String(reg);
            setRegularPriceRaw(String(reg));

            const discountPercent = parseFloat(prev.discount_percent) || 0;
            const salePriceCalc = Math.round(reg * (1 - discountPercent / 100));
            newState.sale_price = String(salePriceCalc);
            setSalePriceRaw(String(salePriceCalc));
            setError("");
          } else if (newValue && companyPrice === null) {
            setError("قیمت شرکت برای این برند موجود نیست.");
          } else {
            // بازگردانی به مقدار اولیه
            newState.regular_price = initialData.current.regular_price;
            newState.sale_price = initialData.current.sale_price;
            newState.discount_percent = initialData.current.discount_percent || "0";
            setRegularPriceRaw(initialData.current.regular_price);
            setSalePriceRaw(initialData.current.sale_price);
            setError("");
          }
        }

        return newState;
      });
    },
    [companyPrice]
  );

  // تغییر درصد تخفیف و محاسبه قیمت فروش (رند به صحیح)
  const handleDiscountPercentChange = useCallback(
    (e) => {
      const percentValue = e.target.value;
      const percent = parseFloat(percentValue);
      const regPrice = toInt(formData.regular_price);

      setFormData((prev) => {
        let newSalePrice = "";
        if (
          !isNaN(percent) &&
          percent >= 0 &&
          percent <= 100 &&
          regPrice > 0
        ) {
          newSalePrice = String(Math.round(regPrice * (1 - percent / 100)));
        }
        setSalePriceRaw(newSalePrice);
        return {
          ...prev,
          discount_percent: percentValue,
          sale_price: newSalePrice,
        };
      });
    },
    [formData.regular_price]
  );

  // ورودی قیمت فروش: فقط عدد صحیح و آپدیت درصد
  const handleSalePriceChange = useCallback((e) => {
    const val = e.target.value.replace(/,/g, "");
    if (/^\d*$/.test(val)) {
      // اجازه‌ی خالی هم میده
      setSalePriceRaw(val);
      setFormData((prev) => {
        const newDiscountPercent = calcDiscountPercent(prev.regular_price, val || "0");
        return {
          ...prev,
          sale_price: val,
          discount_percent: newDiscountPercent,
        };
      });
    }
  }, []);

  // ورودی قیمت عادی: فقط عدد صحیح و آپدیت قیمت فروش بر اساس درصد
  const handleRegularPriceChange = useCallback((e) => {
    const val = e.target.value.replace(/,/g, "");
    if (/^\d*$/.test(val)) {
      setRegularPriceRaw(val);
      setFormData((prev) => {
        let newSalePrice = prev.sale_price;
        const discountPercent = parseFloat(prev.discount_percent) || 0;
        const reg = toInt(val || "0");
        if (
          !isNaN(discountPercent) &&
          discountPercent >= 0 &&
          discountPercent <= 100 &&
          reg > 0
        ) {
          newSalePrice = String(Math.round(reg * (1 - discountPercent / 100)));
          setSalePriceRaw(newSalePrice);
        }
        return {
          ...prev,
          regular_price: val,
          sale_price: newSalePrice,
        };
      });
    }
  }, []);

  // اعتبارسنجی
  const validateForm = useCallback(() => {
    setError("");
    const hasChanged = !areFormsEqual(formData, initialData.current);
    if (!hasChanged) {
      setError("هیچ تغییری در فرم اعمال نشده است.");
      return false;
    }
    if (!formData.use_company_price) {
      const regPrice = toInt(formData.regular_price);
      if (!regPrice || regPrice <= 0) {
        setError("قیمت اصلی باید یک عدد مثبت باشد.");
        return false;
      }
      const salePrice = formData.sale_price ? toInt(formData.sale_price) : 0;
      if (formData.sale_price && salePrice < 0) {
        setError("قیمت فروش باید مثبت یا خالی باشد.");
        return false;
      }
      if (formData.sale_price && salePrice > regPrice) {
        setError("قیمت فروش نمی‌تواند بیشتر از قیمت اصلی باشد.");
        return false;
      }
    }
    if (
      formData.stock_status === "instock" &&
      (!formData.stock_quantity || parseInt(formData.stock_quantity, 10) < 1)
    ) {
      setError("تعداد موجودی باید حداقل 1 باشد.");
      return false;
    }
    return true;
  }, [formData]);

  // ارسال
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validateForm()) return;

    setLoading(true);
    try {
      const payload = {};
      for (const key in formData) {
        if (key === "discount_percent" || key === "use_company_price") continue;

        if (formData[key] !== initialData.current[key]) {
          let value = formData[key];

          if (["regular_price", "sale_price"].includes(key)) {
            // اطمینان از عدد صحیح
            value = toInt(value);
          } else if (key === "stock_quantity") {
            value = parseInt(value, 10);
          }
          payload[key] = value;
        }
      }
      // الزامی‌ها
      payload.woo_id = product.woo_id;
      payload.site_id = product.site?.id || product.site;
      // این دو تا همیشه ارسال بشن
      payload.discount_percent = parseFloat(formData.discount_percent) || 0;
      payload.use_company_price = formData.use_company_price;

      // در صورت خالی بودن sale_price ولی لازم بودنش، صفر یا حذف؟ اینجا فقط اگر تغییر کرده میره تو payload
      await axios.put(`/products/update-sync/`, payload);
      onUpdateSuccess?.();
      onClose();
    } catch (err) {
      const serverDetail =
        err.response?.data?.detail ||
        err.response?.data?.error ||
        err.response?.data?.message;
      setError(serverDetail || "خطا در به‌روزرسانی");
    } finally {
      setLoading(false);
    }
  };

  if (!product) return null;

  /* ------------------------------- UI ------------------------------- */

  return (
    <div
      id="modal-backdrop"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={(e) => e.target.id === "modal-backdrop" && onClose()}
    >
      <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-lg space-y-6">
        {/* هدر */}
        <div className="flex justify-between items-center pb-3">
          <h2 className="text-xl font-bold">ویرایش محصول</h2>
          <button onClick={onClose} aria-label="close">
            <X className="w-6 h-6 text-gray-500 hover:text-gray-800" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <InputField
            label="نام محصول"
            name="name"
            value={formData.name}
            disabled
          />

          {/* قیمت */}
          <div className="p-4 rounded-lg space-y-3 bg-gray-50">
            <InputField
              label="قیمت عادی"
              name="regular_price"
              value={regularPriceRaw}
              onChange={handleRegularPriceChange}
              disabled={formData.use_company_price}
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="مثلا 120000"
            />

            {companyPriceError && (
              <div className="text-xs text-red-500">{companyPriceError}</div>
            )}

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="use_company_price"
                checked={formData.use_company_price}
                onChange={handleChange}
                disabled={companyPrice === null}
              />
              <span>خواندن قیمت از لیست شرکت</span>
            </label>

            {/* درصد تخفیف و قیمت فروش */}
            <div className="grid grid-cols-2 gap-3">
              <InputField
                label={
                  <span className="flex items-center gap-1">
                    درصد تخفیف <Percent size={16} />
                  </span>
                }
                name="discount_percent"
                value={formData.discount_percent}
                onChange={handleDiscountPercentChange}
                type="number"
                min="0"
                max="100"
                step="0.01"
              />
              <InputField
                label={
                  <span className="flex items-center gap-1">
                    قیمت فروش <Tag size={16} />
                  </span>
                }
                name="sale_price"
                value={salePriceRaw}
                onChange={handleSalePriceChange}
                disabled={formData.use_company_price}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="مثلا 100000"
              />
            </div>
          </div>

          {/* موجودی */}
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
              <div className="w-11 h-6 peer-checked:bg-green-500 bg-gray-300 rounded-full peer transition-all"></div>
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
              min="1"
              step="1"
            />
          )}

          {error && <div className="text-red-700 p-3 rounded border border-red-200 bg-red-50">{error}</div>}

          <div className="flex justify-end gap-3 pt-2">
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
