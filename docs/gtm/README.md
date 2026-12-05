# GTM dataLayer

Container: **GTM-P2KTHV86**. The site loads it from `src/app/layout.js`. `NEXT_PUBLIC_GTM_ID` overrides the default and is read at build time.

Every push the site makes is in `src/lib/gtm.js`. The keys and field names match Lucira's dataLayer (container GTM-MKZBJB8M), so the same Data Layer Variables, triggers and the **GA4 - ecomm - event** Custom HTML tag work unchanged.

No event depends on a GTM click trigger. The site's code pushes each one at the moment it becomes true.

## When each event fires

| Step | Event | Fires when | Data key (GTM variable) |
|---|---|---|---|
| All | `pageView` | Every page load and client-side navigation, once per URL | `pageType`, `pageData` |
| All | `marketingData` | Same, once per URL | `marketing`, `utm_source`, `utm_medium`, `utm_campaign` |
| All | `customerData` | A signed-in customer is known | `customer` |
| Banner | `promoView` | Home page loads (and each new carousel slide, once) | `promoView` (array) |
| Banner | `promoClick` | Banner is clicked | `promoClick` |
| PLP | `productImpression` | A collection or search page loads; infinite scroll sends only the new products. Not on the homepage or product page. | `products` (array) |
| PLP | `productClick` | A product card is clicked | `products` |
| PDP | `productView` | Product page loads (once per product) | `products` |
| ATC | `addToCart` | The cart **confirms** the add (not the button click) | `products` |
| | `removeFromCart` | The cart confirms a removal or lower quantity | `products`, `cart` |
| | `addToWishlist` / `removeFromWishlist` | A product is saved / unsaved | `products` |
| Cart | `viewCart` | Cart page loads with items | `cart` |
| BC | `begin_checkout` | Address step loads | `eventModel` |
| ADI | `add_shipping_info` | Payment step loads | `eventModel` |
| API | `add_payment_info` | The Razorpay window opens | `eventModel` |
| P | `purchase` | Order confirmation page loads, once per order | `eventModel` |
| | `Payment failure` | Razorpay reports a failed payment | `eventModel` |
| Account | `login` | After sign-in | `user: { id, mobile, phone, email, name, cuid }` |
| | `signup` | After a new account is created | `user: { id, mobile, phone, email, name, cuid }` |
| | `sign_up` | Straight after `signup`, GA4's recommended event | `method`, `user_id` |
| | `logout` | After sign-out | `user: { id, mobile, first_name, last_name, email, phone, cuid }` |
| | `newsletterSubscription` | Newsletter form succeeds | `newsletterSubscription` |

## Shapes

**`user`** on login, signup and logout matches Lucira's site exactly. `id` is the full Shopify gid (`gid://shopify/Customer/8007960363226`). `mobile`, `phone` and `cuid` are the same number with the country code (`+917021052482`).

**`products`** on productClick, productView, addToCart, removeFromCart and the wishlist events. These events also carry `currency` and `value` at the top level, where `value` is price × quantity.

```js
{
  sku: "LAM-LL0085-8X4-DPSLTBL-MAT",
  productId: "8123456789", variantId: "4412345678",
  productName, productType, productCategory, collection, material,
  variantTitle: "8X4 / Deep Slate Blue",
  price: 7630,            // per box/sheet, the same on card, PDP, cart and order
  offerPrice: 7630,       // selling price
  compareAtPrice: 8999, discount: 1369,
  currency: "INR", quantity: 1, index: 4,
  listName, listId, handle, productUrl, imageUrl,
  pricePerSqft            // only on per-sq-ft products
}
```

**`products`** on productImpression is an array in Lucira's snake_case:

```js
{ item_sku, item_id /* product id */, variant_id, item_name, productName, category,
  item_variant, price, offer_price, compare_at_price, index, item_list_name, item_list_id,
  item_url, image_url }
```

**`cart`** on viewCart:

```js
{ currency: "INR", totalValue, value, coupon?, total_quantity,
  items: [{ sku, id, variant_id, product_name, productType, item_variant, price,
            compare_at_price, quantity, item_url, image_url }] }
```

**`promoView` / `promoClick`**: `{ promo_id, promo_name, creative_name, promo_position: "home_hero_1", location_id: "home" }`.

**Checkout events** are pushed exactly as Lucira's site pushes them: `{ event, eventModel }`, after `{ eventModel: null }` clears the previous step. That's what `D - eventModel`, `D - grandtotal` (`eventModel.value`), `D- orderId` (`eventModel.transaction_id`) and the Criteo variables read. The **Ecom - GA4** tag reads it too, through "Send Ecommerce data → Data Layer", so GA4 gets the items with no mapping.

The parameters are exactly GA4's recommended ones for each event:

| Event | Parameters |
|---|---|
| `begin_checkout` | `currency`, `value`, `coupon`?, `items` |
| `add_shipping_info` | + `shipping_tier` |
| `add_payment_info` | + `payment_type` (`Razorpay` / `Partial COD`) |
| `purchase` | `currency`, `value`, `transaction_id`, `coupon`?, `shipping`, `tax`, `items` |

Each item carries GA4's item parameters: `item_id` (SKU), `item_name`, `affiliation`, `item_brand`, `item_category`, `item_category2`?, `item_list_id`?, `item_list_name`?, `item_variant`, `price`, `discount`?, `quantity` and `index` (0-based). It also carries `productId` and `variant_id`, which Lucira's Facebook, Nitro and ChatGPT tags read. Empty values are left out.

On `purchase`, `transaction_id` is the Shopify order number (e.g. `#1042`) and `value` is the full order total, including on part-COD orders.

## Checking it

1. Open GTM Preview on the site and walk through the steps above.
2. Each step should show its event with the keys in the table.
3. In GA4 DebugView, the checkout events should arrive with their items, and the other events should arrive through the Custom HTML tag.
