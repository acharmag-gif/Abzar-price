import React from "react";

export default function InventoryActions({ list, exportExcel, importExcel }) {
  if (!list) return null;
  return (
    <div className="flex items-center gap-4">
      <button className="btn btn-outline" onClick={exportExcel}>
        خروجی اکسل
      </button>
      <label className="btn btn-primary cursor-pointer">
        ورود اکسل
        <input type="file" accept=".xlsx" onChange={importExcel} className="hidden" />
      </label>
    </div>
  );
}
