"use client";

import Image from "next/image";
import { Check } from "lucide-react";
import { variantLine, sizeLabel } from "@/lib/variantLines";
import { pickVariant, variantPhoto } from "@/lib/product";

/**
 * A row PER OPTION -- Size, Colour, Finish -- whatever the product has.
 *
 * The buttons say the option's VALUE ("Rustic Rose"), never the variant title. The title is every
 * value joined, so on a product with one size and five colours it printed "8X4 / Rustic Rose" five
 * times over, and the shopper had to read past the constant to find the colour (2026-11-29).
 *
 * An option with ONE value is not a choice, so product.options leaves it out (see product.js) --
 * but it is still a fact worth stating, so it shows as a plain line ("Size  8X4") above the rows
 * instead of being repeated on every button.
 *
 * Colour rows are SWATCHES: the colourway's own photo, cropped square, with the name underneath.
 * A surface material is chosen by eye; a list of names like "Vintage Fusion" says nothing.
 *
 * A value with no stocked combination for the current other choices is still offered -- picking it
 * moves to the nearest variant that has it (pickVariant) rather than leaving a dead button. Only a
 * value whose best match is itself out of stock reads as sold out.
 *
 * Shared by the buy box and the buy SHEET: someone who opens the sheet from the pinned bar is past
 * the buy box and must still be able to change colour without scrolling back up.
 */
export default function VariantOptions({ product, variant, onChoose, columns = 2 }) {
  if (product.variants.length < 2) return null;

  const chosen = new Set(product.options.map((o) => o.name));
  const fixed = Object.entries(variant.options ?? {}).filter(
    ([name, value]) => !chosen.has(name) && name !== "Title" && value !== "Default Title",
  );

  return (
    <div className="space-y-5">
      {fixed.map(([name, value]) => (
        <FixedRow key={name} name={name} value={value} product={product} variant={variant} />
      ))}

      {product.options.map((o) => (
        <OptionRow
          key={o.name}
          option={o}
          product={product}
          variant={variant}
          onChoose={onChoose}
          columns={columns}
        />
      ))}
    </div>
  );
}

/** Size values read "8 × 4 ft" rather than "8X4" -- see sizeLabel for when "ft" is earned. */
function display(name, value, v) {
  return /^size$/i.test(name) ? sizeLabel(value, v?.coverage) : value;
}

/**
 * An option with ONE value, laid out exactly like a real choice -- same label, and its one value
 * as a box already selected -- so "Size" looks the same on a one-size product as on a two-size
 * one. It is a div, not a button: there is nothing to choose, and a control that does nothing
 * when pressed is worse than one that is plainly not a control. As a bare "Size 8 × 4 ft" line in
 * label type it read as a footnote under the big colour swatches (user, 2026-11-29).
 */
function FixedRow({ name, value, product, variant }) {
  const isColour = /colou?r|shade|finish/i.test(name);
  const isSize = /^size$/i.test(name);
  const photo = isColour ? (variant.image ?? variantPhoto(product, variant)) : null;
  const line = isSize && variant.coverage > 0 ? `${variant.coverage} sq ft/${variant.packUnit}` : "";

  return (
    <div role="group" aria-label={name}>
      <p className="flex w-full items-baseline justify-between text-xs">
        <span className="font-medium text-ink">{name}</span>
        <span className="text-[11px] text-subtle">Only {isColour ? "colour" : "option"}</span>
      </p>
      <div className="mt-2.5 inline-flex min-w-[calc(50%-0.3125rem)] items-center gap-2.5 rounded-sm border border-ink bg-surface px-3 py-2 ring-1 ring-ink">
        {photo && (
          <span className="media-bed relative h-8 w-8 shrink-0 overflow-hidden rounded-sm">
            <Image src={photo} alt="" fill sizes="32px" className="object-cover" />
          </span>
        )}
        <span>
          <span className="block text-sm font-medium text-ink">{display(name, value, variant)}</span>
          {line && <span className="num mt-0.5 block text-[11px] text-subtle">{line}</span>}
        </span>
      </div>
    </div>
  );
}

