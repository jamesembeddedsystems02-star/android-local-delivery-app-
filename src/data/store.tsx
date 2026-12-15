import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Order, OrderStatus, PaymentMethod, Product, Shop } from '../domain/types';
import { canMove, emptyCart, normalizePhone, quote, setQty as setCartQty, validPhone, type Actor, type Cart } from '../domain/orders';
import { seedProducts, seedShops } from './seed';

export interface Delivery { name: string; phone: string; address: string; payment: PaymentMethod }

interface State { shops: Shop[]; products: Product[]; orders: Order[]; cart: Cart; delivery: Delivery; nextOrder: number }

/**
 * What the screens need from a backend. This demo version keeps everything on the phone.
 * The Supabase version will offer the same functions, backed by place_order() and advance_order().
 */
interface Store extends State {
  setQty(p: Product, qty: number): void;
  clearCart(): void;
  placeOrder(d: Delivery): { ok: true; id: string } | { ok: false; error: string };
  moveOrder(actor: Actor, id: string, to: OrderStatus): void;
  updateProduct(id: string, patch: Partial<Pick<Product, 'price' | 'inStock'>>): void;
  addProduct(p: Omit<Product, 'id' | 'inStock'>): void;
  setOpen(shopId: string, isOpen: boolean): void;
}

const KEY = 'local-bazaar-demo-v1';
const initial: State = {
  shops: seedShops, products: seedProducts, orders: [], cart: emptyCart, nextOrder: 101,
  delivery: { name: '', phone: '', address: '', payment: 'cod' },
};

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...initial, ...JSON.parse(raw) } : initial;
  } catch { return initial; }
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, set] = useState<State>(load);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } }, [s]);

  const store = useMemo<Store>(() => ({
    ...s,
    setQty: (p, qty) => set((x) => ({ ...x, cart: setCartQty(x.cart, p, qty) })),
    clearCart: () => set((x) => ({ ...x, cart: emptyCart })),
    placeOrder: (d) => {
      const shop = s.shops.find((x) => x.id === s.cart.shopId);
      if (!shop) return { ok: false, error: 'Your cart is empty.' };
      if (!shop.isOpen) return { ok: false, error: `${shop.name} has just closed. Your cart is saved.` };
      if (!d.name.trim()) return { ok: false, error: 'Enter your name.' };
      if (!validPhone(d.phone)) return { ok: false, error: 'Enter a 10-digit mobile number.' };
      if (d.address.trim().length < 8) return { ok: false, error: 'Enter a full address: house number, street and a landmark.' };
      const q = quote(s.cart, shop, s.products);
      if (q.unavailable.length) return { ok: false, error: `Out of stock: ${q.unavailable.join(', ')}. Remove it to continue.` };
      if (q.belowMinimumBy) return { ok: false, error: 'This order is below the shop minimum.' };
      const id = String(s.nextOrder);
      const lines = Object.entries(s.cart.qty).map(([pid, qty]) => {
        const p = s.products.find((x) => x.id === pid)!;
        return { productId: pid, name: p.name, unit: p.unit, price: p.price, qty };
      });
      const order: Order = {
        id, shopId: shop.id, shopName: shop.name, customerName: d.name.trim(), phone: normalizePhone(d.phone), address: d.address.trim(),
        payment: d.payment, status: 'placed', lines, itemsTotal: q.itemsTotal, deliveryFee: q.deliveryFee, total: q.total,
        createdAt: new Date().toISOString(),
      };
      set((x) => ({ ...x, orders: [order, ...x.orders], cart: emptyCart, delivery: d, nextOrder: x.nextOrder + 1 }));
      return { ok: true, id };
    },
    moveOrder: (actor, id, to) => set((x) => ({
      ...x, orders: x.orders.map((o) => (o.id === id && canMove(actor, o.status, to) ? { ...o, status: to } : o)),
    })),
    updateProduct: (id, patch) => set((x) => ({ ...x, products: x.products.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
    addProduct: (p) => set((x) => ({ ...x, products: [...x.products, { ...p, id: `${p.shopId}-${Date.now()}`, inStock: true }] })),
    setOpen: (shopId, isOpen) => set((x) => ({ ...x, shops: x.shops.map((h) => (h.id === shopId ? { ...h, isOpen } : h)) })),
  }), [s]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
