/// <reference types="vite/client" />
import { convexTest } from 'convex-test'
import { afterEach, expect, test, vi } from 'vitest'
import { api } from '../convex/_generated/api'
import schema from '../convex/schema'

const modules = import.meta.glob('../convex/**/*.ts')
const draft = [{ text: 'Lunch?', options: ['Rice', 'Yam'] }, { text: 'Time?', options: ['12', '1'] }]
const who = (n: number) => `voter-${n}`.padEnd(20, 'x')

async function setup(options: { isAnonymous?: boolean; minutes?: number | null } = {}) {
  const t = convexTest(schema, modules)
  const made = await t.mutation(api.polls.create, { title: ' Team lunch ', questions: draft, isAnonymous: false, minutes: null, ...options })
  const poll = (await t.query(api.polls.get, { code: made.code }))!
  const vote = (n: number, option: number, question = 0) =>
    t.mutation(api.polls.vote, { code: made.code, questionId: poll.questions[question].id, option, voterId: who(n), name: `Voter ${n}` })
  return { t, ...made, poll, vote, now: async () => (await t.query(api.polls.get, { code: made.code }))! }
}
afterEach(() => vi.useRealTimers())

test('votes from different phones add up in one place', async () => {
  const { vote, now } = await setup()
  await Promise.all(Array.from({ length: 40 }, (_, n) => vote(n, n % 4 === 0 ? 1 : 0)))
  expect((await now()).questions[0].counts).toEqual([30, 10])
})

test('one phone counts once per question, and the first answer stands', async () => {
  const { t, code, vote, now } = await setup()
  await vote(1, 0); await vote(1, 1); await vote(1, 1, 1)
  expect((await now()).questions.map(q => q.counts)).toEqual([[1, 0], [0, 1]])
  expect(await t.query(api.polls.answered, { code, voterId: who(1) })).toHaveLength(2)
})

test('the host key and voter names never reach the public results', async () => {
  const { t, code, hostKey, vote, now } = await setup()
  await vote(1, 0)
  const shown = JSON.stringify(await now())
  expect(shown).not.toContain(hostKey)
  expect(shown).not.toContain('Voter 1')
  expect(await t.query(api.polls.host, { code, hostKey: 'wrong' })).toBeNull()
  expect((await t.query(api.polls.host, { code, hostKey }))!.voters).toMatchObject([{ name: 'Voter 1', option: 0 }])
})

test('an anonymous poll never stores the name', async () => {
  const { t, vote } = await setup({ isAnonymous: true })
  await vote(1, 0)
  expect(JSON.stringify(await t.run(ctx => ctx.db.query('votes').collect()))).not.toContain('Voter 1')
})

test('only the host can close or edit, and not edit after a vote', async () => {
  const { t, code, hostKey, vote } = await setup()
  await expect(t.mutation(api.polls.close, { code, hostKey: 'wrong' })).rejects.toThrow('Only the person')
  await t.mutation(api.polls.edit, { code, hostKey, title: 'New', questions: draft })
  await expect(vote(1, 0)).rejects.toThrow('The host changed this poll')
  const fresh = (await t.query(api.polls.get, { code }))!
  await t.mutation(api.polls.vote, { code, questionId: fresh.questions[0].id, option: 0, voterId: who(1), name: 'A' })
  await expect(t.mutation(api.polls.edit, { code, hostKey, title: 'Again', questions: draft })).rejects.toThrow('People have voted')
  await t.mutation(api.polls.close, { code, hostKey })
  await expect(vote(2, 0)).rejects.toThrow('Voting has closed')
})

test('a timed poll closes itself', async () => {
  vi.useFakeTimers()
  const { t, vote, now } = await setup({ minutes: 1 })
  await vote(1, 0)
  vi.advanceTimersByTime(60_001)
  await t.finishInProgressScheduledFunctions()
  expect((await now()).isActive).toBe(false)
  await expect(vote(2, 0)).rejects.toThrow('Voting has closed')
})

test('bad polls and bad votes are refused', async () => {
  const { t, vote } = await setup()
  const make = (questions: typeof draft) => t.mutation(api.polls.create, { title: 'x', questions, isAnonymous: false, minutes: null })
  await expect(make([{ text: 'a', options: ['Yes', 'yes'] }])).rejects.toThrow('same option twice')
  await expect(make([{ text: 'a', options: ['Yes', ' '] }])).rejects.toThrow('2 to 10')
  await expect(vote(1, 5)).rejects.toThrow('Pick one')
})
