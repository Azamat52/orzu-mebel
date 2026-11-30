export function Loader({ label = 'Yuklanmoqda…' }: { label?: string }) {
  return (
    <div className="loading" role="status" aria-live="polite">
      <span aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}
