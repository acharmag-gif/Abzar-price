import React from "react";
import ReactApexChart from "react-apexcharts";

const seriesData = {
  prices: [8100, 8120, 8150, 8200, 8230, 8250, 8280],
  dates: [
    "2025-07-01", "2025-07-02", "2025-07-03", "2025-07-04",
    "2025-07-05", "2025-07-06", "2025-07-07"
  ],
};

export default function StockChart() {
  const [state] = React.useState({
    series: [
      {
        name: "STOCK ABC",
        data: seriesData.prices,
      },
    ],
    options: {
      chart: {
        type: "area",
        height: 350,
        zoom: { enabled: false },
      },
      dataLabels: { enabled: false },
      stroke: { curve: "straight" },
      title: {
        text: "Fundamental Analysis of Stocks",
        align: "left",
      },
      subtitle: {
        text: "Price Movements",
        align: "left",
      },
      labels: seriesData.dates,
      xaxis: {
        type: "datetime",
      },
      yaxis: {
        opposite: true,
      },
      legend: {
        horizontalAlign: "left",
      },
    },
  });

  return (
    <div className="p-4">
      <ReactApexChart
        options={state.options}
        series={state.series}
        type="area"
        height={350}
      />
    </div>
  );
}
