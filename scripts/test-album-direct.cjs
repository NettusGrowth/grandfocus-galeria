'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const html=fs.readFileSync('dist/index.html','utf8')
const inline=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(([,attrs])=>!(/\bsrc\s*=/i).test(attrs))
for(const [i,script] of inline.entries())new vm.Script(script[2],{filename:'dist/index.html:inline-'+i})
assert.ok(inline.length>0,'Built gallery JavaScript was parsed')
const start=html.indexOf('function _albumZipNomeSeguro(')
const mid=html.indexOf('async function _albumZipBiblioteca()',start)
const fast=html.indexOf('// Download de originais diretamente para o disco')
const end=html.indexOf('function renderEventos() {',fast)
assert.ok(start>0&&mid>start&&fast>mid&&end>fast,'Direct downloader and naming helper present')
const js=html.slice(start,mid)+html.slice(fast,end)
const eventId='11111111-1111-4111-8111-111111111111'
const entries=[
 {id:'1',evento_id:eventId,storage_path:eventId+'/a.jpg',subpasta:'Ato 1',nome_original:'DSC 001.JPG',ordem:1,criado_em:'2026-01-01'},
 {id:'2',evento_id:eventId,storage_path:eventId+'/b.jpg',subpasta:'Ato 2',nome_original:'DSC 002.JPG',ordem:2,criado_em:'2026-01-02'},
 {id:'3',evento_id:eventId,storage_path:eventId+'/c.jpg',subpasta:'Ato 1',nome_original:'DSC 001.JPG',ordem:3,criado_em:'2026-01-03'}
]
class Directory{
 constructor(){this.dirs=new Map();this.files=new Map()}
 async getDirectoryHandle(name,{create}={}){let value=this.dirs.get(name);if(!value){if(!create)throw new DOMException('Not found','NotFoundError');value=new Directory();this.dirs.set(name,value)}return value}
 async getFileHandle(name,{create}={}){let value=this.files.get(name);if(!value){if(!create)throw new DOMException('Not found','NotFoundError');value={bytes:Buffer.alloc(0)};this.files.set(name,value)}
  return {getFile:async()=>new Blob([value.bytes]),createWritable:async()=>{const parts=[];return new WritableStream({write(chunk){parts.push(Buffer.from(chunk))},close(){value.bytes=Buffer.concat(parts)}})}}
 }
 async removeEntry(name){this.files.delete(name)}
}
function fake(role='super_admin',options={}){
 const calls={pick:0,sign:[],gets:[],heads:[],audit:[],progress:[],toast:[]}
 const dir=new Directory(),rows=options.rows||entries
 const ctx={
  window:options.noPicker?{}:{showDirectoryPicker:async({mode})=>{assert.equal(mode,'readwrite');calls.pick++;return dir}},
  store:{eventos:[{id:eventId,nome:'Festival de Dança',tipo:'espetaculo'}]},meuPerfil:{role},_baixandoPrivado:false,_albumZipEmAndamento:false,
  _galUploadAtivo:()=>false,_galBuscarTodasAsLinhas:async q=>{q();return rows},
  db:{from(){return{select(){return this},eq(){return this},order(){return this}}}},
  _ehChaveR2Migrada:()=>true,
  _r2Api:async(action,payload)=>{assert.equal(action,'sign');calls.sign.push(payload.keys);return{urls:payload.keys.map(key=>({key,url:'https://example.invalid/photo?k='+encodeURIComponent(key)}))}},
  _r2SignedUrl:async key=>'https://example.invalid/photo?k='+encodeURIComponent(key),
  fetch:async(url,config={})=>{
   const key=new URL(url).searchParams.get('k'),bytes=Buffer.from('original:'+key)
   if(config.method==='HEAD'){calls.heads.push(key);return new Response(null,{headers:{'content-length':String(bytes.length)}})}
   calls.gets.push(key)
   if(options.firstFailure&&!calls.failedOnce){calls.failedOnce=true;throw Error('Temporary connection error')}
   return new Response(bytes,{headers:{'content-length':String(bytes.length)}})
  },
  _dlProgressMostrar:(title,detail)=>calls.progress.push({title,detail}),
  registrarAuditoria:async (...args)=>calls.audit.push(args),
  toast:s=>calls.toast.push(s),console:{error(){},warn(){}},setTimeout,AbortController,AbortSignal,DOMException,ReadableStream,WritableStream,Blob,Number,Map,Set,Promise
 }
 vm.runInNewContext(js+'\nglobalThis.test={start:_albumBaixarDireto,cancel:_albumDiretoCancelar}',ctx,{timeout:2000})
 return {ctx,calls,dir}
}
let checks=0
const check=(v,m)=>{assert.ok(v,m);checks++}
const equal=(a,b,m)=>{assert.deepEqual(a,b,m);checks++}
const content=(folder,name)=>folder.files.get(name)?.bytes.toString()
async function main(){
 const t=fake()
 const pending=t.ctx.test.start(eventId)
 equal(t.calls.pick,1,'Choose directory immediately at click')
 equal(t.calls.sign.length,0,'No signing before picker is resolved')
 await pending
 const root=t.dir.dirs.get('Festival de Dança')
 check(!!root,'Album folder created')
 const act1=root.dirs.get('Ato 1'),act2=root.dirs.get('Ato 2')
 equal(content(act1,'DSC 001.jpg'),'original:'+eventId+'/a.jpg','Original file A byte-perfect')
 equal(content(act1,'DSC 001 (2).jpg'),'original:'+eventId+'/c.jpg','Duplicate filename preserved')
 equal(content(act2,'DSC 002.jpg'),'original:'+eventId+'/b.jpg','Original file B byte-perfect')
 equal(t.calls.gets.length,3,'Exactly 3 GETs for 3 originals')
 equal(t.calls.sign.length,1,'Batch signs three images in one request')
 check(t.calls.progress.some(x=>/Fotos baixadas/.test(x.title)),'Success reported')
 equal(t.calls.audit.length,1,'Admin audit generated')
 check(![...act1.files.keys(),...act2.files.keys()].some(x=>x.endsWith('.gf-transferencia')),'No temporary files remain')
 await t.ctx.test.start(eventId)
 equal(t.calls.gets.length,3,'Completed originals not redownloaded')
 equal(t.calls.heads.length,3,'Existing files verified via authenticated HEAD')
 const single=fake()
 await single.ctx.test.start(eventId,'Ato 2')
 const folder=single.dir.dirs.get('Festival de Dança')
 equal([...folder.dirs.keys()],['Ato 2'],'Single-folder download scoped to selected act')
 const noRole=fake('admin')
 await noRole.ctx.test.start(eventId)
 equal(noRole.calls.pick,0,'Non-Super Admin cannot open directory picker')
 equal(noRole.calls.sign.length,0,'Non-Super Admin cannot sign originals')
 const noPicker=fake('super_admin',{noPicker:true})
 await noPicker.ctx.test.start(eventId)
 check(noPicker.calls.toast.some(x=>x.includes('Chrome ou Edge')),'Unsupported browsers get guidance')
 const retry=fake('super_admin',{firstFailure:true})
 await retry.ctx.test.start(eventId,'Ato 1')
 check(retry.calls.gets.length>=3,'A transient GET failure retried')
 check(retry.calls.progress.some(x=>/Fotos baixadas/.test(x.title)),'Recoverable error still finishes')
 const many=Array.from({length:70},(_,i)=>({id:String(i),storage_path:eventId+'/photo-'+i+'.jpg',subpasta:i%2?'Ato 1':'Ato 2',nome_original:'original-'+i+'.jpg',ordem:i,criado_em:'2026'}))
 const bulk=fake('super_admin',{rows:many})
 await bulk.ctx.test.start(eventId)
 equal(bulk.calls.gets.length,70,'70 photos transferred')
 equal(bulk.calls.sign.length,3,'70 originals signed in three batches')
 check(bulk.calls.sign.every(a=>a.length<=32),'No batch exceeds 32 authorizations')
 check(bulk.calls.progress.some(x=>/Fotos baixadas/.test(x.title)),'Large folder completed')
 for(const label of ['⬇ Baixar fotos (rápido)</button>','⬇ Baixar pasta (rápido)</button>'])check(html.includes(label),'Fast button '+label)
 for(const label of ['⬇ Baixar ZIP</button>','⬇ Baixar ZIP da pasta</button>'])check(html.includes(label),'Original ZIP preserved '+label)
 console.log('PASS download direto Álbuns & Eventos: '+checks+' checks; originals, batch signing, resume, folder ACL, retry and browser fallback.')
}
main().catch(error=>{console.error(error);process.exitCode=1})
