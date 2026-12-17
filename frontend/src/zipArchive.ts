/** Deterministic, no-dependency ZIP writer for small sample-free metadata files.
 * Uses store (no compression). Requires ZIP32, UTF-8 filenames and CRC32.
 * Never use for complete raw biosignal acquisitions or large uploads.
 */
export type ArchiveEntry={name:string;content:string}
const encoder=new TextEncoder()
const allowed=/^[A-Za-z0-9._-]{1,180}$/
const limit=12*1024*1024
export function crc32(bytes:Uint8Array):number{
  let crc=0xffffffff
  for(const b of bytes){
    crc^=b
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  return (crc^0xffffffff)>>>0
}
function words(view:DataView,at:number,vals:{size:2|4;value:number}[]){
  let pos=at
  for(const x of vals){if(x.size===2)view.setUint16(pos,x.value,true)
    else view.setUint32(pos,x.value>>>0,true);pos+=x.size}
  return pos
}
export function archiveTextFiles(files:ArchiveEntry[]):Uint8Array{
  if(!files.length||files.length>32)throw Error('ZIP archive must contain 1–32 entries.')
  if(files.some(f=>!allowed.test(f.name))||
    new Set(files.map(x=>x.name.toLowerCase())).size!==files.length)
    throw Error('ZIP entry names must be safe and unique.')
  const payloads=files.map(f=>({name:encoder.encode(f.name),body:encoder.encode(f.content)}))
  if(payloads.reduce((sum,x)=>sum+x.body.length,0)>limit)
    throw Error('Metadata ZIP exceeds 12 MiB. Export files separately.')
  const localSize=payloads.reduce((sum,x)=>sum+30+x.name.length+x.body.length,0)
  const centralSize=payloads.reduce((sum,x)=>sum+46+x.name.length,0)
  const bytes=new Uint8Array(localSize+centralSize+22)
  const data=new DataView(bytes.buffer)
  let pos=0
  const offsets:number[]=[]
  for(const file of payloads){
    offsets.push(pos)
    const crc=crc32(file.body)
    // Local file header: signature, minimum version, UTF-8 flag, stored method,
    // timestamp/date (zero), crc, uncompressed/compressed sizes, name/extra.
    pos=words(data,pos,[
      {size:4,value:0x04034b50},{size:2,value:20},
      {size:2,value:0x0800},{size:2,value:0},{size:2,value:0},
      {size:2,value:0},{size:4,value:crc},
      {size:4,value:file.body.length},{size:4,value:file.body.length},
      {size:2,value:file.name.length},{size:2,value:0}
    ])
    bytes.set(file.name,pos);pos+=file.name.length
    bytes.set(file.body,pos);pos+=file.body.length
  }
  const centralStart=pos
  for(let i=0;i<payloads.length;i++){
    const file=payloads[i],crc=crc32(file.body)
    pos=words(data,pos,[
      {size:4,value:0x02014b50},{size:2,value:20},{size:2,value:20},
      {size:2,value:0x0800},{size:2,value:0},{size:2,value:0},
      {size:2,value:0},{size:4,value:crc},{size:4,value:file.body.length},
      {size:4,value:file.body.length},{size:2,value:file.name.length},
      {size:2,value:0},{size:2,value:0},{size:2,value:0},
      {size:2,value:0},{size:4,value:0},{size:4,value:offsets[i]}
    ])
    bytes.set(file.name,pos);pos+=file.name.length
  }
  const centralActual=pos-centralStart
  if(centralActual!==centralSize)throw Error('Internal ZIP directory size mismatch.')
  pos=words(data,pos,[
    {size:4,value:0x06054b50},{size:2,value:0},{size:2,value:0},
    {size:2,value:files.length},{size:2,value:files.length},
    {size:4,value:centralActual},{size:4,value:centralStart},{size:2,value:0}
  ])
  if(pos!==bytes.length)throw Error('Internal ZIP archive size mismatch.')
  return bytes
}