function OptionRow({ option, product, variant, onChoose, columns }) {
  const isColour = /colou?r|shade|finish/i.test(option.name);
  const current = variant.options?.[option.name];

  const values = option.optionValues.map(({ name }) => {
    const target = pickVariant(product.variants, variant, option.name, name);
    return {
      name,
      target,
      on: current === name,
      soldOut: !target.inStock && target.options[option.name] === name,
    };
  });

  return (
    <fieldset>
      <legend className="flex w-full items-baseline justify-between text-xs">
        <span>
          <span className="font-medium text-ink">{option.name}</span>
          <span className="ml-1.5 text-subtle">{display(option.name, current, variant)}</span>
        </span>
        <span className="text-[11px] text-subtle">
          {values.length} {isColour ? "colours" : "options"}
        </span>
      </legend>

      {isColour ? (
        <div className="mt-3 grid grid-cols-5 gap-x-2.5 gap-y-3">
          {values.map((x) => (
            // Shopify's variant image first: it is the flat sheet view, i.e. the texture itself. The
            // gallery's first photo is a styled room/hand shot with copy on it -- wrong for a swatch.
            <Swatch
              key={x.name}
              {...x}
              photo={x.target.image ?? variantPhoto(product, x.target)}
              onChoose={onChoose}
            />
          ))}
        </div>
      ) : (
        <div className={`mt-2.5 grid gap-2.5 ${columns === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {values.map((x) => (
            <Chip
              key={x.name}
              {...x}
              label={display(option.name, x.name, x.target)}
              line={variantLine(product.variants, x.target)}
              onChoose={onChoose}
            />
          ))}
        </div>
      )}
    </fieldset>
  );
}

function Swatch({ name, target, on, soldOut, photo, onChoose }) {
  return (
    <button
      type="button"
      onClick={() => onChoose(target)}
      disabled={soldOut}
      aria-pressed={on}
      aria-label={soldOut ? `${name}, sold out` : name}
      title={name}
      className="group flex min-w-0 cursor-pointer flex-col items-center gap-1.5 text-center disabled:cursor-not-allowed"
    >
      <span
        className={`media-bed relative block aspect-square w-full overflow-hidden rounded-sm ring-offset-2 ring-offset-background transition-shadow ${
          on
            ? "ring-2 ring-ink"
            : "ring-1 ring-line group-hover:ring-line-strong group-focus-visible:ring-2 group-focus-visible:ring-ink"
        } ${soldOut ? "opacity-40" : ""}`}
      >
        {photo && (
          <Image
            src={photo}
            alt=""
            fill
            sizes="72px"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}
        {on && (
          <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-ink text-surface">
            <Check className="h-2.5 w-2.5" strokeWidth={3} />
          </span>
        )}
        {soldOut && (
          <span className="absolute inset-0 grid place-items-center bg-surface/50 text-[10px] font-medium text-ink">
            Sold out
          </span>
        )}
      </span>
      <span
        className={`line-clamp-2 text-[11px] leading-tight ${on ? "font-medium text-ink" : "text-subtle"}`}
      >
        {name}
      </span>
    </button>
  );
}

function Chip({ label, target, on, soldOut, line, onChoose }) {
  return (
    <button
      type="button"
      onClick={() => onChoose(target)}
      disabled={soldOut}
      aria-pressed={on}
      className={`cursor-pointer rounded-sm border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
        on ? "border-ink bg-surface ring-1 ring-ink" : "border-line bg-surface hover:border-line-strong"
      }`}
    >
      <span className={`block text-sm text-ink ${on ? "font-medium" : ""}`}>{label}</span>
      {/* Empty when the variants agree on every number -- the button closes up rather than
          reserving a blank row. */}
      {line && <span className="num mt-0.5 block text-[11px] text-subtle">{line}</span>}
      {soldOut && <span className="mt-0.5 block text-[11px] text-subtle">Sold out</span>}
    </button>
  );
}
