// -*- coding: utf-8 -*-
// src/components/products/table/SortIcon.jsx
import React from "react";
import { ArrowUp, ArrowDown, Minus } from "lucide-react";

export default function SortIcon({ dir }) {
  return (
    <span className={`transition-transform duration-200 ${dir !== "none" ? "scale-110" : ""}`}>
      {dir === "asc" ? <ArrowUp className="w-4 h-4" /> : dir === "desc" ? <ArrowDown className="w-4 h-4" /> : <Minus className="w-4 h-4 opacity-60" />}
    </span>
  );
}
