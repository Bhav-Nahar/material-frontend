import { test } from "node:test";
import assert from "node:assert/strict";
import { canRevalidatePath } from "./revalidatePaths.js";

test("one page at a time", () => {
  for (const p of ["/", "/blog", "/collections/grey-glossy-laminates", "/products/a_b-1", "/blog/how-to", "/pages/faqs"]) {
    assert.equal(canRevalidatePath(p), true, p);
  }
});

test("nothing wider, and nothing private", () => {
  for (const p of [undefined, null, 1, ["/"], "", "/products", "/collections", "/products/[handle]", "/collections/*", "/collections/x/", "/collections/x?a=1", "/collections/../account", "/account/orders", "/api/cart", "https://texturehouse.in/", "/collections/x\n"]) {
    assert.equal(canRevalidatePath(p), false, String(p));
  }
});
