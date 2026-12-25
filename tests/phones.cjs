// Several phones voting in one poll, against a running site: BASE=http://127.0.0.1:4190 node tests/phones.cjs
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:4190', SHOTS = process.env.SHOTS, VOTERS = Number(process.env.VOTERS || 6)
let n = 0, bad = 0
const ok = (what, pass, detail = '') => { n++; if (!pass) bad++; console.log((pass ? 'PASS ' : 'FAIL ') + what + (detail !== '' ? ' | ' + String(detail).replace(/\s+/g, ' ').slice(0, 160) : '')) }
;(async () => {
  const browser = await chromium.launch(), errors = []
  const phone = async (size = { width: 375, height: 812 }) => {
    const context = await browser.newContext({ viewport: size, permissions: ['clipboard-read', 'clipboard-write'] })
    const page = await context.newPage()
    page.setDefaultTimeout(9000); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept())
    return page
  }
  const text = p => p.locator('body').innerText()
  const has = async (p, re, ms = 9000) => { for (let i = 0; i < ms / 100; i++) { if (re.test(await text(p))) return true; await p.waitForTimeout(100) } return false }
  const fits = async (p, name) => { const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); ok(`${name} fits the phone`, w[0] <= w[1], w); if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) }
  const make = async (host, title, { anonymous, minutes } = {}) => {
    await host.goto(BASE + '/create')
    await host.getByPlaceholder('What is this poll about?').fill(title)
    await host.getByPlaceholder('Enter your question').fill('Où déjeuner? 🍛')
    await host.getByLabel('Question 1, option 1').fill('Jollof rice'); await host.getByLabel('Question 1, option 2').fill('Pounded yam')
    await host.getByRole('button', { name: '+ Add another question' }).click()
    await host.getByPlaceholder('Enter your question').nth(1).fill('What time?')
    await host.getByLabel('Question 2, option 1').fill('12:00'); await host.getByLabel('Question 2, option 2').fill('13:00')
    await host.getByRole('button', { name: minutes ? `${minutes} min` : 'No limit', exact: true }).click()
    if (anonymous) await host.getByLabel(/anonymous/).check()
    await host.getByRole('button', { name: 'Create Poll' }).click(); await host.waitForURL(/host\?id=/)
    await has(host, /Poll code/)
    return new URL(host.url()).searchParams.get('id')
  }
  const join = async (p, code, name) => { await p.goto(`${BASE}/vote?id=${code}`); if (name) { await p.getByLabel('Your Name').fill(name); await p.getByRole('button', { name: 'Join Poll' }).click() } }
  let step = ''
  try {
    step = 'create'
    const host = await phone()
    await host.goto(BASE); await fits(host, 'home')
    await host.goto(BASE + '/create'); await host.getByRole('button', { name: 'Create Poll' }).click()
    ok('empty poll says what is missing', await has(host, /Give the poll a title/))
    const code = await make(host, 'Team lunch'); await fits(host, 'host')
    ok('host sees a short code', /^[A-Z2-9]{6}$/.test(code), code)
    step = 'edit'
    await host.getByRole('button', { name: 'Edit' }).click(); await host.locator('input').first().fill('Team lunch Friday'); await fits(host, 'edit'); await host.getByRole('button', { name: 'Save Changes' }).click()
    ok('host edits before anyone votes', await has(host, /Team lunch Friday/))
    step = 'share'
    await host.getByRole('button', { name: 'Share Poll' }).click(); await fits(host, 'share')
    await host.getByRole('button', { name: 'Copy' }).first().click(); const copied = await host.evaluate(() => navigator.clipboard.readText())
    ok('voting link is short and copies', copied === `${BASE}/vote?id=${code}`, copied); await host.getByRole('button', { name: '×' }).click()
    step = 'vote'
    const screen = await phone({ width: 1280, height: 720 }); await screen.goto(`${BASE}/results?id=${code}`); await has(screen, /votes so far/)
    const voters = await Promise.all(Array.from({ length: VOTERS }, () => phone()))
    await Promise.all(voters.map((p, i) => join(p, code, `Guest ${i + 1}`))); await fits(voters[0], 'vote')
    await Promise.all(voters.map((p, i) => p.getByRole('button', { name: i % 3 ? 'Jollof rice' : 'Pounded yam' }).click()))
    if (SHOTS) await voters[0].screenshot({ path: `${SHOTS}/picked.png` })
    const start = Date.now(); await Promise.all(voters.map(p => p.getByRole('button', { name: 'Next Question' }).click()))
    ok(`${VOTERS} phones voting together all land on the big screen`, await has(screen, new RegExp(`\\b${VOTERS}\\s+votes so far`)), `${Date.now() - start} ms`)
    const yam = Math.ceil(VOTERS / 3); ok('the split is right', new RegExp(`Jollof rice\\s+${VOTERS - yam} \\(`).test(await text(screen)) && new RegExp(`Pounded yam\\s+${yam} \\(`).test(await text(screen)))
    ok('host sees who voted', await has(host, /Guest 2/)); ok('names stay off the public results', !/Guest \d/.test(await text(screen)))
    ok('host can no longer edit', await host.getByRole('button', { name: 'Edit' }).count() === 0)
    step = 'refresh'
    await voters[0].reload(); await voters[0].getByLabel('Your Name').fill('Guest 1'); await voters[0].getByRole('button', { name: 'Join Poll' }).click()
    ok('refresh carries on at question 2', await has(voters[0], /Question 2 of 2/))
    await voters[0].getByRole('button', { name: '12:00' }).click(); await voters[0].getByRole('button', { name: 'Finish Voting' }).click(); ok('voter is thanked', await has(voters[0], /Vote Submitted/)); await fits(voters[0], 'done')
    await voters[0].goto(`${BASE}/vote?id=${code}`); ok('same phone cannot vote twice', await has(voters[0], /Vote Submitted/))
    step = 'join by code'
    const guest = await phone(); await guest.goto(BASE); await guest.getByLabel('Poll code').fill(code.toLowerCase()); await guest.getByRole('button', { name: 'Join' }).click(); ok('join by typing the code', await has(guest, /Team lunch Friday/))
    await guest.goto(`${BASE}/host?id=${code}`); ok('a guest cannot open the host page', await has(guest, /Host link needed/))
    step = 'anonymous'
    const secret = await make(host, 'Secret'  , { anonymous: true }); await join(guest, secret); ok('anonymous poll asks no name', await has(guest, /Your vote is anonymous/))
    step = 'close'
    await host.goto(BASE); await host.getByRole('button', { name: /Team lunch Friday/ }).click(); await has(host, /Close Poll/); await host.getByRole('button', { name: 'Close Poll' }).click(); ok('host closes the poll', await has(host, /This poll is closed/))
    const late = await phone(); await late.goto(`${BASE}/vote?id=${code}`); ok('late voter is told it is closed', await has(late, /Voting Closed/)); ok('open voters are told at once', await has(voters[1], /Voting Closed/)); await fits(late, 'closed')
    step = 'bad links'
    await late.goto(BASE + '/vote?id=NOPE22'); ok('wrong code is explained', await has(late, /Poll not found/)); await late.goto(BASE + '/vote?p=abc'); ok('old link is explained', await has(late, /out of date/))
    step = 'timer'
    if (process.env.TIMER) { const timed = await make(host, 'Quick', { minutes: 1 }); await join(guest, timed, 'Late'); ok('countdown shows', await has(guest, /0:[0-5]\d/)); ok('poll closes itself after a minute', await has(guest, /Voting Closed/, 75000)) }
  } catch (e) { ok('stopped at ' + step, false, e.message) }
  ok('no page errors', errors.length === 0, errors.slice(0, 2)); console.log(`${n - bad}/${n}`); await browser.close(); process.exit(bad ? 1 : 0)
})()
