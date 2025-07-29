import React from "react";
import { Pencil, ChartSpline, ImageOff } from "lucide-react";
import { formatPrice } from "../utils/formatPrice";

function ProductTable({ products, columns, onEdit }) {
  return (
    <div className="overflow-x-auto flex justify-center no-scrollbar">
      <table className="table w-full my-10 table-fixed">
        <thead>
          <tr>
            {columns.map((col, i) => (
              <th
                key={i}
                className={`${col.className || ""} ${
                  col.width || ""
                } px-3 py-2`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr
              key={product.id}
              className="text-zinc-500 font-bold hover:bg-neutral-50 hover:text-black"
            >
              {columns.map((col, i) => {
                const cellContent = col.render
                  ? col.render(product, onEdit)
                  : product[col.accessor];

                return (
                  <td
                    key={i}
                    className={`${col.className || ""} ${
                      col.width || ""
                    } px-3 py-2`}
                    style={col.style}
                  >
                    {cellContent}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default ProductTable;
