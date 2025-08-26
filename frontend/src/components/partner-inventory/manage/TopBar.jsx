// -*- coding: utf-8 -*-
import React from "react";
import { Search, Filter, Download, Edit } from "lucide-react";
import axios from "../../../utils/axiosInstance";

export default function TopBar({
  local, setLocal,
  showFilterPanel, setShowFilterPanel,
  onApply, onClearAll
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-1">
        <input
          className="input input-bordered w-full pr-10"
          placeholder="جستجو بر اساس نام (حداقل ۲ کاراکتر)..."
          value={local.sm}
          onChange={(e) => setLocal((p) => ({ ...p, sm: e.target.value }))}
          onKeyDown={(e) => { if (e.key === "Enter") onApply(); }}
        />
        <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60" />
      </div>

      <button className="btn btn-outline btn-sm" onClick={() => setShowFilterPanel(v => !v)}>
        <Filter className="w-4 h-4" />
      </button>

      <button className="btn btn-primary btn-sm" onClick={onApply}>
        اعمال فیلترها
      </button>
      <button className="btn btn-outline btn-sm" onClick={onClearAll}>
        پاک‌کردن همه
      </button>
    </div>
  );
}
