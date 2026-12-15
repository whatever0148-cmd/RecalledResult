import {readTestnetSnapshot,buildUnsignedTestnet} from './stellar.mjs'
import {readFile} from 'node:fs/promises'
const [issuer,action]=process.argv.slice(2)
const res=await fetch('https://horizon-testnet.stellar.org/',{redirect:'error',signal:AbortSignal.timeout(9000)})
if(!res.ok)throw Error('Horizon unavailable')
const root=await res.json()
if(root.network_passphrase!=='Test SDF Network ; September 2015'||!Number.isSafeInteger(root.history_latest_ledger))throw Error('Unexpected network')
const html=await readFile(new URL('index.html',import.meta.url),'utf8')
const ids=[...html.matchAll(/"digest":\s*"([0-9a-f]{64})"/g)].map(m=>m[1])
if(ids.length!==3)throw Error('Unexpected example records')
const result={ledger:root.history_latest_ledger,closed:root.history_latest_ledger_closed_at,network:'Stellar Testnet',office:'not queried'}
if(issuer){
 const before=await readTestnetSnapshot(issuer)
 const i=ids.indexOf(before.value)
 result.office=before.value==='recalled'?'recalled':i<0?'unknown record':['72','84','86'][i]
 if(action){
  if(!['recall','84','86'].includes(action))throw Error('Choose recall, 84 or 86')
  const after=await readTestnetSnapshot(issuer)
  result.unsigned=await buildUnsignedTestnet(after,before,action==='recall'?'recalled':ids[action==='84'?1:2])
 }
}
console.log(JSON.stringify(result,null,2))
