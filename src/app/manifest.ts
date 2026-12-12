import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "SuperGate Business Suite",
    short_name: "SuperGate",
    description: "Manage SuperGate sales, stock, purchases, people, finance, and reporting.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    theme_color: "#f44810",
    background_color: "#fff8f4",
    icons: [
      { src: "/icons/supergate-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/supergate-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/supergate-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "New sale", short_name: "New sale", url: "/sales/new", icons: [{ src: "/icons/supergate-192.png", sizes: "192x192" }] },
      { name: "Inventory", short_name: "Inventory", url: "/inventory", icons: [{ src: "/icons/supergate-192.png", sizes: "192x192" }] },
    ],
  };
}
