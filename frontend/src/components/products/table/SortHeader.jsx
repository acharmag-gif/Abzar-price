// -*- coding: utf-8 -*-
// src/components/products/table/SortHeader.jsx
import React from "react";
import SortIcon from "./SortIcon";

export default function SortHeader({ label, field, sorts, toggleSortField }) {
  const current = sorts.find((s) => s.field === field);
  const dir = current ? current.dir : "none";
  return (
    <button
      className={`inline-flex items-center gap-1 text-sm font-semibold ${
        dir !== "none" ? "text-blue-500" : "text-gray-700"
      } hover:text-blue-600 transition-colors duration-200`}
      onClick={() => toggleSortField(field)}
      title="مرتب‌سازی چندستونه (asc→desc→none)"
    >
      <span className="line-clamp-1">{label}</span> <SortIcon dir={dir} />
    </button>
  );
}
