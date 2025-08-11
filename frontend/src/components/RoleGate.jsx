import React from "react";
import { useCan } from "../context/AuthContext";

export default function RoleGate({ allow, children }) {
  if (!useCan(allow)) return null;
  return <>{children}</>;
}
