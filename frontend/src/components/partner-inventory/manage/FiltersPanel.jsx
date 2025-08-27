import React, { useMemo, useEffect } from "react";
import Slider from "rc-slider";
import "rc-slider/assets/index.css";
import { Filter, X, ChevronDown } from "lucide-react";

export default function FiltersPanel({
  local,
  setLocal,
  priceSliderValue,
  pminDefault,
  pmaxDefault,
  // فقط برای سازگاری با امضای قدیمی (استفاده نمی‌شود)
  discSliderValue,
  dminDefault,
  dmaxDefault,
  /** اختیاری: اگر بدی، کامپوننت کنترل‌شونده می‌شود */
  isOpen: isOpenProp,
  onToggle,
}) {
  // --- کنترل باز/بسته ---
  const [isOpenUncontrolled, setIsOpenUncontrolled] = React.useState(true);
  const isOpen =
    typeof isOpenProp === "boolean" ? isOpenProp : isOpenUncontrolled;
  const toggleOpen = () => {
    if (typeof onToggle === "function") onToggle(!isOpen);
    else setIsOpenUncontrolled((v) => !v);
  };

  // --- Helpers ---
  const nf = (n) => Number(n ?? 0).toLocaleString("fa-IR");
  const setSeg = (key, value) =>
    setLocal((p) => ({ ...p, [key]: value, pm: "1" }));
  const clearPrice = () => {
    setLocal((p) => ({ ...p, pmin: "", pmax: "", pm: "1" }));
    // هم‌زمان اسلایدر داخلی هم ریست شود
    setTmpPrice([pminDefault, pmaxDefault]);
  };

  // دکمه سگمنت: فونت بزرگ‌تر، ارتفاع کمی بیشتر
  const segBtn = (active) =>
    `btn btn-sm rounded-full !h-8 !min-h-8 px-3.5 text-sm font-medium transition-all duration-200 ${
      active
        ? "btn-primary bg-primary/90 text-primary-content hover:bg-primary"
        : "btn-ghost text-base-content/70 hover:bg-base-200/50"
    }`;

  const hasPriceFilter = !!(local.pmin || local.pmax);
  const amLabel =
    local.am === "yes" ? "موجود" : local.am === "no" ? "ناموجود" : "همه";
  const hcLabel =
    local.hc === "yes" ? "دارد" : local.hc === "no" ? "ندارد" : "همه";

  const headerBadges = useMemo(
    () => [
      `موجودی: ${amLabel}`,
      `قیمت: ${hcLabel}`,
      hasPriceFilter
        ? `قیمت: ${nf(local.pmin || pminDefault)} تا ${nf(
            local.pmax || pmaxDefault
          )}`
        : "قیمت: همه",
    ],
    [
      amLabel,
      hcLabel,
      hasPriceFilter,
      local.pmin,
      local.pmax,
      pminDefault,
      pmaxDefault,
    ]
  );

  // --- اسلایدر قیمت: حالت موقتی تا رها کردن موس/تاچ ---
  const [tmpPrice, setTmpPrice] = React.useState(() => [
    priceSliderValue?.[0] ?? pminDefault,
    priceSliderValue?.[1] ?? pmaxDefault,
  ]);

  // هر وقت ورودی parent (که از local میاد) عوض شد، tmp رو هم سنک کن
  useEffect(() => {
    setTmpPrice([
      priceSliderValue?.[0] ?? pminDefault,
      priceSliderValue?.[1] ?? pmaxDefault,
    ]);
  }, [priceSliderValue?.[0], priceSliderValue?.[1], pminDefault, pmaxDefault]);

  return (
    <div
      className="rounded-lg border border-base-200 bg-base-100 shadow-xs transition-all hover:shadow-sm max-w-4xl mx-auto"
      dir="rtl"
    >
      {/* هدر آکاردئون - فونت بزرگ‌تر */}
      <button
        type="button"
        onClick={toggleOpen}
        className="w-full px-3 py-2.5 flex items-center justify-between hover:bg-base-200/20 transition-all duration-200"
      >
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-primary/10">
            <Filter className="h-3.5 w-3.5 text-primary transition-transform duration-200 hover:scale-110" />
          </span>
          <div className="flex flex-col items-start">
            <span className="text-lg font-semibold text-base-content/90">
              فیلترها
            </span>
            <div className="mt-1 hidden sm:flex flex-wrap gap-1.5">
              {headerBadges.map((t, i) => (
                <span
                  key={i}
                  className="badge badge-ghost badge-sm text-[13px] bg-base-200/50 text-base-content/70 px-2 py-0.5"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {hasPriceFilter && (
            <button
              type="button"
              className="btn btn-ghost btn-xs p-1.5 text-error hover:bg-error/10 hover:scale-105 transition-all duration-150"
              onClick={(e) => {
                e.stopPropagation();
                clearPrice();
              }}
              title="پاک کردن بازه قیمت"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <ChevronDown
            className={`h-5 w-5 text-base-content/60 transition-transform duration-300 ${
              isOpen ? "rotate-180" : "rotate-0"
            }`}
          />
        </div>
      </button>

      {/* بدنه آکاردئون - فشرده با فونت بزرگ‌تر */}
      <div
        className={`grid transition-all duration-300 ease-in-out ${
          isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <div className="px-3 pb-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {/* موجودی */}
              <div className="rounded-md border border-base-200 bg-base-100/80 p-2.5">
                <div className="mb-1.5 text-base text-base-content/70">
                  موجودی
                </div>
                <div className="join">
                  <button
                    type="button"
                    className={`${segBtn(local.am === "all")} join-item`}
                    onClick={() => setSeg("am", "all")}
                  >
                    همه
                  </button>
                  <button
                    type="button"
                    className={`${segBtn(local.am === "yes")} join-item`}
                    onClick={() => setSeg("am", "yes")}
                  >
                    موجود
                  </button>
                  <button
                    type="button"
                    className={`${segBtn(local.am === "no")} join-item`}
                    onClick={() => setSeg("am", "no")}
                  >
                    ناموجود
                  </button>
                </div>
              </div>

              {/* قیمت شرکت */}
              <div className="rounded-md border border-base-200 bg-base-100/80 p-2.5">
                <div className="mb-1.5 text-base text-base-content/70">
                  قیمت
                </div>
                <div className="join">
                  <button
                    type="button"
                    className={`${segBtn(local.hc === "all")} join-item`}
                    onClick={() => setSeg("hc", "all")}
                  >
                    همه
                  </button>
                  <button
                    type="button"
                    className={`${segBtn(local.hc === "yes")} join-item`}
                    onClick={() => setSeg("hc", "yes")}
                  >
                    دارد
                  </button>
                  <button
                    type="button"
                    className={`${segBtn(local.hc === "no")} join-item`}
                    onClick={() => setSeg("hc", "no")}
                  >
                    ندارد
                  </button>
                </div>
              </div>

              {/* بازه قیمت نهایی (اعمال فقط در onAfterChange) */}
              <div className="rounded-md border border-base-200 bg-base-100/80 p-2.5">
                <div className="mb-1.5 text-base text-base-content/70">
                  بازه قیمت
                </div>
                <div className="rounded-md bg-base-100 px-3 py-2">
                  <Slider
                    range
                    min={pminDefault}
                    max={pmaxDefault}
                    step={1}
                    value={tmpPrice}
                    reverse
                    onChange={([v1, v2]) => {
                      // فقط مقدار داخلی اسلایدر به‌روز شود (بدون اعمال فیلتر)
                      setTmpPrice([v1, v2]);
                    }}
                    onAfterChange={([v1, v2]) => {
                      // اینجا تازه فیلتر اعمال می‌شود
                      setLocal((p) => ({
                        ...p,
                        pmin: v1 === pminDefault ? "" : String(v1),
                        pmax: v2 === pmaxDefault ? "" : String(v2),
                        pm: "1",
                      }));
                    }}
                    allowCross={false}
                    styles={{
                      rail: {
                        height: 4,
                        borderRadius: 999,
                        background: "var(--base-300)",
                      },
                      track: {
                        height: 4,
                        borderRadius: 999,
                        background:
                          "linear-gradient(90deg, var(--primary) 0%, color-mix(in oklab, var(--primary) 80%, white) 100%)",
                      },
                      handle: {
                        width: 12,
                        height: 12,
                        borderWidth: 2,
                        borderColor: "var(--primary)",
                        backgroundColor: "var(--base-100)",
                        boxShadow:
                          "0 0 0 2px color-mix(in oklab, var(--primary) 15%, transparent)",
                        transition: "all 0.2s ease",
                      },
                    }}
                  />
                  <div className="mt-2 flex justify-between text-sm text-base-content/60">
                    <span>{nf(tmpPrice?.[0] ?? pminDefault)}</span>
                    <span>{nf(tmpPrice?.[1] ?? pmaxDefault)}</span>
                  </div>
                </div>
              </div>
              {/* پایان ستون سوم */}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
