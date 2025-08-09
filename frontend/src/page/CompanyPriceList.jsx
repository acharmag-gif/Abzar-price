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
  const [successMessage, setSuccessMessage] = useState(null);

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
    setSuccessMessage(null);

    try {
      console.log(`Fetching products for brandId: ${brandId}`);
      const res = await axios.get(`/company-price/brand/${brandId}/`);
      console.log("Fetch response:", res.data);
      const productsArray = res.data.products.map((product) => ({
        id: product.product_id,
        name: product.product_name,
        prices: product.prices,
      }));
      setProducts(productsArray);
    } catch (err) {
      console.error("Error fetching products:", err);
      setError(
        err.response?.data?.error ||
          err.response?.data?.detail ||
          "خطا در دریافت محصولات. لطفاً دوباره تلاش کنید."
      );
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
      initialEdits[product.id] = {
        company_price_id: priceInfo.id || null,
        price: priceInfo.price || "",
        carton_count: priceInfo.carton_count || "",
      };
    });
    console.log("Initial edits:", initialEdits); // لاگ برای دیباگ
    setEditedProducts(initialEdits);
    setIsEditingAll(true);
    setUpdateError(null);
    setSuccessMessage(null);
  };

  const cancelEditingAll = () => {
    setIsEditingAll(false);
    setEditedProducts({});
    setUpdateError(null);
    setSuccessMessage(null);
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
    setSuccessMessage(null);

    // اعتبارسنجی فرانت‌اند
    const invalidUpdates = Object.entries(editedProducts).filter(
      ([id, data]) => {
        const price = parseFloat(unformatNumber(data.price));
        const cartonCount = parseInt(data.carton_count);

        const hasPrice = !!unformatNumber(data.price);
        const isPriceInvalid = hasPrice && (isNaN(price) || price <= 0);
        const isCartonCountInvalid =
          data.carton_count !== "" && (isNaN(cartonCount) || cartonCount <= 0);

        console.log(`Validating product ${id}:`, {
          price,
          cartonCount,
          isPriceInvalid,
          isCartonCountInvalid,
        }); // لاگ برای دیباگ

        return isPriceInvalid || isCartonCountInvalid;
      }
    );

    if (invalidUpdates.length > 0) {
      setUpdateError(
        "لطفاً مقادیر قیمت و تعداد را به درستی وارد کنید. قیمت اصلی باید یک عدد مثبت باشد و تعداد در کارتن باید معتبر باشد."
      );
      return;
    }

    setIsUpdating(true);
    try {
      const updates = Object.entries(editedProducts).map(
        ([productId, data]) => {
          const payload = {
            product_id: parseInt(productId),
            price: parseFloat(unformatNumber(data.price)),
            carton_count: data.carton_count
              ? parseInt(data.carton_count)
              : null,
          };

          console.log(
            "Sending payload:",
            payload,
            "CompanyPrice ID:",
            data.company_price_id
          ); // لاگ برای دیباگ

          if (data.company_price_id) {
            // Use PUT for update if ID exists
            return axios.put(
              `/company-price/${data.company_price_id}/`,
              payload
            );
          } else {
            // Use POST for create if no ID
            return axios.post("/company-price/", payload);
          }
        }
      );

      const responses = await Promise.all(updates);
      console.log("Save responses:", responses);
      setSuccessMessage("تغییرات با موفقیت ذخیره شد.");
      await fetchProducts();
      cancelEditingAll();
    } catch (err) {
      console.error("Bulk update failed:", err);
      const errorMessage =
        err.response?.data?.error ||
        err.response?.data?.detail ||
        `خطا در ذخیره تغییرات: ${err.message}`;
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
      className="input input-sm input-bordered w-full text-center font-bold dark:bg-gray-700 dark:text-white border-gray-300 dark:border-gray-600 focus:ring-2 focus:ring-blue-500"
      value={formatNumberWithCommas(editedProducts[product.id]?.[field]) || ""}
      onChange={(e) =>
        handleEditChange(product.id, field, unformatNumber(e.target.value))
      }
      placeholder="0"
    />
  );

  // تغییر اصلی اینجاست: تعداد در کارتن همیشه قابل ویرایش است (disabled حذف شده)
  const renderCartonCountInput = (product) => {
    return (
      <input
        type="number"
        className="input input-sm input-bordered w-full text-center dark:bg-gray-700 dark:text-white border-gray-300 dark:border-gray-600 focus:ring-2 focus:ring-blue-500"
        value={editedProducts[product.id]?.carton_count || ""}
        onChange={(e) =>
          handleEditChange(product.id, "carton_count", e.target.value)
        }
        placeholder="0"
      />
    );
  };

  const columns = [
    { header: "نام محصول", accessor: "name" },
    {
      header: "قیمت قدیم",
      render: (product) =>
        product.prices?.[1]?.price
          ? `${formatNumberWithCommas(product.prices[1].price)} تومان`
          : "ثبت نشده",
    },
    {
      header: "قیمت جدید",
      render: (product) =>
        isEditingAll
          ? renderPriceInput(product, "price")
          : product.prices?.[0]?.price
          ? `${formatNumberWithCommas(product.prices[0].price)} تومان`
          : "ثبت نشده",
    },
    {
      header: "تعداد در کارتن",
      render: (product) =>
        isEditingAll
          ? renderCartonCountInput(product)
          : product.prices?.[0]?.carton_count || "ثبت نشده",
    },
  ];

  return (
    <div className="p-6 dark:bg-gray-900 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-extrabold mb-8 text-gray-900 dark:text-white text-center">
          مدیریت قیمت‌های شرکت
        </h1>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg mb-8">
          <BrandSelector onSelect={setBrandId} />
        </div>

        <div className="flex justify-between items-center mb-6">
          <div className="flex gap-3">
            {!isEditingAll ? (
              <>
                <button
                  className="btn btn-warning font-bold rounded-lg px-4 py-2 text-white hover:bg-yellow-600 transition-colors dark:bg-yellow-500 dark:hover:bg-yellow-600 focus:ring-2 focus:ring-yellow-500"
                  onClick={startEditingAll}
                  disabled={!brandId || products.length === 0}
                >
                  ویرایش همه
                </button>
                <button
                  className="btn btn-accent font-bold rounded-lg px-4 py-2 text-white hover:bg-teal-600 transition-colors dark:bg-teal-500 dark:hover:bg-teal-600 focus:ring-2 focus:ring-teal-500"
                  onClick={goToCreateList}
                  disabled={!brandId}
                >
                  ایجاد لیست جدید
                </button>
                <button
                  className="btn btn-outline font-bold rounded-lg px-4 py-2 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors focus:ring-2 focus:ring-gray-300"
                  disabled={!brandId}
                >
                  خواندن از اکسل
                </button>
              </>
            ) : (
              <>
                <button
                  className={`btn btn-success font-bold rounded-lg px-4 py-2 text-white relative overflow-hidden transition-colors ${
                    isUpdating
                      ? "bg-green-400 cursor-not-allowed"
                      : "hover:bg-green-600 dark:bg-green-500 dark:hover:bg-green-600 focus:ring-2 focus:ring-green-500"
                  }`}
                  onClick={handleBulkSave}
                  disabled={isUpdating}
                >
                  <span className={`${isUpdating ? "invisible" : "visible"}`}>
                    ذخیره همه
                  </span>
                  {isUpdating && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <svg
                        className="animate-spin h-5 w-5 text-white"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        ></circle>
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        ></path>
                      </svg>
                    </span>
                  )}
                </button>
                <button
                  className="btn btn-ghost font-bold rounded-lg px-4 py-2 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors focus:ring-2 focus:ring-gray-300"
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

        {successMessage && (
          <div className="alert alert-success text-sm text-right my-4 rounded-xl shadow-md bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-400 animate-fade-in">
            {successMessage}
          </div>
        )}

        {error && (
          <div className="alert alert-error text-sm text-right my-4 rounded-xl shadow-md bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-400 animate-fade-in">
            {error}
          </div>
        )}

        {!loading && !error && products.length > 0 && (
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg overflow-hidden">
            <ProductTable products={products} columns={columns} />
          </div>
        )}

        {!loading && !error && products.length === 0 && brandId && (
          <div className="alert alert-info mt-6 rounded-xl shadow-md bg-blue-100 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 animate-fade-in">
            هیچ محصولی با قیمت شرکت برای این برند یافت نشد.
          </div>
        )}

        {updateError && (
          <div className="alert alert-error text-sm text-right my-4 rounded-xl shadow-md bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-400 animate-fade-in">
            {updateError}
          </div>
        )}
      </div>
    </div>
  );
}
