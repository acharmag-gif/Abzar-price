// -*- coding: utf-8 -*-
// src/helpers/numbers.js

export const toEnglishDigits = (str) => {
  if (str == null) return "";
  const s = String(str);
  const fa = "۰۱۲۳۴۵۶۷۸۹";
  const ar = "٠١٢٣٤٥٦٧٨٩";
  let out = "";
  for (const ch of s) {
    const i1 = fa.indexOf(ch);
    const i2 = ar.indexOf(ch);
    if (i1 > -1) out += String(i1);
    else if (i2 > -1) out += String(i2);
    else out += ch;
  }
  return out;
};

export const stripThousandSep = (str) =>
  String(str).replace(/[,‎\u066C\u2009\s]/g, "");

export const toNumber = (v) => {
  if (v === "" || v == null) return null;
  const s = stripThousandSep(toEnglishDigits(String(v)));
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
