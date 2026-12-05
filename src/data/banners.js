/**
 * Homepage banner slides.
 *
 * Crops are enforced by the container, not by the asset:
 *   desktop  aspect-hero         123/44 = 2.7955  (CaratLane's, measured live at 1524x545)
 *   mobile   aspect-hero-mobile  4/5 portrait
 *
 * The desktop asset is 1983x793 (2.5:1), so object-cover trims ~5% off its top and bottom; the
 * mobile asset is 1024x1536 (2:3), so ~8% goes off each end. The headline and button sit inside
 * what survives on both.
 */
export const BANNER_SLIDES = [
  {
    id: "feel-the-difference",
    desktopImage: "https://cdn.shopify.com/s/files/1/0783/9472/0342/files/feel-the-difference-desktop.jpg?v=1796405369",
    mobileImage: "https://cdn.shopify.com/s/files/1/0783/9472/0342/files/feel-the-difference-mobile.jpg?v=1796405375",
    // §10: describe the scene and where the material is, not "Banner 1".
    alt: "Feel the difference: walnut, travertine and leaf-print laminate panels behind a walnut sideboard",
    url: "/collections/laminates",
    name: "Feel the difference",
  },
];
