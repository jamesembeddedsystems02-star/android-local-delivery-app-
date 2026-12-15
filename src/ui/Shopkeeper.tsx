import { useState } from 'react';
import { useStore } from '../data/store';
import { formatINR, parseRupees } from '../domain/money';
import type { Order, OrderStatus, Product } from '../domain/types';
import { STATUS } from './Customer';

const ACTIONS: Partial<Record<OrderStatus, [OrderStatus, string][]>> = {
  placed: [['accepted', 'Accept'], ['rejected', 'Reject']],
  accepted: [['out_for_delivery', 'Send for delivery'], ['rejected', 'Reject']],
  out_for_delivery: [['delivered', 'Mark delivered']],
};

export function MyShop() {
  const { shops, products, orders, setOpen } = useStore();
  const [id, setId] = useState(() => orders[0]?.shopId ?? shops[0]!.id);
  const [tab, setTab] = useState<'orders' | 'items'>('orders');
  const shop = shops.find((s) => s.id === id)!;
  const mine = orders.filter((o) => o.shopId === id);
  const rank = (o: Order) => (o.status === 'placed' ? 0 : ACTIONS[o.status] ? 1 : 2);
  return (
    <div className="pad">
      <label className="pick">Demo: view as<select value={id} onChange={(e) => setId(e.target.value)}>
        {shops.map((s) => <option key={s.id} value={s.id}>{s.name}{orders.some((o) => o.shopId === s.id && o.status === 'placed') ? ' (new order)' : ''}</option>)}</select></label>
      <div className="split"><h1 className="plain">{shop.name}</h1>
        <label className="switch"><input type="checkbox" role="switch" checked={shop.isOpen} onChange={(e) => setOpen(id, e.target.checked)} />{shop.isOpen ? 'Open' : 'Closed'}</label></div>
      <div className="chips" role="group" aria-label="Section">
        <button aria-pressed={tab === 'orders'} onClick={() => setTab('orders')}>Orders</button>
        <button aria-pressed={tab === 'items'} onClick={() => setTab('items')}>Items and prices</button>
      </div>
      {tab === 'orders' ? <>
        {!mine.length && <p className="empty">No orders yet. Place one from the Shops tab to see it arrive here.</p>}
        {[...mine].sort((a, b) => rank(a) - rank(b)).map((o) => <Ticket key={o.id} o={o} />)}
      </> : <>
        <ul className="rows">{products.filter((p) => p.shopId === id).map((p) => <ItemRow key={p.id} p={p} />)}</ul>
        <AddItem key={id} shopId={id} />
      </>}
    </div>
  );
}

function Ticket({ o }: { o: Order }) {
  const { moveOrder } = useStore();
  return (
    <article className={`order ${o.status === 'placed' ? 'new' : ''}`}>
      <header><h2>Order {o.id}</h2><b>{formatINR(o.total)}</b></header>
      <p className={`status ${o.status}`}>{o.status === 'placed' ? 'New order' : o.status === 'rejected' ? 'Rejected' : STATUS[o.status]}</p>
      <ul className="lines">{o.lines.map((l) => <li key={l.productId}><b>{l.qty} ×</b> {l.name}, {l.unit}</li>)}</ul>
      <p>{o.customerName}, <a href={`tel:${o.phone}`}>{o.phone}</a><br />{o.address}<br /><span className="muted">{o.payment === 'cod' ? 'Collect cash' : 'Collect by UPI'}</span></p>
      {ACTIONS[o.status] && <div className="acts">{ACTIONS[o.status]!.map(([to, label], i) => <button key={to} className={i === 0 ? 'solid' : ''} onClick={() => moveOrder('shop', o.id, to)}>{label}</button>)}</div>}
    </article>
  );
}

function ItemRow({ p }: { p: Product }) {
  const { updateProduct } = useStore();
  const [v, setV] = useState(String(p.price / 100));
  const [bad, setBad] = useState(false);
  const save = () => { const n = parseRupees(v); setBad(n === null); if (n !== null) updateProduct(p.id, { price: n }); };
  return (
    <li className={p.inStock ? '' : 'off'}><div><b>{p.name}</b><span>{bad ? <span className="err">Enter a price like 45 or 45.50</span> : p.unit}</span></div>
      <label className="price">₹<input inputMode="decimal" aria-label={`Price of ${p.name}, ${p.unit}`} aria-invalid={bad} value={v} onChange={(e) => setV(e.target.value)} onBlur={save} /></label>
      <label className="switch"><input type="checkbox" role="switch" aria-label={`${p.name}, ${p.unit} in stock`} checked={p.inStock} onChange={(e) => updateProduct(p.id, { inStock: e.target.checked })} /><span>In stock</span></label></li>
  );
}

function AddItem({ shopId }: { shopId: string }) {
  const { addProduct } = useStore();
  const [f, setF] = useState({ name: '', unit: '', price: '' });
  const [err, setErr] = useState('');
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      const price = parseRupees(f.price);
      if (!f.name.trim()) return setErr('Enter the item name.');
      if (price === null) return setErr('Enter a price like 45 or 45.50.');
      addProduct({ shopId, name: f.name.trim(), unit: f.unit.trim() || '1 pc', price });
      setF({ name: '', unit: '', price: '' }); setErr('');
    }}>
      <h2>Add an item</h2>
      <label>Item name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <div className="two"><label>Pack size<input placeholder="1 kg" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></label>
        <label>Price in ₹<input inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label></div>
      {err && <p role="alert" className="err">{err}</p>}
      <button className="solid wide">Add item</button>
    </form>
  );
}
