import type { Metadata, Viewport } from "next";
import dynamic from "next/dynamic";
import "leaflet/dist/leaflet.css";
import "./globals.css";

const CloudSyncProvider = dynamic(() => import("./components/CloudSyncProvider"), { ssr: false });

export const metadata: Metadata = {
  title: "SKYLOG AI | Drone Operations",
  description: "Centrum zarządzania operacjami dronowymi.",
  applicationName: "SKYLOG AI",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "SKYLOG AI" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" }
};

export const viewport: Viewport = {
  themeColor: "#07111f",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pl">
      <body>
        <CloudSyncProvider />
        {children}
        <script dangerouslySetInnerHTML={{ __html: `
          if ("serviceWorker" in navigator) {
            window.addEventListener("load", () => {
              navigator.serviceWorker.register("/sw.js").catch(() => {});
            });
          }
        ` }} />
      </body>
    </html>
  );
}