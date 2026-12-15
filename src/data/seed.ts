import type { Category, Product, Shop } from '../domain/types';

const shop = (id: string, name: string, category: Category, area: string, fee: number, min: number, eta: number, isOpen = true): Shop =>
  ({ id, name, category, area, isOpen, deliveryFee: fee * 100, minOrder: min * 100, etaMinutes: eta });

/** Invented shops and prices, for the demo only. */
export const seedShops: Shop[] = [
  shop('lakshmi', 'Lakshmi Kirana', 'grocery', 'Temple Street', 20, 100, 40),
  shop('annapurna', 'Annapurna Tiffins', 'food', 'Bus Stand Road', 25, 80, 30),
  shop('greens', 'Raju Fresh Vegetables', 'grocery', 'Market Yard', 15, 60, 35),
  shop('meena', 'Meena Textiles', 'clothes', 'Gandhi Chowk', 30, 300, 120),
  shop('bharat', 'Bharat General Stores', 'general', 'Station Road', 20, 100, 60, false),
];

const items: Record<string, [string, string, number, boolean?][]> = {
  lakshmi: [['Sona Masoori rice', '5 kg', 320], ['Toor dal', '1 kg', 165], ['Sunflower oil', '1 L', 148], ['Wheat atta', '5 kg', 260], ['Sugar', '1 kg', 46], ['Toned milk', '500 ml', 29, false], ['Tea powder', '250 g', 125]],
  annapurna: [['Idli', '4 pcs', 40], ['Masala dosa', '1 plate', 70], ['Pongal', '1 plate', 55], ['Veg meals', '1 box', 110], ['Filter coffee', '1 cup', 20]],
  greens: [['Tomato', '1 kg', 32], ['Onion', '1 kg', 38], ['Potato', '1 kg', 30], ['Spinach', '1 bunch', 15], ['Banana', '12 pcs', 60], ['Green chilli', '100 g', 12]],
  meena: [['Cotton kurti', 'Size M', 549], ['Cotton kurti', 'Size L', 549], ['School shirt, white', 'Size 32', 320], ['Cotton towel', '1 pc', 160], ['Dhoti', '4 m', 450]],
  bharat: [['LED bulb 9 W', '1 pc', 90], ['Notebook, 200 pages', '1 pc', 65], ['Bathing soap', 'Pack of 4', 140]],
};

export const seedProducts: Product[] = Object.entries(items).flatMap(([shopId, list]) =>
  list.map(([name, unit, rupees, inStock = true], i) => ({ id: `${shopId}-${i}`, shopId, name, unit, price: rupees * 100, inStock })));
