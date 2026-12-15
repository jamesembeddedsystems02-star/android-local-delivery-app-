import { useState } from 'react';
import { useStore, type Delivery } from '../data/store';
import { formatINR } from '../domain/money';
import { quote } from '../domain/orders';
import type { Category, OrderStatus, Product } from '../domain/types';
import { go } from './App';

export const CATEGORY: Record<Category, string> = { grocery: 'Grocery', food: 'Food', clothes: 'Clothes', general: 'General' };
export const STATUS: Record<OrderStatus, string> = {
  placed: 'Waiting for shop', accepted: 'Being packed', out_for_delivery: 'On the way', delivered: 'Delivered', rejected: 'Shop could not accept', cancelled: 'Cancelled',
};

export function Home() {
  const { shops, products } = useStore();
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [q, setQ] = useState('');
  const term = q.trim().toLowerCase();
  const list = shops
    .filter((s) => cat === 'all' || s.category === cat)
    .map((s) => ({ s, hits: term ? products.filter((p) => p.shopId === s.id && p.inStock && p.name.toLowerCase().includes(term)) : [] }))
    .filter(({ s, hits }) => !term || hits.length || s.name.toLowerCase().includes(term))
    .sort((a, b) => Number(b.s.isOpen) - Number(a.s.isOpen));
  return (
    <>
      <header className="top"><h1>Local Bazaar</h1><p>Demo with sample shops. No real orders.</p></header>
      <div className="pad">
        <input type="search" aria-label="Search shops and items" placeholder="Search rice, dosa, kurti" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips" role="group" aria-label="Category">
          {(['all', 'grocery', 'food', 'clothes', 'general'] as const).map((c) => (
            <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)}>{c === 'all' ? 'All' : CATEGORY[c]}</button>
          ))}
        </div>
        {list.map(({ s, hits }) => (
          <a key={s.id} href={`#shop-${s.id}`} className={`shop ${s.category} ${s.isOpen ? '' : 'shut'}`}>
            <div className="board"><h2>{s.name}</h2><span>{s.area}</span></div>
            <div className="facts">
              {s.isOpen ? <><span>{s.etaMinutes} min</span><span>{formatINR(s.deliveryFee)} delivery</span><span>Min {formatINR(s.minOrder)}</span></> : <span>Closed now</span>}
            </div>
            {hits.length > 0 && <p className="hits">{hits.slice(0, 3).map((h) => `${h.name} ${formatINR(h.price)}`).join(', ')}</p>}
          </a>
        ))}
        {!list.length && <p className="empty">No shop has that yet. Try a shorter word or another category.</p>}
      </div>
    </>
  );
}

function Stepper({ p, disabled }: { p: Product; disabled?: boolean }) {
  const { cart, setQty, shops } = useStore();
  const qty = cart.qty[p.id] ?? 0;
  const add = () => {
    if (cart.shopId && cart.shopId !== p.shopId) {
      const old = shops.find((s) => s.id === cart.shopId)?.name;
      setSwap(old ?? 'another shop');
    } else setQty(p, qty + 1);
  };
  const [swap, setSwap] = useState('');
  if (swap) return (
    <div className="swap"><span>Empty your {swap} cart?</span>
      <button className="small" onClick={() => setSwap('')}>Keep it</button>
      <button className="small solid" onClick={() => { setQty(p, 1); setSwap(''); }}>Empty and add</button></div>
  );
  if (!p.inStock && !qty) return <span className="muted">Out of stock</span>;
  if (!qty) return <button className="small solid" disabled={disabled} onClick={add} aria-label={`Add ${p.name}, ${p.unit}`}>Add</button>;
  return (
    <div className="step">
      <button onClick={() => setQty(p, qty - 1)} aria-label={`One less ${p.name}`}>−</button>
      <b aria-live="polite">{qty}</b>
      <button onClick={() => setQty(p, qty + 1)} disabled={!p.inStock} aria-label={`One more ${p.name}`}>+</button>
    </div>
  );
}

