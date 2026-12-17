import { describe,expect,it } from 'vitest'
import type { LocalRecording,RecordingInfo } from './types'
import { inspectIntegrity,integrityTSV,exportIntegrityJSON } from './integrity'

function info():RecordingInfo{
  return {name:'subject_123.edf',sfreq:200,samples:1000,duration:4.995,
    channels:[{name:'Cz',type:'eeg',unit:'µV'},
      {name:'ECG',type:'ecg',unit:'mV'},
      {name:'Status',type:'stim',unit:'code'}],
    events:[{time:1,duration:0,label:'S11',code:11},
      {time:2,duration:0,label:'S12',code:12}],
    history:[],warnings:[],source:'edf/browser'}
}
describe('Acquisition integrity and transparency',()=>{
  it('distinguishes no findings from a claim of scientific validity',()=>{
    const result=inspectIntegrity(info())
    expect(result.counts.critical).toBe(0)
    expect(result.counts.warning).toBe(0)
    expect(result.scope).toContain('Metadata-only')
    expect(result.scanned_values).toBe(0)
  })
  it('reports untrustworthy sample metadata, duplicate channels and events',()=>{
    const m=info()
    m.sfreq=200
    m.duration=1
    m.channels[1].name='cz'
    m.events.push({time:7,duration:0,label:'invalid',code:20})
    const result=inspectIntegrity(m)
    const ids=result.issues.map(x=>x.id)
    expect(ids).toContain('duration-mismatch')
    expect(ids).toContain('channel-duplicate-1')
    expect(ids).toContain('outside-events')
    expect(result.counts.critical).toBeGreaterThan(0)
  })
  it('checks signal matrix shape and sample integrity without touching input',()=>{
    const m=info()
    const samples=Array.from({length:1000},(_,i)=>Math.sin(i/50))
    const local:LocalRecording={info:m,raw:[samples,Array(1000).fill(0),Array(1000).fill(1)],
      processed:[samples.slice(),Array(1000).fill(0),Array(1000).fill(1)]}
    const result=inspectIntegrity(m,local)
    expect(result.issues.some(x=>x.id==='constant-1')).toBe(true)
    expect(result.issues.some(x=>x.id==='constant-2')).toBe(false)
    expect(result.scanned_values).toBe(3000)
    local.raw[0][47]=NaN
    const invalid=inspectIntegrity(m,local)
    expect(invalid.issues.some(x=>x.id==='nonfinite-0')).toBe(true)
    expect(result.issues.some(x=>x.id==='nonfinite-0')).toBe(false)
  })
  it('flags invalid or unjustified filter parameters and truncated previews',()=>{
    const m=info()
    m.warnings=['Aperçu tronqué au début du signal']
    m.history=[{method:'filter',channels:['Cz'],low:10,high:130},
      {method:'notch',channels:['Cz'],frequency:0}]
    m.channels[0].unit='a.u.'
    const report=inspectIntegrity(m)
    expect(report.issues.map(x=>x.id)).toEqual(expect.arrayContaining([
      'preview','filter-0','notch-1','unit-unspecified-0'
    ]))
    expect(report.counts.critical).toBe(2)
  })
  it('exports safe, sample-free findings without recording filename',()=>{
    const m=info()
    m.name='participant_full_name_003.edf'
    m.channels[0].unit='a.u.'
    const report=inspectIntegrity(m)
    const json=exportIntegrityJSON(report,'en')
    const tsv=integrityTSV(report,'en')
    expect(json).not.toContain('participant_full_name')
    expect(json).not.toContain('raw_samples')
    expect(JSON.parse(json).recording.sfreq).toBe(200)
    expect(tsv).toContain('Physical unit')
  })
})
