import React from "react";

export default function InventoryTable({ items, updateItem, deleteItem, applyCompanyPrice }) {
  return (
    <div className="overflow-x-auto">
      <table className="table table-sm">
        <thead>
          <tr>
            <th>کد</th>
            <th>نام</th>
            <th>قیمت اصلی</th>
            <th>درصد تخفیف</th>
            <th>قیمت فروش</th>
            <th>قیمت نهایی</th>
            <th>تاریخ اعتبار</th>
            <th>موجود</th>
            <th>عملیات</th>
          </tr>
        </thead>
        <tbody>
          {items?.map((it) => (
            <tr key={it.id}>
              <td>{it.reference?.sku}</td>
              <td>{it.reference?.name}</td>
              <td>
                <input
                  type="number"
                  defaultValue={it.regular_price}
                  onBlur={(e) => updateItem(it.id, "regular_price", e.target.value)}
                  className="input input-bordered input-sm w-24"
                />
              </td>
              <td>
                <input
                  type="number"
                  defaultValue={it.discount_percent}
                  onBlur={(e) => updateItem(it.id, "discount_percent", e.target.value)}
                  className="input input-bordered input-sm w-20"
                />
              </td>
              <td>
                <input
                  type="number"
                  defaultValue={it.sale_price || ""}
                  onBlur={(e) => updateItem(it.id, "sale_price", e.target.value)}
                  className="input input-bordered input-sm w-24"
                />
              </td>
              <td>{it.price}</td>
              <td>
                <input
                  type="date"
                  defaultValue={it.valid_until || ""}
                  onBlur={(e) => updateItem(it.id, "valid_until", e.target.value)}
                  className="input input-bordered input-sm"
                />
              </td>
              <td>
                <input
                  type="checkbox"
                  checked={it.is_available}
                  onChange={(e) => updateItem(it.id, "is_available", e.target.checked)}
                  className="checkbox"
                />
              </td>
              <td className="flex gap-2">
                <button className="btn btn-xs btn-info" onClick={() => applyCompanyPrice(it.id)}>
                  قیمت شرکت
                </button>
                <button className="btn btn-xs btn-error" onClick={() => deleteItem(it.id)}>
                  حذف
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
