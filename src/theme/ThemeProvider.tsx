
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

export type Theme = 'light' | 'dark' | 'system';

const key = 'orzu-theme';
const DEFAULT_THEME: Theme = 'light';

export function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark' || value === 'system';
}

function readTheme(): Theme {
  try {
    const value = localStorage.getItem(key);
    return isTheme(value) ? value : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

const Context = createContext<{
  theme: Theme;
  setTheme: (theme: Theme) => void;
}>({
  theme: DEFAULT_THEME,
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, updateTheme] = useState<Theme>(readTheme);

  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      document.documentElement.classList.toggle(
        'dark',
        theme === 'dark' ||
          (theme === 'system' && media.matches),
      );
    };

    apply();

    media.addEventListener('change', apply);

    return () => media.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === key) {
        updateTheme(
          isTheme(event.newValue)
            ? event.newValue
            : DEFAULT_THEME,
        );
      }
    };

    window.addEventListener('storage', sync);

    return () => window.removeEventListener('storage', sync);
  }, []);

  function setTheme(value: Theme) {
    updateTheme(value);

    try {
      localStorage.setItem(key, value);
    } catch {
      /* Theme remains available for this tab. */
    }
  }

  return (
    <Context.Provider value={{ theme, setTheme }}>
      {children}
    </Context.Provider>
  );
}

export const useTheme = () => useContext(Context);
