export function Spinner({ className = '' }: { className?: string }) {
  return (
    <div
      className={`w-6 h-6 border-2 border-[--color-border-color] border-t-[--color-accent] rounded-full animate-spin ${className}`}
    />
  );
}
