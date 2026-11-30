export const orderNumber = (order: { order_number?: number }) =>
  order.order_number ? `No${order.order_number}` : 'Buyurtma';

export const customerOrderNumber = (order: {
  customer_order_number?: number;
  order_number?: number;
}) =>
  order.customer_order_number ? 'No' + order.customer_order_number : orderNumber(order);
