import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Evantor AI",
  description: "Real-time AI event discovery for culture, music, food, celebration, and community.",
  applicationName: "Evantor AI",
  icons: {
    icon: "/evantor-ai-icon.svg",
    shortcut: "/evantor-ai-icon.svg",
    apple: "/evantor-ai-icon.svg"
  },
  appleWebApp: {
    capable: true,
    title: "Evantor AI",
    statusBarStyle: "default"
  },
  formatDetection: {
    telephone: false
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#f6f7f4"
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
