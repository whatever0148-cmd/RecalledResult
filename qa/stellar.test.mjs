import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash, verify} from 'node:crypto'
import {compareTestnet} from '../stellar.mjs'
const source = readFileSync(new URL('../index.html',import.meta.url),'utf8')
const issuer = JSON.parse(source.match(/const issuer=(.*)/)[1])
const records = JSON.parse(source.split('const records=')[1].split('const $=')[0])
for(const row of records){
  const bytes=Buffer.from(JSON.stringify(row.data))
  assert.equal(createHash('sha256').update(bytes).digest('hex'),row.digest)
  assert(verify('sha256',bytes,{key:issuer,format:'jwk',dsaEncoding:'ieee-p1363'},Buffer.from(row.signature,'base64')))
}
const account='G'+'A'.repeat(55) // placeholder only
const mock=(value,id=account)=>async url=>{
  assert.equal(url,'https://horizon-testnet.stellar.org/accounts/'+account)
  return {ok:true,json:async()=>({account_id:id,data:{'rr.ecology204':value}})}
}
const encoded=Buffer.from(records[1].digest,'hex').toString('base64')
const check=(request)=>compareTestnet(account,records[1].digest,request)
assert.equal(await check(mock(encoded)),'digest matches')
assert.equal(await compareTestnet(account,records[0].digest,mock(encoded)),'digest differs')
assert.equal(await check(mock(Buffer.from('recalled').toString('base64'))),'recalled')
for(const bad of [mock(),mock('bad'),mock(encoded,'other'),async()=>({ok:false})])await assert.rejects(check(bad))
console.log('PASS 3 signed results and 7 offline Horizon cases')
