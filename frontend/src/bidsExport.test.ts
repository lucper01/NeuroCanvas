import { describe,expect,it } from 'vitest'
import type { RecordingInfo } from './types'
import { createBidsSidecars } from './bidsExport'

const recording=():RecordingInfo=>({
  name:'personal_name_recording.bdf',sfreq:512,duration:1.998,
  samples:1024,channels:[
    {name:'Cz',type:'eeg',unit:'µV'},
    {name:'EDA',type:'eda',unit:'µS'},
    {name:'TRIGGER',type:'stim',unit:'code'}],
  events:[{time:.5,duration:0,label:'=maliciousformula',code:11},
    {time:1,duration:.025,label:'Target',code:12}],
  history:[],warnings:[],source:'bdf/browser',bad_channels:['EDA']
})
describe('Conservative BIDS-oriented sidecar packaging',()=>{
  it('exports events, channels and metadata without raw samples or original filename',()=>{
    const result=createBidsSidecars(recording(),{subject:'anonymous',task:'odors',
      includeEventLabels:false})
    expect(result.prefix).toBe('sub-anonymous_task-odors')
    expect(result.files.map(x=>x.name)).toEqual([
      'sub-anonymous_task-odors_events.tsv',
      'sub-anonymous_task-odors_events.json',
      'sub-anonymous_task-odors_channels.tsv',
      'sub-anonymous_task-odors_metadata.json',
      'sub-anonymous_task-odors_README.txt'
    ])
    const events=result.files[0].content
    expect(events).toContain('onset\tduration\ttrial_type')
    expect(events).toContain('0.5\t0\tcode11\t11\t256')
    expect(events).not.toContain('maliciousformula')
    const channels=result.files.find(x=>x.name.endsWith('_channels.tsv'))!.content
    expect(channels).toContain('EDA\tGSR\tµS\tbad')
    expect(channels).toContain('Cz\tEEG\tµV\tn/a')
    expect(channels).toContain('TRIGGER\tTRIG')
    const metadata=result.files.find(x=>x.name.endsWith('_metadata.json'))!.content
    expect(metadata).not.toContain('personal_name')
    expect(JSON.parse(metadata).Provenance.anonymizedEventLabels).toBe(true)
    expect(result.files.find(x=>x.name.endsWith('_README.txt'))!.content).toContain('DO NOT constitute a valid BIDS dataset')
  })
  it('retains BIDS-valid pre-acquisition negative events and sorts event rows',()=>{
    const r=recording()
    r.events.push({time:-.1,duration:0,label:'Before',code:13})
    const output=createBidsSidecars(r,{subject:'anon',task:'test',includeEventLabels:true})
    const table=output.files.find(f=>f.name.endsWith('_events.tsv'))!.content
    expect(table.split('\n')[1]).toContain('-0.1\t0\tBefore\t13\t-51')
    expect(output.files.find(f=>f.name.endsWith('_events.json'))!.content).toContain('Event onset')
  })
  it('requires explicit opt-in to retain identifying original event labels',()=>{
    const result=createBidsSidecars(recording(),{subject:'anonymous',task:'demo',
      includeEventLabels:true})
    expect(result.files[0].content).toContain("'=maliciousformula")
    expect(JSON.parse(result.files.find(x=>x.name.endsWith('_metadata.json'))!.content).Provenance.anonymizedEventLabels).toBe(false)
  })
  it('rejects invalid BIDS entity identifiers, duplicate channel IDs and invalid event time',()=>{
    expect(()=>createBidsSidecars(recording(),{subject:'Jane Doe',task:'study',
      includeEventLabels:false})).toThrow(/Subject/)
    const duplicate=recording()
    duplicate.channels.push({...duplicate.channels[0]})
    expect(()=>createBidsSidecars(duplicate,{subject:'a1',task:'test',
      includeEventLabels:false})).toThrow(/unique/)
    const invalid=recording()
    invalid.events[0].time=NaN
    expect(()=>createBidsSidecars(invalid,{subject:'a1',task:'test',
      includeEventLabels:false})).toThrow(/event/)
  })
  it('discloses a bounded browser preview rather than silently presenting complete recording',()=>{
    const m=recording()
    m.warnings=['Truncated preview: only first 30 seconds available.']
    const result=createBidsSidecars(m,{subject:'anon',task:'demo',includeEventLabels:false})
    expect(result.warnings.join(' ')).toContain('truncated browser preview')
  })
})
