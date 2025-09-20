import { useQuery } from "@tanstack/react-query";
import { fetchSites, fetchCoworkers } from "./api";

export default function FiltersPanel({ q, setQ, status, setStatus }) {
  const { data: sites } = useQuery({ queryKey: ["sites"], queryFn: fetchSites });
  const { data: coworkers } = useQuery({
    queryKey: ["coworkers"],
    queryFn: fetchCoworkers,
  });

  return (
    <div className="flex gap-4 items-center mb-4">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="جستجو..."
        className="border rounded px-2 py-1"
      />

      <select
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className="border rounded px-2 py-1"
      >
        <option value="">همه</option>
        <option value="pending">در انتظار</option>
        <option value="approved">تایید شده</option>
      </select>

      {sites && (
        <select className="border rounded px-2 py-1">
          <option>سایت‌ها</option>
          {sites.map((s) => (
            <option key={s.id}>{s.name}</option>
          ))}
        </select>
      )}

      {coworkers && (
        <select className="border rounded px-2 py-1">
          <option>همکارها</option>
          {coworkers.map((c, idx) => (
            <option key={idx}>{c.name}</option>
          ))}
        </select>
      )}
    </div>
  );
}
