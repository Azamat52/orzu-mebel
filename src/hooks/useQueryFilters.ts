import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
export function useQueryFilters() {
  const [params, setParams] = useSearchParams();
  const set = useCallback(
    (values: Record<string, string | null>, replace = false) => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          Object.entries(values).forEach(([key, value]) => {
            if (!value) next.delete(key);
            else next.set(key, value);
          });
          return next;
        },
        { replace, preventScrollReset: true },
      );
    },
    [setParams],
  );
  return { params, set };
}
