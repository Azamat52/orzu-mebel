import { money } from '../lib/rules';
import { EmptyState } from '../ui/EmptyState';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { SearchInput } from './SearchInput';
export function CustomersPage({
  customers,
  search,
  setSearch,
}: {
  customers: { phone: string; name: string; count: number; total: number }[];
  search: string;
  setSearch: (value: string) => void;
}) {
  return (
    <section className="panel">
      <div className="table-tools">
        <SearchInput value={search} onChange={setSearch} />
        <span>{customers.length} ta mijoz</span>
      </div>
      <div className="table-scroll">
        <Table className="mobile-records customerspage">
          <TableHeader>
            <TableRow>
              <TableHead>No</TableHead>
              <TableHead>Mijoz</TableHead>
              <TableHead>Telefon</TableHead>
              <TableHead>Buyurtmalar</TableHead>
              <TableHead>Bekor qilinmagan jami</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers
              .filter((c) =>
                (c.name + c.phone).toLowerCase().includes(search.toLowerCase()),
              )
              .map((c) => (
                <TableRow key={c.phone}>
                  <TableCell data-label="No">{customers.indexOf(c) + 1}</TableCell>
                  <TableCell data-label="Mijoz">
                    <b>{c.name}</b>
                  </TableCell>
                  <TableCell data-label="Telefon">{c.phone}</TableCell>
                  <TableCell data-label="Buyurtmalar">{c.count}</TableCell>
                  <TableCell data-label="Jami">{money(c.total)}</TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
        {!customers.filter((c) =>
          (c.name + c.phone).toLowerCase().includes(search.toLowerCase()),
        ).length && (
          <EmptyState>
            {customers.length
              ? 'Qidiruvga mos mijoz topilmadi.'
              : 'Mijozlar buyurtma berilgandan keyin paydo bo‘ladi.'}
          </EmptyState>
        )}
      </div>
    </section>
  );
}
