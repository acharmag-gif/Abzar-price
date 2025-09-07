// -*- coding: utf-8 -*-
// src/components/products/table/StatusBadge.jsx
import React from "react";

export default function StatusBadge({ status }) {
  return status === "instock" ? (
    <span className="inline-flex items-center rounded-lg bg-green-100 text-green-800 px-2 py-0.5 text-xs border border-green-200">موجود</span>
  ) : (
    <span className="inline-flex items-center rounded-lg bg-red-100 text-red-800 px-2 py-0.5 text-xs border border-red-200">ناموجود</span>
  );
}
