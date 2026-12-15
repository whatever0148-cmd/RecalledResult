import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {buildUnsignedTestnet,snapshot,readTestnetSnapshot} from './stellar.mjs'
import assert from 'node:assert/strict'
if(process.argv[2]!=='--disposable-testnet') throw Error('Explicit --disposable-testnet required')
const path='qa/receipts.json'
if(existsSync(path))throw Error('Existing receipts protected. Use a separate clean demo directory.')
const url='https://horizon-testnet.stellar.org'
async function json(endpoint,options={}){
 const res=await fetch(endpoint,{...options,redirect:'error',signal:AbortSignal.timeout(45000)})
 if(!res.ok){const obj=await res.json().catch(()=>({}));throw Error('HTTP '+res.status+' '+JSON.stringify(obj.extras?.result_codes))}
 return res.json()
}
assert.equal((await json(url+'/')).network_passphrase,'Test SDF Network ; September 2015')
const records=JSON.parse(readFileSync('index.html','utf8').split('const records=')[1].split('const $=')[0])
const pair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify'])
const pub=Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey))
const bytes=Buffer.concat([Buffer.from([48]),pub,Buffer.alloc(2)])
let crc=0
for(const b of bytes.subarray(0,33)){
 crc^=b<<8
 for(let j=0;j<8;j++)crc=((crc<<1)^(crc&32768?0x1021:0))&65535
}
bytes.writeUInt16LE(crc,33)
let account=''
const bits=[...bytes].map(b=>b.toString(2).padStart(8,'0')).join('')
for(let i=0;i<bits.length;i+=5)account+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[parseInt(bits.slice(i,i+5),2)]
snapshot(account,'0','recalled')
await json('https://friendbot.stellar.org/?addr='+account)
const office=await json(url+'/accounts/'+account)
assert.equal(office.account_id,account)
assert.equal(office.data['rr.ecology204'],undefined)
// Empty test account starts with no active result.
let current=snapshot(account,office.sequence,'recalled')
const receipts={account,network:'Stellar Testnet',changes:[]}
for(const next of [records[0].digest,'recalled',records[1].digest]){
 const draft=await buildUnsignedTestnet(current,current,next)
 const hash=Buffer.from(draft.signingHashHex,'hex')
 const signature=Buffer.from(await crypto.subtle.sign('Ed25519',pair.privateKey,hash))
 const tx=Buffer.concat([Buffer.from(draft.unsignedXdr,'base64').subarray(0,-4),Buffer.from([0,0,0,1]),pub.subarray(-4),Buffer.from([0,0,0,64]),signature])
 const receipt=await json(url+'/transactions',{method:'POST',body:new URLSearchParams({tx:tx.toString('base64')})})
 assert.equal(receipt.successful,true)
 assert.equal(receipt.hash,draft.signingHashHex)
 receipts.changes.push({next,hash:receipt.hash,ledger:receipt.ledger})
 writeFileSync(path,JSON.stringify(receipts,null,2)+'\n')
 console.log('Confirmed',receipt.hash)
 current=await readTestnetSnapshot(account)
 assert.equal(current.value,next)
 assert.equal(current.sequence,draft.sequence)
}
