import type { Metadata } from 'next'
import { Schibsted_Grotesk, JetBrains_Mono, Newsreader } from 'next/font/google'
import { ThemeProvider } from 'next-themes'
import './globals.css'

const schibstedGrotesk = Schibsted_Grotesk({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
})

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
  display: 'swap',
})

const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: 'DevPulse — Know what to fix in every client repo',
    template: '%s — DevPulse',
  },
  description:
    'DevPulse helps freelancers and small agencies maintain client GitHub repositories with a weekly fix list, secret scanning, and shareable client reports.',
  openGraph: {
    type: 'website',
    siteName: 'DevPulse',
    title: 'DevPulse — Know what to fix in every client repo',
    description:
      'A clear weekly fix list and redacted client maintenance report for every client GitHub repository.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'DevPulse — Know what to fix in every client repo',
    description:
      'A clear weekly fix list and redacted client maintenance report for every client GitHub repository.',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${schibstedGrotesk.variable} ${jetbrainsMono.variable} ${newsreader.variable}`}
    >
      <body className="font-sans antialiased bg-background text-foreground">
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
