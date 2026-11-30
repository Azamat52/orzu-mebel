import { Search } from 'lucide-react';
import { Input } from '../ui/input';
export function SearchInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="search">
      <Search size={18} />
      <Input
        aria-label="Qidirish"
        placeholder="Qidirish..."
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
