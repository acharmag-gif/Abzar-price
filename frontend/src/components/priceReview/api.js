// src/components/priceReview/api.js
import axios from "../../utils/axiosInstance";

export const fetchProducts = async ({ page = 1, limit = 10, q = "", status }) => {
  const params = new URLSearchParams({ page, limit, q });
  if (status) params.append("status", status);
  const res = await axios.get(`/price-review/products/?${params}`);
  return res.data;
};

// دیگه نیاز به fetchCandidates نداریم 🚨
// export const fetchCandidates = async (productId) => { ... }

// بقیه همون بمونه
export const fetchSites = async () => {
  const res = await axios.get(`/price-review/sites/`);
  return res.data;
};

export const fetchCoworkers = async () => {
  const res = await axios.get(`/price-review/coworkers/`);
  return res.data;
};

export const approveCandidate = async (candidateId) => {
  const res = await axios.post(`/price-review/candidates/${candidateId}/approve/`);
  return res.data;
};

export const clearApproval = async (productId) => {
  const res = await axios.post(`/price-review/products/${productId}/clear-approval/`);
  return res.data;
};

export const invalidateCandidate = async (candidateId) => {
  const res = await axios.post(`/price-review/candidates/${candidateId}/invalidate/`);
  return res.data;
};

export const validateCandidate = async (candidateId) => {
  const res = await axios.post(`/price-review/candidates/${candidateId}/validate/`);
  return res.data;
};
