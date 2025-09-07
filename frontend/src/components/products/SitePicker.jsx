// -*- coding: utf-8 -*-
import React from "react";
export default function SitePicker({ sites, value, onChange }) {
  return (
    <label className="form-control min-w-[220px]">
      <div className="label pb-1 pt-0">
        <span className="label-text text-[12px] text-gray-500">انتخاب سایت</span>
      </div>
      <select className="select select-bordered select-sm rounded-xl" value={value||""} onChange={(e)=>onChange(e.target.value||null)}>
        {sites.map(s => <option key={s.id} value={s.id}>{s.name}{s.is_reference ? " (مرجع)" : ""}</option>)}
      </select>
    </label>
  );
}