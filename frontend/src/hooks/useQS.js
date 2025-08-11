import { useLocation, useNavigate } from "react-router-dom";
import { useMemo } from "react";

export default function useQS() {
  const location = useLocation();
  const navigate = useNavigate();

  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);

  const get = (key, def = "") => params.get(key) ?? def;

  const setMany = (obj, { replace = false } = {}) => {
    const next = new URLSearchParams(location.search);
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined || v === null || v === "" || v === "0") next.delete(k);
      else next.set(k, String(v));
    }
    navigate({ pathname: location.pathname, search: next.toString() }, { replace });
  };

  return { get, setMany };
}
