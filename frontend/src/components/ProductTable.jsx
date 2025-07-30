function getValueByAccessor(obj, accessor) {
  if (!accessor) return undefined;
  const keys = accessor.split(".");
  let value = obj;
  for (let key of keys) {
    if (value == null) return undefined;
    value = value[key];
  }
  return value;
}

function ProductTable({ products = [], columns, onEdit }) {
  const productList = Array.isArray(products) ? products : [];

  return (
    <div className="overflow-x-auto flex justify-center no-scrollbar">
      <table className="table w-full my-10 table-fixed">
        <thead>
          <tr>
            {columns.map((col, i) => (
              <th
                key={i}
                className={`${col.className || ""} ${col.width || ""} px-3 py-2`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {productList.map((product) => (
            <tr
              key={product.product?.id || product.id} // دقت در کلید
              className="text-zinc-500 font-bold hover:bg-neutral-50 hover:text-black"
            >
              {columns.map((col, i) => {
                const cellContent = col.render
                  ? col.render(product, onEdit)
                  : getValueByAccessor(product, col.accessor);

                return (
                  <td
                    key={i}
                    className={`${col.className || ""} ${col.width || ""} px-3 py-2`}
                    style={col.style}
                  >
                    {cellContent}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default ProductTable;
