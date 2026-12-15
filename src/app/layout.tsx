import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { Footer } from '@/components/Footer';
import { MarketProvider } from '@/components/MarketProvider';
import { Navbar } from '@/components/Navbar';
import { PaymentCheckoutModal } from '@/components/PaymentCheckoutModal';
import { ScreenCaptureGuard } from '@/components/ScreenCaptureGuard';
import { BRAND_CONFIG } from '@/config/brand';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  variable: '--font-plus-jakarta',
  subsets: ['latin'],
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: `${BRAND_CONFIG.companyName} — India's #1 Secure P2P Crypto Exchange | Futures & Spot`,
  description: BRAND_CONFIG.tagline,
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    shortcut: '/icon.svg',
    apple: '/icon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <ScreenCaptureGuard />
        <div id="nexcoin-app-root" className="flex min-h-full flex-1 flex-col">
          <MarketProvider>
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
            <PaymentCheckoutModal />
          </MarketProvider>
        </div>
      </body>
    </html>
  );
}
