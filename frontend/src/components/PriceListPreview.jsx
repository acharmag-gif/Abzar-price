import React, { useRef, useState } from "react";
import axios from "axios";
import ProductTable from "./ProductTable";

const PriceListPreview = ({
  editedProducts = [],
  setCurrentStep,
  onConfirm,
  brandId,
  listName,
}) => {
  const tableRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const columns = [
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
      render: (product) => (
        <span className="text-sm text-zinc-800">
          {product.company_price != null && product.company_price !== ""
            ? product.company_price
            : "-"}
        </span>
      ),
    },
    {
      header: "تعداد در کارتن",
      accessor: "carton_count",
      className: "text-right w-24 min-w-[10rem]",
      render: (product) => (
        <span className="text-sm text-zinc-800">
          {product.carton_count != null && product.carton_count !== ""
            ? product.carton_count
            : "-"}
        </span>
      ),
    },
  ];

  const handlePrint = () => {
    if (!tableRef.current) return;
    const printContent = tableRef.current.innerHTML;
    const newWin = window.open("", "", "width=900,height=650");
    newWin.document.write(`
      <html>
        <head>
          <title>چاپ جدول محصولات</title>
          <style>
            body { direction: rtl; font-family: sans-serif; padding: 16px; }
            table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
            th, td { border: 1px solid #ccc; padding: 8px; text-align: right; }
            th { background-color: #f3f4f6; }
          </style>
        </head>
        <body>
          ${printContent}
        </body>
      </html>
    `);
    newWin.document.close();
    newWin.focus();
    newWin.print();
    newWin.close();
  };

  const handleSave = async () => {
    if (!brandId) {
      setError("شناسه برند مشخص نشده است.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const payload = {
        brand_id: brandId,
        name: listName || "لیست قیمت جدید",
        products: editedProducts.map(({ id, company_price, carton_count }) => ({
          id,
          company_price:
            company_price != null && company_price !== ""
              ? Number(company_price)
              : null,
          carton_count:
            carton_count != null && carton_count !== ""
              ? Number(carton_count)
              : null,
        })),
      };

      await axios.post(
        "http://localhost:8000/api/company-price-lists/create-with-products/",
        payload
      );

      if (onConfirm) {
        onConfirm();
      } else {
        alert("ذخیره با موفقیت انجام شد!");
      }
    } catch (err) {
      console.error(err);
      setError("خطا در ذخیره اطلاعات، لطفاً دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4">
      <div ref={tableRef}>
        <ProductTable
          products={editedProducts}
          columns={columns}
          editable={false}
        />
      </div>

      {error && (
        <div className="mt-2 text-red-600 font-semibold text-center">{error}</div>
      )}

      <div className="flex justify-between mt-6 space-x-2 space-x-reverse">
        <button
          onClick={() => setCurrentStep(2)}
          disabled={loading}
          className="px-4 py-2 bg-gray-400 text-white rounded-lg hover:bg-gray-500 transition disabled:opacity-50"
        >
          قبلی
        </button>

        <button
          onClick={handlePrint}
          disabled={loading}
          className="px-4 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 transition disabled:opacity-50"
        >
          چاپ جدول
        </button>

        <button
          onClick={handleSave}
          disabled={loading}
          className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50"
        >
          {loading ? "در حال ذخیره..." : "تأیید و ذخیره"}
        </button>
      </div>
    </div>
  );
};

export default PriceListPreview;
