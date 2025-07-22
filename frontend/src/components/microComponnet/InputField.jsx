import React from "react";

function InputField({ label, name, value, onChange, disabled = false }) {
  return (
    <div>
      <label className="block text-sm font-medium mb-1">{label}</label>
      <input
        type="text"
        name={name}
        value={value}
        disabled={disabled}
        onChange={onChange}
        className="input input-bordered w-full"
      />
    </div>
  );
}

export default InputField;
