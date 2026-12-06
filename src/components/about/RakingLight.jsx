"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A sheet of laminate in a dark room, lit by a torch you hold.
 *
 * This is how a designer actually checks a sample: hold a light low across it and the grain, the
 * emboss and the sheen come up. Here the "torch" is the pointer (or a slow drift on touch screens
 * and when the pointer is idle), and the sheet is a real photograph.
 *
 * HOW: one full-screen quad, one fragment shader, plain WebGL 1 -- no three.js, so the effect costs
 * a few kilobytes instead of ~600. The relief is derived from the photo itself: brightness is read
 * as height, its slope gives a surface normal, and that normal is lit by a point light sitting low
 * above the surface (a raking light), with a little specular for sheen. It is a cheat, and on
 * grain, leather and stone it reads as real texture.
 *
 * TEXTURES are cropped and redrawn onto a 1024 × 2048 canvas before upload, so they are always a
 * power of two (mipmaps, so the minified sheet does not shimmer) and always the sheet's 1:2 shape,
 * whatever the source: a crop of a product's studio shot, or a 2048 × 4096 file from /public/about.
 * Only two textures live on the GPU at once -- the one showing and the one fading in.
 *
 * RESTRAINT: renders only while on screen and while the tab is visible; device pixel ratio capped at
 * 2; reduced motion stops the idle drift (the light still follows a pointer the visitor moves
 * themselves). No WebGL -> a plain cropped photo, never a blank box.
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uMix;   // 0..1 only -- mix() extrapolates outside it
uniform vec2 uRes;
uniform vec2 uLight;
uniform vec4 uRect;   // sheet: x, y (bottom-left, px, y up), w, h
uniform vec2 uTexel;
uniform float uTime;
uniform float uDpr;

float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

vec3 samp(vec2 uv, float bias) {
  return mix(texture2D(uTexA, uv, bias).rgb, texture2D(uTexB, uv, bias).rgb, uMix);
}

float h(vec2 uv) { return lum(samp(uv, 1.0)); }

