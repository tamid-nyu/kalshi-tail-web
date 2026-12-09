import "./globals.css";
import type { Metadata } from "next";
import localFont from "next/font/local";
const plex = localFont({
  src: [
    { path: "./fonts/IBMPlexMono-Light.ttf", weight: "300" },
    { path: "./fonts/IBMPlexMono-Regular.ttf", weight: "400" },
    { path: "./fonts/IBMPlexMono-Medium.ttf", weight: "500" },
    { path: "./fonts/IBMPlexMono-SemiBold.ttf", weight: "600" },
    { path: "./fonts/IBMPlexMono-Bold.ttf", weight: "700" },
  ],
  variable: "--plex",
  display: "swap",
});
export const metadata: Metadata = {
  title: "Kalshi Tail Lab | TAMID Quant",
  description: "Walk-forward tail strategy research, ingestion and backtests.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={plex.variable}>
      <body>{children}</body>
    </html>
  );
}
