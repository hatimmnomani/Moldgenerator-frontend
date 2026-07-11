import type { Metadata } from "next";
import { Saira_Condensed, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const saira = Saira_Condensed({
  variable: "--font-display",
  weight: ["600", "700", "800"],
  subsets: ["latin"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-mono",
  weight: ["400", "500", "600"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MOLDBOX — parametric mold box generator",
  description:
    "Configure a hybrid silicone-casting mold box: printed corners + sheet walls. Download STL/STEP.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${saira.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
