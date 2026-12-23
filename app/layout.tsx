import "./globals.css";

export const metadata = {
  title: 'SkyWorld Flight',
  description: 'Walk, drive, board and fly. A browser game built with Three.js and Next.js.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#0a1020',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}