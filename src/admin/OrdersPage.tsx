import { useQueryFilters } from '../hooks/useQueryFilters';
import { statuses, type Order } from '../types';
import { OrderTable } from './OrderTable';
import { SearchInput } from './SearchInput';
export function OrdersPage({
  search,
  setSearch,
  filter,
  setFilter,
  setSelected,
  visibleOrders,
}: {
  search: string;
  setSearch: (value: string) => void;
  filter: string;
  setFilter: (value: string) => void;
  setSelected: (value: Order) => void;
  visibleOrders: Order[];
}) {
  const { params, set } = useQueryFilters();
  return (
    <section className="panel orders-panel">
      <div className="table-tools">
        <SearchInput value={search} onChange={setSearch} />
        <select
          aria-label="Buyurtma holati"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">Barcha holatlar</option>
          {Object.entries(statuses).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select
          aria-label="Buyurtma turi"
          value={params.get('delivery') || 'all'}
          onChange={(e) => set({ delivery: e.target.value })}
        >
          <option value="all">Barcha turlar</option>
          <option value="delivery">Yetkazib berish</option>
          <option value="pickup">Olib ketish</option>
        </select>
      </div>
      <OrderTable orders={visibleOrders} select={setSelected} />
    </section>
  );
}
