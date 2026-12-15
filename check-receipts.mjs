import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash,verify} from 'node:crypto'
import {readTestnetSnapshot} from './stellar.mjs'
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
const {account,changes}=JSON.parse(read('qa/receipts.json'))
const html=read('index.html')
const issuer=JSON.parse(html.match(/const issuer=(.*)/)[1])
const records=JSON.parse(html.split('const records=')[1].split('const $=')[0])
for(const r of records){
 const bytes=Buffer.from(JSON.stringify(r.data))
 assert.equal(createHash('sha256').update(bytes).digest('hex'),r.digest)
 assert(verify('sha256',bytes,{key:issuer,format:'jwk',dsaEncoding:'ieee-p1363'},Buffer.from(r.signature,'base64')))
}
assert.deepEqual(changes.map(r=>r.next),[records[0].digest,'recalled',records[1].digest])
const host='https://horizon-testnet.stellar.org'
for(const [i,c] of changes.entries()){
 assert.match(c.hash,/^[0-9a-f]{64}$/)
 const url=host+'/transactions/'+c.hash+'/operations'
 const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!response.ok)throw Error('Horizon unavailable or Testnet reset: '+response.status)
 const rows=(await response.json())._embedded.records
 assert.equal(rows.length,1)
 const op=rows[0]
 assert.equal(op.transaction_hash,c.hash)
 assert.equal(op.transaction_successful,true)
 assert.equal(op.source_account,account)
 assert.equal(op.type,'manage_data')
 assert.equal(op.name,'rr.ecology204')
 assert.equal(op.value,Buffer.from(c.next,c.next==='recalled'?'utf8':'hex').toString('base64'))
 assert.equal(Number(BigInt(op.id)>>32n),c.ledger)
 if(i)assert(c.ledger>changes[i-1].ledger)
 console.log('Verified ledger',c.ledger,['original 72','recall','corrected 84'][i])
}
const head=await readTestnetSnapshot(account)
assert.equal(head.value,records[1].digest)
console.log('Both signatures remain valid. Only 84 is current.')
