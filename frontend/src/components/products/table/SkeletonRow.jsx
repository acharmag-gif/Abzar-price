// -*- coding: utf-8 -*-
// src/components/products/table/SkeletonRow.jsx
import React from "react";

export default function SkeletonRow() {
  return (
    <tr className="border-b border-gray-200 animate-pulse">
      <td className="text-center px-1 py-2"><div className="w-4 h-4 bg-gray-200 rounded mx-auto" /></td>
      <td className="text-center px-1 py-2 sm:hidden"><div className="w-6 h-6 bg-gradient-to-r from-gray-200 to-gray-300 rounded-md mx-auto" /></td>
      <td className="px-2 py-2"><div className="h-4 bg-gray-200 rounded w-3/4" /></td>
      <td className="text-right px-2 py-2"><div className="h-4 bg-gray-200 rounded w-1/2" /></td>
      <td className="text-right px-2 py-2 hidden sm:table-cell"><div className="h-4 bg-gray-200 rounded w-1/2" /></td>
      <td className="text-right px-2 py-2 hidden sm:table-cell"><div className="h-4 bg-gray-200 rounded w-1/2" /></td>
      <td className="text-right px-2 py-2"><div className="h-4 bg-gray-200 rounded w-1/2" /></td>
      <td className="text-right px-2 py-2 hidden sm:table-cell"><div className="h-4 bg-gray-200 rounded w-1/2" /></td>
      <td className="text-center px-2 py-2"><div className="h-4 bg-gray-200 rounded w-1/2 mx-auto" /></td>
      <td className="px-1 py-2 text-center"><div className="w-7 h-7 bg-gray-200 rounded-full mx-auto" /></td>
      <td className="px-1 py-2 text-center"><div className="w-7 h-7 bg-gray-200 rounded-full mx-auto" /></td>
    </tr>
  );
}
