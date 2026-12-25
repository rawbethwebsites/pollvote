import type { Metadata } from 'next'
import './globals.css'
import ThemeToggle from '@/components/ThemeToggle'
import Providers from '@/components/Providers'

export const metadata: Metadata = {
  title: 'PollVote — Real-time Voting',
  description: 'Create polls and collect votes in real-time',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
        <ThemeToggle />
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}