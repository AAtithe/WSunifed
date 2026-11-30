import type { Metadata, Viewport } from "next";
import "./ws-house.css";
import "./one.css";

export const metadata: Metadata = {
  title: { default: "WS One", template: "%s · WS One" },
  description: "Payroll, bills, reporting, the books and tax for your hospitality business, in one place. Williams, Stanley & Co.",
  icons: { icon: "/brand/ws-icon-256.png", apple: "/brand/ws-icon-256.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#003359", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}
