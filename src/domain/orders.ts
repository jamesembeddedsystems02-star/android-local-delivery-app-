import type { OrderStatus, Product, Shop, Paise } from './types';

export type Actor = 'shop' | 'customer';
export const MAX_QTY = 50;

// Keep in step with advance_order() in supabase/migrations.
const NEXT: Record<Actor, Partial<Record<OrderStatus, OrderStatus[]>>> = {
  shop: {
    placed: ['accepted', 'rejected'],
    accepted: ['out_for_delivery', 'rejected'],
    out_for_delivery: ['delivered'],
  },
  customer: { placed: ['cancelled'] },
};

export function canMove(actor: Actor, from: OrderStatus, to: OrderStatus): boolean {
  return NEXT[actor][from]?.includes(to) ?? false;
}

/** A cart belongs to exactly one shop, because each shop delivers its own orders. */
export interface Cart { shopId: string | null; qty: Record<string, number> }
export const emptyCart: Cart = { shopId: null, qty: {} };

export function setQty(cart: Cart, product: Product, qty: number): Cart {
  const base = cart.shopId === product.shopId ? cart.qty : {};
  const next = { ...base };
  const q = Math.max(0, Math.min(MAX_QTY, Math.trunc(qty)));
  if (q === 0) delete next[product.id]; else next[product.id] = q;
  return Object.keys(next).length ? { shopId: product.shopId, qty: next } : emptyCart;
}

export interface Quote {
  itemsTotal: Paise; deliveryFee: Paise; total: Paise;
  belowMinimumBy: Paise; unavailable: string[];
}

export function quote(cart: Cart, shop: Shop, products: Product[]): Quote {
  let itemsTotal = 0;
  const unavailable: string[] = [];
  for (const [id, qty] of Object.entries(cart.qty)) {
    const p = products.find((x) => x.id === id && x.shopId === shop.id);
    if (!p || !p.inStock) { unavailable.push(p?.name ?? 'An item'); continue; }
    itemsTotal += p.price * qty;
  }
  return {
    itemsTotal, deliveryFee: shop.deliveryFee, total: itemsTotal + shop.deliveryFee,
    belowMinimumBy: Math.max(0, shop.minOrder - itemsTotal), unavailable,
  };
}

/** Strips spaces, dashes and a +91 or 0 prefix, leaving the 10 digits the database expects. */
export function normalizePhone(s: string): string {
  return s.replace(/[\s-]/g, '').replace(/^(\+91|0)/, '');
}
export function validPhone(s: string): boolean {
  return /^[6-9]\d{9}$/.test(normalizePhone(s));
}
