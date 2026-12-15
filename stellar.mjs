// Node adapter. Only the optional Horizon reader performs a GET.
import Testnet from "./testnet.js"
export const {snapshot, advance, buildUnsignedTestnet} = Testnet
async function readOffice(account, request) {
  if (typeof account !== 'string' || !/^G[A-Z2-7]{55}$/.test(account)) throw Error('Invalid issuer')
  const response = await request('https://horizon-testnet.stellar.org/accounts/' + account, {
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000)
  })
  if (!response.ok) throw Error('Account unavailable')
  const body = await response.json()
  if (body.account_id !== account) throw Error('Unexpected issuer')
  const raw = body.data?.['rr.ecology204']
  if (raw === Buffer.from('recalled').toString('base64')) return {sequence: body.sequence, value: 'recalled'}
  if (typeof raw !== 'string') throw Error('Missing office record')
  const bytes = Buffer.from(raw, 'base64')
  if (bytes.length !== 32 || bytes.toString('base64') !== raw) throw Error('Invalid office record')
  return {sequence: body.sequence, value: bytes.toString('hex')}
}

export async function readTestnetSnapshot(account, request = fetch) {
  const {sequence, value} = await readOffice(account, request)
  return snapshot(account, sequence, value)
}

export async function compareTestnet(account, digest, request = fetch) {
  if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest)) throw Error('Invalid digest')
  const {value} = await readOffice(account, request)
  if (value === 'recalled') return value
  return value === digest ? 'digest matches' : 'digest differs'
}
