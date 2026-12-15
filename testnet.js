// Classic script for file:// and CommonJS for the Node adapter.
const Testnet = (() => {
  const networkPassphrase = 'Test SDF Network ; September 2015'
  const key = 'rr.ecology204'
  const utf8 = s => new TextEncoder().encode(s)
  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')

  function publicKey(account) {
    if (typeof account !== 'string' || !/^G[A-Z2-7]{55}$/.test(account))
      throw Error('Expected a public Stellar G address')
    const bytes = []
    let bits = 0, buffer = 0
    for (const c of account) {
      buffer = (buffer << 5) | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c)
      bits += 5
      if (bits >= 8) {
        bits -= 8
        bytes.push((buffer >>> bits) & 255)
      }
    }
    // StrKey ACCOUNT_ID, CRC16-XModem stored little endian.
    let crc = 0
    for (const byte of bytes.slice(0, 33)) {
      crc ^= byte << 8
      for (let i = 0; i < 8; i++)
        crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 65535
    }
    if (bytes[0] !== 48 || crc !== bytes[33] + 256 * bytes[34])
      throw Error('Invalid public address checksum')
    return bytes.slice(1, 33)
  }

  function valueBytes(value) {
    if (value === 'recalled') return utf8(value)
    if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value))
      throw Error('Expected recalled or a lowercase SHA 256 digest')
    return Uint8Array.from(value.match(/../g), pair => parseInt(pair, 16))
  }

  function snapshot(account, sequence, value) {
    publicKey(account)
    if (typeof sequence !== 'string' || !/^(0|[1-9]\d{0,18})$/.test(sequence) ||
        BigInt(sequence) > 0x7fffffffffffffffn) throw Error('Invalid sequence')
    valueBytes(value)
    return Object.freeze({networkPassphrase, account, sequence, value})
  }

  function advance(current, expected, next) {
    if (current.networkPassphrase !== networkPassphrase || expected.networkPassphrase !== networkPassphrase)
      throw Error('Testnet only')
    snapshot(current.account, current.sequence, current.value)
    if (expected.account !== current.account || expected.sequence !== current.sequence ||
        expected.value !== current.value) throw Error('Conflict. Refresh the office snapshot.')
    if ((current.value === 'recalled') === (next === 'recalled'))
      throw Error('Recall before replacing a digest, publish only after recall')
    return snapshot(current.account, String(BigInt(current.sequence) + 1n), next)
  }

  async function buildUnsignedTestnet(current, expected, next) {
    const after = advance(current, expected, next)
    const expires = Math.floor(Date.now() / 1000) + 300
    const word = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
    const wide = n => [...word(Number(n >> 32n)), ...word(Number(n & 0xffffffffn))]
    const opaque = bytes => [...word(bytes.length), ...bytes, ...Array((-bytes.length) & 3).fill(0)]
    const tx = [
      ...word(0), ...publicKey(after.account), ...word(100), ...wide(BigInt(after.sequence)),
      ...word(1), ...wide(0n), ...wide(BigInt(expires)), // PRECOND_TIME
      ...word(0), ...word(1), // MEMO_NONE, one operation
      ...word(0), ...word(10), // inherit source, MANAGE_DATA
      ...opaque(utf8(key)), ...word(1), ...opaque(valueBytes(next)),
      ...word(0) // transaction extension
    ]
    const tagged = [...word(2), ...tx] // ENVELOPE_TYPE_TX
    const sha = async bytes => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    const networkID = await sha(utf8(networkPassphrase))
    return Object.freeze({
      networkPassphrase, account: after.account, sequence: after.sequence, key, next, expires,
      signingHashHex: hex(await sha(Uint8Array.from([...networkID, ...tagged]))),
      unsignedXdr: btoa(String.fromCharCode(...tagged, ...word(0))) // zero signatures
    })
  }

  return {snapshot, advance, buildUnsignedTestnet}
})()
if (typeof module !== 'undefined') module.exports = Testnet

// Separate fictional office for the optional cross-tab exercise.
function setupTestnetDemo(records, get) {
  const name = 'rr.ecology204.simulation.v1'
  const initial = Testnet.snapshot('GAAACAQDAQCQMBYIBEFAWDANBYHRAEISCMKBKFQXDAMRUGY4DUPB7JZX', '42', 'recalled')
  const read = () => JSON.parse(localStorage.getItem(name)) ?? initial
  let draft, generation = 0
  const report = message => { get('simulation').textContent = message }
  function clear() {
    generation++
    draft = null
    get('simulate').disabled = true
    get('envelope').textContent = ''
  }
  async function prepare() {
    clear()
    const token = generation
    const choice = get('proposal').value
    try {
      let expected, shared = Boolean(navigator.locks)
      try { expected = read() } catch (error) {
        if (error.name !== 'SecurityError') throw error
        shared = false
        expected = initial
      }
      if (expected.account !== initial.account) throw Error('Unexpected simulation account')
      const next = choice === 'recall' ? 'recalled' : records[Number(choice)].digest
      if (expected.value !== 'recalled' && choice !== 'recall')
        throw Error('This simulation already has a mark. Choose Recall to try again.')
      const envelope = await Testnet.buildUnsignedTestnet(expected, expected, next)
      if (token !== generation) return
      draft = {expected, next}
      get('envelope').textContent = JSON.stringify(envelope, null, 2)
      get('simulate').disabled = !shared
      report('Unsigned preview from sequence ' + expected.sequence +
        (shared ? '. No change applied.' : '. Preview only. Sharing requires storage and Web Locks.'))
    } catch (error) { report(error.message) }
  }
  get('proposal').onchange = () => { clear(); report('') }
  get('prepare').onclick = prepare
  get('simulate').onclick = async () => {
    const pending = draft
    clear()
    try {
      await navigator.locks.request(name, () => {
        const updated = Testnet.advance(read(), pending.expected, pending.next)
        localStorage.setItem(name, JSON.stringify(updated))
        report('Local simulation only · sequence ' + updated.sequence +
          (updated.value === 'recalled' ? ' · recalled. Choose a mark.' : ' · mark ' +
            records.find(r => r.digest === updated.value).data.mark + '. Choose Recall to try again.'))
      })
    } catch (error) { report(error.message) }
  }
}