float sdRect(vec2 p, vec2 c, vec2 hs, float r) {
  vec2 q = abs(p - c) - hs + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 c = uRect.xy + uRect.zw * 0.5;
  vec2 hs = uRect.zw * 0.5;
  float r = 5.0 * uDpr;

  // The room: near-black, warmed a little where the torch falls.
  float dl = distance(p, uLight);
  vec3 col = vec3(0.047, 0.044, 0.040);
  col += vec3(1.0, 0.86, 0.70) * 0.13 * exp(-dl / (uRes.y * 0.32));

  // The sheet's shadow, thrown away from the light.
  vec2 away = normalize(c - uLight + 0.0001) * 26.0 * uDpr;
  float sds = sdRect(p - away, c, hs, r);
  col *= 1.0 - 0.75 * (1.0 - smoothstep(-20.0 * uDpr, 70.0 * uDpr, sds));

  float sd = sdRect(p, c, hs, r);
  if (sd < 1.5) {
    vec2 local = (p - uRect.xy) / uRect.zw;
    vec2 uv = vec2(local.x, 1.0 - local.y);

    // Relief from brightness. Texture y runs down, screen y runs up.
    vec2 t = uTexel * 1.6;
    float hl = h(uv - vec2(t.x, 0.0));
    float hr = h(uv + vec2(t.x, 0.0));
    float hu = h(uv - vec2(0.0, t.y));
    float hd = h(uv + vec2(0.0, t.y));
    float k = 7.0;
    vec3 n = normalize(vec3(-(hr - hl) * k, -(hu - hd) * k, 1.0));

    // A low light: the lower it sits, the more the texture rakes.
    vec3 lv = vec3(uLight - p, uRes.y * 0.16);
    vec3 l = normalize(lv);
    float atten = 1.0 / (1.0 + pow(dl / (uRes.y * 0.55), 2.0));
    float diff = max(dot(n, l), 0.0);
    vec3 hv = normalize(l + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(n, hv), 0.0), 48.0);

    vec3 base = samp(uv, 0.0);
    vec3 lit = base * (0.1 + 1.4 * diff * atten) + vec3(1.0, 0.94, 0.86) * spec * atten * 0.16;

    // A hairline of light along the edge nearest the torch: the sheet's thickness.
    float rim = (1.0 - smoothstep(0.0, 2.0 * uDpr, abs(sd))) * max(dot(normalize(p - c), normalize(uLight - c)), 0.0);
    lit += vec3(1.0, 0.92, 0.82) * rim * atten * 0.5;

    col = mix(col, lit, 1.0 - smoothstep(-1.0, 1.0, sd));
  }

  // Soft shoulder, so a pale laminate under the torch rolls off instead of clipping to white.
  col = col * (1.0 + col / 3.2) / (1.0 + col);

  // Vignette and a breath of film grain, so the black is not flat.
  vec2 q = gl_FragCoord.xy / uRes;
  col *= 0.55 + 0.45 * pow(16.0 * q.x * q.y * (1.0 - q.x) * (1.0 - q.y), 0.22);
  col += (hash(p + fract(uTime) * 91.0) - 0.5) * 0.028;

  gl_FragColor = vec4(col, 1.0);
}
`;

const TEX_W = 1024;
const TEX_H = 2048;

const cache = new Map();

/** Load, crop and redraw onto a power-of-two canvas. Cached, so returning to a surface is free. */
function loadSurface(surface) {
  if (cache.has(surface.src)) return cache.get(surface.src);
  const promise = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = TEX_W;
      canvas.height = TEX_H;
      const [x0, y0, x1, y1] = surface.crop ?? [0, 0, 1, 1];
      const w = img.naturalWidth;
      const hgt = img.naturalHeight;
      canvas
        .getContext("2d")
        .drawImage(img, x0 * w, y0 * hgt, (x1 - x0) * w, (y1 - y0) * hgt, 0, 0, TEX_W, TEX_H);
      resolve(canvas);
    };
    img.onerror = reject;
    img.src = surface.src;
  });
  cache.set(surface.src, promise);
  return promise;
}

/**
 * Where the sheet sits: right of the headline on desktop, below it on a phone. CSS px, y down.
 *
 * Fixed pixel bands are kept clear rather than percentages of the height: the "Under the light"
 * row along the bottom (and, on a phone, the headline along the top) are a fixed size, so a
 * percentage layout let the sheet run into the label on shorter screens (user, 2026-12-06).
 */
const CLEAR = {
  desktop: { top: 48, bottom: 128 },
  phone: { top: 190, bottom: 112 },
};

function sheetRect(w, hgt) {
  if (w >= 1024) {
    const { top, bottom } = CLEAR.desktop;
    const sh = Math.max(240, Math.min(hgt - top - bottom, hgt * 0.78));
    const sw = sh * 0.5;
    return { cx: w * 0.75, cy: top + (hgt - top - bottom) / 2, sw, sh };
  }
  const { top, bottom } = CLEAR.phone;
  const sh = Math.max(200, Math.min(hgt - top - bottom, (w * 0.62) / 0.5));
  const sw = sh * 0.5;
  return { cx: w * 0.5, cy: top + (hgt - top - bottom) / 2, sw, sh };
}

export default function RakingLight({ surfaces, index = 0, className = "" }) {
  const canvasRef = useRef(null);
  const api = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) {
      setFailed(true);
      return;
    }

    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    let prog;
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch (err) {
      console.warn("[RakingLight]", err);
      setFailed(true);
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const u = Object.fromEntries(
      ["uTexA", "uTexB", "uMix", "uRes", "uLight", "uRect", "uTexel", "uTime", "uDpr"].map((n) => [
        n,
        gl.getUniformLocation(prog, n),
      ]),
    );

    const aniso =
      gl.getExtension("EXT_texture_filter_anisotropic") ||
      gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");

    const makeTex = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([40, 36, 32, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    };
    const upload = (tex, source) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    };
    let texA = makeTex();
    let texB = makeTex();

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const state = {
      w: 1,
      h: 1,
      dpr: 1,
      mix: 0,
      fading: null,
      light: { x: 0, y: 0 },
      target: null,
      lastPointer: -1e9,
      visible: true,
      raf: 0,
      t0: performance.now(),
      shown: null,
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      state.dpr = Math.min(window.devicePixelRatio || 1, 2);
      state.w = Math.max(1, rect.width);
      state.h = Math.max(1, rect.height);
      canvas.width = Math.round(state.w * state.dpr);
      canvas.height = Math.round(state.h * state.dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (!state.target) {
        const s = sheetRect(state.w, state.h);
        state.light = { x: s.cx - s.sw * 0.9, y: s.cy - s.sh * 0.35 };
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const onPointer = (e) => {
      if (e.pointerType === "touch") return;
      const rect = canvas.getBoundingClientRect();
      state.target = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      state.lastPointer = performance.now();
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    const io = new IntersectionObserver(([entry]) => {
      state.visible = entry.isIntersecting;
      if (state.visible && !state.raf) state.raf = requestAnimationFrame(frame);
    });
    io.observe(canvas);
    const onVis = () => {
      if (!document.hidden && state.visible && !state.raf) state.raf = requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", onVis);

    function frame(now) {
      state.raf = 0;
      if (!state.visible || document.hidden) return;

      const t = (now - state.t0) / 1000;
      const s = sheetRect(state.w, state.h);

      // Follow the pointer; drift on its own when there is none (or it has been still a while).
      let goal;
      if (now - state.lastPointer < 2500 && state.target) {
        goal = state.target;
      } else if (reduce) {
        goal = { x: s.cx - s.sw * 0.9, y: s.cy - s.sh * 0.35 };
      } else {
        goal = {
          x: s.cx + Math.sin(t * 0.42) * s.sw * 1.05,
          y: s.cy + Math.sin(t * 0.27 + 1.3) * s.sh * 0.42,
        };
      }
      state.light.x += (goal.x - state.light.x) * 0.075;
      state.light.y += (goal.y - state.light.y) * 0.075;

      if (state.fading) {
        // performance.now(), the same clock the fade was started on. The rAF timestamp is the
        // frame's START and can sit behind it, which made k negative -- and mix() then
        // extrapolated past both photos into false colour.
        const k = Math.min(Math.max((performance.now() - state.fading.start) / 900, 0), 1);
        state.mix = k * k * (3 - 2 * k);
        if (k >= 1) {
          [texA, texB] = [texB, texA];
          state.mix = 0;
          state.fading = null;
        }
      }

      // The sheet leans a few pixels away from the light, so it feels held in space.
      const px = (s.cx - state.light.x) * 0.012;
      const py = (s.cy - state.light.y) * 0.012;
      const d = state.dpr;
      const x = (s.cx - s.sw / 2 + px) * d;
      const yTop = (s.cy - s.sh / 2 + py) * d;

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texA);
      gl.uniform1i(u.uTexA, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texB);
      gl.uniform1i(u.uTexB, 1);
      gl.uniform1f(u.uMix, state.mix);
      gl.uniform2f(u.uRes, canvas.width, canvas.height);
      gl.uniform2f(u.uLight, state.light.x * d, canvas.height - state.light.y * d);
      gl.uniform4f(u.uRect, x, canvas.height - yTop - s.sh * d, s.sw * d, s.sh * d);
      gl.uniform2f(u.uTexel, 1 / TEX_W, 1 / TEX_H);
      gl.uniform1f(u.uTime, t);
      gl.uniform1f(u.uDpr, d);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      state.raf = requestAnimationFrame(frame);
    }
    state.raf = requestAnimationFrame(frame);

    api.current = {
      show(surface) {
        if (!surface || state.shown === surface.src) return;
        state.shown = surface.src;
        loadSurface(surface)
          .then((source) => {
            if (state.shown !== surface.src) return;
            if (state.fading) {
              // A fade already running: settle it, then fade from there.
              [texA, texB] = [texB, texA];
              state.fading = null;
              state.mix = 0;
            }
            upload(texB, source);
            state.fading = { start: performance.now() };
          })
          .catch(() => {});
      },
    };

    return () => {
      cancelAnimationFrame(state.raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVis);
      gl.deleteTexture(texA);
      gl.deleteTexture(texB);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      api.current = null;
    };
  }, []);

  // Show the chosen surface; preload the next one so the swap is instant.
  useEffect(() => {
    if (!surfaces?.length) return;
    const surface = surfaces[index % surfaces.length];
    api.current?.show(surface);
    loadSurface(surfaces[(index + 1) % surfaces.length]).catch(() => {});
  }, [surfaces, index]);

  if (failed) {
    const s = surfaces?.[index % (surfaces?.length || 1)];
    return (
      <div className={`${className} bg-[#0c0b0a]`}>
        {s && (
          <div
            aria-hidden
            className="absolute bottom-[112px] left-1/2 top-[190px] aspect-[1/2] -translate-x-1/2 rounded-[5px] bg-cover bg-center lg:bottom-[128px] lg:left-[75%] lg:top-[48px]"
            style={{ backgroundImage: `url(${s.src})` }}
          />
        )}
      </div>
    );
  }

  return <canvas ref={canvasRef} aria-hidden className={className} />;
}
