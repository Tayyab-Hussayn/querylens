import type { Metadata } from 'next';
import { Syne, DM_Sans, DM_Mono } from 'next/font/google';
import './globals.css';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { ConnectModal } from '@/components/modals/ConnectModal';
import { ToastProvider } from '@/components/ui/Toast';
import { AutoReconnect } from '@/components/connect/AutoReconnect';
import { ClientResilienceShell } from '@/components/layout/ClientResilienceShell';


const syne = Syne({
  variable: '--font-syne',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
});

const dmSans = DM_Sans({
  variable: '--font-dm-sans',
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  display: 'swap',
});

const dmMono = DM_Mono({
  variable: '--font-dm-mono',
  subsets: ['latin'],
  weight: ['300', '400', '500'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'QueryLens | Visual PostgreSQL Manager',
  description: 'A visual PostgreSQL database management tool with SQL editor, table explorer, and schema browser.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${syne.variable} ${dmSans.variable} ${dmMono.variable} h-full antialiased`}
    >
      <body className="h-full bg-[--color-bg-app] text-[--color-text-main] overflow-hidden">
        <ToastProvider>
          <AutoReconnect />
          <div className="flex h-screen w-screen p-4 gap-4 overflow-hidden bg-bg-app">
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0 h-full gap-4">
              <Topbar />
              <main className="flex-1 overflow-hidden">
                <ClientResilienceShell>
                  {children}
                </ClientResilienceShell>
              </main>
            </div>
          </div>
          <ConnectModal />
        </ToastProvider>
      </body>
    </html>
  );
}
