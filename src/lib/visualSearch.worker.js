/**
 * Search-by-photo's model, in a Web Worker so a phone's UI never freezes while it runs.
 *
 * Loaded only when a customer taps the camera (see lib/visualSearch.js); nothing here is in any
 * page's bundle. The model downloads once and the browser caches it, so the second search is quick.
 *
 * In:  { id, rgb: ArrayBuffer (RGB bytes), width, height }  -- the customer's cropped square
 * Out: { id, type: "progress", loaded, total }                while the model downloads
 *      { id, type: "result", v, c }                           the fingerprint (see .shared.js)
 *      { id, type: "error", message }
 */
import { AutoModel, AutoProcessor, RawImage, env } from "@huggingface/transformers";

import { MODEL_ID, POOL, embedFromOutput, labOf } from "./visualSearch.shared.js";

env.allowLocalModels = false;

let loading = null;

function load(report) {
  loading ??= Promise.all([
    AutoProcessor.from_pretrained(MODEL_ID),
    AutoModel.from_pretrained(MODEL_ID, {
      dtype: "q8",
      progress_callback: (p) => {
        // Only the weights are worth a progress bar; the config files are a few KB.
        if (p.status === "progress" && String(p.file).endsWith(".onnx")) report(p.loaded, p.total);
      },
    }),
  ]).catch((err) => {
    loading = null; // a failed download (offline, flaky 4G) can be retried
    throw err;
  });
  return loading;
}

self.onmessage = async ({ data }) => {
  const { id, rgb, width, height } = data;
  try {
    const [processor, model] = await load((loaded, total) =>
      self.postMessage({ id, type: "progress", loaded, total }),
    );
    // The main thread already hands over a 224px square, the size the index was built at.
    const pixels = new Uint8ClampedArray(rgb);
    const img = new RawImage(pixels, width, height, 3);
    const out = await model(await processor(img));
    self.postMessage({ id, type: "result", v: embedFromOutput(out, POOL), c: labOf(pixels) });
  } catch (err) {
    self.postMessage({ id, type: "error", message: err?.message || "Could not read the photo" });
  }
};
