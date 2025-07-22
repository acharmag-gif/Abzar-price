import React from "react";
import { Pencil, ChartSpline, ImageOff } from "lucide-react";
import { formatPrice } from "../utils/formatPrice";
import { Link } from "react-router-dom";
export default function ProductTable({ products, onEdit }) {
  return (
    <div className="overflow-x-auto flex justify-center no-scrollbar">
      <table className="table w-full my-10 table-fixed">
        <thead>
          <tr>
            <th className="w-10 min-w-[3rem] px-3 py-2">
              <input type="checkbox" className="checkbox" />
            </th>
            <th className="w-24 min-w-[6rem] px-3"></th>
            <th className="min-w-[14rem] px-3 py-3 text-right">نام محصول</th>
            <th className="w-28 min-w-[12rem] px-3 text-right">قیمت شرکت</th>
            <th className="w-28 min-w-[12rem] px-3 text-right">قیمت عادی</th>
            <th className="w-28 min-w-[12rem] px-3 text-right">قیمت فروش</th>
            <th className="w-20 min-w-[10rem] px-3 text-right">وضعیت</th>
            <th className="w-12 min-w-[8rem] px-3"></th>
            <th className="w-12 min-w-[8rem] px-3"></th>
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr
              key={product.id}
              className="text-zinc-500 font-bold hover:bg-neutral-50 hover:text-black"
            >
              <th className="w-12 min-w-[3rem] px-3 py-2">
                <input type="checkbox" className="checkbox" />
              </th>
              <td className="w-24 min-w-[6rem] px-3 py-2">
                {product.image_url ? (
                  <img
                    className="w-20 h-20 rounded-2xl object-cover mx-auto"
                    src={product.image_url}
                    alt={product.name}
                    loading="lazy"
                    onError={(e) => {
                      e.target.onerror = null; // جلوگیری از loop خطا
                      e.target.style.display = "none";
                    }}
                  />
                ) : (
                  <div className="w-20 h-20 flex items-center justify-center">
                    <ImageOff className="text-gray-400 w-8 h-8" />
                  </div>
                )}
              </td>
              <td className="min-w-[14rem] px-3 py-2">{product.name}</td>
              <td className="min-w-[14rem] px-3 py-2">قیمت لیست شرکت</td>
              <td className="w-28 min-w-[12rem] px-3 py-2">
                {formatPrice(product.regular_price.toLocaleString())} تومان
              </td>
              <td className="w-28 min-w-[12rem] px-3 py-2">
                {formatPrice(product.price.toLocaleString())} تومان
              </td>
              <td className="w-20 min-w-[10rem] px-3 py-2">
                {product.stock_status === "instock" ? (
                  <span className="text-green-600 font-semibold">موجود</span>
                ) : (
                  <span className="text-red-600 font-semibold">ناموجود</span>
                )}
              </td>
              <td className="w-5 min-w-[5rem] px-3 py-2 ">
                <button
                  className="p-1 rounded-full text-gray-600"
                  onClick={() => onEdit(product)}
                  aria-label={`ویرایش محصول ${product.name}`}
                >
                  <Pencil size={24} />
                </button>
              </td>
              <td className="w-5 min-w-[5rem] px-3 py-2 ">
                <Link
                  to={`/products/${product.id}`}
                  className="p-1 rounded-full text-gray-600"
                >
                  <ChartSpline size={24} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
