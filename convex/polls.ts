import { ConvexError, v } from 'convex/values'
import { internal } from './_generated/api'
import type { Doc } from './_generated/dataModel'
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'

const SHARDS = 16
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O, 1/I/L: people read codes off a screen
const DURATIONS = [1, 2, 5, 10, 15]
const draft = v.array(v.object({ text: v.string(), options: v.array(v.string()) }))

const random = (length: number) => Array.from({ length }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('')

function clean(title: string, questions: { text: string; options: string[] }[]) {
  const name = title.trim()
  if (!name) throw new ConvexError('Give the poll a title.')
  if (name.length > 200) throw new ConvexError('The title is too long.')
  if (!questions.length || questions.length > 30) throw new ConvexError('A poll needs 1 to 30 questions.')
  return {
    title: name,
    questions: questions.map((q, i) => {
      const text = q.text.trim()
      const options = q.options.map(o => o.trim()).filter(Boolean)
      if (!text) throw new ConvexError(`Question ${i + 1} is empty.`)
      if (options.length < 2 || options.length > 10) throw new ConvexError(`Question ${i + 1} needs 2 to 10 options.`)
      if (text.length > 300 || options.some(o => o.length > 200)) throw new ConvexError(`Question ${i + 1} is too long.`)
      if (new Set(options.map(o => o.toLowerCase())).size !== options.length) throw new ConvexError(`Question ${i + 1} has the same option twice.`)
      return { id: random(6), text, options }
    }),
  }
}

const byCode = (ctx: QueryCtx, code: string) =>
  ctx.db.query('polls').withIndex('by_code', q => q.eq('code', code.trim().toUpperCase())).unique()

async function asHost(ctx: QueryCtx, code: string, hostKey: string) {
  const poll = await byCode(ctx, code)
  if (!poll || poll.hostKey !== hostKey) throw new ConvexError('Only the person who made this poll can do that.')
  return poll
}

async function view(ctx: QueryCtx, poll: Doc<'polls'>) {
  const shards = await ctx.db.query('tallies').withIndex('by_poll_shard', q => q.eq('pollId', poll._id)).collect()
  const count = (key: string) => shards.reduce((sum, s) => sum + (s.counts[key] ?? 0), 0)
  const questions = poll.questions.map(q => {
    const counts = q.options.map((_, i) => count(`${q.id}:${i}`))
    return { ...q, counts, total: counts.reduce((a, b) => a + b, 0) }
  })
  return {
    code: poll.code, title: poll.title, isAnonymous: poll.isAnonymous, endsAt: poll.endsAt, isActive: !poll.closed,
    questions, totalVotes: questions.reduce((sum, q) => sum + q.total, 0),
  }
}

export const create = mutation({
  args: { title: v.string(), questions: draft, isAnonymous: v.boolean(), minutes: v.union(v.number(), v.null()) },
  handler: async (ctx, args) => {
    const poll = clean(args.title, args.questions)
    if (args.minutes !== null && !DURATIONS.includes(args.minutes)) throw new ConvexError('Pick one of the listed durations.')
    let code = random(6)
    while (await byCode(ctx, code)) code = random(6)
    const hostKey = random(32)
    const endsAt = args.minutes === null ? null : Date.now() + args.minutes * 60_000
    const pollId = await ctx.db.insert('polls', { ...poll, code, hostKey, isAnonymous: args.isAnonymous, endsAt, closed: false })
    if (endsAt) await ctx.scheduler.runAt(endsAt, internal.polls.expire, { pollId })
    return { code, hostKey }
  },
})

export const get = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const poll = await byCode(ctx, code)
    return poll && view(ctx, poll)
  },
})

/** The host's page: results plus who voted for what, unless the poll is anonymous. */
export const host = query({
  args: { code: v.string(), hostKey: v.string() },
  handler: async (ctx, { code, hostKey }) => {
    const poll = await byCode(ctx, code)
    if (!poll || poll.hostKey !== hostKey) return null
    const votes = poll.isAnonymous ? [] : await ctx.db.query('votes').withIndex('by_poll', q => q.eq('pollId', poll._id)).take(1000)
    return { ...(await view(ctx, poll)), voters: votes.map(x => ({ questionId: x.questionId, option: x.option, name: x.name ?? 'Guest' })) }
  },
})

/** Which questions this phone has already answered, so a refresh carries on where it stopped. */
export const answered = query({
  args: { code: v.string(), voterId: v.string() },
  handler: async (ctx, { code, voterId }) => {
    const poll = await byCode(ctx, code)
    if (!poll) return []
    const mine = await ctx.db.query('votes').withIndex('by_poll_voter_question', q => q.eq('pollId', poll._id).eq('voterId', voterId)).collect()
    return mine.map(x => x.questionId)
  },
})

async function addToTally(ctx: MutationCtx, poll: Doc<'polls'>, key: string) {
  const shard = Math.floor(Math.random() * SHARDS)
  const row = await ctx.db.query('tallies').withIndex('by_poll_shard', q => q.eq('pollId', poll._id).eq('shard', shard)).unique()
  if (row) await ctx.db.patch(row._id, { counts: { ...row.counts, [key]: (row.counts[key] ?? 0) + 1 } })
  else await ctx.db.insert('tallies', { pollId: poll._id, shard, counts: { [key]: 1 } })
}

export const vote = mutation({
  args: { code: v.string(), questionId: v.string(), option: v.number(), voterId: v.string(), name: v.string() },
  handler: async (ctx, args) => {
    const poll = await byCode(ctx, args.code)
    if (!poll) throw new ConvexError('This poll does not exist.')
    if (poll.closed || (poll.endsAt && poll.endsAt <= Date.now())) throw new ConvexError('Voting has closed.')
    const question = poll.questions.find(q => q.id === args.questionId)
    if (!question) throw new ConvexError('The host changed this poll. Pick your answer again.')
    if (!question.options[args.option]) throw new ConvexError('Pick one of the options.')
    if (args.voterId.length < 16 || args.voterId.length > 64) throw new ConvexError('Refresh the page and try again.')
    const name = args.name.trim().slice(0, 60)
    if (!poll.isAnonymous && !name) throw new ConvexError('Enter your name first.')
    const before = await ctx.db.query('votes').withIndex('by_poll_voter_question', q => q.eq('pollId', poll._id).eq('voterId', args.voterId).eq('questionId', question.id)).unique()
    if (before) return // sent twice: the first answer counts
    await ctx.db.insert('votes', { pollId: poll._id, questionId: question.id, option: args.option, voterId: args.voterId, ...(poll.isAnonymous ? {} : { name }) })
    await addToTally(ctx, poll, `${question.id}:${args.option}`)
  },
})

export const edit = mutation({
  args: { code: v.string(), hostKey: v.string(), title: v.string(), questions: draft },
  handler: async (ctx, args) => {
    const poll = await asHost(ctx, args.code, args.hostKey)
    if (await ctx.db.query('votes').withIndex('by_poll', q => q.eq('pollId', poll._id)).first()) throw new ConvexError('People have voted, so the questions can no longer change.')
    await ctx.db.patch(poll._id, clean(args.title, args.questions))
  },
})

export const close = mutation({
  args: { code: v.string(), hostKey: v.string() },
  handler: async (ctx, args) => {
    const poll = await asHost(ctx, args.code, args.hostKey)
    await ctx.db.patch(poll._id, { closed: true })
  },
})

export const expire = internalMutation({
  args: { pollId: v.id('polls') },
  handler: async (ctx, { pollId }) => {
    if (await ctx.db.get(pollId)) await ctx.db.patch(pollId, { closed: true })
  },
})
