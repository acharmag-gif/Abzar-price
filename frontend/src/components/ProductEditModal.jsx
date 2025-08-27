// ProductEditModal.jsx
import React, { useEffect, useState, useRef, useCallback } from "react";
import axios from "../utils/axiosInstance";
import InputField from "./microComponnet/InputField";
import { X, Percent, Tag } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

/* ----------------------------- helpers ----------------------------- */

const formatPriceLocal = (price) => {
  if (price === undefined || price === null || isNaN(price)) return "";
  const n = Number(price);
  if (isNaN(n)) return "";
  return String(Math.round(n));
};

const unformatPrice = (str) => str?.toString().replace(/,/g, "") || "";

const toInt = (val) => {
  const n = parseFloat(unformatPrice(val));
  if (isNaN(n)) return 0;
  return Math.round(n);
};

const clampPercent = (v) => {
  const n = parseFloat(v);
  if (isNaN(n) || n < 0) return 0;
  if (n > 100) return 100;
  return n;
};

const calcDiscountPercent = (regular, sale) => {
  const reg = toInt(regular);
  const sal = toInt(sale);
  if (!reg || isNaN(reg) || isNaN(sal)) return "0";
  const percent = ((reg - sal) / reg) * 100;
  const s = percent.toFixed(2).replace(/\.00$/, "");
  return isFinite(percent) ? s : "0";
};

// GET محصول با id داخلی
const GET_PRODUCT_URL = (id) => `/products/${id}/`;

