import type { LocalRecording, RecordingInfo } from './types'
import { asTSV } from './synchronization'

export type IntegritySeverity='critical'|'warning'|'info'
export type IntegrityCategory='timing'|'channels'|'events'|'processing'|'source'|'samples'
export type Translated={fr:string;en:string}
export type IntegrityIssue={
  id:string;severity:IntegritySeverity;category:IntegrityCategory;
  title:Translated;detail:Translated;channel?:string
}
export type IntegrityReport={
  schema:'neurocanvas.integrity-report.v1'
  recording:{sfreq:number;duration:number;samples:number;channels:number;events:number;source:string}
  scanned_channel_samples:number;scanned_values:number
  counts:{critical:number;warning:number;info:number}
  issues:IntegrityIssue[];scope:string
}
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)
const note=(fr:string,en:string):Translated=>({fr,en})
const safeLabel=(s:string)=>s.length>80?s.slice(0,77)+'...':s

/** Deterministic, explicit integrity checks. No quality "score" is assigned. */
export function inspectIntegrity(info:RecordingInfo,local:LocalRecording|null=null):IntegrityReport{
  const issues:IntegrityIssue[]=[]
  const add=(id:string,severity:IntegritySeverity,category:IntegrityCategory,
    fr:string,en:string,detailFr:string,detailEn:string,channel?:string)=>{
    issues.push({id,severity,category,title:note(fr,en),
      detail:note(detailFr,detailEn),channel})
  }
  if(!finite(info.sfreq)||info.sfreq<=0)
    add('sfreq-invalid','critical','timing','Fréquence d’échantillonnage invalide',
      'Invalid sampling rate','Fs doit être strictement positive et finie.',
      'Sampling frequency must be finite and positive.')
  if(!Number.isSafeInteger(info.samples)||info.samples<1)
    add('samples-invalid','critical','timing','Nombre d’échantillons invalide',
      'Invalid sample count','Vérifier les métadonnées et le fichier source.',
      'Check source file and acquisition metadata.')
  if(!finite(info.duration)||info.duration<0)
    add('duration-invalid','critical','timing','Durée invalide','Invalid duration',
      'La durée doit être finie et positive ou nulle.',
      'Recording duration must be finite and nonnegative.')
  if(finite(info.sfreq)&&info.sfreq>0&&Number.isSafeInteger(info.samples)&&
     info.samples>0&&finite(info.duration)&&info.duration>=0){
    const sampleSpan=(info.samples-1)/info.sfreq
    const endOfLastSample=info.samples/info.sfreq
    const tolerance=Math.max(.002,1/info.sfreq*1.25)
    if(Math.min(Math.abs(info.duration-sampleSpan),
      Math.abs(info.duration-endOfLastSample))>tolerance){
      add('duration-mismatch','warning','timing',
        'Durée incohérente avec Fs et N','Duration differs from Fs and sample count',
        'La durée nominale ne correspond ni à (N−1)/Fs ni à N/Fs. Vérifier la base temporelle.',
        'Nominal duration matches neither (N−1)/Fs nor N/Fs. Verify the timeline.')
    }
  }
  if(!info.channels.length)
    add('no-channels','critical','channels','Aucun canal','No channels',
      'Importer une acquisition avec des canaux correctement déclarés.',
      'Import an acquisition with properly declared channels.')
  const names=new Set<string>()
  for(const [i,ch] of info.channels.entries()){
    if(!ch.name.trim())
      add('channel-empty-'+i,'critical','channels','Nom de canal manquant',
        'Missing channel name','Une voie ne possède pas de nom.',
        'A channel has no label.')
    const k=ch.name.toLowerCase().trim()
    if(k&&names.has(k))
      add('channel-duplicate-'+i,'critical','channels','Canal en double',
        'Duplicate channel name',
        'Le nom '+safeLabel(ch.name)+' apparaît plusieurs fois. Sélection et pipeline peuvent être ambigus.',
        'Channel '+safeLabel(ch.name)+' is repeated. Selection and processing may be ambiguous.',ch.name)
    names.add(k)
    if(!ch.unit||['a.u.','unknown','arbitrary','si'].includes(ch.unit.trim().toLowerCase())){
      if(['eeg','ecg','eog','emg','eda','resp'].includes(ch.type.toLowerCase()))
        add('unit-unspecified-'+i,'warning','channels','Unité physique non documentée',
          'Physical unit not documented','Voie '+safeLabel(ch.name)+
            ' : vérifier les facteurs de gain et unités avant de comparer les amplitudes.',
          'Channel '+safeLabel(ch.name)+
            ': verify gain factors and units before amplitude comparison.',ch.name)
    }
  }
  const evt=info.events||[]
  let last=-Infinity,invalid=0,outside=0,unsorted=false
  const collisions=new Set<string>(),duplicate= new Set<string>()
  for(const e of evt){
    if(!finite(e.time)||!finite(e.duration)||e.duration<0){
      invalid++;continue
    }
    if(e.time<0||e.time+e.duration>info.duration+Math.max(1/info.sfreq,.001))outside++
    if(e.time<last)unsorted=true
    last=e.time
    const k=e.time.toFixed(7)+'/'+String(e.code??e.label)
    if(collisions.has(k))duplicate.add(k)
    collisions.add(k)
  }
  if(invalid)add('invalid-events','critical','events',
    'Événements non numériques','Non-numeric events',
    invalid+' événement(s) avec temps/durée non finis ou durée négative.',
    invalid+' event(s) with nonfinite timing or negative duration.')
  if(outside)add('outside-events','warning','events',
    'Événements hors enregistrement','Events outside recording',
    outside+' événement(s) sortent de la fenêtre enregistrée.',
    outside+' event(s) fall outside the recorded interval.')
  if(unsorted)add('unsorted-events','warning','events',
    'Événements non chronologiques','Events not in chronological order',
    'L’ordre du tableau diffère de l’ordre temporel. Trier avant un appariement par rang.',
    'Event table is not time-sorted. Sort before ordinal matching.')
  if(duplicate.size)add('duplicate-events','info','events',
    'Événements identiques ou simultanés','Duplicate or simultaneous events',
    duplicate.size+' horodatage(s)/code(s) répétés. Vérifier leur signification expérimentale.',
    duplicate.size+' repeated timestamp/code combination(s). Verify experimental meaning.')
  const badSet=new Set(info.channels.map(c=>c.name))
  for(const name of info.bad_channels||[])if(!badSet.has(name))
    add('bad-channel-missing','warning','channels','Canal exclu introuvable',
      'Excluded channel not found','Un canal marqué comme exclu n’existe plus dans l’acquisition.',
      'A manually excluded channel is not present in the recording.')
  for(const [i,segment] of (info.bad_segments||[]).entries()){
    if(!finite(segment.start)||!finite(segment.end)||segment.start<0||
       segment.end<=segment.start||segment.end>info.duration+1e-3)
      add('bad-segment-'+i,'warning','events','Segment exclu incohérent',
        'Invalid exclusion interval','La revue manuelle contient un segment hors limites.',
        'Manual review includes an invalid/out-of-bounds time interval.')
  }
  for(const [i,step] of (info.history||[]).entries()){
    const nyquist=info.sfreq/2
    if(step.method==='filter'&&(step.low!==null&&step.low!==undefined&&
       (!finite(step.low)||step.low<=0||step.low>=nyquist)||
       step.high!==null&&step.high!==undefined&&
       (!finite(step.high)||step.high<=0||step.high>=nyquist)))
      add('filter-'+i,'critical','processing','Filtrage hors Nyquist',
        'Filter outside Nyquist limit',
        'Un paramètre de coupure du pipeline dépasse Fs/2 ou n’est pas positif.',
        'A filter cutoff exceeds Fs/2 or is nonpositive.')
    if(step.method==='notch'&&
       (!finite(step.frequency)||step.frequency<=0||step.frequency>=nyquist))
      add('notch-'+i,'critical','processing','Notch hors Nyquist',
        'Notch outside Nyquist limit',
        'La fréquence notch doit être strictement comprise entre 0 et Fs/2.',
        'Notch frequency must lie strictly between 0 and Fs/2.')
  }
  if((info.warnings||[]).some(w=>/tronc|trunc|preview|aperçu/i.test(w)))
    add('preview','warning','source','Enregistrement partiel',
      'Partial recording preview',
      'Les mesures et les statistiques ne portent que sur la partie chargée en mémoire.',
      'Calculations and summaries cover only the portion loaded in memory.')
  if(/synthetic/i.test(info.source))
    add('synthetic','info','source','Données synthétiques','Synthetic signals',
      'La démonstration ne valide aucune chaîne analytique sur données humaines.',
      'A demonstration is not a validation on human recordings.')
  let scanned=0,scannedPerChannel=0
  if(local){
    if(local.raw.length!==info.channels.length)
      add('matrix-channel-count','critical','samples','Dimensions des canaux incohérentes',
        'Inconsistent channel dimensions','Nombre de séries différent du nombre de canaux.',
        'Number of signal arrays differs from the declared channel count.')
    for(let i=0;i<local.raw.length;i++){
      const values=local.raw[i]||[]
      const label=info.channels[i]?.name||'Channel '+(i+1)
      if(values.length!==info.samples)
        add('matrix-length-'+i,'critical','samples','Longueur de signal incohérente',
          'Inconsistent signal length','La voie '+safeLabel(label)+' ne contient pas N échantillons.',
          'Channel '+safeLabel(label)+' does not contain N samples.',label)
      const stride=Math.max(1,Math.floor(values.length/2048))
      let nonfinite=0,minimum=Infinity,maximum=-Infinity,count=0
      for(let j=0;j<values.length;j+=stride){
        const value=values[j];scanned++;count++
        if(!finite(value))nonfinite++
        else {minimum=Math.min(minimum,value);maximum=Math.max(maximum,value)}
      }
      scannedPerChannel=Math.max(scannedPerChannel,count)
      if(nonfinite)add('nonfinite-'+i,'critical','samples','Échantillons non finis',
        'Non-finite samples','La voie '+safeLabel(label)+' contient des NaN ou valeurs infinies.',
        'Channel '+safeLabel(label)+' contains NaN or infinite values.',label)
      if(count>1&&minimum===maximum&&info.channels[i]?.type!=='stim')
        add('constant-'+i,'warning','samples','Signal constant',
          'Constant-valued signal','La voie '+safeLabel(label)+' semble plate sur l’échantillon inspecté.',
          'Channel '+safeLabel(label)+' is constant in the inspected sample.',label)
    }
    if(local.processed.length!==local.raw.length||
       local.processed.some((ch,i)=>ch.length!==local.raw[i]?.length))
      add('processed-dims','critical','samples','Pipeline et données brutes incohérents',
        'Raw/processed shape mismatch','Les dimensions du signal traité diffèrent du signal brut.',
        'Processed samples have different dimensions from original samples.')
  }
  const counts={critical:issues.filter(x=>x.severity==='critical').length,
    warning:issues.filter(x=>x.severity==='warning').length,
    info:issues.filter(x=>x.severity==='info').length}
  return {schema:'neurocanvas.integrity-report.v1',
    recording:{sfreq:info.sfreq,duration:info.duration,samples:info.samples,
      channels:info.channels.length,events:evt.length,source:info.source},
    scanned_channel_samples:scannedPerChannel,scanned_values:scanned,counts,issues,
    scope:local?'Metadata plus stratified limited raw-sample scan (max ~2,048 samples per channel).':
      'Metadata-only audit; source signal arrays are not available in this mode.'}
}
export function integrityTSV(report:IntegrityReport,locale:'fr'|'en'):string{
  return asTSV(['severity','category','check','description'],
    report.issues.map(i=>[i.severity,i.category,i.title[locale],i.detail[locale]]))
}
export function exportIntegrityJSON(report:IntegrityReport,locale:'fr'|'en'):string{
  return JSON.stringify({...report,language:locale,generated_at:new Date().toISOString(),
    issues:report.issues.map(i=>({id:i.id,severity:i.severity,category:i.category,
      title:i.title[locale],detail:i.detail[locale]})),
    note:'Descriptive audit only. No raw biosignal samples, filenames, or participant identifiers. Review other fields before sharing.'},null,2)
}
