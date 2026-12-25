'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import { errorText, voterId } from '@/lib/polls'
import { Countdown, Loading, Message, NoPoll, Status } from '@/components/PollParts'
import { FitPages, screen } from '@/components/OnePage'

const button = 'w-full py-4 px-6 font-semibold rounded-xl transition-opacity disabled:opacity-50'
const primary = { backgroundColor: 'var(--primary)', color: 'white' }

function VoteContent() {
  const router = useRouter()
  const params = useSearchParams()
  const code = params.get('id')
  const [voter, setVoter] = useState('')
  useEffect(() => setVoter(voterId()), [])
  const poll = useQuery(api.polls.get, code ? { code } : 'skip')
  const answered = useQuery(api.polls.answered, code && voter ? { code, voterId: voter } : 'skip')
  const vote = useMutation(api.polls.vote)
  const [name, setName] = useState('')
  const [joined, setJoined] = useState(false)
  const [picked, setPicked] = useState<{ question: string; option: number } | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  if (!code) return <NoPoll oldLink={params.has('p')} />
  if (poll === undefined || answered === undefined) return <Loading />
  if (!poll) return <NoPoll />

  const index = poll.questions.findIndex(q => !answered.includes(q.id))
  const seeResults = <button onClick={() => router.push(`/results?id=${poll.code}`)} className="px-6 py-3 font-semibold rounded-xl" style={primary}>View Results</button>
  if (index === -1) return <Message icon="✓" title="Vote Submitted!" text={`You answered ${poll.questions.length === 1 ? '1 question' : `all ${poll.questions.length} questions`}.`} action={seeResults} />
  if (!poll.isActive) return <Message icon="🔒" title="Voting Closed" text="This poll is no longer accepting votes." action={seeResults} />

  if (!poll.isAnonymous && !joined) {
    return (
      <div className="min-h-screen pt-20 pb-12 px-4" style={{ backgroundColor: 'var(--bg)' }}>
        <form className="max-w-xl mx-auto rounded-2xl shadow-lg p-6 sm:p-8" style={{ backgroundColor: 'var(--surface)' }} onSubmit={event => { event.preventDefault(); if (name.trim()) setJoined(true) }}>
          <h1 className="text-2xl font-bold mb-2 text-center break-words" style={{ color: 'var(--text)' }}>{poll.title}</h1>
          <p className="mb-8 text-center" style={{ color: 'var(--text-muted)' }}>Enter your name to join. The host can see who voted for what.</p>
          <label htmlFor="name" className="block text-sm font-medium mb-2" style={{ color: 'var(--text)' }}>Your Name</label>
          <input id="name" value={name} maxLength={60} autoComplete="name" onChange={event => setName(event.target.value)} placeholder="Enter your name" className="w-full px-4 py-3 rounded-xl border focus:outline-none focus:ring-2 mb-4" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)', color: 'var(--text)' }} />
          <button disabled={!name.trim()} className={button} style={primary}>Join Poll</button>
        </form>
      </div>
    )
  }

  const question = poll.questions[index]
  const choice = picked?.question === question.id ? picked.option : null
  const send = async () => {
    if (choice === null || sending) return
    setSending(true)
    setError('')
    try {
      await vote({ code: poll.code, questionId: question.id, option: choice, voterId: voter, name })
    } catch (problem) {
      setError(errorText(problem))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className={`min-h-screen pt-20 pb-12 px-4 ${screen} max-sm:!pt-16`} style={{ backgroundColor: 'var(--bg)' }}>
      <div className="max-w-xl mx-auto rounded-2xl shadow-lg p-6 sm:p-8 max-sm:flex max-sm:max-h-full max-sm:min-h-0 max-sm:w-full max-sm:flex-1 max-sm:flex-col max-sm:p-4" style={{ backgroundColor: 'var(--surface)' }}>
        <div className="flex items-center gap-3 mb-6 min-h-10 max-sm:mb-2">
          <Status poll={poll} />
          <span className="text-sm flex-1" style={{ color: 'var(--text-muted)' }}>Question {index + 1} of {poll.questions.length}</span>
          <Countdown poll={poll} />
        </div>
        <h1 className="text-2xl font-bold mb-2 break-words max-sm:mb-0 max-sm:text-base" style={{ color: 'var(--text)' }}>{poll.title}</h1>
        <p className="mb-6 max-sm:mb-2 max-sm:text-sm" style={{ color: 'var(--text-muted)' }}>{poll.isAnonymous ? 'Your vote is anonymous.' : <>Voting as <span className="font-medium" style={{ color: 'var(--text)' }}>{name}</span></>}</p>
        <h2 className="text-xl font-semibold mb-6 break-words max-sm:mb-3 max-sm:text-lg" style={{ color: 'var(--text)' }}>{question.text}</h2>
        <FitPages label="Options" from={question.id} className="space-y-3 mb-8">
          {question.options.map((option, i) => (
            <button key={i} aria-pressed={choice === i} onClick={() => setPicked({ question: question.id, option: i })} className="w-full p-4 max-sm:py-3 text-left rounded-xl border-2 transition-all font-medium break-words"
              style={choice === i ? { borderColor: 'var(--primary)', ...primary } : { borderColor: 'var(--border)', color: 'var(--text)' }}>{option}</button>
          ))}
        </FitPages>
        <button onClick={send} disabled={choice === null || sending} className={`${button} max-sm:mt-3 max-sm:shrink-0 max-sm:py-3`} style={primary}>
          {sending ? 'Sending...' : index < poll.questions.length - 1 ? 'Next Question' : 'Finish Voting'}
        </button>
        {error && <p role="alert" className="mt-4 text-center" style={{ color: 'var(--error)' }}>{error}</p>}
      </div>
    </div>
  )
}

export default function VotePage() {
  return <Suspense fallback={<Loading />}><VoteContent /></Suspense>
}
