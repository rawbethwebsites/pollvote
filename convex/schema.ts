import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export const question = v.object({ id: v.string(), text: v.string(), options: v.array(v.string()) })

export default defineSchema({
  polls: defineTable({
    code: v.string(),
    hostKey: v.string(), // secret: never returned by a public query
    title: v.string(),
    questions: v.array(question),
    isAnonymous: v.boolean(),
    endsAt: v.union(v.number(), v.null()),
    closed: v.boolean(),
  }).index('by_code', ['code']),
  votes: defineTable({
    pollId: v.id('polls'),
    questionId: v.string(),
    option: v.number(),
    voterId: v.string(),
    name: v.optional(v.string()), // left out when the poll is anonymous
  })
    .index('by_poll_voter_question', ['pollId', 'voterId', 'questionId'])
    .index('by_poll', ['pollId']),
  // Votes are counted in a few shards so a whole room can vote in the same second.
  tallies: defineTable({
    pollId: v.id('polls'),
    shard: v.number(),
    counts: v.record(v.string(), v.number()), // "questionId:option" -> votes
  }).index('by_poll_shard', ['pollId', 'shard']),
})