export default function ProductEditModal({
  product, // شامل id داخلی
  onClose,
  onUpdateSuccess,
  mutation, // والد می‌زند به /products/:id/update-sync/
}) {
  const queryClient = useQueryClient();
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
  const [loading, setLoading] = useState(false); // submit
  const [fetching, setFetching] = useState(false); // GET تازه
  const [error, setError] = useState("");

  const [regularPriceRaw, setRegularPriceRaw] = useState("");
  const [salePriceRaw, setSalePriceRaw] = useState("");

  /* ---------------------- hydrate from API (by id) ---------------------- */

  const hydrateFromEntity = useCallback((entity) => {
    const stockStatus = entity.stock_status ?? "instock";

    const hasFlatRegular =
      entity.regular_price != null && entity.regular_price !== "";
    const hasFlatSale = entity.sale_price != null && entity.sale_price !== "";

    const derivedRegular = hasFlatRegular
      ? entity.regular_price
      : entity.all_prices?.find((ap) => ap.source === "regular")?.price ?? "";

    const derivedSale = hasFlatSale
      ? entity.sale_price
      : entity.all_prices?.find((ap) => ap.source === "history")?.price ??
        entity.all_prices?.find((ap) => ap.source === "sale")?.price ??
        "";

    // قیمت شرکت
    let latestCompanyPrice = null;
    const lcp = entity.latest_company_price;
    if (lcp && typeof lcp === "object" && lcp.price != null) {
      latestCompanyPrice = toInt(lcp.price);
    } else if (lcp != null && !isNaN(parseFloat(lcp))) {
      latestCompanyPrice = toInt(lcp);
    } else if (
      entity.company_price != null &&
      !isNaN(parseFloat(entity.company_price))
    ) {
      latestCompanyPrice = toInt(entity.company_price);
    }
    setCompanyPrice(
      Number.isFinite(latestCompanyPrice) ? latestCompanyPrice : null
    );

    const regStr =
      derivedRegular === "" ? "" : formatPriceLocal(derivedRegular);
    const saleStr = derivedSale === "" ? "" : formatPriceLocal(derivedSale);

    setRegularPriceRaw(regStr);
    setSalePriceRaw(saleStr);

    const discountStr =
      entity.discount_percent != null && entity.discount_percent !== ""
        ? String(entity.discount_percent)
        : saleStr
        ? calcDiscountPercent(regStr, saleStr)
        : "0";

    const initial = {
      name: entity.name ?? "",
      regular_price: regStr,
      sale_price: saleStr,
      stock_status: stockStatus,
      stock_quantity:
        stockStatus === "outofstock"
          ? "0"
          : entity.stock_quantity != null
          ? String(entity.stock_quantity)
          : "1",
      status: entity.status ?? "publish",
      use_company_price: !!entity.use_company_price && !!latestCompanyPrice, // اگر قیمت شرکت نداریم، تیک را خاموش نگه داریم
      discount_percent: discountStr,
    };

    setFormData(initial);
    initialData.current = initial;
  }, []);

  // هر بار مودال با یک id باز می‌شود، تازه بخوان
  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (!product?.id) return;
      setFetching(true);
      setError("");
      try {
        const { data } = await axios.get(GET_PRODUCT_URL(product.id));
        if (!alive) return;
        hydrateFromEntity(data);
      } catch (err) {
        if (!alive) return;
        console.warn("GET product fresh failed, fallback to prop.", err);
        hydrateFromEntity(product); // fallback
        setError(
          err?.response?.data?.detail ||
            err?.message ||
            "خطا در دریافت اطلاعات جدید محصول"
        );
      } finally {
        if (alive) setFetching(false);
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, [product?.id, hydrateFromEntity, product]);

  /* ---------------------- close & refresh (invalidate) ---------------------- */

  const closeAndRefresh = useCallback(() => {
    // لیست و دیتای تک‌محصول (اگر جایی استفاده شود) را invalidate کن
    queryClient.invalidateQueries({ queryKey: ["products"] });
    queryClient.invalidateQueries({ queryKey: ["product", product?.id] });
    onClose?.();
  }, [queryClient, product?.id, onClose]);

  /* -------------------------- handlers -------------------------- */

  const handleChange = useCallback(
    (e) => {
      const { name, value, type, checked } = e.target;
      const newValue = type === "checkbox" ? checked : value;

      setFormData((prev) => {
        // اگر کاربر تلاش کند «خواندن از لیست شرکت» را روشن کند ولی قیمت شرکت نداریم، تغییر را نادیده بگیر
        if (name === "use_company_price" && newValue && companyPrice === null) {
          return prev;
        }

        const newState = { ...prev, [name]: newValue };

        if (name === "stock_status") {
          newState.stock_quantity = newValue === "outofstock" ? "0" : "1";
        }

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
          } else if (!newValue) {
            // تیک برداشته شد → بازگشت به مقادیر اولیه
            newState.regular_price = initialData.current.regular_price;
            newState.sale_price = initialData.current.sale_price;
            newState.discount_percent =
              initialData.current.discount_percent || "0";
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

  const handleDiscountPercentChange = useCallback(
    (e) => {
      const percentValue = e.target.value;
      const percent = clampPercent(percentValue);
      const regPrice = toInt(formData.regular_price);

      setFormData((prev) => {
        let newSalePrice = "";
        if (regPrice > 0) {
          newSalePrice = String(Math.round(regPrice * (1 - percent / 100)));
        }
        setSalePriceRaw(newSalePrice);
        return {
          ...prev,
          discount_percent: String(percentValue),
          sale_price: newSalePrice,
        };
      });
    },
    [formData.regular_price]
  );

  const handleSalePriceChange = useCallback((e) => {
    const val = e.target.value.replace(/,/g, "");
    if (/^\d*$/.test(val)) {
      setSalePriceRaw(val);
      setFormData((prev) => {
        const newDiscountPercent = calcDiscountPercent(
          prev.regular_price,
          val || "0"
        );
        return {
          ...prev,
          sale_price: val,
          discount_percent: newDiscountPercent,
        };
      });
    }
  }, []);

  const handleRegularPriceChange = useCallback((e) => {
    const val = e.target.value.replace(/,/g, "");
    if (/^\d*$/.test(val)) {
      setRegularPriceRaw(val);
      setFormData((prev) => {
        let newSalePrice = prev.sale_price;
        const discountPercent = clampPercent(prev.discount_percent);
        const reg = toInt(val || "0");
        if (reg > 0) {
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

  /* ----------------------- validation & submit ----------------------- */

  const validateForm = useCallback(() => {
    setError("");

    const keysToCheck = [
      "name",
      "regular_price",
      "sale_price",
      "stock_status",
      "stock_quantity",
      "status",
    ];
    const anyPrimitiveChanged = keysToCheck.some(
      (k) => String(formData[k] ?? "") !== String(initialData.current[k] ?? "")
    );
    const discountChanged =
      String(clampPercent(formData.discount_percent)) !==
      String(clampPercent(initialData.current.discount_percent || "0"));
    const useCompanyChanged =
      !!formData.use_company_price !== !!initialData.current.use_company_price;

    if (!anyPrimitiveChanged && !discountChanged && !useCompanyChanged) {
      setError("هیچ تغییری اعمال نشده است");
      return false;
    }

    if (!formData.use_company_price) {
      const regPrice = toInt(formData.regular_price);
      if (!regPrice || regPrice <= 0) {
        setError("قیمت اصلی باید عدد مثبت باشد");
        return false;
      }
      const salePrice = formData.sale_price ? toInt(formData.sale_price) : 0;
      if (formData.sale_price && salePrice < 0) {
        setError("قیمت فروش باید مثبت یا خالی باشد");
        return false;
      }
      if (formData.sale_price && salePrice > regPrice) {
        setError("قیمت فروش نمی‌تواند بیشتر از قیمت اصلی باشد");
        return false;
      }
    }

    if (
      formData.stock_status === "instock" &&
      (!formData.stock_quantity || parseInt(formData.stock_quantity, 10) < 1)
    ) {
      setError("تعداد موجودی باید حداقل 1 باشد");
      return false;
    }
    return true;
  }, [formData]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");
    if (!validateForm()) return;

    setLoading(true);

    const payload = {};
    for (const key in formData) {
      if (key === "discount_percent" || key === "use_company_price") continue;

      if (
        String(formData[key] ?? "") !== String(initialData.current[key] ?? "")
      ) {
        let value = formData[key];

        if (["regular_price", "sale_price"].includes(key)) {
          value = toInt(value);
        } else if (key === "stock_quantity") {
          value = parseInt(value, 10);
        }
        payload[key] = value;
      }
    }

    payload.discount_percent = clampPercent(formData.discount_percent);
    payload.use_company_price = !!formData.use_company_price;

    // میوتیشن والد => PUT /products/:id/update-sync/
    mutation.mutate(
      { id: product.id, payload },
      {
        onSuccess: () => {
          onUpdateSuccess?.();
          closeAndRefresh();
        },
        onError: (err) => {
          const serverDetail =
            err?.response?.data?.error ||
            err?.response?.data?.errors ||
            err?.response?.data?.detail;
          setError(
            typeof serverDetail === "string"
              ? serverDetail
              : "خطا در به‌روزرسانی"
          );
        },
        onSettled: () => setLoading(false),
      }
    );
  };

  if (!product) return null;

  /* ------------------------------- UI ------------------------------- */

  return (
    <div
      id="modal-backdrop"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={(e) => e.target.id === "modal-backdrop" && closeAndRefresh()}
    >
      <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-lg space-y-6">
        <div className="flex justify-between items-center pb-3">
          <h2 className="text-xl font-bold">ویرایش محصول</h2>
          <button onClick={closeAndRefresh} aria-label="close">
            <X className="w-6 h-6 text-gray-500 hover:text-gray-800" />
          </button>
        </div>

        {fetching ? (
          <div className="py-10 text-center text-gray-500">
            در حال بارگذاری اطلاعات...
          </div>
        ) : (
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

              {/* فقط چک‌باکس؛ اگر companyPrice نداریم، disabled می‌ماند؛ پیام خطا نمایش داده نمی‌شود */}
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="use_company_price"
                  checked={formData.use_company_price}
                  onChange={handleChange}
                  disabled={companyPrice === null}
                />
                <span
                  className={`${companyPrice === null ? "text-gray-300" : "text-black"}`}>
                  خواندن قیمت از لیست شرکت
                </span>
              </label>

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

            {error && (
              <div className="text-red-700 p-3 rounded border border-red-200 bg-red-50">
                {error}
              </div>
            )}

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
                onClick={closeAndRefresh}
                disabled={loading}
              >
                انصراف
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
