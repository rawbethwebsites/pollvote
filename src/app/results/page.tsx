'use client'

import { Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import { Countdown, Loading, NoPoll, resultCards, Status } from '@/components/PollParts'
import { column, FitPages, screen } from '@/components/OnePage'

function ResultsContent() {
  const router = useRouter()
  const params = useSearchParams()
  const code = params.get('id')
  const poll = useQuery(api.polls.get, code ? { code } : 'skip')

  if (!code) return <NoPoll oldLink={params.has('p')} />
  if (poll === undefined) return <Loading />
  if (!poll) return <NoPoll />

  return (
    <div className={`min-h-screen py-12 px-4 ${screen}`} style={{ backgroundColor: 'var(--bg)' }}>
      <div className={`max-w-xl mx-auto ${column}`}>
        <button onClick={() => router.push('/')} className="mb-8 max-sm:mb-0 max-sm:min-h-10 max-sm:self-start" style={{ color: 'var(--text-muted)' }}>← Back</button>
        <FitPages label="Results" className="space-y-6">
        <div className="rounded-2xl shadow-lg p-6 sm:p-8 max-sm:p-4 max-sm:shadow" style={{ backgroundColor: 'var(--surface)' }}>
          <div className="flex items-center justify-between mb-3 min-h-10"><Status poll={poll} /><Countdown poll={poll} /></div>
          <h1 className="text-2xl font-bold break-words max-sm:text-lg" style={{ color: 'var(--text)' }}>{poll.title}</h1>
          <div className="text-center py-4 max-sm:py-1">
            <div className="text-4xl font-bold" style={{ color: 'var(--primary)' }}>{poll.totalVotes}</div>
            <div style={{ color: 'var(--text-muted)' }}>{poll.totalVotes === 1 ? 'vote' : 'votes'} so far</div>
          </div>
        </div>
        {resultCards(poll)}
        </FitPages>
        <div className="mt-6 shrink-0 text-center text-sm max-sm:mt-0" style={{ color: 'var(--text-muted)' }}>Poll code: <span className="font-mono">{poll.code}</span></div>
      </div>
    </div>
  )
}

export default function ResultsPage() {
  return <Suspense fallback={<Loading />}><ResultsContent /></Suspense>
}
