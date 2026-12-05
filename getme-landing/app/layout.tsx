import type { Metadata } from "next";
import "./globals.css";
import { JetBrains_Mono, Mona_Sans, Geist } from "next/font/google";
import { cn } from "@/lib/utils";
import { site } from "@/lib/site";
import { isIndexable } from "@/lib/seo";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
});
const monaSans = Mona_Sans({
  subsets: ["latin"],
  variable: "--font-mona-sans",
});

import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  applicationName: site.name,
  title: { default: site.title, template: "%s | getMe" },
  description: site.description,
  manifest: "/manifest.webmanifest",
  robots: {
    index: isIndexable,
    follow: true,
    googleBot: {
      index: isIndexable,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: "/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: site.name,
    url: `${site.url}/`,
    title: site.title,
    description: site.description,
    images: [
      {
        url: site.socialImage,
        width: 1200,
        height: 630,
        alt: site.socialImageAlt,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: site.title,
    description: site.description,
    images: [{ url: site.socialImage, alt: site.socialImageAlt }],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        jetbrains.variable,
        monaSans.variable,
        "font-sans",
        geist.variable,
      )}
    >
      <body className={`${monaSans.className} noise`}>
        <noscript>
          <style>{`
            .parallax-section { height: auto !important; min-height: 0 !important; margin-top: 0 !important; padding: 5rem 0 !important; }
            .parallax-stage { position: static !important; height: auto !important; overflow: visible !important; }
            .mobile-menu { height: auto !important; opacity: 1 !important; }
            .site-navigation { position: relative !important; height: auto !important; }
            .mobile-menu-toggle { display: none !important; }
          `}</style>
        </noscript>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
