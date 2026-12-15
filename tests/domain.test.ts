import { describe, expect, it } from 'vitest';
import { formatINR, parseRupees } from '../src/domain/money';
import { canMove, emptyCart, quote, setQty, validPhone } from '../src/domain/orders';
import type { Product, Shop } from '../src/domain/types';

const shop: Shop = { id: 's1', name: 'A', category: 'grocery', area: 'X', isOpen: true, deliveryFee: 2000, minOrder: 10000, etaMinutes: 30 };
const rice: Product = { id: 'p1', shopId: 's1', name: 'Rice', unit: '1 kg', price: 6250, inStock: true };
const milk: Product = { id: 'p2', shopId: 's1', name: 'Milk', unit: '500 ml', price: 2900, inStock: false };
const other: Product = { ...rice, id: 'p9', shopId: 's2' };

describe('money', () => {
  it('formats in Indian grouping', () => expect(formatINR(12345600)).toBe('₹1,23,456'));
  it('keeps paise when present', () => expect(formatINR(6250)).toBe('₹62.50'));
  it.each([['45', 4500], ['45.5', 4550], ['₹1,250', 125000], ['19.99', 1999]])('parses %s', (s, p) => expect(parseRupees(s)).toBe(p));
  it.each(['', '0', '-5', 'abc', '1.234', '1e5'])('rejects "%s"', (s) => expect(parseRupees(s)).toBeNull());
});

describe('cart', () => {
  it('totals items plus delivery', () => {
    const q = quote(setQty(emptyCart, rice, 2), shop, [rice]);
    expect(q).toMatchObject({ itemsTotal: 12500, total: 14500, belowMinimumBy: 0 });
  });
  it('reports shortfall against the minimum', () => expect(quote(setQty(emptyCart, rice, 1), shop, [rice]).belowMinimumBy).toBe(3750));
  it('flags out-of-stock items', () => expect(quote(setQty(emptyCart, milk, 1), shop, [milk]).unavailable).toEqual(['Milk']));
  it('starts again when the shop changes', () => expect(setQty(setQty(emptyCart, rice, 2), other, 1)).toEqual({ shopId: 's2', qty: { p9: 1 } }));
  it('empties at zero', () => expect(setQty(setQty(emptyCart, rice, 1), rice, 0)).toEqual(emptyCart));
});

describe('order steps', () => {
  it('lets the shop accept but not skip to delivered', () => {
    expect(canMove('shop', 'placed', 'accepted')).toBe(true);
    expect(canMove('shop', 'placed', 'delivered')).toBe(false);
  });
  it('lets the customer cancel only before acceptance', () => {
    expect(canMove('customer', 'placed', 'cancelled')).toBe(true);
    expect(canMove('customer', 'accepted', 'cancelled')).toBe(false);
  });
});

it.each([['9876543210', true], ['+91 98765 43210', true], ['12345', false], ['5876543210', false]])('phone %s', (s, ok) => expect(validPhone(s)).toBe(ok));
