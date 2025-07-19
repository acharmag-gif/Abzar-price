import React from "react";
import { EllipsisVertical } from "lucide-react";

export default function ProductTable({ products, onEdit }) {
  return (
    <div className="overflow-x-auto flex justify-center">
      <table className="table w-7/8 my-10">
        <thead>
          <tr>
            <th>
              <input type="checkbox" className="checkbox" />
            </th>
            <th></th>
            <th>نام محصول</th>
            <th>قیمت لیست</th>
            <th>قیمت فروش</th>
            <th>وضعیت موجودی</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr key={product.id}>
              <th>
                <input type="checkbox" className="checkbox" />
              </th>
              <td>
                <img
                  className="w-20 h-20 rounded-2xl object-cover"
                  src={product.image_url}
                  alt={product.name}
                  loading="lazy"
                />
              </td>
              <td>{product.name}</td>
              <td>{product.regular_price.toLocaleString()} تومان</td>
              <td>{product.price.toLocaleString()} تومان</td>
              <td>
                {product.stock_status === "instock" ? (
                  <span className="text-green-600">موجود</span>
                ) : (
                  <span className="text-red-600">ناموجود</span>
                )}
              </td>
              <td>
                <button
                  className="btn btn-ghost btn-xs"
                  onClick={() => onEdit(product)}
                  aria-label={`ویرایش محصول ${product.name}`}
                >
                  <EllipsisVertical />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
