export default function PriceListSelector({ priceLists, selectedPriceList, onSelectPriceList }) {
  return (
    <select
      className="select select-bordered w-full max-w-xs"
      value={selectedPriceList?.id || ""}
      onChange={(e) => {
        const selected = priceLists.find(p => p.id === +e.target.value);
        onSelectPriceList(selected || null);
      }}
    >
      <option value="">انتخاب لیست قیمت</option>
      {priceLists.map(pl => (
        <option key={pl.id} value={pl.id}>{pl.name}</option>
      ))}
    </select>
  );
}
