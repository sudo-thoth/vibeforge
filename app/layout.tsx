import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VibeForge",
  description: "AI software company simulator for building previewable web apps."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
