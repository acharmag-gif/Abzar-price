import React from "react";

function InputField({ label, name, value, onChange, disabled = false }) {
  return (
    <div className="mb-4">
      <label className="block text-sm font-medium mb-1" htmlFor={name}>
        {label}
      </label>
      <input
        id={name}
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
