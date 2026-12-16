/** 应用图标：橙色底 + 白色餐盘（仅用形状，避免字体依赖） */
export function IconArt({ size }: { size: number }) {
  const plate = size * 0.56;
  const inner = size * 0.36;
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #fb923c, #ea580c)",
        borderRadius: size * 0.22,
      }}
    >
      <div
        style={{
          width: plate,
          height: plate,
          borderRadius: plate,
          background: "#ffffff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: inner,
            height: inner,
            borderRadius: inner,
            background: "#fed7aa",
            border: `${Math.max(2, size * 0.02)}px solid #fdba74`,
          }}
        />
      </div>
    </div>
  );
}
