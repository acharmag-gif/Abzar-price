import React, { useState, useEffect, useCallback } from "react";
import axios from "../utils/axiosInstance";
import { useNavigate } from "react-router-dom";
import BrandSelector from "../components/BrandSelector";
import ProductTable from "../components/ProductTable";

// یک تابع کمکی ساده برای فرمت‌دهی اعداد به صورت سه‌رقمی
const formatNumberWithCommas = (number) => {
  if (number === null || number === undefined || isNaN(number)) return "";
  return number.toLocaleString();
};

const unformatNumber = (formattedNumber) => {
  if (typeof formattedNumber !== "string") return formattedNumber;
  return formattedNumber.replace(/,/g, "");
};

export default function ProductsByBrand() {
  const [brandId, setBrandId] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [isEditingAll, setIsEditingAll] = useState(false);
  const [editedProducts, setEditedProducts] = useState({});
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateError, setUpdateError] = useState(null);

  const navigate = useNavigate();

  const fetchProducts = useCallback(async () => {
    if (!brandId) {
      setProducts([]);
      return;
    }

    setLoading(true);
    setError(null);
    setIsEditingAll(false);
    setEditedProducts({});

    try {
      const res = await axios.get(`/company-price/brand/${brandId}/`);
      const productsArray = Object.entries(res.data.products || {}).map(([id, product]) => ({
        id: parseInt(id),
        name: product.product_name,
        prices: product.prices,
      }));
      setProducts(productsArray);
    } catch (err) {
      console.error("Error fetching products:", err);
      setError(err.response?.data?.detail || "خطا در دریافت محصولات. لطفاً دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }, [brandId]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const startEditingAll = () => {
    const initialEdits = {};
    products.forEach((product) => {
      const priceInfo = product.prices?.[0] || {};
      const secondPriceInfo = product.prices?.[1] || {};
      initialEdits[product.id] = {
        price: priceInfo.price || "",
        carton_count: priceInfo.carton_count || "",
        second_price: secondPriceInfo.price || "",
      };
    });
    setEditedProducts(initialEdits);
    setIsEditingAll(true);
  };

  const cancelEditingAll = () => {
    setIsEditingAll(false);
    setEditedProducts({});
    setUpdateError(null);
  };

  const handleEditChange = useCallback((id, field, value) => {
    setEditedProducts((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        [field]: value,
      },
    }));
  }, []);

  const handleBulkSave = async () => {
    setUpdateError(null);

    // Frontend validation
    const invalidUpdates = Object.entries(editedProducts).filter(([id, data]) => {
      const price = parseFloat(unformatNumber(data.price));
      const secondPrice = parseFloat(unformatNumber(data.second_price));
      const cartonCount = parseInt(data.carton_count);
      
      const hasPrice = !!unformatNumber(data.price);
      const isPriceInvalid = hasPrice && (isNaN(price) || price <= 0);
      const isSecondPriceInvalid = !!unformatNumber(data.second_price) && (isNaN(secondPrice) || secondPrice < 0);
      const isCartonCountInvalid = !!data.carton_count && (isNaN(cartonCount) || cartonCount <= 0);
      
      return isPriceInvalid || isSecondPriceInvalid || isCartonCountInvalid;
    });

    if (invalidUpdates.length > 0) {
      setUpdateError("لطفاً مقادیر قیمت و تعداد را به درستی وارد کنید. قیمت اصلی باید یک عدد مثبت باشد.");
      return;
    }

    setIsUpdating(true);
    try {
      const updates = Object.entries(editedProducts).map(([id, data]) => {
        const payload = {
            price: parseFloat(unformatNumber(data.price)),
            second_price: data.second_price ? parseFloat(unformatNumber(data.second_price)) : null,
            carton_count: data.carton_count ? parseInt(data.carton_count) : null,
        };
        return axios.put(`/company-price/brand/${id}/`, payload);
      });

      await Promise.all(updates);
      await fetchProducts(); // Fetch data again to ensure UI is up-to-date
      cancelEditingAll();
    } catch (err) {
      console.error("Bulk update failed:", err);
      const errorMessage = err.response?.data?.detail || "خطا در ذخیره تغییرات. لطفاً مجدداً امتحان کنید.";
      setUpdateError(errorMessage);
    } finally {
      setIsUpdating(false);
    }
  };

  const goToCreateList = () => {
    if (brandId) {
      navigate(`/create-price-list/${brandId}`);
    }
  };

  const renderPriceInput = (product, field) => (
    <input
      type="text"
      className="input input-sm input-bordered w-full text-center font-bold"
      value={formatNumberWithCommas(editedProducts[product.id]?.[field]) || ""}
      onChange={(e) => handleEditChange(product.id, field, unformatNumber(e.target.value))}
      placeholder="0"
    />
  );

  const renderCartonCountInput = (product) => {
    const existingCount = product.prices?.[0]?.carton_count;
    const isCountEditable = !existingCount;

    return (
      <input
        type="number"
        className="input input-sm input-bordered w-full text-center"
        value={editedProducts[product.id]?.carton_count || ""}
        onChange={(e) => handleEditChange(product.id, "carton_count", e.target.value)}
        disabled={!isCountEditable}
        placeholder="0"
      />
    );
  };

  const columns = [
    { header: "نام محصول", accessor: "name" },
    {
      header: "قیمت قدیم",
      render: (product) => isEditingAll 
        ? renderPriceInput(product, "second_price")
        : (product.prices?.[1]?.price ? `${formatNumberWithCommas(product.prices[1].price)} تومان` : "ثبت نشده")
    },
    {
      header: "قیمت جدید",
      render: (product) => isEditingAll
        ? renderPriceInput(product, "price")
        : (product.prices?.[0]?.price ? `${formatNumberWithCommas(product.prices[0].price)} تومان` : "ثبت نشده")
    },
    {
      header: "تعداد در کارتن",
      render: (product) => isEditingAll
        ? renderCartonCountInput(product)
        : (product.prices?.[0]?.carton_count || "ثبت نشده")
    },
  ];

  return (
    <div className="p-6">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-extrabold mb-8 text-gray-900 text-center">
          مدیریت قیمت‌های شرکت
        </h1>

        <div className="bg-white p-6 rounded-2xl shadow-lg mb-8">
          <BrandSelector onSelect={setBrandId} />
        </div>

        <div className="flex justify-between items-center mb-6">
          <div className="flex gap-3">
            {!isEditingAll ? (
              <>
                <button
                  className="btn btn-warning font-bold"
                  onClick={startEditingAll}
                  disabled={!brandId || products.length === 0}
                >
                  ویرایش همه
                </button>
                <button
                  className="btn btn-accent font-bold"
                  onClick={goToCreateList}
                  disabled={!brandId}
                >
                  ایجاد لیست جدید
                </button>
                <button className="btn btn-outline font-bold" disabled={!brandId}>
                  خواندن از اکسل
                </button>
              </>
            ) : (
              <>
                <button
                  className={`btn btn-success font-bold relative overflow-hidden ${isUpdating ? "bg-green-400 cursor-not-allowed" : ""}`}
                  onClick={handleBulkSave}
                  disabled={isUpdating}
                >
                  <span className={`${isUpdating ? "invisible" : "visible"}`}>ذخیره همه</span>
                  {isUpdating && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    </span>
                  )}
                </button>
                <button
                  className="btn btn-ghost font-bold"
                  onClick={cancelEditingAll}
                  disabled={isUpdating}
                >
                  لغو
                </button>
              </>
            )}
          </div>
        </div>

        {loading && (
          <div className="flex justify-center items-center h-64">
            <span className="loading loading-spinner loading-lg text-primary"></span>
          </div>
        )}

        {error && (
          <div className="alert alert-error text-sm text-right my-4 rounded-xl shadow-md">
            {error}
          </div>
        )}

        {!loading && !error && products.length > 0 && (
          <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
            <ProductTable products={products} columns={columns} />
          </div>
        )}

        {!loading && !error && products.length === 0 && brandId && (
          <div className="alert alert-info mt-6 rounded-xl shadow-md">
            هیچ محصولی با قیمت شرکت برای این برند یافت نشد.
          </div>
        )}

        {updateError && (
          <div className="bg-red-100 text-red-700 p-4 rounded-xl text-sm mt-4 text-center">
            {updateError}
          </div>
        )}
      </div>
    </div>
  );
}