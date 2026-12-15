import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {runInNewContext} from 'node:vm'
import {snapshot, advance, buildUnsignedTestnet, readTestnetSnapshot} from '../stellar.mjs'

const account = 'GAAACAQDAQCQMBYIBEFAWDANBYHRAEISCMKBKFQXDAMRUGY4DUPB7JZX'
const sequence = '9007199254740993'
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const records = JSON.parse(html.split('const records=')[1].split('const $=')[0])
const [,a,b] = records.map(r => r.digest)
const start = snapshot(account, sequence, 'recalled')
const mock = async (url, options) => {
  assert.equal(url, 'https://horizon-testnet.stellar.org/accounts/' + account)
  assert.equal(options.method ?? 'GET', 'GET')
  return {ok:true, json:async () => ({account_id:account, sequence, data:{'rr.ecology204':'cmVjYWxsZWQ='}})}
}
assert.deepEqual(await readTestnetSnapshot(account, mock), start)
const winner = advance(start, start, a)
assert.equal(winner.sequence,'9007199254740994')
for (const [state,next] of [[start,a],[start,b],[winner,'recalled']]) {
  const now = Math.floor(Date.now()/1000)
  const draft = await buildUnsignedTestnet(state,state,next)
  const x = Buffer.from(draft.unsignedXdr,'base64')
  let i = 0
  const word = n => { assert.equal(x.readUInt32BE(i),n); i += 4 }
  const wide = n => { assert.equal(x.readBigUInt64BE(i),n); i += 8 }
  const fixed = bytes => { assert.deepEqual(x.subarray(i,i+bytes.length),bytes); i += bytes.length }
  word(2); word(0); fixed(Buffer.from(Array.from({length:32},(_,i)=>i)))
  word(100); wide(BigInt(state.sequence)+1n)
  word(1); wide(0n); wide(BigInt(draft.expires))
  assert(draft.expires >= now+300 && draft.expires <= Math.floor(Date.now()/1000)+300)
  word(0); word(1); word(0); word(10)
  word(13); fixed(Buffer.from('rr.ecology204\0\0\0'))
  word(1)
  const value = Buffer.from(next,next==='recalled'?'utf8':'hex')
  word(value.length); fixed(value); word(0); word(0)
  assert.equal(i,x.length)
  const network = createHash('sha256').update('Test SDF Network ; September 2015').digest()
  assert.equal(draft.signingHashHex,createHash('sha256').update(network).update(x.subarray(0,-4)).digest('hex'))
}
await assert.rejects(buildUnsignedTestnet(winner,start,b),/Conflict/)
const recalledAgain = advance(winner,winner,'recalled')
assert.throws(()=>advance(recalledAgain,start,b),/Conflict/)
for (const change of [{value:b},{account:'other'},{sequence:'12'},{networkPassphrase:'other'}])
  assert.throws(()=>advance(start,{...start,...change},a))
for (const bad of [-1,1,'01','1.0','9223372036854775808']) assert.throws(()=>snapshot(account,bad,a))
const max = snapshot(account,'9223372036854775807',a)
assert.throws(()=>advance(max,max,'recalled'))
assert.throws(()=>snapshot(account.slice(0,-1)+'A',sequence,a))
assert.throws(()=>advance(winner,winner,b))
for (const bad of ['recalled',null,'ab','Z'.repeat(64)]) assert.throws(()=>advance(start,start,bad))

// Two isolated script contexts share one simulated storage area and serialized lock.
const store = new Map()
let queue = Promise.resolve()
const navigator = {locks:{request(name,callback){return queue = queue.then(callback)}}}
const localStorage = {getItem:k=>store.get(k) ?? null, setItem:(k,v)=>store.set(k,v)}
function tab(choice) {
  const elements = {}
  const get = id => {
    assert(html.includes('id="'+id+'"'))
    return elements[id] ??= {}
  }
  const context = {get,records,navigator,localStorage,crypto,TextEncoder,btoa}
  runInNewContext(readFileSync(new URL('../testnet.js',import.meta.url),'utf8')+'\nsetupTestnetDemo(records,get)',context)
  get('proposal').value = choice
  return elements
}
const left = tab('1'), right = tab('2')
await Promise.all([left.prepare.onclick(),right.prepare.onclick()])
for (const editor of [left,right]) { assert(editor.envelope.textContent,editor.simulation.textContent); assert.equal(JSON.parse(editor.envelope.textContent).sequence,'43') }
await Promise.all([left.simulate.onclick(),right.simulate.onclick()])
assert.match(left.simulation.textContent,/mark 84/)
assert.match(right.simulation.textContent,/Conflict/)
assert.equal(JSON.parse([...store.values()][0]).value,a)
console.log('PASS unsigned XDR, Testnet hashes, snapshot validation, stale versions and simulated tab race')

// Exercise the original controls without loading a browser or the optional script.
const nodes = new Map()
function element(id) {
  if (!nodes.has(id)) nodes.set(id,{
    append(button){ nodes.set(button.id, button) },
    querySelector(selector){ return element(id + selector) },
    focus(){}
  })
  return nodes.get(id)
}
const document = {getElementById:element, querySelectorAll:()=>[], createElement:()=>({})}
const demo = {document,crypto,TextEncoder,atob}
runInNewContext(html.split('<script>')[1].split('</script>')[0], demo)
for (const n of [1,2]) {
  element('reset').onclick()
  element('recall').onclick()
  element('draft'+n).onclick()
  element('race').onclick()
  assert.match(element('notice').textContent,/Edit blocked/)
  for (const reviewer of ['A','B']) {
    const select = element(reviewer+'select')
    select.value = String(n)
    select.onchange()
  }
  await runInNewContext('render()',demo)
  assert.equal(element('steph2').textContent,'Both reviewers agree')
  assert.match(element('stepp').textContent,new RegExp(String(records[n].data.mark)))
}
console.log('PASS offline demo controls with both winners in a simulated DOM')
