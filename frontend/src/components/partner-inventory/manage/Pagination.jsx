// -*- coding: utf-8 -*-
import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export default function Pagination({
  page = 1,
  hasPrev = false,
  hasNext = false,
  isLoading = false,
  goToPage,
}) {
  const toPrev = () => {
    if (!hasPrev || isLoading) return;
    goToPage(page - 1);
  };
  const toNext = () => {
    if (!hasNext || isLoading) return;
    goToPage(page + 1);
  };

  return (
    <nav className="flex justify-center gap-3 mt-4" aria-label="pagination">
      <button
        type="button" // 👈 جلوگیری از submit تصادفی
        className="btn btn-sm btn-outline"
        disabled={!hasPrev || isLoading}
        onClick={toPrev}
        aria-label="صفحه قبل"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      <span className="btn btn-sm btn-disabled cursor-default select-none">
        {`صفحه ${page}`}
      </span>

      <button
        type="button" // 👈 جلوگیری از submit تصادفی
        className="btn btn-sm btn-outline"
        disabled={!hasNext || isLoading}
        onClick={toNext}
        aria-label="صفحه بعد"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
    </nav>
  );
}
