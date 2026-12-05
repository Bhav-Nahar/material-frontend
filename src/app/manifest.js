/**
 * Web app manifest: the name and icons a phone uses when the site is added to the home screen.
 * Icons are the logo pack's 05-Web-Icons; colours are the logo's Forest (#044735) for the icon
 * ground and the site's paper for the splash screen.
 */
export default function manifest() {
  return {
    name: "Texture House",
    short_name: "Texture House",
    description: "Laminates, delivered across Mumbai.",
    start_url: "/",
    display: "standalone",
    background_color: "#faf8f5",
    theme_color: "#044735",
    icons: [
      { src: "/brand/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/app-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
