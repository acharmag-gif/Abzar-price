import React from "react";

export default function Tabs({ statusTab, setStatusTab }) {
  const tabs = [
    { key: "pending", label: "در انتظار" },
    { key: "approved", label: "تأیید شده" },
    { key: "rejected", label: "رد شده" },
    { key: "all", label: "همه" },
  ];

  return (
    <div className="mb-3 flex items-center gap-2">
      {tabs.map(({ key, label }) => (
        <button
          key={key}
          onClick={() => setStatusTab(key)}
          className={`px-3 py-1 rounded-full text-xs font-medium ${
            statusTab === key
              ? "bg-blue-600 text-white"
              : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}