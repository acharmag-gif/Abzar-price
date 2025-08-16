// Products.jsx
import React, { useState, useEffect, useCallback } from "react";
import axios from "../utils/axiosInstance";
import { useSearchParams, Link } from "react-router-dom";
import ProductRowExpandable from "../components/ProductRowExpandable";
import ProductEditModal from "../components/ProductEditModal";
import { Pencil, ChartSpline } from "lucide-react";
import { formatPrice } from "../utils/formatPrice";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";

/**
 * فرض: baseURL در axiosInstance = /api/
 * پس اين مسيرها، به /api/... فراخواني مي‌شوند.
 */
const UPDATE_SYNC_URL = (id) => `/products/${id}/update-sync/`;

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
    const trimmed = searchQuery.trim();
    if (trimmed.length >= 2) params.set("search", trimmed);
    return `products-reference/?${params.toString()}`;
  }, [page, searchQuery]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["products", page, searchQuery],
    queryFn: async () => {
      const res = await axios.get(buildUrl());
      return res.data;
    },
    keepPreviousData: true,
    staleTime: 5 * 60 * 1000,
    onError: () => toast.error("دريافت محصولات با خطا مواجه شد"),
  });

  // شنونده‌ی رويداد بعد از تعريف refetch
  useEffect(() => {
    const handler = () => refetch();
    window.addEventListener("product-updated", handler);
    return () => window.removeEventListener("product-updated", handler);
  }, [refetch]);

  const mutation = useMutation({
    mutationFn: ({ id, payload }) => axios.put(UPDATE_SYNC_URL(id), payload),
    onSuccess: () => {
      toast.success("محصول با موفقيت به روز شد");
      queryClient.invalidateQueries({ queryKey: ["products"] });
      refetch();
      closeModal();
    },
    onError: (err) => {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.errors ||
        err?.response?.data?.detail ||
        "خطا در به روزرساني محصول";
      toast.error(typeof msg === "string" ? msg : "خطا در به روزرساني محصول");
    },
  });

  useEffect(() => {
    const t = setTimeout(() => {
      const trimmed = searchText.trim();
      if (trimmed !== searchQuery) {
        const next = {};
        if (trimmed.length >= 2) next.search = trimmed;
        setSearchParams({ page: "1", ...next });
      }
    }, 1300);
    return () => clearTimeout(t);
  }, [searchText, searchQuery, setSearchParams]);

  const goToPage = (newPage) => {
    if (newPage < 1) return;
    const next = { page: newPage.toString() };
    if (searchQuery.length >= 2) next.search = searchQuery;
    setSearchParams(next);
  };

  const openModal = (product) => setSelectedProduct(product);
  const closeModal = () => setSelectedProduct(null);

  const StatusBadge = ({ status }) =>
    status === "instock" ? (
      <span className="badge badge-success badge-sm">موجود</span>
    ) : (
      <span className="badge badge-error badge-sm">ناموجود</span>
    );

  const columns = React.useMemo(
    () => [
      {
        header: <input type="checkbox" className="checkbox" />,
        accessor: null,
        className: "text-center w-8 px-5",
        render: () => <input type="checkbox" className="checkbox" />,
      },
      {
        header: "",
        accessor: "image_url",
        width: "min-w-12",
        className: "text-center px-3",
        render: (p) =>
          p.image_url ? (
            <img
              src={p.image_url}
              alt={p.name}
              className="object-contain min-w-12 h-20 mx-auto rounded-2xl"
              loading="lazy"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = "/fallback-image.png";
              }}
            />
          ) : (
            <div className="w-20 h-20 mx-auto bg-gray-100 rounded-2xl px-3" />
          ),
      },
      {
        header: "نام محصول",
        accessor: "name",
        className: "text-right px-3",
        render: (p) => (
          <span
            className="text-sm truncate block max-w-xs font-medium"
            title={p.name}
          >
            {p.name}
          </span>
        ),
      },
      {
        header: "سايت",
        accessor: "site_name",
        className: "text-right px-3",
        render: (p) => (
          <span className="text-xs font-medium">{p.site_name || "-"}</span>
        ),
      },
      // قيمت شرکت
      {
        header: "قیمت شرکت",
        accessor: "latest_company_price",
        className: "text-right px-3 font-medium",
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
        header: "قيمت عادي",
        accessor: "regular_price",
        className: "text-right px-3 font-medium",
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
        header: "قيمت فروش",
        accessor: "sale_price",
        className: "text-right px-3 font-medium",
        render: (p) =>
          p.sale_price != null ? (
            <span className="text-sm">{formatPrice(p.sale_price)} تومان</span>
          ) : (
            "-"
          ),
      },
      {
        header: "تخفيف",
        accessor: "discount_percent",
        className: "text-right w-12 px-3 font-medium",
        render: (p) =>
          p.discount_percent != null && p.discount_percent !== "0" ? (
            <span className="text-sm">
              {Number(p.discount_percent).toFixed(2).replace(/\.00$/, "")}%
            </span>
          ) : (
            "-"
          ),
      },
      {
        header: "وضعيت",
        accessor: "stock_status",
        className: "text-center w-12 px-3 font-medium",
        render: (p) => <StatusBadge status={p.stock_status} />,
      },
      {
        header: "",
        accessor: "edit",
        className: "w-8 px-3",
        render: (p) => (
          <button
            className="p-1 rounded-full text-gray-600 hover:text-blue-600 transition"
            aria-haspopup="dialog"
            aria-label={`ويرايش محصول ${p.name}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openModal(p);
            }}
          >
            <Pencil size={18} />
          </button>
        ),
      },
      {
        header: "",
        accessor: "stats",
        className: "w-8 px-3",
        render: (p) => (
          <Link
            to={`/products/${p.id}`}
            className="rounded-full text-gray-600 hover:text-blue-600 transition"
            aria-label={`آمار محصول ${p.name}`}
            onClick={(e) => e.stopPropagation()}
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
      <div className="bg-white rounded-3xl shadow-md pt-4 w-full mx-auto flex flex-col gap-6">
        <input
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="جستجو..."
          className="input input-bordered input-primary w-full rounded-xl"
          spellCheck={false}
          aria-label="جستجوي محصول"
        />
      </div>

      <div className="flex-1 overflow-hidden pt-6">
        <div className="bg-white rounded-xl shadow-md w-full h-full overflow-y-auto scrollbar-thin scrollbar-thumb-gray-400 scrollbar-track-gray-100 no-scrollbar">
          {isLoading ? (
            <div className="text-center py-20 text-gray-500 text-lg font-medium">
              در حال بارگذاري...
            </div>
          ) : isError ? (
            <div className="text-center text-red-600 py-20 text-lg font-medium">
              دريافت محصولات با خطا مواجه شد
            </div>
          ) : (
            <>
              {/* دسکتاپ */}
              <div className="hidden md:block">
                <table className="w-full border-collapse table-auto">
                  <thead>
                    <tr>
                      {columns.map((col, idx) => (
                        <th
                          key={idx}
                          className={`${col.className || ""} ${col.width || ""} py-3 text-right border-b border-gray-300`}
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
              </div>

              {/* موبايل */}
              <div className="md:hidden">
                <table className="w-full border-collapse table-auto">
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
              </div>
            </>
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
            queryClient.invalidateQueries({ queryKey: ["products"] });
            refetch();
            closeModal();
          }}
          mutation={mutation}
        />
      )}
    </div>
  );
}
