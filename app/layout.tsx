import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import "./globals.css";
import { Suspense } from "react";
import { ActionFeedbackProvider } from "@/components/dashboard/ActionFeedbackProvider";
import { HapticFeedbackProvider } from "@/components/haptics/HapticFeedbackProvider";
import { ToastProvider } from "@/components/dashboard/ToastProvider";
import { OfflineSnapshotProvider } from "@/components/offline/OfflineSnapshotProvider";
import { OfflineSyncProvider } from "@/components/offline/OfflineSyncProvider";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { siteConfig } from "@/lib/config/site";


export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.siteUrl),
  title: siteConfig.siteName,
  description: siteConfig.description,
  openGraph: {
    title: "Gandeo — Tu ganadería, ordenada.",
    description: siteConfig.description,
    url: siteConfig.siteUrl,
    siteName: siteConfig.siteName,
    images: [
      {
        url: `${siteConfig.siteUrl}/brand/og-gandeo.png`,
        width: 1200,
        height: 630,
        alt: "Gandeo — Software ganadero AI-first para vacuno de carne y leche.",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Gandeo — Tu ganadería, ordenada.",
    description: siteConfig.description,
    images: [`${siteConfig.siteUrl}/brand/og-gandeo.png`],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" }
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    other: [{ rel: "mask-icon", url: "/safari-pinned-tab.svg", color: "#1F4D3A" }]
  }
};

export const viewport: Viewport = {
  themeColor: "#1F4D3A"
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const requestHeaders = await headers();
  const exposeAppManifest = requestHeaders.get("x-gandeo-app-manifest") === "1";
  const locale = requestHeaders.get("x-gandeo-locale") === "gl" ? "gl" : "es";

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        {exposeAppManifest ? <link rel="manifest" href="/app.webmanifest" /> : null}
        <Script
          id="gandeo-theme"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (() => {
                try {
                  const storageKey = location.pathname.includes('/demo/farm') ? 'gandeo-demo-theme' : 'gandeo-theme';
                  const storedTheme = localStorage.getItem(storageKey);
                  const theme = ['light', 'dark', 'system'].includes(storedTheme) ? storedTheme : 'system';
                  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                  const resolvedTheme = theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme;
                  document.documentElement.dataset.theme = theme;
                  document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
                  document.documentElement.style.colorScheme = resolvedTheme;
                } catch {}
              })();
            `,
          }}
        />
      </head>
      <body className="overflow-x-clip antialiased">
        <ThemeProvider>
          <HapticFeedbackProvider>
            <OfflineSyncProvider>
              <OfflineSnapshotProvider>
                <a
                  href="#main-content"
                  className="fixed left-4 top-4 z-[200] -translate-y-24 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-xl transition-transform focus:translate-y-0 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                >
                  {locale === "gl" ? "Saltar ao contido principal" : "Saltar al contenido principal"}
                </a>
                {children}
                <ActionFeedbackProvider />
                <Suspense fallback={null}>
                  <ToastProvider />
                </Suspense>
              </OfflineSnapshotProvider>
            </OfflineSyncProvider>
          </HapticFeedbackProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
