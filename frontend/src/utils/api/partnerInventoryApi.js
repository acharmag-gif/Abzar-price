// -*- coding: utf-8 -*-
import axios from "../axiosInstance";

export async function getUsers() {
  const { data } = await axios.get("/users/");
  return Array.isArray(data) ? data : [];
}

export async function ensureListForOwner(ownerId) {
  const { data } = await axios.post("/partner-lists/by-owner/", { owner_id: Number(ownerId) });
  return data;
}

export async function getMineList() {
  const { data } = await axios.get("/partner-lists/mine/");
  return Array.isArray(data) ? data[0] : data;
}

export async function listPartnerItems(sp) {
  const { data } = await axios.get(`/partner-items/?${sp.toString()}`);
  return Array.isArray(data) ? { results: data, count: data.length } : data;
}

export async function patchPartnerItem(id, payload) {
  const { data } = await axios.patch(`/partner-items/${id}/`, payload);
  return data;
}

export async function bulkActionPartnerItems(payload) {
  const { data } = await axios.post(`/partner-items/bulk-action/`, payload);
  return data;
}

export async function applyCompanyPriceItem(id, discount_percent) {
  const { data } = await axios.post(`/partner-items/${id}/apply-company-price/`, { discount_percent });
  return data;
}

export async function searchReferences({ q, limit, offset }) {
  const params = new URLSearchParams();
  if (q?.trim()?.length >= 2) params.set("q", q.trim());
  if (limit) params.set("limit", String(limit));
  if (offset != null) params.set("offset", String(offset));
  const { data } = await axios.get(`/reference-search/?${params.toString()}`);
  return data;
}

export async function addPartnerItem({ reference_id, list_id }) {
  const { data } = await axios.post(`/partner-items/`, { reference_id, list_id, is_available: true });
  return data;
}
