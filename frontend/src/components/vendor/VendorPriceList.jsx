import React from "react";
import { DollarSign } from "lucide-react";

const VendorPriceList = ({ prices, isLoading }) => {
  return (
    <div className="bg-white rounded-xl shadow-lg p-6 flex-grow overflow-y-auto">
      <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-gray-800">
        <DollarSign className="h-6 w-6 text-blue-500" /> لیست قیمت همکار
      </h3>
      {isLoading ? (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
        </div>
      ) : prices?.length === 0 ? (
        <p className="text-gray-500 text-center py-4">قیمت‌ای ثبت نشده است</p>
      ) : (
        <ul className="space-y-4">
          {prices.map((price) => (
            <li key={price.id} className="p-4 bg-gray-50 rounded-lg shadow-sm">
              <p className="font-semibold text-gray-800">
                {price.reference_product.name || price.reference_product.sku}
              </p>
              <p className="text-sm text-gray-600">
                قیمت شرکت: {price.reference_product.latest_company_price?.price?.toLocaleString() || "-"} تومان
              </p>
              <p className="text-sm text-gray-600">
                قیمت همکار: {price.price.toLocaleString()} تومان
              </p>
              <p className="text-sm text-gray-600">
                درصد تخفیف: {price.reference_product.discount_percentage || 0}%
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default VendorPriceList;