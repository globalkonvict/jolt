// Deep and large values open in the inspector.
const order = {
  id: 1042,
  customer: { name: 'Grace', address: { city: 'Arlington', geo: { lat: 38.88, lng: -77.1 } } },
  items: Array.from({ length: 120 }, (_, i) => ({ sku: `SKU-${i}`, qty: (i % 3) + 1 })),
  createdAt: new Date('2026-12-01T09:30:00Z'),
  tags: new Set(['priority', 'gift']),
};
order;
order.items.length;
class Money {
  constructor(
    public amount: bigint,
    public currency: string,
  ) {}
}
new Money(1999n, 'EUR');
const sku = /^SKU-(\d+)$/i;
sku.exec('sku-7');
Symbol('token');
