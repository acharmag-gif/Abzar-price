import React from "react";
import { Link } from "react-router-dom";
export default function QuickActions() {
  return (
    <div className="card bg-base-100 border shadow p-4">
      <div className="font-bold mb-2">میان‌برها</div>
      <div className="flex gap-2">
        <Link to="/partner-inventory" className="btn btn-sm">لیست همکار</Link>
      </div>
    </div>
  );
}
