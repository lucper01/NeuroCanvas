import { describe,expect,it } from 'vitest'
import { archiveTextFiles,crc32 } from './zipArchive'

describe('No-dependency metadata ZIP32 package',()=>{
  it('uses the standard CRC32 test vector and validates bytes against stored data',()=>{
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
    const source=[{name:'sub-anonymous_events.tsv',content:'onset\tduration\n0.25\t0\n'},
      {name:'sub-anonymous_metadata.json',content:'{"TaskName":"test"}\n'}]
    const archive=archiveTextFiles(source)
    const view=new DataView(archive.buffer)
    let offset=0
    for(const entry of source){
      expect(view.getUint32(offset,true)).toBe(0x04034b50)
      expect(view.getUint16(offset+6,true)).toBe(0x0800)
      expect(view.getUint16(offset+8,true)).toBe(0)
      const length=view.getUint32(offset+18,true)
      const nameLength=view.getUint16(offset+26,true)
      const filename=new TextDecoder().decode(archive.subarray(offset+30,offset+30+nameLength))
      expect(filename).toBe(entry.name)
      expect(length).toBe(new TextEncoder().encode(entry.content).length)
      const body=archive.slice(offset+30+nameLength,offset+30+nameLength+length)
      expect(new TextDecoder().decode(body)).toBe(entry.content)
      expect(view.getUint32(offset+14,true)).toBe(crc32(body))
      offset+=30+nameLength+length
    }
    expect(view.getUint32(offset,true)).toBe(0x02014b50)
    const eocd=archive.byteLength-22
    expect(view.getUint32(eocd,true)).toBe(0x06054b50)
    expect(view.getUint16(eocd+10,true)).toBe(source.length)
    expect(view.getUint32(eocd+16,true)).toBe(offset)
  })
  it('rejects unsafe names, path traversal, duplicate files, or empty archive',()=>{
    expect(()=>archiveTextFiles([])).toThrow()
    expect(()=>archiveTextFiles([{name:'../secret',content:'value'}])).toThrow()
    expect(()=>archiveTextFiles([{name:'x.csv',content:'x'},{name:'X.CSV',content:'y'}])).toThrow()
    expect(()=>archiveTextFiles([{name:'normal.csv',content:'a'.repeat(12*1024*1024+1)}])).toThrow()
  })
})
