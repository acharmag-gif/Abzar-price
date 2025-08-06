import React, { useState } from "react";
import axios from "../utils/axiosInstance";
import { formatPrice } from "../utils/formatPrice";

const ProductRowExpandable = ({
  product,
  columns,
  expandedRow,
  setExpandedRow,
}) => {
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [errorRelated, setErrorRelated] = useState(null);

  const isExpanded = expandedRow === product.id;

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
        err.response?.data?.detail || "خطا در دریافت محصولات مرتبط"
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
      fetchRelatedProducts();
    }
  };

  // نگاشت داده‌های محصولات مرتبط
  const mapRelatedProductToColumns = (related) => ({
    ...related,
    name: related.name || "-",
    site_name: related.site_name || "-",
    latest_company_price: related.company_price
      ? { price: related.company_price }
      : null,
    regular_price: related.regular_price || null,
    price: related.sale_price || null,
    stock_status: related.stock_status || "outofstock",
    discount_percentage:
      related.regular_price && related.sale_price && related.regular_price > related.sale_price
        ? ((related.regular_price - related.sale_price) / related.regular_price * 100).toFixed(1)
        : null,
  });

  // فیلتر کردن ستون‌ها برای حذف placeholderها در رندر محتوا
  const contentColumns = columns.filter(
    (col) => !["checkbox-placeholder", "image-placeholder", "edit-placeholder", "stats-placeholder"].includes(col.accessor)
  );

  return (
    <>
      <tr
        className="hover:bg-neutral-50 text-zinc-500 font-bold hover:text-black cursor-pointer"
        onClick={toggleExpand}
      >
        {columns.map((col, idx) => (
          <td
            key={idx}
            className={`${col.className || ""} ${col.width || ""} px-6 py-4 whitespace-nowrap text-sm text-gray-900`}
          >
            {col.render ? col.render(product) : product[col.accessor] || "-"}
          </td>
        ))}
      </tr>

      {isExpanded && (
        <>
          {loadingRelated ? (
            <tr className="bg-gray-100">
              <td
                colSpan={columns.length}
                className="px-6 py-4 text-center text-sm text-gray-500"
              >
                در حال بارگذاری...
              </td>
            </tr>
          ) : errorRelated ? (
            <tr className="bg-gray-100">
              <td
                colSpan={columns.length}
                className="px-6 py-4 text-center text-sm text-red-500"
              >
                {errorRelated}
              </td>
            </tr>
          ) : relatedProducts.length === 0 ? (
            <tr className="bg-gray-100">
              <td
                colSpan={columns.length}
                className="px-6 py-4 text-center text-sm text-gray-500"
              >
                هیچ محصول مرتبطی یافت نشد.
              </td>
            </tr>
          ) : (
            relatedProducts.map((related) => {
              const mapped = mapRelatedProductToColumns(related);
              return (
                <tr key={related.id} className="bg-gray-100">
                  {columns.map((col, idx) => (
                    <td
                      key={idx}
                      className={`${col.className || ""} ${col.width || ""} px-6 py-4 whitespace-nowrap text-sm text-gray-900`}
                    >
                      {contentColumns.includes(col)
                        ? (col.render ? col.render(mapped) : mapped[col.accessor] || "-")
                        : ""}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </>
      )}
    </>
  );
};

export default ProductRowExpandable;