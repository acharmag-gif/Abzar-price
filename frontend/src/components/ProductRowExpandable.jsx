// ProductRowExpandable.jsx
import React, { useState, useCallback, useEffect } from "react";
import axios from "../utils/axiosInstance";
import { formatPrice } from "../utils/formatPrice";
import { Pencil, ChartSpline, Store, ChevronDown } from "lucide-react";
import { Link } from "react-router-dom";

const ProductRowExpandable = ({
  product,
  columns,
  expandedRow,
  setExpandedRow,
  openModal,
}) => {
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [errorRelated, setErrorRelated] = useState(null);

  const isExpanded = expandedRow === product.id;

  const safeOpenModal = useCallback(
    (e) => {
      e?.stopPropagation?.();
      if (typeof openModal === "function") {
        openModal(product);
      } else {
        console.warn("openModal prop is missing or not a function");
      }
    },
    [openModal, product]
  );

  const fetchRelatedProducts = async () => {
    if (!product.sku) {
      setErrorRelated("SKU برای این محصول وجود ندارد.");
      return;
    }
    setLoadingRelated(true);
    setErrorRelated(null);
    try {
      const response = await axios.get(`/reference-products/${product.sku}/`);
      setRelatedProducts(response.data.related_products || []);
    } catch (err) {
      setErrorRelated(
        err?.response?.data?.detail || "خطا در دریافت محصولات مرتبط"
      );
      setRelatedProducts([]);
    } finally {
      setLoadingRelated(false);
    }
  };

  const toggleExpand = () => {
    if (isExpanded) {
      setExpandedRow(null);
    } else {
      setExpandedRow(product.id);
      fetchRelatedProducts(); // هر بار باز می‌شود، تازه بگیر
    }
  };

  // وقتی مودال آپدیت شد، اگر همین محصول بود:
  // - اگر آکاردئون بازه → همین حالا refetch
  // - اگر بسته است → لیست مرتبط‌ها را خالی کن تا موقع بازشدن refetch شود
  useEffect(() => {
    const onProductUpdated = (ev) => {
      const updatedId = ev?.detail?.id;
      if (updatedId !== product.id) return;

      if (isExpanded) {
        fetchRelatedProducts();
      } else {
        setRelatedProducts([]); // باعث می‌شود دفعه بعد با onToggle دوباره fetch کند
      }
    };
    window.addEventListener("product-updated", onProductUpdated);
    return () => window.removeEventListener("product-updated", onProductUpdated);
  }, [isExpanded, product.id]); // fetchRelatedProducts از اسکوپ می‌آید

  // ---- نگاشت محصول مرتبط با ساختار فلت ----
  const mapRelatedProductToColumns = (related) => {
    const toNum = (v) =>
      v == null || v === "" || isNaN(Number(v)) ? null : Number(v);

    const regular = toNum(related.regular_price);
    const sale = toNum(related.sale_price);

    // اگر API درصد تخفیف دارد، از خودش؛ وگرنه محاسبه
    const discountPercent =
      related.discount_percent != null && related.discount_percent !== ""
        ? Number(related.discount_percent)
        : regular != null && sale != null && regular > sale
        ? Number((((regular - sale) / regular) * 100).toFixed(2))
        : null;

    // قیمت شرکت
    let latestCompanyPrice = null;
    if (related.latest_company_price?.price != null) {
      latestCompanyPrice = { price: toNum(related.latest_company_price.price) };
    } else if (related.latest_company_price != null) {
      const cp = toNum(related.latest_company_price);
      latestCompanyPrice = cp != null ? { price: cp } : null;
    } else if (related.company_price != null) {
      const cp = toNum(related.company_price);
      latestCompanyPrice = cp != null ? { price: cp } : null;
    }

    return {
      ...related,
      name: related.name || "-",
      site_name: related.site_name || "-",
      image_url: related.image_url || null,
      regular_price: regular,
      sale_price: sale,
      discount_percent: discountPercent,
      latest_company_price: latestCompanyPrice,
      stock_status: related.stock_status || "outofstock",
    };
  };

  const contentColumns = columns.filter(
    (col) =>
      ![
        "checkbox-placeholder",
        "image-placeholder",
        "edit-placeholder",
        "stats-placeholder",
      ].includes(col.accessor)
  );

  const Price = ({ value }) =>
    value == null ? <span>-</span> : <span>{formatPrice(value)} تومان</span>;

  const StatusBadge = ({ status }) => (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium border ${
        status === "instock"
          ? "bg-emerald-50 text-emerald-600 border-emerald-100"
          : "bg-rose-50 text-rose-600 border-rose-100"
      }`}
    >
      {status === "instock" ? "موجود" : "ناموجود"}
    </span>
  );

  // برای کارت موبایل
  const hasDiscount =
    product?.regular_price != null &&
    product?.sale_price != null &&
    Number(product.regular_price) > Number(product.sale_price);

  return (
    <>
      {/* Desktop / Tablet Row */}
      <tr
        className="hidden md:table-row hover:bg-neutral-50 text-zinc-500 font-bold hover:text-black cursor-pointer"
        onClick={toggleExpand}
      >
        {columns.map((col, idx) => (
          <td
            key={idx}
            className={`${col.className || ""} ${
              col.width || ""
            } px-6 py-4 whitespace-nowrap text-sm text-gray-900`}
          >
            {(() => {
              if (col.accessor === "edit-placeholder") {
                return (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-gray-700 hover:bg-gray-50 active:scale-95 transition"
                    onClick={safeOpenModal}
                    aria-label={`ویرایش محصول ${product.name}`}
                  >
                    <Pencil size={14} />
                    <span>ویرایش</span>
                  </button>
                );
              }
              if (col.accessor === "stats-placeholder") {
                return (
                  <Link
                    to={`/products/${product.id}`}
                    className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-gray-700 hover:bg-gray-50 active:scale-95 transition"
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`آمار محصول ${product.name}`}
                  >
                    <ChartSpline size={14} />
                    <span>آمار</span>
                  </Link>
                );
              }
              return col.render
                ? col.render(product)
                : product[col.accessor] || "-";
            })()}
          </td>
        ))}
      </tr>

      {/* Desktop expanded content */}
      {isExpanded && (
        <>
          {loadingRelated && (
            <tr className="hidden md:table-row bg-gray-50">
              <td
                colSpan={columns.length}
                className="px-6 py-4 text-center text-sm text-gray-500"
              >
                در حال بارگذاری...
              </td>
            </tr>
          )}
          {errorRelated && !loadingRelated && (
            <tr className="hidden md:table-row bg-gray-50">
              <td
                colSpan={columns.length}
                className="px-6 py-4 text-center text-sm text-red-500"
              >
                {errorRelated}
              </td>
            </tr>
          )}
          {!errorRelated && !loadingRelated && relatedProducts.length === 0 && (
            <tr className="hidden md:table-row bg-gray-50">
              <td
                colSpan={columns.length}
                className="px-6 py-4 text-center text-sm text-gray-500"
              >
                هیچ محصول مرتبطی یافت نشد.
              </td>
            </tr>
          )}
          {!errorRelated && !loadingRelated && relatedProducts.length > 0 && (
            <>
              {relatedProducts.map((related) => {
                const m = mapRelatedProductToColumns(related);
                return (
                  <tr key={related.id} className="hidden md:table-row bg-gray-50">
                    {columns.map((col, idx) => (
                      <td
                        key={idx}
                        className={`${col.className || ""} ${
                          col.width || ""
                        } px-6 py-4 whitespace-nowrap text-sm text-gray-900`}
                      >
                        {contentColumns.includes(col)
                          ? col.render
                            ? col.render(m)
                            : m[col.accessor] || "-"
                          : ""}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </>
          )}
        </>
      )}

      {/* Mobile Card */}
      <tr className="md:hidden">
        <td colSpan={columns.length} className="p-2">
          <div className="rounded-2xl border border-gray-100 bg-white shadow-sm hover:shadow-md transition-all overflow-hidden">
            <div className="flex items-start gap-3 p-3">
              {product.image_url ? (
                <img
                  src={product.image_url}
                  alt={product.name}
                  className="w-20 h-20 rounded-xl object-contain bg-gray-50 flex-shrink-0"
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = "/fallback-image.png";
                  }}
                />
              ) : (
                <div className="w-20 h-20 rounded-xl bg-gray-100 flex-shrink-0" />
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h3
                    className="text-[13px] font-semibold leading-5 line-clamp-2"
                    title={product.name}
                  >
                    {product.name}
                  </h3>
                </div>

                <div className="mt-2 flex items-end justify-between gap-2">
                  <div className="flex flex-col">
                    {/* اگر sale_price هست: فروش + درصد؛ وگرنه عادی + وضعیت */}
                    {product?.sale_price != null ? (
                      <>
                        <div className="text-xs text-gray-500">قیمت فروش</div>
                        <div className="text-base font-bold">
                          <Price value={product.sale_price} />
                        </div>
                        {hasDiscount && (
                          <div className="text-[11px] text-gray-400 line-through mt-0.5">
                            {formatPrice(product.regular_price)} تومان
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="text-xs text-gray-500">قیمت عادی</div>
                        <div className="text-base font-bold">
                          <Price value={product.regular_price} />
                        </div>
                      </>
                    )}
                  </div>

                  <StatusBadge status={product.stock_status} />
                </div>

                {/* اکشن ها */}
                <div className="mt-2 flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-emerald-600 active:scale-95 transition"
                    onClick={safeOpenModal}
                    aria-label={`ویرایش محصول ${product.name}`}
                  >
                    <Pencil size={14} />
                    <span>ویرایش</span>
                  </button>

                  <Link
                    to={`/products/${product.id}`}
                    className="inline-flex items-center gap-1 rounded-md bg-blue-500 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-blue-600 active:scale-95 transition"
                    aria-label={`آمار محصول ${product.name}`}
                  >
                    <ChartSpline size={14} />
                    <span>آمار</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* آکاردئون محصولات مرتبط */}
            <details
              className="group border-t border-gray-100"
              onToggle={(e) => {
                if (e.currentTarget.open && !loadingRelated) {
                  // همیشه که باز شد تلاش به گرفتن کن؛
                  // اگر همین الان تازه گرفتیم، سرور یا کش تصمیم می‌گیرد
                  fetchRelatedProducts();
                }
              }}
            >
              <summary className="flex items-center justify-between px-3 py-2 cursor-pointer select-none">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Store size={16} className="text-gray-600" />
                  <span>محصولات مرتبط</span>
                </div>
                <ChevronDown
                  size={18}
                  className="transition-transform group-open:rotate-180 text-gray-500"
                />
              </summary>

              <div className="px-3 pb-3 pt-0">
                {loadingRelated ? (
                  <ul className="space-y-2">
                    {[...Array(3)].map((_, i) => (
                      <li
                        key={i}
                        className="flex items-center justify-between rounded-xl border border-gray-100 bg-white p-2 animate-pulse"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="h-3 w-32 bg-gray-200 rounded" />
                          <div className="mt-2 h-3 w-20 bg-gray-200 rounded" />
                        </div>
                        <div className="ml-2 w-16 h-5 bg-gray-200 rounded" />
                      </li>
                    ))}
                  </ul>
                ) : errorRelated ? (
                  <div className="text-xs text-red-500 py-2">{errorRelated}</div>
                ) : relatedProducts.length ? (
                  <ul className="space-y-2">
                    {relatedProducts.map((r) => {
                      const m = mapRelatedProductToColumns(r);
                      const showSale = m.sale_price != null;
                      const discountPct =
                        showSale && m.regular_price
                          ? Math.round(
                              ((m.regular_price - m.sale_price) /
                                m.regular_price) *
                                100
                            )
                          : null;

                      return (
                        <li
                          key={r.id}
                          className="flex items-center gap-2 rounded-xl border border-gray-100 bg-white p-2"
                        >
                          {m.image_url ? (
                            <img
                              src={m.image_url}
                              alt={m.name}
                              className="w-10 h-10 rounded-lg object-contain bg-gray-50"
                              loading="lazy"
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = "/fallback-image.png";
                              }}
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-gray-100" />
                          )}

                          <div className="flex-1 min-w-0">
                            <div className="text-[11px] text-gray-500 line-clamp-1">
                              {m.site_name}
                            </div>
                            <div
                              className="text-[12px] font-medium line-clamp-1"
                              title={m.name}
                            >
                              {m.name}
                            </div>
                          </div>

                          <div className="text-right shrink-0 ml-2">
                            {showSale ? (
                              <>
                                <div className="text-[13px] font-bold">
                                  {formatPrice(m.sale_price)} تومان
                                </div>
                                {discountPct != null && (
                                  <div className="text-[11px] text-emerald-600">
                                    {discountPct}% تخفیف
                                  </div>
                                )}
                              </>
                            ) : (
                              <>
                                <div className="text-[13px] font-bold">
                                  {m.regular_price != null
                                    ? `${formatPrice(m.regular_price)} تومان`
                                    : "-"}
                                </div>
                                <div className="mt-0.5 flex justify-end">
                                  <StatusBadge status={m.stock_status} />
                                </div>
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="text-xs text-gray-500 py-2">موردی یافت نشد.</div>
                )}
              </div>
            </details>
          </div>
        </td>
      </tr>
    </>
  );
};

export default ProductRowExpandable;
