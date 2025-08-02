import React, { useState, useEffect } from "react";
import axios from "../utils/axiosInstance";
import { useNavigate } from "react-router-dom";
import BrandSelector from "../components/BrandSelector";
import ProductTable from "../components/ProductTable";

function ProductsByBrand() {
  const [brandId, setBrandId] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [isEditingAll, setIsEditingAll] = useState(false);
  const [editedProducts, setEditedProducts] = useState({});
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateError, setUpdateError] = useState(null);

  const navigate = useNavigate();

  useEffect(() => {
    if (!brandId) {
      setProducts([]);
      return;
    }

    setLoading(true);
    setError(null);
    setIsEditingAll(false);
    setEditedProducts({});

    axios
      .get(`http://localhost:8000/api/company-price/brand/${brandId}/`)
      .then((res) => {
        const productsData = res.data.products || {};
        const productsArray = Object.keys(productsData).map((productId) => ({
          id: productId,
          name: productsData[productId].product_name,
          prices: productsData[productId].prices,
        }));
        setProducts(productsArray);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Error fetching products:", err);
        setError("خطا در دریافت محصولات");
        setLoading(false);
      });
  }, [brandId]);

  const startEditingAll = () => {
    const initialEdits = {};
    products.forEach((product) => {
      const priceInfo = product.prices[0] || {};
      const secondPriceInfo = product.prices[1] || {};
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
  };

  const handleBulkSave = async () => {
    setIsUpdating(true);
    setUpdateError(null);

    try {
      const updates = Object.entries(editedProducts).map(([id, data]) =>
        axios.put(`http://localhost:8000/api/company-price/${id}/`, {
          price: parseFloat(data.price),
          carton_count: parseInt(data.carton_count),
          second_price: parseFloat(data.second_price),
        })
      );

      await Promise.all(updates);

      setProducts((prev) =>
        prev.map((product) =>
          editedProducts[product.id]
            ? {
                ...product,
                prices: [
                  {
                    ...product.prices[0],
                    price: parseFloat(editedProducts[product.id].price),
                    carton_count: parseInt(
                      editedProducts[product.id].carton_count
                    ),
                  },
                  product.prices[1]
                    ? {
                        ...product.prices[1],
                        price: parseFloat(
                          editedProducts[product.id].second_price
                        ),
                      }
                    : product.prices[1],
                  ...product.prices.slice(2),
                ],
              }
            : product
        )
      );

      cancelEditingAll();
    } catch (err) {
      console.error("Bulk update failed:", err);
      setUpdateError("خطا در ذخیره تغییرات");
    } finally {
      setIsUpdating(false);
    }
  };

  const goToCreateList = () => {
    if (brandId) {
      navigate(`/create-price-list/${brandId}`);
    }
  };

  const columns = [
    {
      header: "نام محصول",
      accessor: "name",
    },
    {
      header: "قیمت قدیم",
      render: (product) =>
        isEditingAll ? (
          <input
            type="number"
            className="input input-sm input-bordered w-full"
            value={editedProducts[product.id]?.second_price || ""}
            onChange={(e) =>
              setEditedProducts((prev) => ({
                ...prev,
                [product.id]: {
                  ...prev[product.id],
                  second_price: e.target.value,
                },
              }))
            }
          />
        ) : product.prices.length > 1 ? (
          product.prices[1].price.toLocaleString() + " تومان"
        ) : (
          "ثبت نشده"
        ),
    },
    {
      header: "قیمت جدید",
      render: (product) =>
        isEditingAll ? (
          <input
            type="number"
            className="input input-sm input-bordered w-full"
            value={editedProducts[product.id]?.price || ""}
            onChange={(e) =>
              setEditedProducts((prev) => ({
                ...prev,
                [product.id]: {
                  ...prev[product.id],
                  price: e.target.value,
                },
              }))
            }
          />
        ) : product.prices.length > 0 ? (
          product.prices[0].price.toLocaleString() + " تومان"
        ) : (
          "ثبت نشده"
        ),
    },
    {
      header: "تعداد در کارتن",
      render: (product) =>
        isEditingAll ? (
          <input
            type="number"
            className="input input-sm input-bordered w-full"
            value={editedProducts[product.id]?.carton_count || ""}
            onChange={(e) =>
              setEditedProducts((prev) => ({
                ...prev,
                [product.id]: {
                  ...prev[product.id],
                  carton_count: e.target.value,
                },
              }))
            }
          />
        ) : product.prices.length > 0 ? (
          product.prices[0].carton_count
        ) : (
          "ثبت نشده"
        ),
    },
  ];

  return (
    <div>
      <div className="bg-white p-6">
        <h1 className="text-2xl font-bold mb-6 text-gray-800">
          مدیریت قیمت‌های برند
        </h1>

        <div className="mb-8">
          <BrandSelector onSelect={setBrandId} />
        </div>

        {/* همیشه دکمه‌ها نمایش داده می‌شن */}
        <div className="mb-4 text-left flex gap-3">
          {!isEditingAll ? (
            <>
              <button
                className="btn btn-warning"
                onClick={startEditingAll}
                disabled={!brandId || products.length === 0}>
                ویرایش همه
              </button>

              <button
                className="btn btn-accent"
                onClick={goToCreateList}
                disabled={!brandId}>
                ایجاد لیست جدید
              </button>

              <button className="btn btn-outline" disabled={!brandId}>
                خواندن از اکسل
              </button>
            </>
          ) : (
            <>
              <button
                className="btn btn-success"
                onClick={handleBulkSave}
                disabled={isUpdating}>
                {isUpdating ? "در حال ذخیره..." : "ذخیره همه"}
              </button>

              <button
                className="btn btn-outline"
                onClick={cancelEditingAll}
                disabled={isUpdating}>
                لغو
              </button>
            </>
          )}
        </div>

        {loading && <p className="text-center py-4">در حال بارگذاری...</p>}

        {error && (
          <div className="alert alert-error text-sm text-right">{error}</div>
        )}

        {!loading && !error && products.length > 0 && (
          <>
            <ProductTable
              products={products}
              columns={columns}
              onEdit={() => {}}
            />

            {updateError && (
              <p className="text-red-600 text-sm text-right mt-2">
                {updateError}
              </p>
            )}
          </>
        )}

        {!loading && !error && products.length === 0 && brandId && (
          <div className="alert alert-info mt-6">
            هیچ محصولی برای این برند یافت نشد.
          </div>
        )}
      </div>
    </div>
  );
}

export default ProductsByBrand;
