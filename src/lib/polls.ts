import type { FunctionReturnType } from 'convex/server'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'

export type Poll = NonNullable<FunctionReturnType<typeof api.polls.get>>
export type DraftQuestion = { text: string; options: string[] }
export type HostPoll = { code: string; hostKey: string; title: string }

const HOST_POLLS_KEY = 'pollvote_host_polls_v2'
const VOTER_KEY = 'pollvote_voter'

export const voteUrl = (code: string) => `${window.location.origin}/vote?id=${code}`
export const resultsUrl = (code: string) => `${window.location.origin}/results?id=${code}`
// The key sits after the #, which browsers never send to a server.
export const hostPath = (poll: { code: string; hostKey: string }) => `/host?id=${poll.code}#${poll.hostKey}`

export function getHostPolls(): HostPoll[] {
  try {
    return JSON.parse(localStorage.getItem(HOST_POLLS_KEY) || '[]')
  } catch {
    return []
  }
}

export function saveHostPoll(poll: HostPoll) {
  try {
    localStorage.setItem(HOST_POLLS_KEY, JSON.stringify([poll, ...getHostPolls().filter(p => p.code !== poll.code)].slice(0, 50)))
  } catch {
    // private browsing: the host link still works
  }
}

let memoryVoter = ''
export function voterId(): string {
  try {
    const saved = localStorage.getItem(VOTER_KEY)
    if (saved) return saved
  } catch {}
  memoryVoter ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
  try { localStorage.setItem(VOTER_KEY, memoryVoter) } catch {}
  return memoryVoter
}

export const errorText = (error: unknown) =>
  error instanceof ConvexError ? String(error.data) : 'That did not go through. Check your connection and try again.'

/** First thing wrong with a poll being written, or '' when it is ready. */
export function draftProblem(title: string, questions: DraftQuestion[]): string {
  if (!title.trim()) return 'Give the poll a title.'
  for (const [i, q] of questions.entries()) {
    const options = q.options.map(o => o.trim().toLowerCase()).filter(Boolean)
    if (!q.text.trim()) return `Question ${i + 1} is empty.`
    if (options.length < 2) return `Question ${i + 1} needs at least 2 options.`
    if (new Set(options).size !== options.length) return `Question ${i + 1} has the same option twice.`
  }
  return ''
}
