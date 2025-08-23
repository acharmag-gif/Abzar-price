import React, { useEffect, useState } from "react";
import axios from "../utils/axiosInstance";

import UserSelector from "../components/partnerInventory/UserSelector";
import SearchReference from "../components/partnerInventory/SearchReference";
import InventoryTable from "../components/partnerInventory/InventoryTable";
import InventoryActions from "../components/partnerInventory/InventoryActions";

export default function PartnerInventory({ currentUser }) {
  const [list, setList] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [selectedUser, setSelectedUser] = useState("");
  const [users, setUsers] = useState([]);

  const isAdmin = ["admin", "superadmin"].includes(currentUser?.role);

  useEffect(() => {
    if (isAdmin) {
      loadUsers();
    } else {
      loadListForSelf();
    }
  }, [selectedUser]);

  // ========= Admin-only helpers =========
  const loadUsers = async () => {
    try {
      const res = await axios.get("/users/");
      setUsers(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const loadListForOwner = async (ownerId) => {
    if (!ownerId) {
      setList(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      // GET /partner-lists/by-owner/?owner_id=...
      const res = await axios.get(`/partner-lists/by-owner/?owner_id=${ownerId}`);
      setList(res.data);
    } catch (err) {
      if (err?.response?.status === 404) {
        // لیست وجود ندارد
        setList(null);
      } else {
        console.error(err);
      }
    }
    setLoading(false);
  };

  const createListForOwner = async (ownerId) => {
    try {
      // POST /partner-lists/by-owner/  { owner_id }
      const res = await axios.post(`/partner-lists/by-owner/`, { owner_id: ownerId });
      setList(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  // ========= Vendor/self helpers =========
  const loadListForSelf = async () => {
    setLoading(true);
    try {
      const res = await axios.get("/partner-lists/mine/");
      setList(res.data);
    } catch (err) {
      console.error(err);
      setList(null);
    }
    setLoading(false);
  };

  // ========= Switch loader based on role =========
  const loadList = () => {
    if (isAdmin) {
      return loadListForOwner(selectedUser);
    }
    return loadListForSelf();
  };

  const createList = async () => {
    if (isAdmin) {
      if (!selectedUser) {
        alert("ابتدا یک همکار انتخاب کنید.");
        return;
      }
      return createListForOwner(selectedUser);
    }
    // vendor: ساخت لیست برای خودش
    try {
      const res = await axios.post("/partner-lists/", {});
      setList(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  // ========= Search & items =========
  const searchReference = async (q) => {
    setSearch(q);
    if (q.length < 2) return setSearchResults([]);
    try {
      const res = await axios.get(`/reference-search/?q=${q}`);
      setSearchResults(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const addItem = async (refId) => {
    try {
      // اگر ادمین هست و برای کاربر دیگر کار می‌کنیم، باید list_id بدهیم
      if (isAdmin && list?.id) {
        await axios.post("/partner-items/", { reference_id: refId, list_id: list.id });
      } else {
        await axios.post("/partner-items/", { reference_id: refId });
      }
      await loadList();
      setSearch("");
      setSearchResults([]);
    } catch (err) {
      console.error(err);
    }
  };

  const updateItem = async (id, field, value) => {
    try {
      await axios.patch(`/partner-items/${id}/`, { [field]: value });
      await loadList();
    } catch (err) {
      console.error(err);
    }
  };

  const deleteItem = async (id) => {
    if (!window.confirm("حذف شود؟")) return;
    try {
      await axios.delete(`/partner-items/${id}/`);
      await loadList();
    } catch (err) {
      console.error(err);
    }
  };

  const applyCompanyPrice = async (id) => {
    try {
      await axios.post(`/partner-items/${id}/apply-company-price/`);
      await loadList();
    } catch (err) {
      console.error(err);
    }
  };

  const exportExcel = async () => {
    if (!list?.id) return;
    try {
      const res = await axios.post(
        `/partner-lists/${list.id}/export-xlsx/`,
        {},
        { responseType: "blob" }
      );
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `partner_list_${list.id}.xlsx`);
      document.body.appendChild(link);
      link.click();
    } catch (err) {
      console.error(err);
    }
  };

  const importExcel = async (e) => {
    if (!list?.id) return;
    const file = e.target.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    try {
      await axios.post(`/partner-lists/${list.id}/import-xlsx/`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      await loadList();
    } catch (err) {
      console.error(err);
    }
  };

  // ========= Effects for admin when changing selected user =========
  useEffect(() => {
    if (isAdmin) {
      // هر بار vendor انتخاب شد، لیست او لود شود
      if (selectedUser) {
        loadListForOwner(selectedUser);
      } else {
        setList(null);
        setLoading(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUser]);

  if (loading) return <p className="p-4">در حال بارگذاری...</p>;

  return (
    <div className="p-4 space-y-4">
      <h1 className="text-xl font-bold">مدیریت لیست موجودی</h1>

      {/* فقط ادمین/سوپرادمین می‌بینند */}
      {isAdmin && (
        <UserSelector
          users={users}
          selectedUser={selectedUser}
          setSelectedUser={setSelectedUser}
          loadList={() => loadListForOwner(selectedUser)}
        />
      )}

      {!list && (
        <div className="space-y-2">
          <p>لیستی برای این کاربر وجود ندارد.</p>
          <button className="btn btn-primary" onClick={createList}>
            ایجاد لیست
          </button>
        </div>
      )}

      {list && (
        <>
          <SearchReference
            search={search}
            setSearch={setSearch}
            results={searchResults}
            onSearch={searchReference}
            onAdd={addItem}
          />

          <InventoryActions list={list} exportExcel={exportExcel} importExcel={importExcel} />

          <InventoryTable
            items={list.items}
            updateItem={updateItem}
            deleteItem={deleteItem}
            applyCompanyPrice={applyCompanyPrice}
          />
        </>
      )}
    </div>
  );
}
