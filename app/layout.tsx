import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nailong Cinema · Una peli juntos",
  description: "Una sala privada con película sincronizada y chat.",
  icons: {
    icon: "/nailong-logo.png",
    shortcut: "/nailong-logo.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#111215",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="antialiased">{children}</body>
    </html>
  );
}

