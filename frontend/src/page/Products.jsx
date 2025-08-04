import React, { useState, useEffect, useRef, useCallback } from "react";
import axios from "../utils/axiosInstance";
import { useSearchParams, Link } from "react-router-dom";
import ProductTable from "../components/ProductTable";
import ProductEditModal from "../components/ProductEditModal";
import { Pencil, ChartSpline, ImageOff } from "lucide-react";
import { formatPrice } from "../utils/formatPrice";

export default function Products() {
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [error, setError] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [pagination, setPagination] = useState({
    hasNext: false,
    hasPrevious: false,
  });
  const [loading, setLoading] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const page = parseInt(searchParams.get("page") || "1", 10);
  const searchQuery = searchParams.get("search") || "";

  const abortControllerRef = useRef(null);
  console.log(products);
  const fetchProducts = useCallback(() => {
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

    axios
      .get(url, { signal: controller.signal })
      .then(({ data }) => {
        setProducts(data.results || []);
        setPagination({ hasNext: !!data.next, hasPrevious: !!data.previous });
        setLoading(false);
      })
      .catch((err) => {
        if (axios.isCancel?.(err) || err.name === "CanceledError") return;

        setError("نتیجه‌ای یافت نشد");
        setProducts([]);
        setPagination({ hasNext: false, hasPrevious: false });
        setLoading(false);
      });
  }, [page, searchQuery]);

  useEffect(() => {
    setSearchText(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    const handler = setTimeout(() => {
      const trimmed = searchText.trim();

      if (trimmed !== searchQuery) {
        setSearchParams({
          page: "1",
          ...(trimmed.length >= 2 ? { search: trimmed } : {}),
        });
      }
    }, 300);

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

  const openModal = (product) => {
    setSelectedProduct(product);
  };

  const closeModal = () => {
    setSelectedProduct(null);
    fetchProducts();
  };

  const goToPage = (newPage) => {
    if (newPage >= 1) {
      setSearchParams({
        page: newPage.toString(),
        ...(searchQuery.length >= 2 ? { search: searchQuery } : {}),
      });
    }
  };

  const columns = [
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
      render: (product) =>
        product.image_url ? (
          <img
            className="w-20 h-20 rounded-2xl object-cover mx-auto px-6"
            src={product.image_url}
            alt={product.name}
            loading="lazy"
            onError={(e) => {
              e.target.onerror = null;
              e.target.style.display = "none";
            }}
          />
        ) : (
          <div className="w-20 h-20 flex items-center justify-center">
            <ImageOff className="text-gray-400 w-8 h-8" />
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
      header: "قیمت شرکت",
      accessor: "latest_company_price",
      className: "text-right w-28 min-w-[12rem] px-6",
      render: (product) => {
        if (product.latest_company_price?.price != null) {
          return `${formatPrice(
            product.latest_company_price.price.toLocaleString()
          )} تومان`;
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
          ? formatPrice(product.regular_price.toLocaleString()) + " تومان"
          : "-",
    },
    {
      header: "قیمت فروش",
      accessor: "price",
      className: "text-right w-28 min-w-[12rem] px-6",
      render: (product) =>
        product.price
          ? formatPrice(product.price.toLocaleString()) + " تومان"
          : "-",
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
  ];

  return (
    <div className="">
      {/* فیلتر جستجو */}
      <div className="flex justify-center">
        <div className="bg-white rounded-3xl shadow-md p-4 w-full max-w-4xl">
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="جستجو..."
            className="w-full bg-gray-100 rounded-xl py-3 px-5 outline-none placeholder-gray-500 focus:ring-2 focus:ring-blue-400 transition"
            spellCheck={false}
          />
        </div>
      </div>

      {/* جدول محصولات */}
      <div className="flex-1 overflow-hidden">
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

      {/* صفحه‌بندی */}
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

      {/* مودال ویرایش */}
      {selectedProduct && (
        <ProductEditModal product={selectedProduct} onClose={closeModal} />
      )}
    </div>
  );
}
