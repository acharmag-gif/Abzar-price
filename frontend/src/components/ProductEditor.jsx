import React from "react";
import ProductTable from "./ProductTable";

const ProductEditor = ({ editedProducts = [], setEditedProducts, setCurrentStep }) => {
  const handleChange = (productId, field, value) => {
    // به روز رسانی محصول با فیلد جدید
    const updated = editedProducts.map((item) =>
      item.id === productId ? { ...item, [field]: value } : item
    );
    setEditedProducts(updated);
  };

  const columns = [
    {
      header: "نام محصول",
      accessor: "name",
      width: "w-1/2",
      className: "text-right",
      // فقط نمایش نام
      render: (product) => product.name,
    },
    {
      header: "قیمت شرکت",
      accessor: "company_price",
      width: "w-1/4",
      className: "text-left",
      render: (product) => (
        <input
          type="number"
          value={product.company_price ?? ""}
          onChange={(e) => handleChange(product.id, "company_price", e.target.value === "" ? "" : Number(e.target.value))}
          className="w-full border border-gray-300 rounded p-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
          min={0}
          step={1}
        />
      ),
    },
    {
      header: "تعداد در کارتن",
      accessor: "carton_count",
      width: "w-1/4",
      className: "text-left",
      render: (product) => (
        <input
          type="number"
          value={product.carton_count ?? ""}
          onChange={(e) => handleChange(product.id, "carton_count", e.target.value === "" ? "" : Number(e.target.value))}
          className="w-full border border-gray-300 rounded p-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
          min={0}
          step={1}
        />
      ),
    },
  ];

  return (
    <div className="max-w-5xl mx-auto p-4">
      <ProductTable
        products={editedProducts}
        columns={columns}
        editable
      />

      <div className="flex justify-between mt-6">
        <button
          onClick={() => setCurrentStep(1)}
          className="px-4 py-2 bg-gray-400 text-white rounded-lg hover:bg-gray-500 transition"
        >
          قبلی
        </button>
        <button
          onClick={() => setCurrentStep(3)}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
        >
          بعدی
        </button>
      </div>
    </div>
  );
};

export default ProductEditor;
