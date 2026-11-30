import {
  Pie,
  PieChart,
  Cell,
  Legend,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useQueryFilters } from '../hooks/useQueryFilters';
import { money } from '../lib/rules';
import { statistics } from '../lib/statistics';
import type { Order } from '../types';
import { orderStatusLabel } from '../lib/rules';
import { statuses } from '../types';
import { EmptyState } from '../ui/EmptyState';

export function StatisticsPage({ orders }: { orders: Order[] }) {
  const { params, set } = useQueryFilters();
  const delivery = params.get('delivery') || 'all';
  const data = statistics(orders, '', '', delivery);
  const completed = data.orders.filter((o) => o.status === 'completed');
  const active = data.orders.filter(
    (o) => !['completed', 'cancelled'].includes(o.status),
  );
  const statusData = Object.keys(statuses)
    .map((status) => ({
      name:
        status === 'completed'
          ? 'Yakunlangan'
          : orderStatusLabel(status as Order['status'], 'delivery'),
      value: data.orders.filter((o) => o.status === status).length,
    }))
    .filter((row) => row.value > 0);
  const colors = [
    'var(--primary)',
    '#3b82f6',
    '#8b5cf6',
    '#f59e0b',
    '#10b981',
    '#64748b',
    '#ef4444',
  ];
  const tooltipStyle = {
    background: 'var(--card)',
    borderColor: 'var(--border)',
    color: 'var(--foreground)',
    borderRadius: 12,
  };
  return (
    <div className="grid gap-6">
      <section className="panel flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-xl font-semibold">Savdo ko‘rsatkichlari</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Barcha buyurtmalar. Tushum faqat yakunlangan savdolardan hisoblanadi.
          </p>
        </div>
        <label className="grid gap-2 text-sm">
          Buyurtma turi
          <select
            value={delivery}
            onChange={(e) => set({ delivery: e.target.value, from: null, to: null })}
          >
            <option value="all">Barchasi</option>
            <option value="delivery">Yetkazib berish</option>
            <option value="pickup">Olib ketish</option>
          </select>
        </label>
      </section>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Yakunlangan tushum', money(data.revenue)],
          ['Buyurtmalar', data.orders.length],
          ['Jarayonda', active.length],
          ['Yakunlangan', completed.length],
          [
            'Sotilgan dona',
            completed.reduce((sum, o) => sum + o.items.reduce((n, i) => n + i.qty, 0), 0),
          ],
          [
            'Yakunlash darajasi',
            `${Math.round((completed.length / (data.orders.length || 1)) * 100)}%`,
          ],
          ['Bekor qilingan', data.cancelled],
          [
            'O‘rtacha yakunlangan chek',
            money(
              data.revenue /
                (data.orders.filter((o) => o.status === 'completed').length || 1),
            ),
          ],
        ].map(([label, value]) => (
          <div
            className="min-w-0 rounded-2xl border bg-card p-5 [&_small]:block [&_small]:text-muted-foreground [&_strong]:mt-2 [&_strong]:block [&_strong]:break-words [&_strong]:text-2xl"
            key={label}
          >
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {!data.orders.length ? (
        <EmptyState title="Hali buyurtmalar yo‘q" />
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <section className="panel min-w-0 p-5">
            <h2 className="mb-5 text-lg">Buyurtma holatlari</h2>
            <div className="h-72" role="img" aria-label="Buyurtma holatlari diagrammasi">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                    isAnimationActive={false}
                  >
                    {statusData.map((row, i) => (
                      <Cell key={row.name} fill={colors[i % colors.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="panel min-w-0 p-5">
            <h2 className="mb-5 text-lg">To‘lov va yetkazish</h2>
            <div className="grid gap-4">
              {[
                [
                  'Naqd to‘lov',
                  data.orders.filter((o) => o.payment_method !== 'card').length,
                ],
                [
                  'Karta orqali',
                  data.orders.filter((o) => o.payment_method === 'card').length,
                ],
                [
                  'Yetkazib berish',
                  data.orders.filter((o) => o.delivery === 'delivery').length,
                ],
                [
                  'Olib ketish',
                  data.orders.filter((o) => o.delivery === 'pickup').length,
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="mb-2 flex justify-between text-sm">
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(Number(value) / data.orders.length) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
          <section className="panel p-5">
            <h2 className="mb-5 text-lg">Kunlik yakunlangan tushum</h2>
            <div className="h-72 min-w-0" role="img" aria-label="Kunlik tushum grafigi">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.daily}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                  />
                  <YAxis
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                    tickFormatter={(v) =>
                      new Intl.NumberFormat('en', {
                        notation: 'compact',
                        maximumFractionDigits: 1,
                      }).format(v)
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--card)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                    formatter={(v) => money(Number(v))}
                  />
                  <Line
                    name="Tushum"
                    type="monotone"
                    dataKey="revenue"
                    stroke="var(--primary)"
                    strokeWidth={3}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="panel p-5">
            <h2 className="mb-5 text-lg">Eng ko‘p sotilgan mahsulotlar</h2>
            {!data.products.length ? (
              <EmptyState title="Yakunlangan savdolar hali yo‘q" />
            ) : (
              <div
                className="h-72 min-w-0"
                role="img"
                aria-label="Mahsulotlar bo‘yicha sotilgan dona"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.products}>
                    <XAxis
                      dataKey="name"
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: 'var(--muted-foreground)' }}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                    <Bar
                      name="Dona"
                      dataKey="qty"
                      fill="var(--primary)"
                      radius={[6, 6, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>
      )}
      <details className="panel p-5">
        <summary className="cursor-pointer text-sm font-medium">
          Grafik ma’lumotlari
        </summary>
        <div className="mt-4 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th>Sana</th>
                <th>Buyurtmalar</th>
                <th>Tushum</th>
              </tr>
            </thead>
            <tbody>
              {data.daily.map((row) => (
                <tr key={row.day}>
                  <td>{row.day}</td>
                  <td>{row.orders}</td>
                  <td>{money(row.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
