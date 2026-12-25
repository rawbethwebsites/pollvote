'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getHostPolls, hostPath, type HostPoll } from '@/lib/polls'

export default function Home() {
  const router = useRouter()
  const [recentPolls, setRecentPolls] = useState<HostPoll[]>([])
  const [code, setCode] = useState('')

  useEffect(() => {
    setRecentPolls(getHostPolls().slice(0, 5))
  }, [])

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: 'var(--bg)' }}>
      <div className="w-full max-w-md">
        <div className="text-center mb-12">
          {/* Logo */}
          <div className="flex justify-center mb-6">
            <img src="/logos/logo-navy.png" alt="The Boost Nation" className="h-20 dark:hidden" />
            <img src="/logos/logo.png" alt="The Boost Nation" className="h-20 hidden dark:block" />
          </div>
          <h1 className="text-5xl font-bold mb-4" style={{ color: 'var(--text)' }}>PollVote</h1>
          <p className="text-xl" style={{ color: 'var(--text-muted)' }}>Real-time voting, no account needed</p>
        </div>

        <div className="rounded-2xl shadow-lg p-8 space-y-6" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
          <button
            onClick={() => router.push('/create')}
            className="w-full py-4 px-6 font-semibold rounded-xl transition-colors"
            style={{ backgroundColor: 'var(--primary)', color: 'white' }}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--primary-hover)'}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'var(--primary)'}
          >
            Create a Poll
          </button>

          <form className="flex gap-2" onSubmit={event => { event.preventDefault(); if (code.trim()) router.push(`/vote?id=${encodeURIComponent(code.trim().toUpperCase())}`) }}>
            <input aria-label="Poll code" value={code} onChange={event => setCode(event.target.value)} placeholder="Got a code? Enter it" maxLength={6} autoCapitalize="characters" autoComplete="off" className="flex-1 min-w-0 px-4 py-3 rounded-xl border" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)', color: 'var(--text)' }} />
            <button className="px-5 py-3 font-semibold rounded-xl border" style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}>Join</button>
          </form>

          {recentPolls.length > 0 && (
            <div className="pt-4 border-t" style={{ borderColor: 'var(--border)' }}>
              <p className="text-sm mb-3" style={{ color: 'var(--text-muted)' }}>Your recent polls</p>
              <div className="space-y-2">
                {recentPolls.map(poll => (
                  <button
                    key={poll.code}
                    onClick={() => router.push(hostPath(poll))}
                    className="w-full text-left px-4 py-3 rounded-xl transition-colors"
                    style={{ backgroundColor: 'var(--bg)' }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--border)'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'var(--bg)'}
                  >
                    <p className="font-medium truncate" style={{ color: 'var(--text)' }}>{poll.title}</p>
                    <p className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>{poll.code}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-sm mt-8" style={{ color: 'var(--text-muted)' }}>
          Keep your private host link safe: it is how you get back to a poll you made.
        </p>
      </div>
    </div>
  )
}