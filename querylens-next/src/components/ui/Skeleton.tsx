export function Skeleton({
  width,
  height,
  className = '',
}: {
  width?: string;
  height?: string;
  className?: string;
}) {
  return (
    <div
      className={`bg-s2 rounded animate-pulse ${className}`}
      style={{ width, height }}
    />
  );
}
