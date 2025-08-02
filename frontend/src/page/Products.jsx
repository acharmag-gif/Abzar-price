import React, { useState, useEffect, useRef, useCallback } from "react";
import axios from "axios";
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
  const prevSearchTextRef = useRef("");

  const [searchParams, setSearchParams] = useSearchParams();
  const page = parseInt(searchParams.get("page") || "1", 10);

  const modalRef = useRef(null);
  const cancelTokenRef = useRef(null);

  const fetchProducts = useCallback(() => {
    if (cancelTokenRef.current) {
      cancelTokenRef.current.cancel("Operation canceled due to new request.");
    }
    cancelTokenRef.current = axios.CancelToken.source();

    setError(null);
    setLoading(true);

    const trimmedSearch = searchText.trim();
    let url = `http://localhost:8000/api/all-products/?page=${page}`;

    if (trimmedSearch.length >= 2) {
      url += `&search=${encodeURIComponent(trimmedSearch)}`;
    }

    axios
      .get(url, { cancelToken: cancelTokenRef.current.token })
      .then(({ data }) => {
        setProducts(data.results || []);
        setPagination({ hasNext: !!data.next, hasPrevious: !!data.previous });
        setLoading(false);
      })
      .catch((error) => {
        if (axios.isCancel(error)) {
          return;
        }
        setError("نتیجه‌ای یافت نشد");
        setProducts([]);
        setPagination({ hasNext: false, hasPrevious: false });
        setLoading(false);
      });
  }, [page, searchText]);

  useEffect(() => {
    if (searchText.trim() !== prevSearchTextRef.current.trim()) {
      prevSearchTextRef.current = searchText;
      if (page !== 1) {
        setSearchParams({
          page: "1",
          ...(searchText.trim() && { search: searchText.trim() }),
        });
      }
    }
  }, [searchText, page, setSearchParams]);

  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      fetchProducts();
    }, 300);

    return () => {
      clearTimeout(delayDebounce);
      if (cancelTokenRef.current) {
        cancelTokenRef.current.cancel("Cleanup on unmount");
      }
    };
  }, [fetchProducts]);

  const openModal = (product) => {
    setSelectedProduct(product);
    modalRef.current?.showModal();
  };

  const closeModal = () => {
    modalRef.current?.close();
    setSelectedProduct(null);
    fetchProducts();
  };

  const goToPage = (newPage) => {
    if (newPage >= 1) {
      setSearchParams({
        page: newPage.toString(),
        ...(searchText.trim() && { search: searchText.trim() }),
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
            className="w-20 h-20 rounded-2xl object-cover mx-auto"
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
      className: "text-right min-w-[14rem]",
      render: (product) => product.name,
    },
    {
      header: "قیمت شرکت",
      accessor: "company_price",
      className: "text-right w-28 min-w-[12rem]",
      render: (product) =>
        product.latest_company_price ? (
          formatPrice(
            Number(product.latest_company_price.price).toLocaleString()
          ) + " تومان"
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
    {
      header: "قیمت عادی",
      accessor: "regular_price",
      className: "text-right w-28 min-w-[12rem]",
      render: (product) =>
        formatPrice(product.regular_price.toLocaleString()) + " تومان",
    },
    {
      header: "قیمت فروش",
      accessor: "price",
      className: "text-right w-28 min-w-[12rem]",
      render: (product) =>
        formatPrice(product.price.toLocaleString()) + " تومان",
    },
    {
      header: "وضعیت",
      accessor: "stock_status",
      className: "text-right w-20 min-w-[10rem]",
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
      className: "w-12 min-w-[8rem]",
      render: (product, onEdit) => (
        <button
          className="p-1 rounded-full text-gray-600"
          onClick={() => onEdit(product)}
          aria-label={`ویرایش محصول ${product.name}`}>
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
          className="p-1 rounded-full text-gray-600">
          <ChartSpline size={24} />
        </Link>
      ),
    },
  ];

  return (
    <div className="w-full h-screen flex flex-col px-4 py-6 gap-4">
      {/* فیلتر جستجو */}
      <div className="w-full flex justify-center">
        <div className="bg-white rounded-3xl shadow-md p-4 w-7/8">
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="جستجو..."
            className="w-full bg-gray-100 rounded-md py-2 px-4 outline-none placeholder-gray-500 focus:ring-2 focus:ring-blue-400 transition"
          />
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        <div className="no-scrollbar bg-white rounded-xl shadow-md w-full h-full overflow-y-auto p-4 scrollbar-thin scrollbar-thumb-gray-400 scrollbar-track-gray-100">
          {loading ? (
            <div className="text-center py-20 text-gray-500">
              در حال بارگذاری...
            </div>
          ) : error ? (
            <div className="text-center text-red-500 py-20">{error}</div>
          ) : (
            <ProductTable
              products={products}
              columns={columns}
              onEdit={openModal}
            />
          )}
        </div>
      </div>

      {/* صفحه‌بندی */}
      <div className="join my-2 flex justify-center">
        <button
          className="join-item btn"
          disabled={!pagination.hasPrevious || loading}
          onClick={() => goToPage(page - 1)}
          aria-label="صفحه قبل">
          «
        </button>
        <button className="join-item btn" disabled>
          صفحه {page}
        </button>
        <button
          className="join-item btn"
          disabled={!pagination.hasNext || loading}
          onClick={() => goToPage(page + 1)}
          aria-label="صفحه بعد">
          »
        </button>
      </div>

      {/* مودال ویرایش */}
      {selectedProduct && (
        <ProductEditModal
          ref={modalRef}
          product={selectedProduct}
          onClose={closeModal}
        />
      )}
    </div>
  );
}
