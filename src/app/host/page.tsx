'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import { draftProblem, errorText, getHostPolls, hostPath, resultsUrl, saveHostPoll, voteUrl } from '@/lib/polls'
import { Countdown, Loading, Message, NoPoll, resultCards, Status } from '@/components/PollParts'
import { column, FitPages, screen } from '@/components/OnePage'

function HostContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const code = searchParams.get('id')
  const [hostKey, setHostKey] = useState<string | null>(null)
  const poll = useQuery(api.polls.host, code && hostKey ? { code, hostKey } : 'skip')
  const editPoll = useMutation(api.polls.edit)
  const closePoll = useMutation(api.polls.close)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [isEditing, setIsEditing] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editQuestions, setEditQuestions] = useState<{ text: string; options: string[] }[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const [editError, setEditError] = useState('')
  const [show, setShow] = useState<{ block: number }>()
  const [showShareModal, setShowShareModal] = useState(false)

  // The host key comes from the private link, or from this browser if it made the poll.
  useEffect(() => {
    setHostKey(window.location.hash.slice(1) || getHostPolls().find(p => p.code === code)?.hostKey || '')
  }, [code])

  useEffect(() => {
    if (poll && hostKey) saveHostPoll({ code: poll.code, hostKey, title: poll.title })
  }, [poll?.code, poll?.title, hostKey])

  const handleClose = async () => {
    if (!code || !hostKey || !confirm('Close this poll? Nobody will be able to vote after this.')) return
    try {
      await closePoll({ code, hostKey })
    } catch (reason) {
      setError(errorText(reason))
    }
  }

  const copyToClipboard = (text: string, type: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(type)
      setTimeout(() => setCopied(''), 2000)
    }, () => setError('Copying is blocked here. Press and hold the link to copy it.'))
  }

  const startEditing = () => {
    if (!poll) return
    setEditTitle(poll.title)
    setEditQuestions(poll.questions.map(q => ({ text: q.text, options: [...q.options] })))
    setIsEditing(true)
    setEditError('')
  }

  const cancelEditing = () => {
    setIsEditing(false)
    setEditError('')
  }

  const updateEditQuestion = (index: number, text: string) => {
    const updated = [...editQuestions]
    updated[index].text = text
    setEditQuestions(updated)
  }

  const updateEditOption = (qIndex: number, oIndex: number, value: string) => {
    const updated = [...editQuestions]
    updated[qIndex].options[oIndex] = value
    setEditQuestions(updated)
  }

  const addEditOption = (qIndex: number) => {
    const updated = [...editQuestions]
    if (updated[qIndex].options.length < 10) {
      updated[qIndex].options.push('')
      setEditQuestions(updated)
    }
  }

  const removeEditOption = (qIndex: number, oIndex: number) => {
    const updated = [...editQuestions]
    if (updated[qIndex].options.length > 2) {
      updated[qIndex].options = updated[qIndex].options.filter((_, i) => i !== oIndex)
      setEditQuestions(updated)
    }
  }

  const saveEdits = async () => {
    if (!code || !hostKey) return
    const problem = draftProblem(editTitle, editQuestions)
    setEditError(problem)
    if (problem) return setShow({ block: Number(problem.match(/^Question (\d+)/)?.[1] ?? 0) })
    setIsSaving(true)
    try {
      await editPoll({ code, hostKey, title: editTitle, questions: editQuestions })
      setIsEditing(false)
    } catch (reason) {
      setEditError(errorText(reason))
    } finally {
      setIsSaving(false)
    }
  }

  if (!code) return <NoPoll oldLink={searchParams.has('p')} />
  if (hostKey === '') return <Message title="Host link needed" text="Open this poll in the browser that made it, or use the private host link." />
  if (hostKey === null || poll === undefined) return <Loading />
  if (!poll) return <NoPoll />

  const links = [
    { id: 'vote', label: 'Voting link', url: voteUrl(poll.code) },
    { id: 'results', label: 'Results link', url: resultsUrl(poll.code) },
    { id: 'host', label: 'Your private host link (do not share)', url: window.location.origin + hostPath({ code: poll.code, hostKey }) },
  ]

  // Edit Mode
  if (isEditing) {
    return (
      <div className={`min-h-screen py-12 px-4 ${screen}`} style={{ backgroundColor: 'var(--bg)' }}>
        <div className={`max-w-2xl mx-auto ${column}`}>
          <button onClick={cancelEditing} className="mb-8 flex items-center gap-2 max-sm:mb-0 max-sm:min-h-10 max-sm:self-start" style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => e.currentTarget.style.color = 'var(--text)'}
            onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
          >
            <span>←</span> Cancel
          </button>

          <h1 className="text-3xl font-bold mb-8 max-sm:mb-0 max-sm:text-xl" style={{ color: 'var(--text)' }}>Edit Poll</h1>

          <FitPages label="Edit" show={show} className="space-y-6">
            <div className="rounded-2xl shadow-lg p-8 max-sm:p-4 max-sm:shadow" style={{ backgroundColor: 'var(--surface)' }}>
              <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text)' }}>Poll Title</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-4 py-3 rounded-xl focus:outline-none focus:ring-2"
                style={{ borderColor: 'var(--border)', borderWidth: '1px', borderStyle: 'solid', backgroundColor: 'var(--bg)', color: 'var(--text)' }}
              />
            </div>

            {editQuestions.map((question, qIndex) => (
              <div key={qIndex} className="rounded-2xl shadow-lg p-6 max-sm:p-4 max-sm:shadow" style={{ backgroundColor: 'var(--surface)' }}>
                <span className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>Question {qIndex + 1}</span>
                <input
                  type="text"
                  value={question.text}
                  onChange={(e) => updateEditQuestion(qIndex, e.target.value)}
                  className="w-full px-4 py-3 rounded-xl focus:outline-none focus:ring-2 mt-2 mb-4 max-sm:mb-2 max-sm:py-2"
                  style={{ borderColor: 'var(--border)', borderWidth: '1px', borderStyle: 'solid', backgroundColor: 'var(--bg)', color: 'var(--text)' }}
                />
                <div className={`space-y-2 ${question.options.length > 4 ? 'max-sm:grid max-sm:grid-cols-2 max-sm:gap-2 max-sm:space-y-0' : ''}`}>
                  {question.options.map((option, oIndex) => (
                    <div key={oIndex} className="flex gap-2">
                      <input
                        type="text"
                        value={option}
                        onChange={(e) => updateEditOption(qIndex, oIndex, e.target.value)}
                        className="flex-1 min-w-0 px-4 py-2 rounded-xl focus:outline-none focus:ring-2"
                        style={{ borderColor: 'var(--border)', borderWidth: '1px', borderStyle: 'solid', backgroundColor: 'var(--bg)', color: 'var(--text)' }}
                      />
                      {question.options.length > 2 && (
                        <button type="button" onClick={() => removeEditOption(qIndex, oIndex)} style={{ color: 'var(--text-muted)' }}
                          onMouseEnter={(e) => e.currentTarget.style.color = 'var(--error)'}
                          onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
                        >×</button>
                      )}
                    </div>
                  ))}
                </div>
                {question.options.length < 10 && (
                  <button type="button" onClick={() => addEditOption(qIndex)} className="mt-2 text-sm" style={{ color: 'var(--primary)' }}
                    onMouseEnter={(e) => e.currentTarget.style.color = 'var(--primary-hover)'}
                    onMouseLeave={(e) => e.currentTarget.style.color = 'var(--primary)'}
                  >+ Add option</button>
                )}
              </div>
            ))}

            </FitPages>

            {editError && <p role="alert" className="sm:mt-6" style={{ color: 'var(--error)', textAlign: 'center' }}>{editError}</p>}

            <button
              onClick={saveEdits}
              disabled={isSaving}
              className="w-full shrink-0 py-4 px-6 font-semibold rounded-xl transition-colors max-sm:py-3 sm:mt-6"
              style={{ backgroundColor: 'var(--primary)', color: 'white' }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--primary-hover)'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'var(--primary)'}
            >
              Save Changes
            </button>
        </div>
      </div>
    )
  }

  return (
    <div className={`min-h-screen py-12 px-4 ${screen}`} style={{ backgroundColor: 'var(--bg)' }}>
      <div className={`max-w-2xl mx-auto ${column}`}>
        <button onClick={() => router.push('/')} className="mb-8 flex items-center gap-2 max-sm:mb-0 max-sm:min-h-10 max-sm:self-start" style={{ color: 'var(--text-muted)' }}
          onMouseEnter={(e) => e.currentTarget.style.color = 'var(--text)'}
          onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
        >
          <span>←</span> Back to Home
        </button>

        {error && <p role="alert" className="mb-6 text-center max-sm:mb-0" style={{ color: 'var(--error)' }}>{error}</p>}

        <FitPages label="Poll" className="space-y-6">
        {/* Header */}
        <div className="rounded-2xl shadow-lg p-6 sm:p-8 max-sm:p-4 max-sm:shadow" style={{ backgroundColor: 'var(--surface)' }}>
          <div className="flex items-center justify-between mb-3 min-h-10"><Status poll={poll} /><Countdown poll={poll} /></div>
          <h1 className="text-2xl font-bold mb-4 break-words max-sm:mb-2 max-sm:text-lg" style={{ color: 'var(--text)' }}>{poll.title}</h1>

          <div className="rounded-xl p-6 text-center mb-6 max-sm:mb-3 max-sm:p-3" style={{ backgroundColor: 'var(--bg)' }}>
            <p className="text-sm mb-2" style={{ color: 'var(--text-muted)' }}>Poll code</p>
            <p className="text-4xl font-mono font-bold tracking-wider" style={{ color: 'var(--primary)' }}>{poll.code}</p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => setShowShareModal(true)}
              className="flex-1 py-3 font-semibold rounded-xl transition-colors"
              style={{ backgroundColor: 'var(--primary)', color: 'white' }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--primary-hover)'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'var(--primary)'}
            >
              Share Poll
            </button>
            {poll.isActive && poll.totalVotes === 0 && (
              <button
                onClick={startEditing}
                className="px-6 py-3 font-medium rounded-xl transition-colors"
                style={{ borderColor: 'var(--border)', borderWidth: '1px', borderStyle: 'solid', color: 'var(--text)' }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--bg)'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'var(--surface)'}
              >
                Edit
              </button>
            )}
          </div>
        </div>

        {resultCards(poll, poll.voters)}

        {/* Footer */}
        <div className="rounded-2xl shadow-lg p-8 max-sm:p-4 max-sm:shadow" style={{ backgroundColor: 'var(--surface)' }}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Total votes</p>
              <p className="text-3xl font-bold" style={{ color: 'var(--primary)' }}>{poll.totalVotes}</p>
            </div>
            {poll.isActive && (
              <button onClick={handleClose} className="px-6 py-3 font-medium rounded-xl"
                style={{ borderColor: 'var(--error)', borderWidth: '1px', borderStyle: 'solid', color: 'var(--error)' }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--error)'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                Close Poll
              </button>
            )}
          </div>
          {!poll.isActive && <p className="text-center mt-4" style={{ color: 'var(--text-muted)' }}>This poll is closed</p>}
        </div>
        </FitPages>

        {/* Share Modal */}
        {showShareModal && (
          <div className="fixed inset-0 flex items-center justify-center p-4 z-50" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
            <div className="rounded-2xl shadow-lg p-8 max-sm:p-5 max-w-md w-full" style={{ backgroundColor: 'var(--surface)' }}>
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Share Your Poll</h2>
                <button aria-label="Close" className="min-h-10 min-w-10 text-xl" onClick={() => setShowShareModal(false)} style={{ color: 'var(--text-muted)' }}
                  onMouseEnter={(e) => e.currentTarget.style.color = 'var(--text)'}
                  onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
                >×</button>
              </div>

              <div className="space-y-4">
                {links.map(link => (
                  <div key={link.id}>
                    <label htmlFor={`link-${link.id}`} className="block text-sm font-medium mb-2" style={{ color: 'var(--text)' }}>{link.label}</label>
                    <div className="flex gap-2">
                      <input id={`link-${link.id}`} value={link.url} readOnly className="flex-1 min-w-0 px-4 py-3 rounded-xl border text-sm font-mono" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)', color: 'var(--text)' }} />
                      <button onClick={() => copyToClipboard(link.url, link.id)} className="px-4 py-3 font-semibold rounded-xl" style={{ backgroundColor: 'var(--primary)', color: 'white' }}>
                        {copied === link.id ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

export default function HostPage() {
  return <Suspense fallback={<Loading />}><HostContent /></Suspense>
}
