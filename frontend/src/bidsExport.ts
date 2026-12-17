import type { RecordingInfo } from './types'
import { asTSV } from './synchronization'

export type ExportOptions={subject:string;task:string;includeEventLabels:boolean}
export type BidsSidecar={name:string;content:string;mime:string;description:string}
export type BidsExport={prefix:string;files:BidsSidecar[];warnings:string[]}
const validEntity=(value:string,name:string)=>{
  const clean=value.trim()
  if(!/^[a-zA-Z0-9]+$/.test(clean)||clean.length>48)
    throw Error(name+' must contain 1–48 ASCII letters/digits (no separators).')
  return clean
}
const sensorType=(type:string):string=>{
  const table:Record<string,string>={
    eeg:'EEG',eog:'EOG',ecg:'ECG',ekg:'ECG',emg:'EMG',eda:'GSR',
    gsr:'GSR',resp:'RESP',rsp:'RESP',ppg:'PPG',stim:'TRIG',
    misc:'MISC',meg:'MEG',bio:'MISC'
  }
  return table[type.toLowerCase()]||'MISC'
}
function validate(info:RecordingInfo):void{
  if(!Number.isFinite(info.sfreq)||info.sfreq<=0||
     !Number.isSafeInteger(info.samples)||info.samples<1 ||
     !Number.isFinite(info.duration)||info.duration<0)
    throw Error('Invalid recording sample rate, duration or sample count.')
  if(!info.channels.length)throw Error('At least one channel is required.')
  const names=new Set<string>()
  for(const ch of info.channels){
    const normalized=ch.name.trim().toLowerCase()
    if(!normalized||names.has(normalized))throw Error('Channel names must be nonempty and unique.')
    names.add(normalized)
  }
  for(const ev of info.events){
    if(!Number.isFinite(ev.time)||!Number.isFinite(ev.duration)||ev.duration<0||
       ev.time>info.duration+1/info.sfreq)
      throw Error('Invalid event onset or duration; inspect acquisition integrity first.')
  }
}
/** Metadata only. Never claims to produce a complete BIDS raw EEG/physio dataset. */
export function createBidsSidecars(info:RecordingInfo,options:ExportOptions):BidsExport{
  validate(info)
  const subject=validEntity(options.subject,'Subject')
  const task=validEntity(options.task,'Task')
  const prefix='sub-'+subject+'_task-'+task
  const warnings=[
    'BIDS-oriented metadata sidecars ONLY. These files are not a complete or validated BIDS dataset.',
    'No physiological samples or source filename are exported. Add an appropriate EEG/physio raw file, dataset_description and required sidecars, then run a BIDS Validator.',
    'Channel labels and event timestamps can still contain identifying information. Review all generated files before sharing.',
    'Unreviewed channels have status n/a (unknown), not good. This export does not certify their signal quality.'
  ]
  if((info.warnings||[]).some(w=>/tronc|trunc|preview|aperçu/i.test(w)))
    warnings.push('The acquisition is a truncated browser preview; these events/metadata may not cover the whole recording.')
  const sortedEvents=[...info.events].sort((a,b)=>a.time-b.time)
  const events=asTSV(['onset','duration','trial_type','value','sample'],
    sortedEvents.map(event=>[
      event.time,event.duration,
      options.includeEventLabels?event.label:(event.code===undefined?'event':'code'+event.code),
      typeof event.code==='number'&&Number.isSafeInteger(event.code)?event.code:null,
      Math.round(event.time*info.sfreq)
    ]))
  const eventsJSON={
    onset:{LongName:'Event onset',Description:'Seconds relative to first stored sample',
      Units:'s'},
    duration:{LongName:'Event duration',Description:'Duration from onset',Units:'s'},
    trial_type:{LongName:'Event category',Description:options.includeEventLabels?
      'Original event label; review for personal identifiers before sharing.':
      'Anonymized event category derived from numeric trigger code when available.'},
    value:{LongName:'Original numeric event code',
      Description:'Integer trigger value when present; n/a otherwise.'},
    sample:{LongName:'Approximate onset sample index',
      Description:'Rounded onset multiplied by nominal sampling frequency. May be negative for pre-recording events.'}
  }
  const bad=new Set(info.bad_channels||[])
  const channels=asTSV(['name','type','units','status','status_description'],
    info.channels.map(ch=>[
      ch.name,sensorType(ch.type),ch.unit||'n/a',bad.has(ch.name)?'bad':'n/a',
      bad.has(ch.name)?'Manually marked in NeuroCanvas':'n/a'
    ]))
  const metadata={
    SamplingFrequency:info.sfreq,
    RecordingDuration:info.duration,
    SoftwareVersions:{NeuroCanvas:'0.7.0'},
    TaskName:task,
    Provenance:{
      application:'NeuroCanvas',sourceFormat:info.source,
      sampleCount:info.samples,channelCount:info.channels.length,
      originalFilenameIncluded:false,
      anonymizedEventLabels:!options.includeEventLabels,
      processingHistoryCount:info.history.length,
      warnings:info.warnings?.map(()=> 'Source-specific warning withheld; consult original NeuroCanvas report.')||[]
    },
    Warning:'BIDS-oriented metadata export. Not a complete BIDS dataset. No raw biosignal included.'
  }
  const lines=[
    'NeuroCanvas 0.7 · BIDS-oriented sidecar export',
    '', 'Generated for '+prefix+'.', '',
    'FILES',
    '- '+prefix+'_events.tsv: event onset, duration, labels, code and sample index.',
    '- '+prefix+'_events.json: column descriptions and event category handling.',
    '- '+prefix+'_channels.tsv: channel identity, sensor type, reported units and review status.',
    '- '+prefix+'_metadata.json: recording-level descriptors and export context.','',
    'IMPORTANT',
    'These files DO NOT constitute a valid BIDS dataset on their own.',
    'Add an appropriate raw modality file (for example an EEG acquisition, with',
    'its required modality sidecar) and dataset_description.json, check coordinate',
    'and power-line frequency metadata as appropriate, and validate the final dataset.','',
    'Source files and biosignal samples are NOT included. Source units are copied',
    'as declared, NOT converted. Event onsets are on the recording clock, and',
    'may require synchronization to behavioral or hardware clocks before analysis.',
    'Never infer hardware latency from these event annotations.', '',
    ...warnings.map(x=>'- '+x)
  ]
  const note=lines.join('\n')+'\n'
  return {prefix,files:[
    {name:prefix+'_events.tsv',content:events,
      mime:'text/tab-separated-values;charset=utf-8',description:'Original event timeline'},
    {name:prefix+'_events.json',content:JSON.stringify(eventsJSON,null,2)+'\n',
      mime:'application/json',description:'Event column descriptions'},
    {name:prefix+'_channels.tsv',content:channels,
      mime:'text/tab-separated-values;charset=utf-8',description:'Channel metadata'},
    {name:prefix+'_metadata.json',content:JSON.stringify(metadata,null,2)+'\n',
      mime:'application/json',description:'BIDS-oriented recording metadata'},
    {name:prefix+'_README.txt',content:note,mime:'text/plain;charset=utf-8',
      description:'Scope and validation requirements'}
  ],warnings}
}
