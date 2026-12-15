export type Category = 'grocery' | 'food' | 'clothes' | 'general';

export type OrderStatus =
  | 'placed' | 'accepted' | 'out_for_delivery' | 'delivered' | 'rejected' | 'cancelled';

export type PaymentMethod = 'cod' | 'upi_on_delivery';

/** All money is whole paise. Never store rupees as decimals. */
export type Paise = number;

export interface Shop {
  id: string;
  name: string;
  category: Category;
  area: string;
  isOpen: boolean;
  deliveryFee: Paise;
  minOrder: Paise;
  etaMinutes: number;
  /** Required for grocery and food shops before they can go live. */
  fssaiNumber?: string;
}

export interface Product {
  id: string;
  shopId: string;
  name: string;
  unit: string;
  price: Paise;
  inStock: boolean;
}

export interface OrderLine { productId: string; name: string; unit: string; price: Paise; qty: number }

export interface Order {
  id: string;
  shopId: string;
  shopName: string;
  customerName: string;
  phone: string;
  address: string;
  payment: PaymentMethod;
  status: OrderStatus;
  lines: OrderLine[];
  itemsTotal: Paise;
  deliveryFee: Paise;
  total: Paise;
  createdAt: string;
}
