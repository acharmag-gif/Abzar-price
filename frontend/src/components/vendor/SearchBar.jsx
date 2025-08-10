import React from "react";
import { Search } from "lucide-react";

const SearchBar = ({ filterText, onFilterChange }) => (
  <div className="relative mb-6">
    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
    <input
      type="text"
      placeholder="جستجو بر اساس نام کاربری..."
      className="w-full pl-10 pr-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 shadow-sm"
      value={filterText}
      onChange={(e) => onFilterChange(e.target.value)}
    />
  </div>
);

export default SearchBar;