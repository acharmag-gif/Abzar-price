import moment from "jalali-moment";

export function toJalaliDate(isoDate, format = "YYYY/MM/DD HH:mm") {
  if (!isoDate) return "";
  return moment(isoDate).locale("fa").format(format);
}
