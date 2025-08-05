import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import axios from "../utils/axiosInstance";
import { useSearchParams, Link } from "react-router-dom";
import ProductTable from "../components/ProductTable";
import ProductEditModal from "../components/ProductEditModal";
import { Pencil, ChartSpline, ImageOff } from "lucide-react";
import { formatPrice } from "../utils/formatPrice";
import Slider from "rc-slider";
import "rc-slider/assets/index.css";

const Products = React.memo(() => {
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [error, setError] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({
    hasNext: false,
    hasPrevious: false,
  });
  const [filterSite, setFilterSite] = useState("");
  const [filterRegularPrice, setFilterRegularPrice] = useState({ min: 0, max: 1000000 });
  const [filterSalePrice, setFilterSalePrice] = useState({ min: 0, max: 1000000 });
  const [filterStockStatus, setFilterStockStatus] = useState("");
  const [filterCompanyStockStatus, setFilterCompanyStockStatus] = useState("");
  const [filterBrand, setFilterBrand] = useState("");
  const [selectedProductIds, setSelectedProductIds] = useState(new Set());

  const [searchParams, setSearchParams] = useSearchParams();
  const page = parseInt(searchParams.get("page") || "1", 10);
  const searchQuery = searchParams.get("search") || "";

  const abortControllerRef = useRef(null);

  const fetchProducts = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setError(null);
    setLoading(true);

    let url = `all-products/?page=${page}`;
    if (searchQuery.trim().length >= 2) {
      url += `&search=${encodeURIComponent(searchQuery.trim())}`;
    }
    if (filterSite) {
      url += `&site=${encodeURIComponent(filterSite)}`;
    }
    if (filterRegularPrice.min) {
      url += `&regular_price_min=${filterRegularPrice.min}`;
    }
    if (filterRegularPrice.max) {
      url += `&regular_price_max=${filterRegularPrice.max}`;
    }
    if (filterSalePrice.min) {
      url += `&sale_price_min=${filterSalePrice.min}`;
    }
    if (filterSalePrice.max) {
      url += `&sale_price_max=${filterSalePrice.max}`;
    }
    if (filterStockStatus) {
      url += `&stock_status=${filterStockStatus}`;
    }
    if (filterCompanyStockStatus) {
      url += `&company_stock_status=${filterCompanyStockStatus}`;
    }
    if (filterBrand) {
      url += `&brand=${encodeURIComponent(filterBrand)}`;
    }

    try {
      const { data } = await axios.get(url, { signal: controller.signal });
      setProducts(data.results || []);
      setPagination({ hasNext: !!data.next, hasPrevious: !!data.previous });
    } catch (err) {
      if (axios.isCancel?.(err) || err.name === "CanceledError") return;
      console.error("Failed to fetch products:", err);
      setError("دریافت محصولات با خطا مواجه شد.");
      setProducts([]);
      setPagination({ hasNext: false, hasPrevious: false });
    } finally {
      setLoading(false);
    }
  }, [
    page,
    searchQuery,
    filterSite,
    filterRegularPrice,
    filterSalePrice,
    filterStockStatus,
    filterCompanyStockStatus,
    filterBrand,
  ]);

  useEffect(() => {
    setSearchText(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    const handler = setTimeout(() => {
      const trimmed = searchText.trim();
      if (trimmed !== searchQuery) {
        const newParams = {};
        if (trimmed.length >= 2) {
          newParams.search = trimmed;
        }
        setSearchParams({ page: "1", ...newParams });
      }
    }, 1300);

    return () => clearTimeout(handler);
  }, [searchText, searchQuery, setSearchParams]);

  useEffect(() => {
    fetchProducts();
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchProducts]);

  const handleUpdateSuccess = useCallback(() => {
    fetchProducts();
  }, [fetchProducts]);

  const openModal = (product) => {
    setSelectedProduct(product);
  };

  const closeModal = () => {
    setSelectedProduct(null);
  };

  const goToPage = (newPage) => {
    if (newPage >= 1) {
      const newParams = { page: newPage.toString() };
      if (searchQuery.length >= 2) {
        newParams.search = searchQuery;
      }
      setSearchParams(newParams);
    }
  };

  const columns = useMemo(
    () => [
      {
        header: <input type="checkbox" className="checkbox" />,
        accessor: null,
        width: "w-10 min-w-[3rem]",
        className: "text-center",
        render: () => <input type="checkbox" className="checkbox" />,
      },
      {
        header: "",
        accessor: "image_url",
        width: "w-24 min-w-[6rem]",
        render: (product) => (
          <div className="size-20 mx-auto flex items-center justify-center overflow-hidden rounded-xl">
            {product.image_url ? (
              <img
                className="object-contain size-full"
                src={product.image_url}
                alt={product.name}
                loading="lazy"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src =
                    "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23f3f4f6'/><g fill='%236b7280' transform='translate(15,15)'><path d='M83.4 16.6c-4.5-4.5-10.8-6.6-17.5-6.6H34.1c-6.7 0-13 2.1-17.5 6.6C12.1 21.1 10 27.4 10 34.1v31.8c0 6.7 2.1 13 6.6 17.5 4.5 4.5 10.8 6.6 17.5 6.6h31.8c6.7 0 13-2.1 17.5-6.6 4.5-4.5 6.6-10.8 6.6-17.5V34.1c0-6.7-2.1-13-6.6-17.5zM73.4 66.2c0 2.4-2 4.4-4.4 4.4H31c-2.4 0-4.4-2-4.4-4.4V31.5c0-2.4 2-4.4 4.4-4.4h38c2.4 0 4.4 2 4.4 4.4v34.7zM36.6 43.1c-2.7 0-4.9-2.2-4.9-4.9s2.2-4.9 4.9-4.9 4.9 2.2 4.9 4.9-2.2 4.9-4.9 4.9zM73.4 66.2c0 2.4-2 4.4-4.4 4.4H31c-2.4 0-4.4-2-4.4-4.4V31.5c0-2.4 2-4.4 4.4-4.4h38c2.4 0 4.4 2 4.4 4.4v34.7zM36.6 43.1c-2.7 0-4.9-2.2-4.9-4.9s2.2-4.9 4.9-4.9 4.9 2.2 4.9 4.9-2.2 4.9-4.9 4.9zM73.4 66.2c0 2.4-2 4.4-4.4 4.4H31c-2.4 0-4.4-2-4.4-4.4V31.5c0-2.4 2-4.4 4.4-4.4h38c2.4 0 4.4 2 4.4 4.4v34.7z'/></g></svg>";
                }}
              />
            ) : (
              <ImageOff className="text-gray-400 w-8 h-8" />
            )}
          </div>
        ),
      },
      {
        header: "نام محصول",
        accessor: "name",
        className: "text-right min-w-[14rem] px-6",
        render: (product) => product.name,
      },
      {
        header: "سایت",
        accessor: "site_name",
        className: "text-right min-w-[10rem] px-6",
        render: (product) => product.site_name || "-",
      },
      {
        header: "قیمت شرکت",
        accessor: "latest_company_price",
        className: "text-right w-28 min-w-[12rem] px-6",
        render: (product) => {
          if (product.latest_company_price?.price != null) {
            return `${formatPrice(product.latest_company_price.price)} تومان`;
          }
          return "-";
        },
      },
      {
        header: "قیمت عادی",
        accessor: "regular_price",
        className: "text-right w-28 min-w-[12rem] px-6",
        render: (product) =>
          product.regular_price
            ? `${formatPrice(product.regular_price)} تومان`
            : "-",
      },
      {
        header: "قیمت فروش",
        accessor: "price",
        className: "text-right w-28 min-w-[12rem] px-6",
        render: (product) =>
          product.price ? `${formatPrice(product.price)} تومان` : "-",
      },
      {
        header: "تخفیف",
        accessor: "discount_percentage",
        className: "text-right w-20 min-w-[12rem] px-6",
        render: (product) => {
          if (
            product.regular_price != null &&
            product.price != null &&
            product.regular_price > product.price
          ) {
            const discount =
              ((product.regular_price - product.price) / product.regular_price) *
              100;
            return `${discount.toFixed(1)}%`;
          }
          return "-";
        },
      },
      {
        header: "وضعیت",
        accessor: "stock_status",
        className: "text-right w-20 min-w-[10rem] px-6",
        render: (product) =>
          product.stock_status === "instock" ? (
            <span className="text-green-600 font-semibold">موجود</span>
          ) : (
            <span className="text-red-600 font-semibold">ناموجود</span>
          ),
      },
      {
        header: "",
        accessor: "edit",
        className: "w-12 min-w-[8rem] px-6",
        render: (product) => (
          <button
            className="p-1 rounded-full text-gray-600 hover:text-blue-600 transition"
            onClick={() => openModal(product)}
            aria-label={`ویرایش محصول ${product.name}`}
          >
            <Pencil size={24} />
          </button>
        ),
      },
      {
        header: "",
        accessor: "stats",
        className: "w-12 min-w-[8rem]",
        render: (product) => (
          <Link
            to={`/products/${product.id}`}
            className="p-1 rounded-full text-gray-600 hover:text-blue-600 transition"
            aria-label={`آمار محصول ${product.name}`}
          >
            <ChartSpline size={24} />
          </Link>
        ),
      },
    ],
    []
  );

  return (
    <div className="flex flex-col h-full">
      <div className="bg-white rounded-3xl shadow-md p-6 w-full mx-auto flex flex-col gap-6">
        <input
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="جستجو..."
          className="input input-bordered input-primary w-full rounded-xl"
          spellCheck={false}
        />
      </div>

      <div className="flex-1 overflow-hidden pt-1">
        <div className="bg-white rounded-xl shadow-md w-full h-full overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-gray-400 scrollbar-track-gray-100 no-scrollbar">
          {loading ? (
            <div className="text-center py-20 text-gray-500 text-lg font-medium">
              در حال بارگذاری...
            </div>
          ) : error ? (
            <div className="text-center text-red-600 py-20 text-lg font-medium">
              {error}
            </div>
          ) : (
            <ProductTable products={products} columns={columns} />
          )}
        </div>
      </div>

      <div className="flex justify-center gap-3 mt-4">
        <button
          className="btn btn-sm btn-outline"
          disabled={!pagination.hasPrevious || loading}
          onClick={() => goToPage(page - 1)}
          aria-label="صفحه قبل"
        >
          «
        </button>
        <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${page}`}</button>
        <button
          className="btn btn-sm btn-outline"
          disabled={!pagination.hasNext || loading}
          onClick={() => goToPage(page + 1)}
          aria-label="صفحه بعد"
        >
          »
        </button>
      </div>

      {selectedProduct && (
        <ProductEditModal
          product={selectedProduct}
          onClose={closeModal}
          onUpdateSuccess={handleUpdateSuccess}
        />
      )}
    </div>
  );
});

export default Products;