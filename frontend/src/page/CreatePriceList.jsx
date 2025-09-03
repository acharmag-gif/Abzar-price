// -*- coding: utf-8 -*-
import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import axios from "../utils/axiosInstance";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { Loader2, X } from "lucide-react";
import ProductTable from "../components/ProductTable";

function CreatePriceList() {
  const { brandId } = useParams(); // مسیرت باید چیزی مثل /create-price-list/:brandId باشد
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [error, setError] = useState(null);

  const [searchText, setSearchText] = useState(searchParams.get("search") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get("search") || "");
  const [page, setPage] = useState(() => Number(searchParams.get("page")) || 1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalProducts, setTotalProducts] = useState(0);
  const pageSize = 10;

  const abortControllerRef = useRef(null);
  const mountedRef = useRef(true);

  // بارگذاری و بازیابی ویرایش‌ها از localStorage
  const [edits, setEdits] = useState(() => {
    const storedEdits = localStorage.getItem(`price_list_${brandId}`);
    return storedEdits ? JSON.parse(storedEdits) : {};
  });

  // دیباونس سرچ (۳۰۰ms)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  // همگام‌سازی URL با state
  useEffect(() => {
    const next = new URLSearchParams();
    next.set("page", String(page));
    next.set("search", debouncedSearch || "");
    setSearchParams(next, { replace: true });
  }, [page, debouncedSearch, setSearchParams]);

  const fetchProducts = useCallback(async () => {
    if (!brandId || isNaN(Number(brandId))) {
      setError("شناسه برند معتبر نیست.");
      setProducts([]);
      setTotalProducts(0);
      return;
    }

    // لغو ریکوئست قبلی (در صورت وجود)
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoadingProducts(true);
    setError(null);

    try {
      const { data } = await axios.get("/products-reference/", {
        signal: controller.signal,
        params: {
          brand_id: Number(brandId),
          page,
          page_size: pageSize,
          ...(debouncedSearch && { search: debouncedSearch }),
        },
      });

      if (!mountedRef.current) return;

      const count = Number(data?.count) || 0;
      const results = Array.isArray(data?.results) ? data.results : [];

      setTotalProducts(count);
      setTotalPages(Math.max(1, Math.ceil(count / pageSize)));
      setProducts(results);

      // مقداردهی اولیه‌ی in_stock و carton_count از پاسخ سرور (نال‌سیف)
      setEdits((prev) => {
        const next = { ...prev };
        for (const p of results) {
          // latest_company_price ممکن است عدد/اُبجکت/تهی باشد؛ نال‌سیف:
          const latest = p.latest_company_price ?? p.company_prices?.[0] ?? null;
          const cartonCount = (latest && typeof latest === "object" ? latest.carton_count : undefined);

          next[p.id] = {
            ...next[p.id],
            in_stock: typeof p.in_stock === "boolean" ? p.in_stock : Boolean(p.stock_status === "instock"),
            carton_count:
              next[p.id]?.carton_count !== undefined
                ? next[p.id].carton_count
                : (cartonCount != null && !isNaN(Number(cartonCount)) ? String(cartonCount) : ""),
          };
        }
        localStorage.setItem(`price_list_${brandId}`, JSON.stringify(next));
        return next;
      });
    } catch (err) {
      if (err.name === "CanceledError" || err.code === "ERR_CANCELED") return;
      if (!mountedRef.current) return;

      setError(err.response?.data?.detail || err.message || "خطا در دریافت محصولات");
      setProducts([]);
      setTotalProducts(0);
      setTotalPages(1);
    } finally {
      if (mountedRef.current) setLoadingProducts(false);
    }
  }, [brandId, page, debouncedSearch]);

  useEffect(() => {
    mountedRef.current = true;
    fetchProducts();
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, [fetchProducts]);

  // تغییر صفحه
  const changePage = useCallback(
    (newPage) => {
      if (newPage < 1 || newPage > totalPages) return;
      setPage(newPage);
    },
    [totalPages]
  );

  // هندل سرچ (state و URL با دیباونس همگام می‌شود)
  const handleSearchChange = useCallback((e) => {
    setPage(1);
    setSearchText(e.target.value);
  }, []);

  const clearSearch = useCallback(() => {
    setSearchText("");
    setPage(1);
  }, []);

  // تغییر مقدار ویرایش‌ها و ذخیره در localStorage
  const handleEditChange = useCallback(
    (productId, field, value) => {
      setEdits((prev) => {
        const updated = {
          ...prev,
          [productId]: {
            ...prev[productId],
            [field]: field === "in_stock" ? value === "true" || value === true : value,
          },
        };
        localStorage.setItem(`price_list_${brandId}`, JSON.stringify(updated));
        return updated;
      });
    },
    [brandId]
  );

  // ستون‌های جدول
  const columns = useMemo(
    () => [
      {
        header: "نام محصول",
        accessor: "name", // مطمئن شو Serializer این فیلد رو برمی‌گردونه
        className: "text-right w-[30%] font-medium pr-4",
      },
      {
        header: "موجودی",
        className: "w-[15%] px-2 text-center",
        render: (product) => {
          const isInStock = edits[product.id]?.in_stock ?? false;
          return (
            <span
              onClick={() => handleEditChange(product.id, "in_stock", String(!isInStock))}
              className={`badge cursor-pointer select-none ${isInStock ? "badge-success" : "badge-error"}`}
            >
              {isInStock ? "موجود" : "ناموجود"}
            </span>
          );
        },
      },
      {
        header: "قیمت شرکت",
        className: "w-[20%] px-2",
        render: (product) => (
          <input
            type="number"
            min="0"
            className="border border-gray-300 rounded-lg p-1.5 w-full text-left focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={edits[product.id]?.price || ""}
            onChange={(e) => handleEditChange(product.id, "price", e.target.value)}
            placeholder="قیمت"
          />
        ),
      },
      {
        header: "تعداد در کارتن",
        className: "w-[20%] px-2",
        render: (product) => (
          <input
            type="number"
            min="0"
            className="border border-gray-300 rounded-lg p-1.5 w-full text-left focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={edits[product.id]?.carton_count || ""}
            onChange={(e) => handleEditChange(product.id, "carton_count", e.target.value)}
            placeholder="تعداد"
          />
        ),
      },
    ],
    [edits, handleEditChange]
  );

  // ارسال لیست قیمت
  const handleSubmit = useCallback(async () => {
    const editedProducts = Object.entries(edits).filter(
      ([product_id, val]) =>
        val?.price &&
        !isNaN(Number(val.price)) &&
        products.some((p) => p.id === Number(product_id))
    );

    if (!editedProducts.length) {
      alert("لطفا حداقل یک محصول با قیمت معتبر وارد کنید.");
      return;
    }

    try {
      const results = await Promise.all(
        editedProducts.map(([product_id, data]) => {
          const payload = {
            product_id: Number(product_id),
            price: Number(data.price),
            in_stock: Boolean(data.in_stock),
            carton_count: data.carton_count ? Number(data.carton_count) : null,
            brand_id: Number(brandId),
          };
          return axios
            .post("/company-price/", payload)
            .then((res) => ({ product_id, status: res.status }))
            .catch((err) => ({
              product_id,
              error: err.response?.data?.detail || err.message,
              status: err.response?.status,
            }));
        })
      );

      const errors = results.filter((r) => r.error);
      if (errors.length) {
        console.error("خطاها:", errors);
        alert("بعضی محصولات با خطا مواجه شدند.");
        return;
      }

      alert("لیست قیمت با موفقیت ارسال شد.");
      localStorage.removeItem(`price_list_${brandId}`);
      setEdits({});
      navigate(`/create-price-list`); // اگر می‌خوای همین صفحه با برند بماند، تغییر بده
    } catch (err) {
      console.error("خطای کلی:", err);
      alert("خطا در ارسال اطلاعات.");
    }
  }, [edits, products, brandId, navigate]);

  return (
    <div className="container mx-auto p-4 sm:p-6 max-w-4/5">
      <h2 className="mb-4 text-xl sm:text-2xl font-bold text-gray-800">
        ایجاد لیست قیمت برای برند #{brandId}
      </h2>

      <div className="relative mb-5">
        <input
          type="text"
          placeholder="جستجوی محصول..."
          value={searchText}
          onChange={handleSearchChange}
          className="border border-gray-300 rounded-lg px-4 py-2 w-full text-right focus:outline-none focus:ring-2 focus:ring-blue-500 transition duration-150 placeholder-gray-400"
        />
        {searchText && (
          <button
            onClick={clearSearch}
            className="absolute left-2 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-gray-700"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {loadingProducts && (
        <div className="flex justify-center items-center my-4 gap-2">
          <Loader2 className="animate-spin text-blue-600" size={24} />
          <span className="text-gray-600">در حال بارگذاری...</span>
        </div>
      )}

      {error && <p className="text-red-600 mb-4 text-sm">{error}</p>}

      {!loadingProducts && !error && !products.length && (
        <p className="text-gray-600 mb-4 text-sm">محصولی یافت نشد.</p>
      )}

      {!loadingProducts && products.length > 0 && (
        <div className="mb-4 text-gray-600 text-sm">{totalProducts} محصول یافت شد</div>
      )}

      {products.length > 0 && (
        <div className="overflow-x-auto rounded-lg shadow-sm">
          <ProductTable products={products} columns={columns} />
        </div>
      )}

      <div className="my-6 flex justify-center items-center gap-4">
        <button
          onClick={() => changePage(page - 1)}
          disabled={page === 1}
          className="px-4 py-2 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition duration-150 text-sm"
        >
          قبلی
        </button>
        <span className="text-gray-700 text-sm">
          صفحه {page} از {totalPages}
        </span>
        <button
          onClick={() => changePage(page + 1)}
          disabled={page === totalPages}
          className="px-4 py-2 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition duration-150 text-sm"
        >
          بعدی
        </button>
      </div>

      <button
        onClick={handleSubmit}
        disabled={loadingProducts || !products.length}
        className="w-full sm:w-auto bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition duration-150 text-sm"
      >
        ارسال لیست قیمت
      </button>
    </div>
  );
}

export default CreatePriceList;
