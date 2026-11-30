import type { Metadata, Viewport } from 'next'
import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google'
import './globals.css'

const plexSans = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600'] })
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'] })

export const metadata: Metadata = {
  title: 'Nexora Health | Staff Console',
  description:
    'Staff-first clinic MVP: patient registration, appointment scheduling with overlap prevention, and clinician encounters. Synthetic data only.',
}

export const viewport: Viewport = {
  themeColor: '#0e5c55',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`bg-background ${plexSans.className} ${plexMono.className}`}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  )
}
