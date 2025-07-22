function InfoRow({ icon, label, children }) {
  return (
    <div className="flex justify-between items-center text-gray-700">
      <div className="flex items-center gap-2 text-gray-500">
        {icon}
        {label}
      </div>
      {children}
    </div>
  );
}

export default InfoRow;
