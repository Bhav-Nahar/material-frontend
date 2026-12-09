import { test } from "node:test";
import assert from "node:assert/strict";

import { applyGains, codeOf, dequantize, embedFromOutput, labOf, lightGains, quantize, rank } from "./visualSearch.shared.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const fill = (r, g, b, n = 16) => Uint8Array.from({ length: n * 3 }, (_, i) => [r, g, b][i % 3]);

test("colour is measured in CIELAB: white, black and a mid grey land where they should", () => {
  const white = labOf(fill(255, 255, 255));
  near(white[0], 100, 0.5, "white L");
  near(white[1], 0, 0.5, "white a");
  const black = labOf(fill(0, 0, 0));
  near(black[0], 0, 0.5, "black L");
  // sRGB 119 is L* ~50: the average is taken in linear light, so the scale is the eye's, not the byte's.
  near(labOf(fill(119, 119, 119))[0], 50, 1, "grey L");
});

test("int8 storage keeps a fingerprint's direction", () => {
  const v = Float32Array.from({ length: 384 }, (_, i) => Math.sin(i * 1.7));
  const back = dequantize(quantize(v));
  const n = Math.hypot(...v);
  let cos = 0;
  for (let i = 0; i < v.length; i++) cos += (v[i] / n) * back[i];
  assert.ok(cos > 0.999, `cosine ${cos}`);
});

test("model outputs of every shape become one unit vector", () => {
  const unit = (v) => near(Math.hypot(...v), 1, 1e-5, "length");
  // [1, tokens, dims]: CLS is token 0; mean skips it.
  const tokens = { last_hidden_state: { dims: [1, 3, 2], data: Float32Array.from([9, 9, 1, 0, 1, 0]) } };
  unit(embedFromOutput(tokens, "mean"));
  assert.deepEqual([...embedFromOutput(tokens, "mean")], [1, 0]);
  near(embedFromOutput(tokens, "cls")[0], Math.SQRT1_2, 1e-6, "cls");
  // [1, ch, h, w]: averaged over the grid.
  unit(embedFromOutput({ last_hidden_state: { dims: [1, 2, 2, 2], data: Float32Array.from([1, 1, 1, 1, 0, 0, 0, 0]) } }));
});

test("same texture: the closer shade wins; same shade: the closer texture wins", () => {
  const a = [1, 0];
  const b = [0, 1];
  const grey = [50, 0, 0];
  const items = [
    { h: "texture-a-dark", v: a, c: [30, 0, 0] },
    { h: "texture-a-grey", v: a, c: grey },
    { h: "texture-b-grey", v: b, c: grey },
  ];
  assert.equal(rank({ v: a, c: grey }, items)[0].h, "texture-a-grey");
  assert.equal(rank({ v: b, c: grey }, items)[0].h, "texture-b-grey");
});

test("every handle shape gives up its product code", () => {
  assert.equal(codeOf("ll0016-leather-laminate"), "ll0016");
  assert.equal(codeOf("olive-gold-asa082-asa-laminate"), "asa082");
  assert.equal(codeOf("fliexible-metal-panel-mp0035-brown-8x2-metal"), "mp0035");
  assert.equal(codeOf("brown-cl0003-cork-laminate"), "cl0003");
  assert.equal(codeOf("no-code-here"), null);
});

test("a product with several views is scored by its closest one", () => {
  const grey = [50, 0, 0];
  const items = [
    { h: "one-view", v: [0.6, 0.8], c: grey },
    { h: "three-views", v: [[0, 1], [1, 0], [0.6, 0.8]], c: grey },
  ];
  // The query matches the second product's in-hand view exactly; its swatch view alone would lose.
  assert.equal(rank({ v: [1, 0], c: grey }, items)[0].h, "three-views");
});

test("lighting correction: a warm cast is pulled back towards neutral, a neutral photo is left alone", () => {
  const neutral = fill(150, 150, 150, 64);
  for (const g of lightGains(neutral, 0.6)) near(g, 1, 1e-6, "neutral gain");

  const warm = applyGains(neutral, [1, 0.85, 0.64]);
  const before = labOf(warm);
  const after = labOf(applyGains(warm, lightGains(warm, 0.6))); // off in production; the maths still holds
  // b* is yellow-blue: the cast makes it strongly positive, the correction must shrink it.
  assert.ok(before[2] > 10, `cast b* ${before[2]}`);
  assert.ok(Math.abs(after[2]) < before[2] / 2, `corrected b* ${after[2]} vs ${before[2]}`);
});

test("lighting correction is clamped: a photo of nothing but a red laminate stays red", () => {
  const red = fill(170, 40, 35, 64);
  const after = labOf(applyGains(red, lightGains(red, 0.6)));
  assert.ok(after[1] > 30, `a* after correction ${after[1]}`); // a* > 30 is still clearly red
});

test("the browser's transformers.js (CDN) is the same version the index is built with (npm)", async () => {
  const fs = await import("node:fs");
  const pkg = JSON.parse(fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
  const worker = fs.readFileSync(new URL("./visualSearch.worker.js", import.meta.url), "utf8");
  const cdn = /@huggingface\/transformers@([\d.]+)\/\+esm/.exec(worker)?.[1];
  assert.equal(cdn, pkg.dependencies["@huggingface/transformers"]);
});
