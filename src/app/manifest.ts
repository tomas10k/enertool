import type { MetadataRoute } from "next";

// Add to Home Screen: name, colors and icons (the iPhone uses apple-icon.png).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Enertool",
    short_name: "Enertool",
    description: "A daily brief on energy, macro and tech.",
    start_url: "/",
    display: "browser",
    background_color: "#ffffff",
    theme_color: "#16191D",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
