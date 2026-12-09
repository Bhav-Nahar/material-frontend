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
import { MODEL_ID, POOL, embedFromOutput, labOf } from "./visualSearch.shared.js";

/*
 * transformers.js is loaded from jsDelivr AT RUNTIME, not bundled. Bundled, it dragged
 * onnxruntime's 25.6 MiB .wasm into the build's static files -- over Cloudflare Workers' 25 MiB
 * per-asset limit, which failed the deploy (2026-12-09) -- although the browser never used that
 * copy: transformers.js always fetches the runtime from jsDelivr itself. So nothing new is
 * depended on, and the deploy carries none of it.
 *
 * The version is PINNED and must match package.json (the build script, in Node, uses that copy):
 * the browser and the index must run the same model code. "+esm" is jsDelivr's ES-module build,
 * with the library's own imports rewritten to CDN URLs a browser can load.
 */
export const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/+esm";

let lib = null;
const transformers = () =>
  (lib ??= import(/* turbopackIgnore: true */ /* webpackIgnore: true */ TRANSFORMERS_URL).then((m) => {
    m.env.allowLocalModels = false;
    return m;
  }));

let loading = null;

function load(report) {
  loading ??= transformers().then(({ AutoModel, AutoProcessor }) => Promise.all([
    AutoProcessor.from_pretrained(MODEL_ID),
    AutoModel.from_pretrained(MODEL_ID, {
      dtype: "q8",
      progress_callback: (p) => {
        // Only the weights are worth a progress bar; the config files are a few KB.
        if (p.status === "progress" && String(p.file).endsWith(".onnx")) report(p.loaded, p.total);
      },
    }),
  ])).catch((err) => {
    loading = null; // a failed download (offline, flaky 4G) can be retried
    lib = null;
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
    const { RawImage } = await transformers();
    const img = new RawImage(pixels, width, height, 3);
    const out = await model(await processor(img));
    self.postMessage({ id, type: "result", v: embedFromOutput(out, POOL), c: labOf(pixels) });
  } catch (err) {
    self.postMessage({ id, type: "error", message: err?.message || "Could not read the photo" });
  }
};
