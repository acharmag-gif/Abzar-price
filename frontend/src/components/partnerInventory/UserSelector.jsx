import React from "react";

export default function UserSelector({ users, selectedUser, setSelectedUser, loadList }) {
  return (
    <div className="flex items-center gap-2">
      <label>انتخاب همکار:</label>
      <select
        value={selectedUser}
        onChange={(e) => setSelectedUser(e.target.value)}
        className="select select-bordered"
      >
        <option value="">-- انتخاب کنید --</option>
        {users
          .filter((u) => u.role === "vendor")
          .map((u) => (
            <option key={u.id} value={u.id}>
              {u.username}
            </option>
          ))}
      </select>
      <button className="btn btn-primary" onClick={loadList}>
        بارگذاری لیست
      </button>
    </div>
  );
}
