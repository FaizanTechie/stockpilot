import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "StockPilot", description: "Smart Inventory. Better Business." };
export default function Layout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="en"><body>{children}</body></html>;
}

