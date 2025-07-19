import React, { useState } from "react";
import { User, Search } from "lucide-react";

export default function Navbar() {
  const [searchText, setSearchText] = useState("");

  return (
    <nav className="flex items-center justify-between bg-white px-4 md:px-10 py-2 shadow-md sticky top-0 z-50">
      {/* input فقط روی دسکتاپ */}
      <input
        type="text"
        value={searchText}
        onChange={(e) => setSearchText(e.target.value)}
        placeholder="جستجو..."
        className="hidden sm:block bg-gray-100 rounded-md py-2 px-4 outline-none placeholder-gray-500 focus:ring-2 focus:ring-blue-400 transition
          w-48 md:w-80"
      />

      {/* روی موبایل آیکون سرچ */}
      <button
        className="sm:hidden p-2 rounded-full text-zinc-700 hover:text-black hover:bg-gray-100 transition-colors"
        aria-label="Search">
        <Search />
      </button>

      <div className="flex items-center gap-4">
        <button
          className="p-2 rounded-full text-zinc-700 hover:text-black hover:bg-gray-100 transition-colors"
          aria-label="User Profile">
          <User />
        </button>
      </div>
    </nav>
  );
}
