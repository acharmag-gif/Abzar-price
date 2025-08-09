import React, { useState, useEffect, useRef, useCallback } from "react";
import axios from "../utils/axiosInstance";
import { useSearchParams, Link } from "react-router-dom";
import ProductRowExpandable from "../components/ProductRowExpandable";
import ProductEditModal from "../components/ProductEditModal";
import { Pencil, ChartSpline } from "lucide-react";
import { formatPrice } from "../utils/formatPrice";

export default function Products() {
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [error, setError] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({
    hasNext: false,
    hasPrevious: false,
  });
  const [expandedRow, setExpandedRow] = useState(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const page = parseInt(searchParams.get("page") || "1", 10);
  const searchQuery = searchParams.get("search") || "";

  const abortControllerRef = useRef(null);

  const buildUrl = useCallback(() => {
    const params = new URLSearchParams();
    params.set("page", page.toString());

    const trimmedSearch = searchQuery.trim();
    if (trimmedSearch.length >= 2) {
      params.set("search", trimmedSearch);
    }
    return `products-reference/?${params.toString()}`;
  }, [page, searchQuery]);

  const fetchProducts = useCallback(async () => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setError(null);
    setLoading(true);

    try {
      const { data } = await axios.get(buildUrl(), {
        signal: controller.signal,
      });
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
  }, [buildUrl]);

  useEffect(() => {
    setSearchText(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    const handler = setTimeout(() => {
      const trimmed = searchText.trim();
      if (trimmed !== searchQuery) {
        const newParams = {};
        if (trimmed.length >= 2) newParams.search = trimmed;
        setSearchParams({ page: "1", ...newParams });
      }
    }, 1300);

    return () => clearTimeout(handler);
  }, [searchText, searchQuery, setSearchParams]);

  useEffect(() => {
    fetchProducts();
    return () => {
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, [fetchProducts]);

  const handleUpdateSuccess = useCallback(() => {
    fetchProducts();
    closeModal();
  }, [fetchProducts]);

  const openModal = (product) => setSelectedProduct(product);
  const closeModal = () => setSelectedProduct(null);

  const goToPage = (newPage) => {
    if (newPage >= 1) {
      const newParams = { page: newPage.toString() };
      if (searchQuery.length >= 2) newParams.search = searchQuery;
      setSearchParams(newParams);
    }
  };

  const columns = React.useMemo(
    () => [
      {
        header: <input type="checkbox" className="checkbox" />,
        accessor: null,
        width: "w-8",
        className: "text-center",
        render: () => <input type="checkbox" className="checkbox" />,
      },
      {
        header: "",
        accessor: "image_url",
        width: "w-20",
        className: "text-center",
        render: (p) =>
          p.image_url ? (
            <img
              src={p.image_url}
              alt={p.name}
              className="object-contain w-20 h-20 mx-auto rounded-2xl"
              loading="lazy"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = "/fallback-image.png"; // optional fallback image
              }}
            />
          ) : (
            <div className="w-20 h-20 mx-auto bg-gray-100 rounded-2xl" />
          ),
      },
      {
        header: "نام محصول",
        accessor: "name",
        className: "text-right px-2",
        render: (p) => (
          <span className="text-sm truncate block max-w-xs" title={p.name}>
            {p.name}
          </span>
        ),
      },
      {
        header: "سایت",
        accessor: "site_name",
        className: "text-right px-2",
        render: (p) => <span className="text-xs">{p.site_name || "-"}</span>,
      },
      {
        header: "قیمت شرکت",
        accessor: "latest_company_price",
        className: "text-right px-2",
        render: (p) =>
          p.latest_company_price?.price != null ? (
            <span className="text-sm">
              {formatPrice(p.latest_company_price.price)} تومان
            </span>
          ) : (
            "-"
          ),
      },
      {
        header: "قیمت عادی",
        accessor: "regular_price",
        className: "text-right px-2",
        render: (p) =>
          p.regular_price != null ? (
            <span className="text-sm">
              {formatPrice(p.regular_price)} تومان
            </span>
          ) : (
            "-"
          ),
      },
      {
        header: "قیمت فروش",
        accessor: "price",
        className: "text-right px-2",
        render: (p) =>
          p.price != null ? (
            <span className="text-sm">{formatPrice(p.price)} تومان</span>
          ) : (
            "-"
          ),
      },
      {
        header: "تخفیف",
        accessor: "discount_percentage",
        className: "text-right w-16 px-2",
        render: (p) => {
          if (
            p.regular_price != null &&
            p.price != null &&
            p.regular_price > p.price
          ) {
            const discount =
              ((p.regular_price - p.price) / p.regular_price) * 100;
            return <span className="text-sm">{discount.toFixed(1)}%</span>;
          }
          return "-";
        },
      },
      {
        header: "وضعیت",
        accessor: "stock_status",
        className: "text-center w-16 px-2",
        render: (p) =>
          p.stock_status === "instock" ? (
            <span className="text-green-600 font-semibold text-sm">موجود</span>
          ) : (
            <span className="text-red-600 font-semibold text-sm">ناموجود</span>
          ),
      },
      {
        header: "",
        accessor: "edit",
        className: "w-10 px-2",
        render: (p) => (
          <button
            className="p-1 rounded-full text-gray-600 hover:text-blue-600 transition"
            onClick={() => openModal(p)}
            aria-label={`ویرایش محصول ${p.name}`}
          >
            <Pencil size={18} />
          </button>
        ),
      },
      {
        header: "",
        accessor: "stats",
        className: "w-10 px-2",
        render: (p) => (
          <Link
            to={`/products/${p.id}`}
            className=" rounded-full text-gray-600 hover:text-blue-600 transition"
            aria-label={`آمار محصول ${p.name}`}
          >
            <ChartSpline size={18} />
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
          aria-label="جستجوی محصول"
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
            <table className="w-full border-collapse table-auto">
              <thead>
                <tr>
                  {columns.map((col, idx) => (
                    <th
                      key={idx}
                      className={`${col.className || ""} ${
                        col.width || ""
                      } py-3 px-2 text-right border-b border-gray-300`}
                    >
                      {col.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <ProductRowExpandable
                    key={product.id}
                    product={product}
                    columns={columns}
                    expandedRow={expandedRow}
                    setExpandedRow={setExpandedRow}
                    openModal={openModal}
                  />
                ))}
              </tbody>
            </table>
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
}
