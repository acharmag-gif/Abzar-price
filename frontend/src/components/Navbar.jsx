import React, { useState } from "react";
import { User } from "lucide-react";

export default function Navbar() {
  const [searchText, setSearchText] = useState("");

  return (
    <nav className="flex items-center justify-end bg-white px-4 md:px-10 py-2 shadow-md sticky top-0 z-50">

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
