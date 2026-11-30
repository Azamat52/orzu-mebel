import { orderNumber } from '../lib/orderNumber';
import { orderStatusLabel } from '../lib/rules';
import { ArrowUpRight, ShoppingBag } from 'lucide-react';
import { money } from '../lib/rules';
import { statuses, type Order } from '../types';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/EmptyState';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
export function OrderTable({
  orders,
  select,
}: {
  orders: Order[];
  select: (o: Order) => void;
}) {
  return (
    <div className="table-scroll">
      <Table className="mobile-records ordertable">
        <TableHeader>
          <TableRow>
            <TableHead>Buyurtma</TableHead>
            <TableHead>Mijoz</TableHead>
            <TableHead>Jami</TableHead>
            <TableHead>Holati</TableHead>
            <TableHead>To‘lov</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders.map((o) => (
            <TableRow key={o.id}>
              <TableCell data-label="Buyurtma">
                <b>{orderNumber(o)}</b>
                <small>{new Date(o.created_at).toLocaleDateString('uz-UZ')}</small>
              </TableCell>
              <TableCell data-label="Mijoz">
                {o.customer}
                <small>{o.phone}</small>
              </TableCell>
              <TableCell data-label="Jami">{money(o.total)}</TableCell>
              <TableCell data-label="Holati">
                <span className={'status ' + o.status}>
                  {orderStatusLabel(o.status, o.delivery)}
                </span>
              </TableCell>
              <TableCell data-label="To‘lov">
                <span
                  className={
                    'text-xs ' +
                    (o.payment_status === 'rejected'
                      ? 'text-destructive'
                      : 'text-muted-foreground')
                  }
                >
                  {o.payment_method === 'card'
                    ? o.payment_status === 'confirmed'
                      ? 'Karta · tasdiqlangan'
                      : o.payment_status === 'rejected'
                        ? 'Chek rad etilgan'
                        : 'Chek kutilmoqda / tekshirish'
                    : 'Naqd'}
                </span>
              </TableCell>
              <TableCell>
                <Button
                  variant="ghost"
                  className="icon"
                  aria-label={`Buyurtma ${orderNumber(o)} tafsilotlari`}
                  onClick={() => select(o)}
                >
                  <ArrowUpRight size={18} />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {!orders.length && (
        <EmptyState icon={ShoppingBag}>
          <h3>Buyurtmalar hali yo‘q</h3>
          <p>Do‘kondan buyurtma berilganda shu yerda ko‘rinadi.</p>
        </EmptyState>
      )}
    </div>
  );
}
