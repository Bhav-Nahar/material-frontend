# GTM and GA4 tracking

Container: **GTM-P2KTHV86**. The site loads it from `src/app/layout.js`. `NEXT_PUBLIC_GTM_ID` overrides the default and is read at build time.

Every push the site makes is in `src/lib/gtm.js`. No event depends on a GTM click trigger. Each one is pushed by the site's code at the moment it becomes true.

## When each event fires

| Step | Site event | Fires when | GA4 event |
|---|---|---|---|
| Banner | `promoView` | Home page loads (and each new carousel slide, once) | `view_promotion` |
| Banner | `promoClick` | Banner is clicked | `select_promotion` |
| PLP | `productImpression` | A product list loads; infinite scroll sends only the new products | `view_item_list` |
| PLP | `productClick` | A product card is clicked | `select_item` |
| PDP | `productView` | Product page loads (once, on the variant it opened on) | `view_item` |
| ATC | `addToCart` | The cart **confirms** the add (not the button click) | `add_to_cart` |
| | `removeFromCart` | The cart confirms a removal or a lower quantity | `remove_from_cart` |
| | `addToWishlist` | A product is saved | `add_to_wishlist` |
| Cart | `viewCart` | Cart page loads with items in it | `view_cart` |
| BC | `begin_checkout` | Address step loads | same |
| ADI | `add_shipping_info` | Payment step loads (the address step is complete) | same |
| API | `add_payment_info` | The Razorpay window opens (payment method chosen) | same |
| P | `purchase` | Order confirmation page loads, once per order | same |

The first nine are bridged to GA4 by the Custom HTML tag in `ga4-bridge.html`. The four checkout events are already in GA4's own format, so they need no bridge.

## Data the site sends

The first nine events keep their data under the key in the "GTM variable" column, never under `ecommerce`. The checkout events use GA4's own `{ event, ecommerce }` format and clear `ecommerce` first.

| Data key | GTM variable | Used by |
|---|---|---|
| `products` | `D - products` | productImpression (array), productClick, productView, addToCart, removeFromCart, addToWishlist |
| `cart` | `D - cart` | viewCart: `{ currency, value, coupon?, items }` |
| `promoView` | `D - promoView` | promoView (array) |
| `promoClick` | `D - promoClick` | promoClick |

Every product, in every event, has the same item shape, already in GA4's format:

```js
{
  item_id: "LAM-LL0085-8X4-DPSLTBL-MAT", // SKU
  item_name, item_brand: "Texture House",
  item_category,        // product type: Laminates, Tiles…
  item_category2,       // collection, where known
  item_variant,         // "8X4 / Deep Slate Blue"
  price: 7630,          // what is CHARGED per box/sheet, the same on card, PDP, cart and order
  discount: 1369,       // per unit, off the compare-at price
  quantity: 1,          // boxes/sheets
  index: 4,             // 1-based position in the list
  item_list_name, item_list_id,  // list events only
  // custom item parameters
  shopify_product_id, shopify_variant_id, item_handle, item_url, item_image,
  compare_at_price, price_per_sqft
}
```

Purchase adds `transaction_id` (the Shopify order number, e.g. `#1042`), `payment_id` (Razorpay), `payment_type`, `tax`, `shipping` and `amount_paid`. `value` is the full order total; on part-COD orders `amount_paid` is the advance.

## GTM setup

**Variables:** Data Layer Variable, version 2.

| Name | Data Layer Variable Name |
|---|---|
| `D - products` | `products` |
| `D - cart` | `cart` |
| `D - promoView` | `promoView` |
| `D - promoClick` | `promoClick` |

Also enable the built-in variable **Event**.

**Triggers:** Custom Event, "Use regex matching" on.

| Name | Event name |
|---|---|
| `CE - Site ecommerce events` | `^(productImpression\|productClick\|productView\|addToCart\|removeFromCart\|addToWishlist\|viewCart\|promoView\|promoClick)$` |
| `CE - GA4 ecommerce events` | `^(view_item_list\|select_item\|view_item\|add_to_cart\|remove_from_cart\|add_to_wishlist\|view_cart\|view_promotion\|select_promotion\|begin_checkout\|add_shipping_info\|add_payment_info\|purchase)$` |

**Tags:**

1. **Google tag**: your GA4 Measurement ID, trigger *Initialization - All Pages*. Keep Enhanced Measurement's "Page changes based on browser history events" on; that is what counts page views on this site's client-side navigation.
2. **GA4 bridge** (Custom HTML): paste `ga4-bridge.html`, trigger `CE - Site ecommerce events`.
3. **GA4 - Ecommerce** (Google Analytics: GA4 Event): Event Name `{{Event}}`, More Settings → Ecommerce → **Send Ecommerce data**, Data source *Data Layer*. Trigger `CE - GA4 ecommerce events`.

**GA4 custom definitions** (Admin → Custom definitions, scope *Item*): register `shopify_product_id`, `shopify_variant_id`, `price_per_sqft` and `compare_at_price` to report on them.

## Checking it

GTM Preview on the site: each step above shows the site event, then (for the first nine) the GA4 event the bridge pushed. In GA4 DebugView every event should arrive with its items.
