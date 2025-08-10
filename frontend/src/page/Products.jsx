import React, { useState, useEffect, useCallback } from "react";
import axios from "../utils/axiosInstance";
import { useSearchParams, Link } from "react-router-dom";
import ProductRowExpandable from "../components/ProductRowExpandable";
import ProductEditModal from "../components/ProductEditModal";
import { Pencil, ChartSpline } from "lucide-react";
import { formatPrice } from "../utils/formatPrice";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";

export default function Products() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parseInt(searchParams.get("page") || "1", 10);
  const searchQuery = searchParams.get("search") || "";

  const [searchText, setSearchText] = useState(searchQuery);
  const [expandedRow, setExpandedRow] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);

  const queryClient = useQueryClient();

  const buildUrl = useCallback(() => {
    const params = new URLSearchParams();
    params.set("page", page.toString());
    const trimmedSearch = searchQuery.trim();
    if (trimmedSearch.length >= 2) {
      params.set("search", trimmedSearch);
    }
    return `products-reference/?${params.toString()}`;
  }, [page, searchQuery]);

  const {
    data,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["products", page, searchQuery],
    queryFn: async () => {
      const res = await axios.get(buildUrl());
      return res.data;
    },
    keepPreviousData: true,
    staleTime: 5 * 60 * 1000,
    onError: (err) => {
      console.error("خطا در دریافت محصولات:", err);
      toast.error("دریافت محصولات با خطا مواجه شد.");
    },
  });

  const mutation = useMutation({
    mutationFn: (updatedProduct) =>
      axios.put(`/products/${updatedProduct.id}/`, updatedProduct),
    onSuccess: () => {
      toast.success("محصول با موفقیت ویرایش شد");
      queryClient.invalidateQueries(["products"]);
      closeModal();
    },
    onError: () => {
      toast.error("خطا در ویرایش محصول");
    },
  });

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

  const goToPage = (newPage) => {
    if (newPage >= 1) {
      const newParams = { page: newPage.toString() };
      if (searchQuery.length >= 2) newParams.search = searchQuery;
      setSearchParams(newParams);
    }
  };

  const openModal = (product) => setSelectedProduct(product);
  const closeModal = () => setSelectedProduct(null);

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
                e.target.src = "/fallback-image.png";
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
            <span className="text-sm">{formatPrice(p.latest_company_price.price)} تومان</span>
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
            <span className="text-sm">{formatPrice(p.regular_price)} تومان</span>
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
          if (p.regular_price != null && p.price != null && p.regular_price > p.price) {
            const discount = ((p.regular_price - p.price) / p.regular_price) * 100;
            return <span className="text-sm">{discount.toFixed(1)}%</span>;
          }
          return p.discount_percent;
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
          {isLoading ? (
            <div className="text-center py-20 text-gray-500 text-lg font-medium">
              در حال بارگذاری...
            </div>
          ) : isError ? (
            <div className="text-center text-red-600 py-20 text-lg font-medium">
              دریافت محصولات با خطا مواجه شد.
            </div>
          ) : (
            <table className="w-full border-collapse table-auto">
              <thead>
                <tr>
                  {columns.map((col, idx) => (
                    <th
                      key={idx}
                      className={`${col.className || ""} ${col.width || ""} py-3 px-2 text-right border-b border-gray-300`}
                    >
                      {col.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data?.results?.map((product) => (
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
          disabled={!data?.previous || isLoading}
          onClick={() => goToPage(page - 1)}
          aria-label="صفحه قبل"
        >
          «
        </button>
        <button className="btn btn-sm btn-disabled cursor-default">{`صفحه ${page}`}</button>
        <button
          className="btn btn-sm btn-outline"
          disabled={!data?.next || isLoading}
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
          onUpdateSuccess={() => {
            queryClient.invalidateQueries(["products"]);
            closeModal();
          }}
          mutation={mutation} // اگر نیاز بود میتونی اینجا پاس بدی
        />
      )}
    </div>
  );
}
