import { afterEach, describe, expect, it, vi } from 'vitest'
import { connectBundledEngine, disconnectEngine, engineEndpoints, stopBundledEngine } from './api'

function response(payload:unknown,status=200){
  return new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json'}})
}
const health={status:'ok',engine:'Python / SciPy',mne:'1.9',neurokit2:'0.2',
  desktop:true,mode:'local',auth:'none'}

describe('NeuroCanvas standalone local engine discovery',()=>{
  afterEach(()=>{vi.unstubAllGlobals();disconnectEngine()})
  it('does not contact a local engine from public GitHub Pages',async()=>{
    vi.stubGlobal('window',{location:{hostname:'lucper01.github.io',origin:'https://lucper01.github.io'}})
    const fetch=vi.fn()
    vi.stubGlobal('fetch',fetch)
    expect(await connectBundledEngine()).toBe(null)
    expect(fetch).not.toHaveBeenCalled()
  })
  it('autoconnects an included Python engine at a variable loopback port',async()=>{
    vi.stubGlobal('window',{location:{hostname:'127.0.0.1',origin:'http://127.0.0.1:45672'}})
    const urls:string[]=[]
    vi.stubGlobal('fetch',vi.fn(async(url:string)=>{
      urls.push(url)
      return response(health)
    }))
    const info=await connectBundledEngine()
    expect(info?.desktop).toBe(true)
    expect(engineEndpoints.local).toBe('http://127.0.0.1:45672/api')
    expect(engineEndpoints.current).toBe('http://127.0.0.1:45672/api')
    expect(engineEndpoints.desktop).toBe(true)
    expect(urls).toEqual(['http://127.0.0.1:45672/api/health',
      'http://127.0.0.1:45672/api/health'])
  })
  it('rejects a development or unrelated server that is not the bundled app',async()=>{
    vi.stubGlobal('window',{location:{hostname:'127.0.0.1',origin:'http://127.0.0.1:5173'}})
    vi.stubGlobal('fetch',vi.fn(async()=>response({...health,desktop:false})))
    expect(await connectBundledEngine()).toBe(null)
  })
  it('uses a same-origin POST to stop the downloaded engine (no remote service)',async()=>{
    vi.stubGlobal('window',{location:{hostname:'127.0.0.1',origin:'http://127.0.0.1:45672'}})
    const requests:{url:string;method?:string}[]=[]
    vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
      requests.push({url,method:init?.method})
      if(url.endsWith('/runtime/shutdown'))return response({stopping:true})
      return response(health)
    }))
    await connectBundledEngine()
    await stopBundledEngine()
    expect(requests.some(r=>r.url==='http://127.0.0.1:45672/api/runtime/shutdown'&&
      r.method==='POST')).toBe(true)
    expect(requests.some(r=>r.url.includes('https://'))).toBe(false)
  })
})
