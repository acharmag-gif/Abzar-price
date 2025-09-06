// -*- coding: utf-8 -*-
import React from "react";
import { X } from "lucide-react";

export default function Modal({ open, title, children, onClose, footer, maxWidth="max-w-lg" }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4" onClick={(e)=>{if(e.target===e.currentTarget) onClose?.();}}>
      <div className={`bg-white w-full ${maxWidth} rounded-2xl shadow-xl`}>
        <div className="flex items-center justify-between px-5 py-3 border-b">
          <h3 className="font-bold">{title}</h3>
          <button className="p-2 hover:bg-gray-100 rounded-full" onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5">{children}</div>
        {footer && <div className="px-5 pb-5">{footer}</div>}
      </div>
    </div>
  );
}
