// -*- coding: utf-8 -*-
// src/components/products/SelectCompact.jsx
import React from "react";
import { ChevronDown } from "lucide-react";

export default function SelectCompact({ label, value, onChange, options, disabled, className }) {
  return (
    <div className={`w-full ${className || ""}`}>
      <label className="form-control w-full">
        <div className="label pb-1 pt-0">
          <span className="label-text text-xs md:text-sm text-gray-500">{label}</span>
        </div>
        <div className="relative">
          <select
            className="select select-bordered select-sm rounded-lg bg-white border-gray-200 pr-8 md:pr-9 focus:border-blue-500 focus:ring focus:ring-blue-200 focus:ring-opacity-50 w-full transition-all duration-200"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          >
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <ChevronDown className="absolute right-2 md:right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        </div>
      </label>
    </div>
  );
}
