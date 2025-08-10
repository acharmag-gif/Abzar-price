import React from "react";
import { Users } from "lucide-react";

const VendorList = ({ vendors, selectedVendorId, onSelectVendor, filterText }) => {
  const filteredVendors = vendors.filter((vendor) =>
    vendor.username.toLowerCase().includes(filterText.toLowerCase())
  );

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 flex-grow overflow-y-auto">
      <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-gray-800">
        <Users className="h-6 w-6 text-blue-500" /> لیست همکاران
      </h3>
      {filteredVendors.length === 0 ? (
        <p className="text-gray-500 text-center py-4">هیچ همکاری یافت نشد</p>
      ) : (
        <ul className="space-y-2">
          {filteredVendors.map((vendor) => (
            <li
              key={vendor.id}
              onClick={() => onSelectVendor(vendor.id)}
              className={`cursor-pointer p-4 rounded-lg hover:bg-blue-50 transition-all duration-200 ${
                vendor.id === selectedVendorId ? "bg-blue-100 border-l-4 border-blue-500" : ""
              }`}
            >
              <p className="font-medium text-gray-800 truncate">{vendor.username}</p>
              <p className="text-sm text-gray-600 truncate">{vendor.email || "بدون ایمیل"}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default VendorList;