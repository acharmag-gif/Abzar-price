import React, { useEffect, useState, useCallback, useMemo } from "react";
import axios from "axios";
import moment from "moment-jalaali";
import DatePicker from "react-multi-date-picker";
import ProductTable from "../components/ProductTable";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import "react-multi-date-picker/styles/colors/purple.css";
import { Check } from "lucide-react";

const BASE_URL = "http://localhost:8000/api";

function BrandPricesPage() {
  const [brands, setBrands] = useState([]);
  const [selectedBrandId, setSelectedBrandId] = useState(null);
  const [products, setProducts] = useState([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [editingField, setEditingField] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [pendingDate, setPendingDate] = useState(null);

  // گرفتن برندها
  useEffect(() => {
    axios.get(`${BASE_URL}/brands/`)
      .then(res => setBrands(res.data.results || res.data))
      .catch(() => setError("خطا در بارگذاری برندها"));
  }, []);

  // گرفتن محصولات
  const fetchProducts = useCallback(() => {
    setLoading(true);
    setError(null);

    let url = selectedBrandId
      ? `${BASE_URL}/brands/${selectedBrandId}/`
      : `${BASE_URL}/all-products/`;

    const params = { page };
    if (selectedDate) {
      params.date = moment(selectedDate.toDate()).format("jYYYY-jMM-jDD");
    }

    axios.get(url, { params })
      .then(res => {
        const newProducts = res.data.results?.products || res.data.results?.results || res.data.results || [];
        setProducts(newProducts);
        setHasNext(!!res.data.next);
      })
      .catch(() => {
        setError("خطا در بارگذاری محصولات");
        setProducts([]);
      })
      .finally(() => setLoading(false));
  }, [page, selectedBrandId, selectedDate]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    setPage(1);
  }, [selectedBrandId, selectedDate]);

  const saveFieldChange = (productId, fields) => {
    axios.put(`${BASE_URL}/brands/${productId}/`, fields)
      .catch(() => console.error("خطا در ذخیره تغییرات"));
  };

  const handleFieldChange = (productId, field, value) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              latest_company_price_item: {
                ...p.latest_company_price_item,
                [field]: Number(value),
              },
            }
          : p
      )
    );
    saveFieldChange(productId, { [field]: Number(value) });
  };

  const handleFieldClick = (productId, field) => {
    setEditingField(`${productId}-${field}`);
  };

  const columns = useMemo(() => [
    {
      header: "نام محصول",
      accessor: "name",
      className: "text-right min-w-[14rem] p-2",
      render: ({ name, image_url }) => (
        <div className="flex items-center gap-2">
          <img
            src={image_url || "/placeholder.png"}
            alt={name}
            className="w-8 h-8 object-cover rounded"
            loading="lazy"
            onError={(e) => {
              e.target.src = "/placeholder.png";
              e.target.onerror = null;
            }}
          />
          {name}
        </div>
      ),
    },
    {
      header: "قیمت شرکت",
      accessor: "company_price",
      className: "text-right w-28 min-w-[12rem] p-2",
      render: (product) => {
        const isEditing = editingField === `${product.id}-company_price`;
        const value = product.latest_company_price_item?.company_price || 0;
        return isEditing ? (
          <input
            type="number"
            min="0"
            value={value}
            onChange={(e) => handleFieldChange(product.id, "company_price", e.target.value)}
            onBlur={() => setEditingField(null)}
            className="w-full p-1 border rounded bg-white focus:outline-none focus:ring-2 focus:ring-purple-400 transition"
            autoFocus
          />
        ) : (
          <span
            onClick={() => handleFieldClick(product.id, "company_price")}
            className="cursor-pointer hover:bg-gray-100 p-1 rounded inline-block w-full text-right"
          >
            {value.toLocaleString()} تومان
          </span>
        );
      },
    },
    {
      header: "تعداد در کارتن",
      accessor: "units_per_carton",
      className: "text-right w-28 min-w-[12rem] p-2",
      render: (product) => {
        const isEditing = editingField === `${product.id}-units_per_carton`;
        const value = product.latest_company_price_item?.units_per_carton || 0;
        return isEditing ? (
          <input
            type="number"
            min="0"
            value={value}
            onChange={(e) => handleFieldChange(product.id, "units_per_carton", e.target.value)}
            onBlur={() => setEditingField(null)}
            className="w-full p-1 border rounded bg-white focus:outline-none focus:ring-2 focus:ring-purple-400 transition"
            autoFocus
          />
        ) : (
          <span
            onClick={() => handleFieldClick(product.id, "units_per_carton")}
            className="cursor-pointer hover:bg-gray-100 p-1 rounded inline-block w-full text-right"
          >
            {value}
          </span>
        );
      },
    },
  ], [editingField]);

  return (
    <div className="w-full h-screen flex flex-col px-4 py-6 gap-4 bg-gray-100">
      <div className="max-w-7xl mx-auto w-full flex flex-col gap-4">
        {/* انتخاب برند */}
        <div className="bg-white rounded-3xl shadow-md p-4">
          <h3 className="text-lg font-semibold text-gray-700 mb-3 text-right">انتخاب برند</h3>
          <div className="flex flex-wrap gap-3">
            <button
              className={`px-4 py-2 rounded-md font-medium transition-all duration-200 ${
                !selectedBrandId
                  ? "bg-purple-600 text-white shadow-md"
                  : "bg-gray-200 text-gray-700 hover:bg-purple-500 hover:text-white"
              }`}
              onClick={() => setSelectedBrandId(null)}
            >
              همه برندها
            </button>
            {brands.map((brand) => (
              <button
                key={brand.id}
                className={`px-4 py-2 rounded-md font-medium transition-all duration-200 ${
                  selectedBrandId === brand.id
                    ? "bg-purple-600 text-white shadow-md"
                    : "bg-gray-200 text-gray-700 hover:bg-purple-500 hover:text-white"
                }`}
                onClick={() => setSelectedBrandId(brand.id)}
              >
                {brand.name}
              </button>
            ))}
          </div>
        </div>

        {/* فیلتر تاریخ + دکمه تأیید */}
        <div className="bg-white rounded-3xl shadow-md p-4 flex flex-col sm:flex-row sm:items-end gap-4">
          <div className="flex-1">
            <label className="block mb-2 text-sm font-medium text-gray-700 text-right">
              فیلتر بر اساس تاریخ
            </label>
            <DatePicker
              calendar={persian}
              locale={persian_fa}
              calendarPosition="bottom-right"
              format="jYYYY/jMM/jDD"
              value={pendingDate}
              onChange={setPendingDate}
              placeholder="انتخاب تاریخ"
              className="purple w-full max-w-xs p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-400 transition"
            />
          </div>

          <button
            onClick={() => {
              setSelectedDate(pendingDate);
              setPage(1);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-all duration-200"
          >
            <Check size={18} />
            تأیید فیلتر
          </button>

          <a
            href="/create-price-list"
            className="px-6 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 transition-all duration-200 font-medium"
          >
            ساخت لیست قیمت جدید
          </a>
        </div>

        {/* Pagination بالا */}
        {(hasNext || page > 1) && (
          <div className="flex justify-end gap-2 my-2">
            <button
              disabled={page === 1}
              onClick={() => setPage((prev) => prev - 1)}
              className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded disabled:opacity-50"
            >
              قبلی
            </button>
            <span className="px-4 py-2 bg-white rounded shadow text-gray-700">
              صفحه {page}
            </span>
            <button
              disabled={!hasNext}
              onClick={() => setPage((prev) => prev + 1)}
              className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded disabled:opacity-50"
            >
              بعدی
            </button>
          </div>
        )}

        {/* جدول محصولات */}
        <div className="flex-1 overflow-hidden">
          <div className="bg-white rounded-xl shadow-md w-full h-full overflow-y-auto p-4 scrollbar-thin scrollbar-thumb-gray-400 scrollbar-track-gray-100">
            {error ? (
              <div className="text-center text-red-500 py-20">{error}</div>
            ) : products.length === 0 ? (
              <div className="text-center text-gray-500 py-20">داده‌ای برای نمایش وجود ندارد</div>
            ) : (
              <ProductTable products={products} columns={columns} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default BrandPricesPage;
