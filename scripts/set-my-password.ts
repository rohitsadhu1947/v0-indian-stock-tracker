/**
 * Set a new password on one account. You type the password at a hidden
 * prompt, so it is never shown on screen, saved in shell history or pasted
 * anywhere.
 *
 *   npx tsx scripts/set-my-password.ts
 *
 * It lists the accounts, asks which one, then asks for the new password
 * twice. Only the password of that account changes. Needs DATABASE_URL in
 * .env.local.
 */
import dotenv from 'dotenv'
import { resolve } from 'path'
import readline from 'readline'
dotenv.config({ path: resolve(process.cwd(), '.env.local') })
dotenv.config({ path: resolve(process.cwd(), '.env') })

// One prompt reader for the whole run. While `hidden` is on, typed characters are not shown.
let hidden = false
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY })
const write = (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput.bind(rl)
;(rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = (text: string) => { if (!hidden) write(text) }
const waiting: Array<(line: string) => void> = []
const lines: string[] = []
rl.on('line', line => { const next = waiting.shift(); if (next) next(line); else lines.push(line) })
rl.on('close', () => { for (const next of waiting.splice(0)) next('') })

async function ask(question: string, hide = false): Promise<string> {
  process.stdout.write(question)
  hidden = hide
  const answer = lines.length ? lines.shift()! : await new Promise<string>(done => waiting.push(done))
  hidden = false
  if (hide) process.stdout.write('\n')
  return hide ? answer : answer.trim()
}

async function main() {
  const { db } = await import('../db')
  const { users } = await import('../db/schema')
  const { asc } = await import('drizzle-orm')
  const { setUserPassword } = await import('../lib/multi-user-auth')

  const all = await db.select({ id: users.id, email: users.email, role: users.role, status: users.status }).from(users).orderBy(asc(users.id))
  console.log('\nAccounts:')
  for (const u of all) console.log(`  ${u.id}  ${u.email}  (${u.role}, ${u.status})`)

  const id = Number(await ask('\nNumber of the account to change: '))
  const user = all.find(u => u.id === id)
  if (!user) { console.error('No account with that number. Nothing changed.'); process.exit(1) }

  const first = await ask(`New password for ${user.email}: `, true)
  const second = await ask('Type it again: ', true)
  if (first !== second) { console.error('The two did not match. Nothing changed.'); process.exit(1) }

  const result = await setUserPassword(user.id, first)
  if (!result.success) { console.error(`Not changed: ${result.error}`); process.exit(1) }
  console.log(`\nDone. Sign in with ${user.email} and the new password.\n`)
  process.exit(0)
}

main().catch(error => { console.error(error.message); process.exit(1) })
