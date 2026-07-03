import './globals.css';

export const metadata = {
  title: 'TMS Teknoloji Yönetim Sistemleri',
  description: 'TMS Teknoloji Yönetim Sistemleri — fotoğraftan rapor, ekip içi paylaşım',
  manifest: '/manifest.json',
  icons: {
    icon: '/logo.png',
    apple: '/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'TMS Teknoloji Yönetim Sistemleri',
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#060b16',
};

export default function RootLayout({ children }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
