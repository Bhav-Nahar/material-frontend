"use client";

import { MODEL_ID, WB_STRENGTH, applyGains, dequantize, lightGains, rank } from "./visualSearch.shared.js";

/**
 * Search by photo, in the browser.
 *
 * PRIVATE BY CONSTRUCTION: the customer's photo is cropped, fingerprinted and ranked on their own
 * device. What leaves it afterwards is the list of winning product handles (to fetch their cards),
 * which says nothing about the photo.
 *
 * Nothing here runs until the camera is tapped: the index (~100 KB) and the model (one-off, then
 * cached by the browser) are fetched on first use, so no page carries their weight.
 */

let worker = null;
let nextId = 0;
let indexPromise = null;

function getWorker() {
  worker ??= new Worker(new URL("./visualSearch.worker.js", import.meta.url), { type: "module" });
  return worker;
}

/** The catalogue fingerprints from public/visual-index.json, decoded once per visit. */
function getIndex() {
  indexPromise ??= fetch("/visual-index.json")
    .then((r) => {
      if (!r.ok) throw new Error("The photo search index is missing");
      return r.json();
    })
    .then((index) => {
      if (index.model !== MODEL_ID) throw new Error("The photo search index is out of date");
      // v is one vector per view (format 2), or a single one (format 1).
      return index.items.map((it) => ({ h: it.h, v: [].concat(it.v).map(dequantize), c: it.c }));
    })
    .catch((err) => {
      indexPromise = null;
      throw err;
    });
  return indexPromise;
}

/** RGB bytes of (part of) the image drawn onto a `size` square. */
function drawRgb(img, [sx, sy, sw, sh], size) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
  const rgba = ctx.getImageData(0, 0, size, size).data;
  const rgb = new Uint8Array(size * size * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    rgb[j] = rgba[i];
    rgb[j + 1] = rgba[i + 1];
    rgb[j + 2] = rgba[i + 2];
  }
  return rgb;
}

/**
 * The framed square as a 224px RGB square, lighting-corrected: the light's colour is estimated
 * from the WHOLE photo (walls and all, at 64px -- plenty for an average) and divided out of the
 * square, as the build script's --eval measured. WB_STRENGTH 0 turns it off.
 */
function cropToRgb(img, crop) {
  const size = 224;
  let rgb = drawRgb(img, [crop.x, crop.y, crop.size, crop.size], size);
  if (WB_STRENGTH > 0) {
    const whole = drawRgb(img, [0, 0, img.naturalWidth, img.naturalHeight], 64);
    rgb = new Uint8Array(applyGains(rgb, lightGains(whole)));
  }
  return { rgb, size };
}

function fingerprint(rgb, size, onProgress) {
  const id = ++nextId;
  const w = getWorker();
  return new Promise((resolve, reject) => {
    const onMessage = ({ data }) => {
      if (data.id !== id) return;
      if (data.type === "progress") return onProgress?.(data.loaded, data.total);
      w.removeEventListener("message", onMessage);
      if (data.type === "result") resolve({ v: data.v, c: data.c });
      else reject(new Error(data.message));
    };
    w.addEventListener("message", onMessage);
    w.postMessage({ id, rgb: rgb.buffer, width: size, height: size }, [rgb.buffer]);
  });
}

/**
 * Whether this browser already holds the model (transformers.js keeps it in Cache Storage under
 * "transformers-cache"). Asked BEFORE searching: the library reports "progress" even when it reads
 * from that cache, so its callback cannot tell a first download from a returning visitor.
 */
export async function isModelCached() {
  try {
    const cache = await caches.open("transformers-cache");
    const keys = await cache.keys();
    return keys.some((req) => req.url.includes(MODEL_ID) && req.url.endsWith(".onnx"));
  } catch {
    return false; // no Cache Storage (old browser, private mode): assume a download
  }
}

/**
 * @param {HTMLImageElement} img       the customer's photo, loaded
 * @param {{x,y,size}} crop             the square they framed, in the image's own pixels
 * @param {(loaded:number,total:number)=>void} [onProgress]  model download progress (first use)
 * @returns {Promise<{h: string, score: number}[]>}  best first
 */
export async function searchByPhoto(img, crop, onProgress) {
  const { rgb, size } = cropToRgb(img, crop);
  const [items, query] = await Promise.all([getIndex(), fingerprint(rgb, size, onProgress)]);
  return rank(query, items);
}
