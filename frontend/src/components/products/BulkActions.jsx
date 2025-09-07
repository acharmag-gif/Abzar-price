// -*- coding: utf-8 -*-
import React, { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import Modal from "../products/Modal";

export default function BulkActions({ disabled, count, onRun, sites, currentSiteId }) {
  const [type, setType] = useState(null);
  const [percent, setPercent] = useState("");
  const [qty, setQty] = useState("");
  const [fromSiteId, setFromSiteId] = useState("");
  const [writeTo, setWriteTo] = useState("regular");
  const [setUseCompanyPrice, setSetUseCompanyPrice] = useState(true);

  const run = (operation, extra_data) => {
    onRun?.(operation, extra_data);
    setType(null);
  };

  return (
    <>
      <div className="dropdown">
        <button className="btn btn-sm rounded-xl bg-blue-500 text-white hover:bg-blue-600" disabled={disabled || !count}>
          عملیات گروهی <MoreHorizontal className="w-4 h-4" />
        </button>
        <ul className="dropdown-content menu p-2 shadow bg-white rounded-xl w-56 z-[70]">
          <li><button onClick={()=>setType("increase")}>افزایش ٪</button></li>
          <li><button onClick={()=>setType("decrease")}>کاهش ٪</button></li>
          <li><button onClick={()=>setType("instock")}>موجود کردن</button></li>
          <li><button onClick={()=>run("make_outofstock")}>ناموجود کردن</button></li>
          <li><button onClick={()=>run("read_from_company")}>خواندن از شرکت</button></li>
          <li><button onClick={()=>run("zero_company_price")}>صفر کردن قیمت شرکت</button></li>
          <li><button onClick={()=>run("zero_discount")}>صفر کردن تخفیف</button></li>
          <li><button onClick={()=>run("sync_woo")}>همگام‌سازی وو</button></li>
          <li className="border-t my-1"></li>
          <li><button onClick={()=>setType("copy_company_price")}>کپی قیمت شرکت از سایت دیگر</button></li>
        </ul>
      </div>

      {/* افزایش/کاهش */}
      <Modal open={type==="increase" || type==="decrease"} title={type==="increase"?"افزایش درصد تخفیف":"کاهش درصد تخفیف"} onClose={()=>setType(null)}
        footer={
          <div className="flex justify-end gap-2">
            <button className="btn btn-ghost btn-sm rounded-xl" onClick={()=>setType(null)}>انصراف</button>
            <button className="btn btn-primary btn-sm rounded-xl" onClick={()=>{
              const val = Number(percent);
              if (!Number.isFinite(val)) return;
              run(type==="increase"?"increase_percent":"decrease_percent", { percent: val });
              setPercent("");
            }}>اجرا</button>
          </div>
        }>
        <p className="text-sm text-gray-600 mb-2">عدد ثابت (مثلاً 10 یا 12.5) روی تخفیف فعلی اضافه/کم می‌شود.</p>
        <input className="input input-bordered w-full rounded-xl" placeholder="مثلاً 10" value={percent} onChange={(e)=>setPercent(e.target.value)} />
      </Modal>

      {/* موجود کردن */}
      <Modal open={type==="instock"} title="موجود کردن آیتم‌ها" onClose={()=>setType(null)}
        footer={
          <div className="flex justify-end gap-2">
            <button className="btn btn-ghost btn-sm rounded-xl" onClick={()=>setType(null)}>انصراف</button>
            <button className="btn btn-primary btn-sm rounded-xl" onClick={()=>{
              const n = parseInt(qty || "1", 10);
              run("make_instock", { stock_quantity: Number.isFinite(n)&&n>0 ? n : 1 });
              setQty("");
            }}>اجرا</button>
          </div>
        }>
        <p className="text-sm text-gray-600 mb-2">اگر تعیین نشود، حداقل 1 ثبت می‌شود.</p>
        <input className="input input-bordered w-full rounded-xl" placeholder="موجودی (مثلاً 3)" value={qty} onChange={(e)=>setQty(e.target.value)} />
      </Modal>

      {/* کپی قیمت شرکت */}
      <Modal open={type==="copy_company_price"} title="کپی قیمت شرکت از سایت دیگر" onClose={()=>setType(null)}
        footer={
          <div className="flex justify-end gap-2">
            <button className="btn btn-ghost btn-sm rounded-xl" onClick={()=>setType(null)}>انصراف</button>
            <button className="btn btn-primary btn-sm rounded-xl" onClick={()=>{
              if (!fromSiteId) return;
              run("copy_company_price", { from_site_id: Number(fromSiteId), write_to, set_use_company_price: !!setUseCompanyPrice });
            }}>اجرا</button>
          </div>
        }>
        <div className="space-y-3">
          <div>
            <div className="text-sm text-gray-600 mb-1">سایت مبدا (قیمت شرکت از این سایت خوانده می‌شود)</div>
            <select className="select select-bordered w-full rounded-xl" value={fromSiteId} onChange={(e)=>setFromSiteId(e.target.value)}>
              <option value="">انتخاب سایت</option>
              {sites?.filter(s=>String(s.id)!==String(currentSiteId)).map(s=><option key={s.id} value={s.id}>{s.name}{s.is_reference?" (مرجع)":""}</option>)}
            </select>
          </div>
          <div>
            <div className="text-sm text-gray-600 mb-1">ثبت در کدام فیلد؟</div>
            <div className="join">
              <button className={`btn join-item rounded-xl ${writeTo==="regular"?"btn-primary":""}`} onClick={()=>setWriteTo("regular")}>regular_price</button>
              <button className={`btn join-item rounded-xl ${writeTo==="sale"?"btn-primary":""}`} onClick={()=>setWriteTo("sale")}>sale_price</button>
            </div>
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="checkbox" checked={setUseCompanyPrice} onChange={(e)=>setSetUseCompanyPrice(e.target.checked)} />
            <span className="text-sm">use_company_price نیز فعال شود</span>
          </label>
        </div>
      </Modal>
    </>
  );
}