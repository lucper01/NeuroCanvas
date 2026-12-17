import { useContext,useEffect,useMemo,useRef,useState } from 'react'
import { Activity,ArrowLeftRight,CheckCircle2,Download,FileUp,Info,ShieldCheck,TriangleAlert } from 'lucide-react'
import Plotly from 'plotly.js-dist-min'
import type { RecordingInfo,LocalRecording } from './types'
import type { Language } from './localization'
import type { Anchor,ClockMode,ClockFit,ExternalEvent } from './synchronization'
import { alignmentReport,anchorsTSV,correctDeviceEvents,correctedTSV,
  fitClock,pairOrdinal,parseAnchorTable,parseDeviceEvents,residualByLabel,residualByCondition,asTSV } from './synchronization'
import { exportIntegrityJSON,inspectIntegrity,integrityTSV } from './integrity'
import type { IntegrityIssue,IntegritySeverity } from './integrity'
import { VisualThemeContext } from './VisualThemeContext'

type Props={
  info:RecordingInfo;record:LocalRecording|null;locale:Language;
  success:(message:string)=>void;error:(reason:unknown)=>void
}
const download=(filename:string,contents:string,mime:string)=>{
  const url=URL.createObjectURL(new Blob([contents],{type:mime}))
  const anchor=document.createElement('a');anchor.href=url;anchor.download=filename
  anchor.click();setTimeout(()=>URL.revokeObjectURL(url),4000)
}
const fmt=(n:number,digits=3)=>Number.isFinite(n)?n.toFixed(digits):'—'
function ResidualPlot({fit,locale}:{fit:ClockFit;locale:Language}){
  const element=useRef<HTMLDivElement>(null)
  const theme=useContext(VisualThemeContext)
  useEffect(()=>{
    const node=element.current
    if(!node)return
    const included=fit.residuals.filter(r=>r.included)
    const excluded=fit.residuals.filter(r=>!r.included)
    const dark=theme==='dark'
    const traces=[
      {type:'scatter',mode:'markers',name:locale==='fr'?'Inclus':'Included',
        x:included.map(x=>x.device_s),y:included.map(x=>x.residual_ms),
        marker:{size:9,color:included.map(x=>x.outlier?'#ff8b89':'#6dcbe8'),
          symbol:included.map(x=>x.outlier?'diamond':'circle')}},
      {type:'scatter',mode:'markers',name:locale==='fr'?'Exclus':'Excluded',
        x:excluded.map(x=>x.device_s),y:excluded.map(x=>x.residual_ms),
        marker:{size:9,color:'#a2a3b8',symbol:'x'}}
    ]
    void Plotly.react(node,traces,{
      autosize:true,height:340,margin:{l:65,r:18,t:38,b:65},
      title:{text:locale==='fr'?'Résidus après alignement':'Residuals after alignment',font:{size:13}},
      paper_bgcolor:dark?'#151c2a':'#fff',plot_bgcolor:dark?'#151c2a':'#fff',
      font:{size:11,color:dark?'#b7c8e3':'#42584e'},
      xaxis:{title:{text:locale==='fr'?'Horloge secondaire (s)':'Device clock (s)'},
        gridcolor:dark?'#283449':'#e5ece8'},
      yaxis:{title:{text:locale==='fr'?'Erreur (ms)':'Residual (ms)'},
        gridcolor:dark?'#283449':'#e5ece8',zeroline:true,zerolinecolor:'#c1987c'},
      showlegend:true,legend:{orientation:'h',y:1.13}
    },{responsive:true,displaylogo:false})
    return()=>{Plotly.purge(node)}
  },[fit,locale,theme])
  return <div ref={element} className="sync-residual-plot" role="img"
    aria-label={locale==='fr'?'Résidus temporels par événement':'Timing residuals by event'}/>
}
export default function SyncIntegrityPanel({info,record,locale,success,error}:Props){
  const fr=locale==='fr',tr=(a:string,b:string)=>fr?a:b
  const [section,setSection]=useState<'integrity'|'synchronization'>('integrity')
  const [severity,setSeverity]=useState<'all'|IntegritySeverity>('all')
  const [search,setSearch]=useState('')
  const [anchors,setAnchors]=useState<Anchor[]>([])
  const [events,setEvents]=useState<ExternalEvent[]>([])
  const [model,setModel]=useState<ClockMode>('affine')
  const [importWarnings,setImportWarnings]=useState<string[]>([])
  const [demoMode,setDemoMode]=useState(false)
  const [page,setPage]=useState(0)
  const anchorsInput=useRef<HTMLInputElement>(null)
  const eventsInput=useRef<HTMLInputElement>(null)
  const integrity=useMemo(()=>inspectIntegrity(info,record),[info,record])
  const fitting=useMemo(()=>{
    try{return {fit:fitClock(anchors,model),message:null as string|null}}
    catch(reason){return {fit:null,message:String(reason instanceof Error?reason.message:reason)}}
  },[anchors,model])
  const fit=fitting.fit
  const corrected=useMemo(()=>fit?correctDeviceEvents(events,fit):[],[events,fit])
  const residualGroups=useMemo(()=>fit?residualByLabel(anchors,fit):[],[anchors,fit])
  const conditionGroups=useMemo(()=>fit?residualByCondition(anchors,fit,
    info.trigger_definitions||[]):[],[anchors,fit,info.trigger_definitions])
  const filtered=integrity.issues.filter(issue=>
    (severity==='all'||severity===issue.severity)&&
    (issue.title[locale]+' '+issue.detail[locale]).toLowerCase().includes(search.toLowerCase()))
  const loadAnchors=async(file:File)=>{
    try{
      if(file.size>300_000)throw Error('Anchor file exceeds 300 KiB.')
      const values=parseAnchorTable(await file.text())
      setAnchors(values);setPage(0);setDemoMode(false);setImportWarnings([])
      setSection('synchronization')
      success(tr('Points d’alignement importés.','Clock anchors imported.'))
    }catch(e){error(e)}
  }
  const loadEvents=async(file:File)=>{
    try{
      if(file.size>1_000_000)throw Error('Event file exceeds 1 MiB.')
      const values=parseDeviceEvents(await file.text())
      setEvents(values);setDemoMode(false);setImportWarnings([])
      setSection('synchronization')
      success(tr('Événements secondaires importés.','Secondary events imported.'))
    }catch(e){error(e)}
  }
  const pairCurrent=()=>{
    try{
      if(!info.events.length)throw Error(tr('Aucun événement de référence dans la session.',
        'There are no reference events in the active recording.'))
      if(!events.length)throw Error(tr('Importer les événements de la seconde horloge.',
        'Import events from the second clock first.'))
      const paired=pairOrdinal(info.events,events)
      if(!paired.anchors.length)throw Error(tr('Aucun code correspondant. Utiliser un tableau de paires explicites.',
        'No matching codes. Import an explicit anchor table instead.'))
      setAnchors(paired.anchors);setImportWarnings(paired.warnings);setPage(0)
      success(tr('Appariement ordinal effectué : vérifier toutes les correspondances.',
        'Ordinal pairing completed: verify every match.'))
    }catch(e){error(e)}
  }
  const demo=()=>{
    const knownOffset=.235,knownScale=1.000045
    const pairs=Array.from({length:24},(_,i)=>{
      const device_s=4+3.5*i
      const reference_s=knownOffset+knownScale*device_s+
        .00035*Math.sin(i*.8)+(i===16?.011:0)
      return {id:'demo-'+i,reference_s,device_s,label:'Stim '+([11,12,21][i%3]),
        code:[11,12,21][i%3],included:true}
    })
    setAnchors(pairs)
    setEvents(pairs.map(p=>({device_s:p.device_s,label:p.label,
      code:Number(p.label.split(' ')[1]),duration_s:.03})))
    setImportWarnings([tr(
      'Jeu synthétique (décalage connu de 235 ms, dérive de 45 ppm et un résidu aberrant).',
      'Synthetic dataset (known 235 ms offset, 45 ppm drift, one residual outlier).')])
    setDemoMode(true);setModel('affine');setSection('synchronization');setPage(0)
  }
  const output=(file:string,content:string,mime='text/tab-separated-values;charset=utf-8')=>{
    download(file,content,mime)
    success(tr('Fichier exporté.','File exported.'))
  }
  const exportFit=()=>{
    if(!fit)return
    output('neurocanvas_clock_alignment.json',
      JSON.stringify({...alignmentReport(anchors,fit,corrected),demo_data:demoMode,
        residuals_by_label:residualGroups,residuals_by_condition:conditionGroups},null,2),
      'application/json')
  }
  const anchorPage=anchors.slice(page*40,(page+1)*40)
  const severityLabel=(x:IntegritySeverity)=>
    x==='critical'?tr('Critique','Critical'):x==='warning'?tr('Vigilance','Warning'):tr('Information','Information')
  const issueText=(issue:IntegrityIssue)=><div className="sync-issue-text">
    <strong>{issue.title[locale]}</strong><p>{issue.detail[locale]}</p></div>
  return <div className="sync-workbench">
    <section className="panel">
      <div className="panel-heading"><div>
        <h3>{tr('Intégrité & synchronisation','Integrity & Synchronization')}</h3>
        <p>{tr('Diagnostic descriptif de l’acquisition et correspondance entre horloges indépendantes.',
          'Descriptive acquisition diagnostics and alignment between independent clocks.')}</p>
      </div></div>
      <div className="sync-nav" role="tablist" aria-label="Scientific workbench">
        <button role="tab" aria-selected={section==='integrity'}
          className={section==='integrity'?'selected':''} onClick={()=>setSection('integrity')}>
          <ShieldCheck size={17}/>{tr('Intégrité des données','Data integrity')}</button>
        <button role="tab" aria-selected={section==='synchronization'}
          className={section==='synchronization'?'selected':''} onClick={()=>setSection('synchronization')}>
          <ArrowLeftRight size={17}/>{tr('Synchronisation multimodale','Multimodal synchronization')}</button>
      </div>
    </section>
    {section==='integrity'?<>
      <section className="panel">
        <div className="panel-heading"><div><h3>{tr('Diagnostic de l’acquisition','Acquisition diagnosis')}</h3>
          <p>{tr('Aucun échantillon n’est modifié, aucun score de « qualité cérébrale » n’est calculé.',
            'No sample is modified; no arbitrary brain quality score is computed.')}</p>
        </div></div>
        <div className="sync-stats">
          <div><small>{tr('Critiques','Critical')}</small><strong>{integrity.counts.critical}</strong></div>
          <div><small>{tr('Vigilance','Warnings')}</small><strong>{integrity.counts.warning}</strong></div>
          <div><small>{tr('Informations','Information')}</small><strong>{integrity.counts.info}</strong></div>
          <div><small>{tr('Valeurs examinées','Inspected values')}</small>
            <strong>{integrity.scanned_values.toLocaleString(locale)}</strong></div>
        </div>
        <div className="sync-control-row">
          <label>{tr('Niveau','Severity')}
            <select value={severity} onChange={e=>setSeverity(e.target.value as typeof severity)}>
              <option value="all">{tr('Tous','All')}</option>
              <option value="critical">{tr('Critique','Critical')}</option>
              <option value="warning">{tr('Vigilance','Warning')}</option>
              <option value="info">{tr('Information','Information')}</option>
            </select></label>
          <label>{tr('Recherche','Search')}
            <input value={search} onChange={e=>setSearch(e.target.value)}
              placeholder={tr('Canal, événement, unité…','Channel, event, unit…')}/></label>
          <button className="outline" onClick={()=>output('neurocanvas_integrity.tsv',
            integrityTSV(integrity,locale))}><Download size={15}/> TSV</button>
          <button className="outline" onClick={()=>output('neurocanvas_integrity.json',
            exportIntegrityJSON(integrity,locale),'application/json')}>
            <Download size={15}/> JSON</button>
        </div>
        <p className="note">{tr('Portée : ','Scope: ')}{record?
          tr('métadonnées et échantillonnage limité (~2 048 points par voie).',
            'metadata and bounded sample inspection (~2,048 samples per channel).'):
          tr('métadonnées uniquement : le signal brut réside dans le moteur Python.',
            'metadata only: raw samples are held in the Python engine.')}</p>
        <div className="sync-issues">
          {filtered.map(issue=><div key={issue.id} className={'sync-issue sync-'+issue.severity}>
            <span className={'sync-severity sync-'+issue.severity}>
              {issue.severity==='critical'?<TriangleAlert size={15}/>:
                issue.severity==='warning'?<Info size={15}/>:<CheckCircle2 size={15}/>}
              {severityLabel(issue.severity)}</span>
            {issueText(issue)}
          </div>)}
          {!filtered.length&&<p className="note">{tr('Aucune observation pour ce filtre. Les contrôles ne prouvent pas l’absence d’artéfacts.',
            'No findings for this filter. These checks do not prove the absence of artifacts.')}</p>}
        </div>
      </section>
    </>:<>
      <section className="panel">
        <div className="panel-heading"><div><h3>{tr('Correspondance entre deux horloges','Aligning two acquisition clocks')}</h3>
          <p>{tr('Modèle de référence : t₍ref₎ = décalage + facteur × t₍appareil₎. Les valeurs sont exprimées en secondes.',
            'Reference model: t₍ref₎ = offset + scale × t₍device₎, with all times in seconds.')}</p>
        </div></div>
        <div className="sync-control-row">
          <button className="outline" onClick={()=>anchorsInput.current?.click()}>
            <FileUp size={15}/>{tr('Importer paires CSV/TSV','Import anchor pairs CSV/TSV')}</button>
          <button className="outline" onClick={()=>eventsInput.current?.click()}>
            <FileUp size={15}/>{tr('Importer événements secondaires','Import device events')}</button>
          <button className="outline" disabled={!events.length||!info.events.length} onClick={pairCurrent}>
            <ArrowLeftRight size={15}/>{tr('Associer aux triggers courants','Match active recording triggers')}</button>
          <button className="outline" onClick={demo}>
            <Activity size={15}/>{tr('Démonstration synthétique','Synthetic demo')}</button>
          <button className="outline" onClick={()=>output(
            'neurocanvas_anchor_template.csv',
            'reference_s,device_s,label,included\n1.25,1.00,S 11,true\n6.25,6.00,S 12,true\n11.25,11.00,S 11,true\n',
            'text/csv;charset=utf-8')}>
            <Download size={15}/>{tr('Modèle CSV · paires','Anchor CSV template')}</button>
          <button className="outline" onClick={()=>output(
            'neurocanvas_secondary_event_template.csv',
            'device_s,label,code,duration_s\n1.00,S 11,11,0\n6.00,S 12,12,0\n11.00,S 11,11,0\n',
            'text/csv;charset=utf-8')}>
            <Download size={15}/>{tr('Modèle CSV · événements','Event CSV template')}</button>
          <input type="file" hidden ref={anchorsInput} accept=".csv,.tsv,text/csv,text/tab-separated-values"
            onChange={e=>{const file=e.target.files?.[0];if(file)void loadAnchors(file);e.target.value=''}}/>
          <input type="file" hidden ref={eventsInput} accept=".csv,.tsv,text/csv,text/tab-separated-values"
            onChange={e=>{const file=e.target.files?.[0];if(file)void loadEvents(file);e.target.value=''}}/>
        </div>
        <p className="note">{tr('Format paires : reference_s/device_s (ou reference_ms/device_ms), label, included. Événements : device_s (ou device_ms), label, code, duration_s. Les nombres décimaux avec virgule sont acceptés dans les CSV séparés par point-virgule.',
          'Anchor format: reference_s/device_s (or reference_ms/device_ms), label, included. Device events: device_s (or device_ms), label, code, duration_s. Decimal commas are accepted in semicolon-delimited CSV.')}</p>
        <div className="sync-control-row">
          <label>{tr('Modèle temporel','Time model')}
            <select value={model} onChange={e=>setModel(e.target.value as ClockMode)}>
              <option value="offset">{tr('Décalage seul','Offset only')}</option>
              <option value="affine">{tr('Décalage + dérive (robuste)','Offset + drift (robust)')}</option>
            </select></label>
          <span className="sync-inline-note">{anchors.length} {tr('paires','pairs')} ·
            {events.length} {tr('événements secondaires','device events')}</span>
        </div>
        {importWarnings.map((message,i)=><div className="hint" key={i}>
          <TriangleAlert size={16}/><p>{message}</p></div>)}
        {!fit&&<div className="hint"><Info size={16}/><p>
          {anchors.length?fitting.message:tr('Importer des paires d’horodatages ou essayer la démonstration.',
            'Import matched clock anchors or load the demonstration.')}</p></div>}
      </section>
      {fit&&<>
        <section className="panel">
          <div className="panel-heading"><div><h3>{tr('Estimation temporelle','Clock model estimate')}</h3>
            <p>{tr('Statistiques descriptives, sans interprétation de latence physique.',
              'Descriptive timing statistics; not a physical latency measurement.')}</p></div></div>
          <div className="sync-stats">
            <div><small>{tr('Décalage (ms)','Offset (ms)')}</small><strong>{fmt(fit.offset_s*1000,3)}</strong></div>
            <div><small>{tr('Dérive (ppm)','Drift (ppm)')}</small><strong>{fmt(fit.drift_ppm,2)}</strong></div>
            <div><small>RMSE (ms)</small><strong>{fmt(fit.rmse_ms,3)}</strong></div>
            <div><small>{tr('Paires retenues','Enabled anchors')}</small><strong>{fit.n}</strong></div>
            <div><small>{tr('Résidus atypiques','Outlier residuals')}</small><strong>{fit.outliers}</strong></div>
          </div>
          <ResidualPlot fit={fit} locale={locale}/>
          {residualGroups.length>0&&<div className="sync-group-report">
            <div className="panel-heading"><div>
              <h4>{tr('Résidus par libellé de trigger','Residuals by trigger label')}</h4>
              <p>{tr('Variations descriptives, sans conclure à un délai matériel spécifique.',
                'Descriptive differences only; not a measured channel- or condition-specific hardware delay.')}</p>
            </div></div>
            <div className="scroll-table sync-table-wrap"><table><thead><tr>
              <th>{tr('Libellé','Label')}</th><th>N</th>
              <th>{tr('Médiane (ms)','Median (ms)')}</th><th>{tr('Écart médian absolu (ms)','Median absolute deviation (ms)')}</th>
              <th>RMSE (ms)</th>
            </tr></thead><tbody>
              {residualGroups.map(group=><tr key={group.label}>
                <td>{group.label}</td><td>{group.n}</td><td>{fmt(group.median_ms,3)}</td>
                <td>{fmt(group.mad_ms,3)}</td><td>{fmt(group.rmse_ms,3)}</td>
              </tr>)}
            </tbody></table></div>
            <button className="outline" onClick={()=>output('neurocanvas_residuals_by_label.tsv',
              asTSV(['label','n','mean_ms','median_ms','mad_ms','rmse_ms'],
                residualGroups.map(g=>[g.label,g.n,g.mean_ms,g.median_ms,g.mad_ms,g.rmse_ms])))}>
              <Download size={15}/>{tr('Exporter les résidus par libellé','Export per-label residuals')}</button>
          </div>}
          {conditionGroups.length>0&&<div className="sync-group-report">
            <div className="panel-heading"><div>
              <h4>{tr('Résidus par condition regroupée','Residuals by pooled experimental condition')}</h4>
              <p>{tr('Regroupement basé sur le dictionnaire de triggers actif : plusieurs codes peuvent contribuer à une même condition.',
                'Based on the active trigger codebook: multiple codes can contribute to one condition.')}</p>
            </div></div>
            <div className="scroll-table sync-table-wrap"><table><thead><tr>
              <th>{tr('Condition','Condition')}</th><th>N</th>
              <th>{tr('Médiane (ms)','Median (ms)')}</th><th>{tr('Écart médian absolu (ms)','MAD (ms)')}</th><th>RMSE (ms)</th>
            </tr></thead><tbody>
              {conditionGroups.map(group=><tr key={group.label}>
                <td>{group.label}</td><td>{group.n}</td><td>{fmt(group.median_ms,3)}</td>
                <td>{fmt(group.mad_ms,3)}</td><td>{fmt(group.rmse_ms,3)}</td>
              </tr>)}
            </tbody></table></div>
            <button className="outline" onClick={()=>output('neurocanvas_residuals_by_condition.tsv',
              asTSV(['condition','n','mean_ms','median_ms','mad_ms','rmse_ms'],
                conditionGroups.map(g=>[g.label,g.n,g.mean_ms,g.median_ms,g.mad_ms,g.rmse_ms])))}>
              <Download size={15}/>{tr('Exporter les résidus par condition','Export per-condition residuals')}</button>
          </div>}
          {fit.warnings.map((message,i)=><p key={i} className="sync-method-warning">
            <TriangleAlert size={14}/>{message}</p>)}
          {corrected.filter(e=>e.extrapolated).length>0&&<p className="sync-method-warning">
            <TriangleAlert size={14}/>{tr('Certains événements sont extrapolés au-delà de la fenêtre des paires.',
              'Some event timestamps are extrapolated beyond the paired-anchor window.')}</p>}
          <div className="sync-control-row">
            <button className="primary" onClick={exportFit}><Download size={15}/>
              {tr('Rapport d’alignement JSON','Alignment report JSON')}</button>
            <button className="outline" onClick={()=>output('neurocanvas_clock_anchors.tsv',
              anchorsTSV(anchors,fit))}><Download size={15}/>{tr('Paires et résidus','Anchors and residuals')}</button>
            <button className="outline" disabled={!corrected.length}
              onClick={()=>output('neurocanvas_aligned_events.tsv',correctedTSV(corrected))}>
              <Download size={15}/>{tr('Événements corrigés','Aligned events TSV')}</button>
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading"><div><h3>{tr('Revue des paires','Anchor review')}</h3>
            <p>{tr('Désactiver une paire suspecte sans supprimer l’observation originale.',
              'Disable suspected mismatches without deleting the original pair.')}</p></div></div>
          <div className="scroll-table sync-table-wrap"><table><thead><tr>
            <th>{tr('Utiliser','Use')}</th><th>{tr('Référence (s)','Reference (s)')}</th>
            <th>{tr('Appareil (s)','Device (s)')}</th><th>Label</th><th>{tr('Résidu (ms)','Residual (ms)')}</th>
          </tr></thead><tbody>
          {anchorPage.map(a=><tr key={a.id}><td><input aria-label={tr('Utiliser la paire ','Use anchor ')+a.id}
            type="checkbox" checked={a.included}
            onChange={e=>setAnchors(prev=>prev.map(x=>x.id===a.id?{...x,included:e.target.checked}:x))}/></td>
            <td>{fmt(a.reference_s,5)}</td><td>{fmt(a.device_s,5)}</td>
            <td>{a.label}</td><td>{fmt(fit.residuals.find(x=>x.id===a.id)?.residual_ms??NaN,3)}</td></tr>)}
          </tbody></table></div>
          <div className="sync-control-row">
            <button className="outline" disabled={page===0} onClick={()=>setPage(p=>Math.max(0,p-1))}>
              {tr('Précédent','Previous')}</button>
            <span className="sync-inline-note">{page+1}/{Math.max(1,Math.ceil(anchors.length/40))}</span>
            <button className="outline" disabled={(page+1)*40>=anchors.length}
              onClick={()=>setPage(p=>p+1)}>{tr('Suivant','Next')}</button>
          </div>
        </section>
      </>}
      <section className="panel">
        <div className="panel-heading"><div><h3>{tr('Limites méthodologiques','Methodological limits')}</h3></div></div>
        <p className="note">{tr(
          'Une synchronisation par timestamps n’est pas une calibration des latences matérielles. Les dérives ne peuvent être estimées qu’avec plusieurs paires exactes réparties dans le temps. L’appariement ordinal peut être erroné lorsqu’un trigger manque. Les signaux bruts ne sont jamais rééchantillonnés ni décalés.',
          'Timestamp synchronization does not calibrate hardware latency. Drift requires several correctly matched anchors spanning time. Ordinal pairing can fail if a trigger is missing. Raw signals are never shifted or resampled.')}</p>
      </section>
    </>}
  </div>
}
