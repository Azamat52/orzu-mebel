import { Monitor, Moon, Sun } from 'lucide-react';
import { Button } from '../ui/button';
import { useTheme, type Theme } from './ThemeProvider';
const options = [
  { value: 'light', label: 'Yorug‘', icon: Sun },
  { value: 'dark', label: 'Qorong‘i', icon: Moon },
  { value: 'system', label: 'Tizim', icon: Monitor },
] as const;
export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  return (
    <div
      role="group"
      aria-label="Rang rejimi"
      className="inline-flex shrink-0 items-center gap-1 rounded-xl border bg-muted/50 p-1"
    >
      {options.map(({ value, label, icon: Icon }) => (
        <Button
          key={value}
          type="button"
          variant={'ghost'}
          size={compact ? 'icon' : 'sm'}
          aria-label={label}
          aria-pressed={theme === value}
          title={label}
          onClick={() => setTheme(value as Theme)}
          className={
            theme === value
              ? 'bg-primary! text-primary-foreground! hover:bg-primary/90! ring-1 ring-primary shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          }
        >
          <Icon />
          {!compact && label}
        </Button>
      ))}
    </div>
  );
}
