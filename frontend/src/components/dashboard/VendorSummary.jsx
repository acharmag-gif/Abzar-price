import React from "react";
import { useGet } from "../../hooks/useApi";

export default function VendorSummary() {
  const { data: lists, isLoading } = useGet(["pricelists"], "/pricelists/");
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Tile title="لیست های من" value={isLoading ? "..." : (lists?.length || 0)} />
      <Tile title="فعال" value={(lists || []).filter(x => x.is_active).length} />
      <Tile title="منقضی" value={(lists || []).filter(x => !x.is_active).length} />
    </div>
  );
}

function Tile({ title, value }) {
  return (
    <div className="rounded-2xl border p-4">
      <div className="text-sm text-gray-500">{title}</div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
    </div>
  );
}
