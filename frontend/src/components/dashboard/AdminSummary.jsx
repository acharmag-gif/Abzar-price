import React from "react";
import { useGet } from "../../hooks/useApi";

export default function AdminSummary() {
  const { data: vendors } = useGet(["vendors"], "/vendors/");
  const { data: lists } = useGet(["pricelists"], "/pricelists/");
  return (
    <div className="grid gap-3 md:grid-cols-4">
      <Tile title="همکار" value={vendors?.length || 0} />
      <Tile title="لیست قیمت" value={lists?.length || 0} />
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
