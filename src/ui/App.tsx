import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { useStore } from '../data/store';
import { Home, ShopPage, CartPage, OrdersPage } from './Customer';
import { MyShop } from './Shopkeeper';

const read = () => { const [, page = '', id = ''] = /^#([a-z]+)-?(.*)$/.exec(window.location.hash) ?? []; return [page, id]; };
export const go = (path: string) => { window.location.hash = path; };

export function App() {
  const [route, setRoute] = useState(read);
  const { orders, cart } = useStore();
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const h = NativeApp.addListener('backButton', ({ canGoBack }) => { if (canGoBack) window.history.back(); else void NativeApp.exitApp(); });
    return () => { void h.then((x) => x.remove()); };
  }, []);

  const [page = '', id = ''] = route;
  const waiting = orders.filter((o) => o.status === 'placed').length;
  const tab = page === 'orders' ? 'orders' : page === 'myshop' ? 'myshop' : 'shops';
  return (
    <div className="app">
      <main>
        {page === 'shop' ? <ShopPage id={id} /> : page === 'cart' ? <CartPage /> : page === 'orders' ? <OrdersPage />
          : page === 'myshop' ? <MyShop /> : <Home />}
      </main>
      <nav aria-label="Main">
        <a href="#shops" aria-current={tab === 'shops' ? 'page' : undefined}>Shops{cart.shopId ? <i className="dot" aria-label="cart has items" /> : null}</a>
        <a href="#orders" aria-current={tab === 'orders' ? 'page' : undefined}>My orders</a>
        <a href="#myshop" aria-current={tab === 'myshop' ? 'page' : undefined}>Shop owner{waiting ? <b className="count">{waiting}</b> : null}</a>
      </nav>
    </div>
  );
}