export function ShopPage({ id }: { id: string }) {
  const { shops, products, cart } = useStore();
  const shop = shops.find((s) => s.id === id);
  if (!shop) return <p className="empty pad">This shop is not available. <a href="#shops">See all shops</a></p>;
  const q = cart.shopId === id ? quote(cart, shop, products) : null;
  const n = q ? Object.values(cart.qty).reduce((a, b) => a + b, 0) : 0;
  return (
    <>
      <header className={`sign ${shop.category}`}><a href="#shops" className="back">All shops</a><h1>{shop.name}</h1>
        <p>{shop.area}. {shop.isOpen ? `About ${shop.etaMinutes} min, ${formatINR(shop.deliveryFee)} delivery` : 'Closed now'}</p></header>
      <ul className="rows pad">
        {products.filter((p) => p.shopId === id).map((p) => (
          <li key={p.id} className={p.inStock ? '' : 'off'}><div><b>{p.name}</b><span>{p.unit}</span></div><em>{formatINR(p.price)}</em><Stepper p={p} disabled={!shop.isOpen} /></li>
        ))}
      </ul>
      {q && n > 0 && <div className="bar"><button className="solid" onClick={() => go('cart')}><span>View cart, {n} {n === 1 ? 'item' : 'items'}</span><span>{formatINR(q.itemsTotal)}</span></button></div>}
    </>
  );
}

export function CartPage() {
  const { shops, products, cart, delivery, placeOrder } = useStore();
  const [d, setD] = useState<Delivery>(delivery);
  const [err, setErr] = useState('');
  const shop = shops.find((s) => s.id === cart.shopId);
  if (!shop) return <div className="pad"><h1 className="plain">Your cart</h1><p className="empty">Nothing here yet. <a href="#shops">Pick a shop</a></p></div>;
  const q = quote(cart, shop, products);
  const lines = products.filter((p) => cart.qty[p.id]);
  const field = (k: 'name' | 'phone' | 'address') => ({ value: d[k], onChange: (e: { target: { value: string } }) => { setD({ ...d, [k]: e.target.value }); setErr(''); } });
  return (
    <form className="pad" onSubmit={(e) => { e.preventDefault(); const r = placeOrder(d); if (r.ok) go('orders'); else setErr(r.error); }}>
      <a href={`#shop-${shop.id}`} className="back">Add more items</a>
      <h1 className="plain">{shop.name}</h1>
      <ul className="rows">{lines.map((p) => <li key={p.id}><div><b>{p.name}</b><span>{p.inStock ? p.unit : 'Out of stock'}</span></div><em>{formatINR(p.price * cart.qty[p.id]!)}</em><Stepper p={p} /></li>)}</ul>
      <dl className="sum"><dt>Items</dt><dd>{formatINR(q.itemsTotal)}</dd><dt>Delivery</dt><dd>{formatINR(q.deliveryFee)}</dd><dt className="t">To pay</dt><dd className="t">{formatINR(q.total)}</dd></dl>
      <h2>Deliver to</h2>
      <label>Name<input autoComplete="name" {...field('name')} /></label>
      <label>Mobile number<input type="tel" inputMode="tel" autoComplete="tel" {...field('phone')} /></label>
      <label>Address and landmark<textarea rows={3} autoComplete="street-address" {...field('address')} /></label>
      <fieldset><legend>Pay when it arrives</legend>
        {([['cod', 'Cash'], ['upi_on_delivery', 'UPI to the delivery person']] as const).map(([v, t]) => (
          <label key={v} className="radio"><input type="radio" name="pay" checked={d.payment === v} onChange={() => setD({ ...d, payment: v })} />{t}</label>))}
      </fieldset>
      {err && <p role="alert" className="err">{err}</p>}
      {q.belowMinimumBy > 0
        ? <p className="note">Add {formatINR(q.belowMinimumBy)} more to reach this shop's {formatINR(shop.minOrder)} minimum.</p>
        : <button className="solid wide">Place order, {formatINR(q.total)}</button>}
    </form>
  );
}

const STEPS: OrderStatus[] = ['placed', 'accepted', 'out_for_delivery', 'delivered'];

export function OrdersPage() {
  const { orders, moveOrder } = useStore();
  return (
    <div className="pad"><h1 className="plain">My orders</h1>
      {!orders.length && <p className="empty">Orders you place will show here. <a href="#shops">Pick a shop</a></p>}
      {orders.map((o) => {
        const at = STEPS.indexOf(o.status);
        return (
          <article key={o.id} className="order">
            <header><h2>{o.shopName}</h2><b>{formatINR(o.total)}</b></header>
            <p className={`status ${o.status}`}>{STATUS[o.status]}</p>
            {at >= 0 && <div className="track" aria-hidden="true">{STEPS.map((s, i) => <i key={s} className={i <= at ? 'on' : ''} />)}</div>}
            <p className="muted">Order {o.id}. {o.lines.map((l) => `${l.qty} × ${l.name}`).join(', ')}</p>
            {o.status === 'placed' && <button className="small" onClick={() => moveOrder('customer', o.id, 'cancelled')}>Cancel order</button>}
          </article>
        );
      })}
    </div>
  );
}
