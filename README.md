# Local Bazaar — Android Local Grocery Delivery Marketplace Demo

Android marketplace demo for local grocery and shop delivery: customer and merchant screens, carts, order workflows, Capacitor and Supabase/PostgreSQL schema. Each shop delivers its own orders.

**Status: demo.** Shops, prices and orders are samples stored on the phone. The database schema is written and tested but the app is not connected to it yet.

## Run

```
npm install
npm run dev        # open in a browser
npm test           # order logic and database rules
```

## Get the APK

Every push to `main` runs the **Android** workflow. Open the run in the Actions tab and download `local-bazaar-debug-apk`. Debug builds are for testing only, not for Google Play.

## Layout

| Path | What it holds |
|---|---|
| `src/domain` | Prices, cart and order steps |
| `src/data` | Demo data and the store the screens use |
| `src/ui` | Customer and shop-owner screens |
| `supabase/migrations` | Postgres schema, access rules, order functions |
| `android` | Capacitor Android project |

## Rules the database enforces

- Prices are read from the database when an order is placed, never from the app.
- A shop stays hidden until an admin approves it. Grocery and food shops also need an FSSAI number.
- Only the customer, the shop and admins can see an order.
- Orders move in fixed steps. Customers can cancel only before the shop accepts.

## Next

1. Connect Supabase: phone sign-in, live shops and orders
2. Order notifications for shops
3. Admin page for approving shops
4. Online payment, app icon, signed Play Store build

`appId` in `capacitor.config.ts` and `android/app/build.gradle` becomes permanent at the first Play Store upload.
