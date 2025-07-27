export default function BrandList({ brands, selectedBrand, onSelectBrand }) {
  return (
    <select
      className="select select-bordered w-full max-w-xs"
      value={selectedBrand?.id || ""}
      onChange={(e) => {
        const selected = brands.find(b => b.id === +e.target.value);
        onSelectBrand(selected || null);
      }}
    >
      <option value="">انتخاب برند</option>
      {brands.map(b => (
        <option key={b.id} value={b.id}>{b.name}</option>
      ))}
    </select>
  );
}
