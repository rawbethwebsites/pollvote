'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Poll } from '@/lib/polls'

export function Message({ icon, title, text, action }: { icon?: string; title: string; text?: string; action?: React.ReactNode }) {
  const router = useRouter()
  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ backgroundColor: 'var(--bg)' }}>
      <div className="text-center max-w-sm">
        {icon && <div className="text-6xl mb-4">{icon}</div>}
        <h1 className="text-2xl font-bold mb-2" style={{ color: 'var(--text)' }}>{title}</h1>
        {text && <p className="mb-6" style={{ color: 'var(--text-muted)' }}>{text}</p>}
        {action ?? <button onClick={() => router.push('/')} className="hover:underline" style={{ color: 'var(--primary)' }}>Go to home</button>}
      </div>
    </div>
  )
}

export const Loading = () => <Message title="Loading..." action={<></>} />

export const NoPoll = ({ oldLink }: { oldLink?: boolean }) => oldLink
  ? <Message title="This link is out of date" text="It was made before PollVote could share votes between phones. Ask the host to make a new poll." />
  : <Message title="Poll not found" text="Check the link or the code and try again." />

/** Time left, for show only: the server decides when voting ends. */
export function Countdown({ poll }: { poll: Poll }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  if (!poll.isActive || !poll.endsAt || poll.endsAt <= now) return null
  const left = Math.ceil((poll.endsAt - now) / 1000)
  return (
    <div className="font-mono font-bold px-4 py-2 rounded-xl" style={{ backgroundColor: 'var(--primary)', color: 'white' }}>
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </div>
  )
}

export const Status = ({ poll }: { poll: Poll }) => (
  <div className="shrink-0 px-3 py-1 text-sm font-medium rounded-full" style={{ backgroundColor: poll.isActive ? '#047857' : '#64748b', color: 'white' }}>
    {poll.isActive ? 'Live' : 'Closed'}
  </div>
)

/** One card a question, for FitPages to spread over pages. */
export const resultCards = (poll: Poll, voters: { questionId: string; option: number; name: string }[] = []) => poll.questions.map((q, index) => {
        const most = Math.max(...q.counts, 1)
        return (
          <div key={q.id} className="rounded-2xl shadow-lg p-6 sm:p-8 max-sm:p-4 max-sm:shadow" style={{ backgroundColor: 'var(--surface)' }}>
            <div className="flex items-start justify-between gap-4 mb-4 max-sm:mb-2">
              <h2 className="text-lg font-bold min-w-0 break-words" style={{ color: 'var(--text)' }}>Q{index + 1}: {q.text}</h2>
              <div className="text-center shrink-0">
                <div className="text-2xl font-bold" style={{ color: 'var(--primary)' }}>{q.total}</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{q.total === 1 ? 'vote' : 'votes'}</div>
              </div>
            </div>
            <div className="space-y-3 max-sm:space-y-1.5">
              {q.options.map((option, i) => {
                const names = voters.filter(x => x.questionId === q.id && x.option === i).map(x => x.name)
                return (
                  <div key={i}>
                    <div className="flex justify-between gap-4 mb-1 max-sm:mb-0.5 max-sm:text-sm">
                      <span className="min-w-0 break-words" style={{ color: 'var(--text)' }}>{option}</span>
                      <span className="text-sm shrink-0" style={{ color: 'var(--text-muted)' }}>{q.counts[i]} ({q.total ? Math.round((q.counts[i] / q.total) * 100) : 0}%)</span>
                    </div>
                    <div className="h-6 max-sm:h-3 rounded-lg overflow-hidden" style={{ backgroundColor: 'var(--bg)' }}>
                      <div className="h-full rounded-lg transition-all duration-500" style={{ backgroundColor: 'var(--primary)', width: `${(q.counts[i] / most) * 100}%` }} />
                    </div>
                    {names.length > 0 && <p className="text-xs mt-1 break-words" style={{ color: 'var(--text-muted)' }}>{names.join(', ')}</p>}
                  </div>
                )
              })}
            </div>
          </div>
        )
      })
