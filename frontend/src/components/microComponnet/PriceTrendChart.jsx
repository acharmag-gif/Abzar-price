import React, { useMemo } from "react";
import ReactApexChart from "react-apexcharts";
import { toJalaliDate } from "../../utils/jalali";

const PriceTrendChart = React.memo(function PriceTrendChart({ offers = [], stats = {} }) {
  if (!offers || offers.length < 2) {
    return (
      <div className="text-center text-gray-400 py-12">
        داده‌ای برای نمایش روند قیمت موجود نیست.
      </div>
    );
  }

  // مرتب و فیلتر کردن داده‌های معتبر
  const sortedValidOffers = useMemo(() => {
    return offers
      .filter(({ date, price }) => date && price != null)
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  }, [offers]);

  // پیدا کردن کمترین و بیشترین قیمت‌ها به همراه تاریخ‌ها
  const minMaxPoints = useMemo(() => {
    if (!sortedValidOffers.length) return [];

    let min = sortedValidOffers[0];
    let max = sortedValidOffers[0];

    for (const offer of sortedValidOffers) {
      if (Number(offer.price) < Number(min.price)) min = offer;
      if (Number(offer.price) > Number(max.price)) max = offer;
    }

    // نقاط برای چارت
    const points = [
      { x: min.date, y: Number(min.price) }
    ];

    if (max !== min) {
      points.push({ x: max.date, y: Number(max.price) });
    }

    return points;
  }, [sortedValidOffers]);

  // سری داده برای چارت
  const series = useMemo(() => [
    {
      name: "قیمت فروش",
      data: minMaxPoints,
    }
  ], [minMaxPoints]);

  // تنظیمات چارت
  const options = useMemo(() => {
    const baseOptions = {
      chart: {
        type: "area",
        zoom: { enabled: false },
        toolbar: { show: false },
      },
      dataLabels: { enabled: false },
      stroke: {
        curve: "smooth",
        width: 2,
      },
      xaxis: {
        type: "datetime",
        labels: {
          style: { fontFamily: "inherit" },
        },
      },
      yaxis: {
        labels: { show: false },
      },
      tooltip: {
        shared: true,
        x: {
          formatter: val => toJalaliDate(val, "YYYY/MM/DD"),
        },
        y: {
          formatter: val => `${val.toLocaleString()} تومان`,
        },
      },
      colors: ["#3b82f6"],
      legend: {
        position: "top",
      },
      markers: {
        size: 6,
      },
      grid: {
        show: true,
        strokeDashArray: 4,
      },
    };

    if (stats?.min_price && stats?.max_price) {
      baseOptions.annotations = {
        yaxis: [
          {
            y: stats.min_price,
            borderColor: "#10b981",
            label: {
              text: "کمترین قیمت",
              style: { color: "#fff", background: "#10b981" },
            },
          },
          {
            y: stats.max_price,
            borderColor: "#ef4444",
            label: {
              text: "بیشترین قیمت",
              style: { color: "#fff", background: "#ef4444" },
            },
          },
        ],
      };
    }

    return baseOptions;
  }, [stats]);

  return (
    <div className="w-full bg-white shadow rounded-xl p-4 h-full">
      <h2 className="text-lg font-bold mb-4">روند تغییر قیمت</h2>
      <ReactApexChart options={options} series={series} type="area" height="100%" />
    </div>
  );
});

export default PriceTrendChart;
