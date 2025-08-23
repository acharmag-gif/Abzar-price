import React from "react";

export default function SearchReference({ search, setSearch, results, onSearch, onAdd }) {
  return (
    <div className="relative">
      <input
        value={search}
        placeholder="جستجوی محصول مرجع..."
        onChange={(e) => onSearch(e.target.value)}
        className="input input-bordered w-full"
      />
      {results.length > 0 && (
        <div className="absolute bg-white border rounded w-full mt-1 max-h-40 overflow-y-auto z-10">
          {results.map((r) => (
            <div
              key={r.id}
              className="p-2 hover:bg-gray-100 cursor-pointer"
              onClick={() => onAdd(r.id)}
            >
              {r.sku} - {r.name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
