// src/components/SourcePill.jsx
import React from "react";
import { Bot, UserRound, Star } from "lucide-react";

export default function SourcePill({ source, isOurSite }) {
  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium ${
        isOurSite
          ? "bg-blue-50 text-blue-600 border-blue-200"
          : "bg-gray-50 text-gray-600 border-gray-200"
      } border`}
    >
      {source === "scraper" ? (
        <Bot className="w-3.5 h-3.5" />
      ) : (
        <UserRound className="w-3.5 h-3.5" />
      )}
      <span>{source === "scraper" ? "ربات" : "همکار"}</span>
      {isOurSite && <Star className="w-3 h-3 text-blue-500" />}
    </div>
  );
}