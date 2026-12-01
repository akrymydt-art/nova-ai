export function NovaLogo({ size = 40 }: { size?: number }) {
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
      <img
        src="/icon-192.png"
        alt="NOVA AI"
        width={size}
        height={size}
        style={{ borderRadius: "12px", objectFit: "cover" }}
      />
      <span style={{ fontWeight: "bold", color: "#fff" }}>NOVA AI</span>
    </div>
  );
}
