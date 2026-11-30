import { Eye, EyeOff } from 'lucide-react';
import { Button } from './button';
export function VisibilityButton({
  visible,
  name,
  busy,
  onClick,
}: {
  visible: boolean;
  name: string;
  busy?: boolean;
  onClick: () => void;
}) {
  const label = `${name} ${visible ? 'yashirish' : 'ko‘rsatish'}`;
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      disabled={busy}
      aria-label={label}
      title={label}
      aria-pressed={visible}
      onClick={onClick}
    >
      {visible ? <Eye /> : <EyeOff />}
    </Button>
  );
}
