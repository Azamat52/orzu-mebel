import { RefreshCw } from 'lucide-react';
import { Button } from './button';
export function RefreshButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <Button variant="outline" disabled={busy} aria-busy={busy} onClick={onClick}>
      <RefreshCw className={busy ? 'animate-spin' : ''} />
      {busy ? 'Yangilanmoqda…' : 'Yangilash'}
    </Button>
  );
}
