import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Trading Terminal — Non-custodial multi-venue",
  description:
    "A non-custodial multi-venue trading terminal for prediction markets and perpetuals, accessible through web, Discord, and Telegram.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  );
}
