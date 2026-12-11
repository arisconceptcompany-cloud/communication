import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-gilroy",
  display: "swap",
  weight: "100 900",
});

const quicksand = localFont({
  src: "../../node_modules/@fontsource-variable/quicksand/files/quicksand-latin-wght-normal.woff2",
  variable: "--font-quicksand",
  display: "swap",
  weight: "300 700",
});

export const metadata: Metadata = {
  title: "Portail Intranet VALUE-IT",
  description:
    "Portail interne Value-IT — organigramme, RH, hub collaboratif et annonces",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" className={`${inter.variable} ${quicksand.variable}`}>
      <body>{children}</body>
    </html>
  );
}