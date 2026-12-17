import type { EventMark,TriggerDefinition } from './types'

/**
 * Affine alignment of independent acquisition clocks. Never changes samples.
 * Reference seconds ~= intercept + slope × secondary/device seconds.
 */
export type ClockMode='offset'|'affine'
export type Anchor={
  id:string; reference_s:number; device_s:number; label:string; included:boolean;code?:number
}
export type ExternalEvent={
  device_s:number; label:string; duration_s:number; code?:number
}
export type AlignmentResidual={
  id:string;device_s:number;reference_s:number;predicted_s:number;
  residual_ms:number; included:boolean;outlier:boolean
}
export type ClockFit={
  mode:ClockMode;offset_s:number;scale:number;drift_ppm:number;
  rmse_ms:number;median_abs_ms:number;max_abs_ms:number;
  n:number;excluded:number;outliers:number;window_s:[number,number];
  residuals:AlignmentResidual[];warnings:string[]
}
export type CorrectedEvent=ExternalEvent&{
  reference_s:number;reference_duration_s:number;extrapolated:boolean
}

const isFiniteNumber=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)
const median=(values:number[]):number=>{
  const data=[...values].sort((a,b)=>a-b)
  return data.length%2===1?data[(data.length-1)/2]:(data[data.length/2-1]+data[data.length/2])/2
}
const safeField=(field:string)=>field.replace(/\t|\r|\n/g,' ').trim()
export const tsvCell=(value:string|number|boolean|null|undefined)=>{
  if(value===null||value===undefined||value==='')return 'n/a'
  if(typeof value==='number')return Number.isFinite(value)?String(value):'n/a'
  const text=safeField(String(value))
  // Excel / spreadsheet applications may interpret text as a formula.
  return /^[=+@\t]|^-(?=[^0-9.])/.test(text)?"'"+text:text
}
export const asTSV=(headers:string[],rows:(string|number|boolean|null|undefined)[][])=>
  [headers.map(tsvCell).join('\t'),...rows.map(row=>row.map(tsvCell).join('\t'))].join('\n')+'\n'

/** Strict delimited text parser (semicolon/tab/comma, RFC 4180 quoted fields). */
function splitRows(source:string):string[][]{
  const input=source.replace(/^\uFEFF/,'').trim()
  if(!input)throw Error('Empty CSV/TSV file.')
  const header=input.slice(0,input.indexOf('\n')<0?input.length:input.indexOf('\n'))
  const delimiter=header.includes('\t')?'\t':header.includes(';')?';':','
  const rows:string[][]=[]
  let row:string[]=[],field='',quoted=false
  for(let i=0;i<input.length;i++){
    const c=input[i]
    if(c==='"'){
      if(quoted && input[i+1]==='"'){field+='"';i++}
      else quoted=!quoted
    }else if(c===delimiter&&!quoted){row.push(field);field=''}
    else if((c==='\n'||c==='\r')&&!quoted){
      if(c==='\r'&&input[i+1]==='\n')i++
      row.push(field);rows.push(row);row=[];field=''
    }else field+=c
  }
  if(quoted)throw Error('Unclosed quote in CSV/TSV file.')
  row.push(field);rows.push(row)
  if(rows.length<2)throw Error('CSV/TSV needs column headers and at least one data row.')
  const width=rows[0].length
  if(rows.some(r=>r.length!==width))throw Error('Inconsistent CSV/TSV column count.')
  if(rows.length>20001)throw Error('CSV/TSV exceeds 20,000 rows. Export a smaller event selection.')
  return rows
}
const key=(x:string)=>x.trim().toLowerCase().replace(/[\s_-]/g,'')
function tableData(source:string){
  const [headers,...rows]=splitRows(source)
  const fields=headers.map(key)
  const col=(names:string[])=>fields.findIndex(x=>names.map(key).includes(x))
  return {rows,fields,col}
}
const decimal=(raw:string,row:number,column:string)=>{
  const cleaned=raw.trim()
  const v=Number(cleaned.includes(',')&&!cleaned.includes('.')?cleaned.replace(',','.'):cleaned)
  if(!cleaned||!Number.isFinite(v))throw Error('Invalid '+column+' at row '+row+'.')
  return v
}
export function parseAnchorTable(text:string):Anchor[]{
  const {rows,col}=tableData(text)
  const ref=col(['reference_s','reference_time_s','ref_s','reference'])
  const dev=col(['device_s','device_time_s','secondary_s','device'])
  const refMs=col(['reference_ms','ref_ms','reference_time_ms'])
  const devMs=col(['device_ms','dev_ms','secondary_ms'])
  const label=col(['label','event','condition'])
  const codeCol=col(['code','trigger','value'])
  const enabled=col(['included','use','keep'])
  if((ref<0&&refMs<0)||(dev<0&&devMs<0)||
    (ref>=0&&refMs>=0)||(dev>=0&&devMs>=0))
    throw Error('Anchor table needs one reference_s/reference_ms and one device_s/device_ms column.')
  if(rows.length>1500)throw Error('At most 1,500 anchors are supported.')
  return rows.filter(r=>r.some(x=>x.trim())).map((row,i)=>{
    const reference_s=decimal(row[ref>=0?ref:refMs],i+2,'reference time')/(refMs>=0?1000:1)
    const device_s=decimal(row[dev>=0?dev:devMs],i+2,'device time')/(devMs>=0?1000:1)
    if(reference_s<0||device_s<0)throw Error('Anchor time cannot be negative (row '+(i+2)+').')
    const text=label<0?'':safeField(row[label])
    const encoded=codeCol>=0&&row[codeCol]?.trim()?Number(row[codeCol].trim()):NaN
    const codeFromLabel=/^(?:s|r|t|stim|stimulus|trigger)?\s*(\d+)$/i.exec(text)
    const code=Number.isSafeInteger(encoded)?encoded:
      codeFromLabel?Number(codeFromLabel[1]):undefined
    if(codeCol>=0&&row[codeCol]?.trim()&&!Number.isSafeInteger(encoded))
      throw Error('Invalid event code at anchor row '+(i+2)+'.')
    return {
      id:'csv-'+i,reference_s,device_s,label:text,code,
      included:enabled<0?!0:!['false','0','no','non','exclude'].includes(row[enabled].trim().toLowerCase())
    }
  })
}
export function parseDeviceEvents(text:string):ExternalEvent[]{
  const {rows,col}=tableData(text)
  const at=col(['device_s','time_s','onset_s','onset','timestamp_s','device_time_s'])
  const atMs=col(['device_ms','time_ms','onset_ms','timestamp_ms'])
  const lab=col(['label','event','trial_type','meaning'])
  const codeAt=col(['code','trigger','value'])
  const dur=col(['duration_s','duration'])
  const durMs=col(['duration_ms'])
  if((at<0&&atMs<0)||(at>=0&&atMs>=0))
    throw Error('Device event table needs exactly one device_s/time_s/onset or device_ms column.')
  return rows.filter(r=>r.some(x=>x.trim())).map((row,i)=>{
    const device_s=decimal(row[at>=0?at:atMs],i+2,'device time')/(atMs>=0?1000:1)
    const duration_s=dur>=0&&row[dur].trim()?decimal(row[dur],i+2,'duration_s'):
      durMs>=0&&row[durMs].trim()?decimal(row[durMs],i+2,'duration_ms')/1000:0
    if(device_s<0||duration_s<0)throw Error('Negative onset/duration at row '+(i+2)+'.')
    const label=lab<0?'':safeField(row[lab])
    let code:number|undefined
    if(codeAt>=0&&row[codeAt].trim()&&row[codeAt].trim().toLowerCase()!=='n/a'){
      code=decimal(row[codeAt],i+2,'code')
      if(!Number.isSafeInteger(code))throw Error('Trigger code must be an integer.')
    }
    return {device_s,duration_s,code,label:label||String(code??'unlabeled')}
  }).sort((a,b)=>a.device_s-b.device_s)
}
function eventKey(ev:{label:string;code?:number}):string{
  return isFiniteNumber(ev.code)?'#'+ev.code:String(ev.label).trim().toLowerCase()
}
/** Order-based pairing is intentionally disclosed; it is unsafe if pulses were lost. */
export function pairOrdinal(reference:EventMark[],external:ExternalEvent[]):{
  anchors:Anchor[];warnings:string[];unmatchedReference:number;unmatchedDevice:number
}{
  const groups=new Map<string,ExternalEvent[]>()
  for(const event of external){
    const code=eventKey(event)
    if(!groups.has(code))groups.set(code,[])
    groups.get(code)!.push(event)
  }
  for(const group of groups.values())group.sort((a,b)=>a.device_s-b.device_s)
  const used=new Map<string,number>(),anchors:Anchor[]=[]
  let missing=0,repeated=false
  const refs=[...reference].sort((a,b)=>a.time-b.time)
  for(const ev of refs){
    if(!isFiniteNumber(ev.time)||ev.time<0)continue
    const code=eventKey(ev)
    const group=groups.get(code)||[]
    const n=used.get(code)||0
    if(n===1)repeated=true
    if(n>=group.length){missing++;continue}
    const other=group[n]
    anchors.push({
      id:'ord-'+anchors.length,reference_s:ev.time,device_s:other.device_s,
      label:ev.label,code:ev.code,included:true
    })
    used.set(code,n+1)
  }
  const unmatchedDevice=[...groups].reduce((sum,[label,items])=>sum+items.length-(used.get(label)||0),0)
  const warnings:string[]=['Ordinal matching assumes that repeated codes retain the same order in both devices. Review every pair.']
  if(repeated)warnings.push('Repeated codes detected: an omitted pulse can shift subsequent event pairings.')
  if(missing||unmatchedDevice)warnings.push(
    String(missing)+' unmatched reference events; '+String(unmatchedDevice)+' unmatched device events.')
  return {anchors,warnings,unmatchedReference:missing,unmatchedDevice}
}
function medianSlope(points:Anchor[]):number{
  const ordered=[...points].sort((a,b)=>a.device_s-b.device_s)
  const stride=Math.max(1,Math.ceil(ordered.length/100))
  const subs=ordered.filter((_,i)=>i%stride===0)
  const slopes:number[]=[]
  for(let i=0;i<subs.length;i++)for(let j=i+1;j<subs.length;j++){
    const dx=subs[j].device_s-subs[i].device_s
    if(Math.abs(dx)>1e-12)slopes.push((subs[j].reference_s-subs[i].reference_s)/dx)
  }
  if(!slopes.length)throw Error('Distinct device times are required to estimate clock drift.')
  return median(slopes)
}
function weightedRegression(points:Anchor[],weights:number[]):{offset:number;scale:number}{
  let sw=0,mx=0,my=0
  for(let i=0;i<points.length;i++){
    const w=weights[i];sw+=w;mx+=w*points[i].device_s;my+=w*points[i].reference_s
  }
  if(sw<=0)throw Error('No valid weighted pairs.')
  mx/=sw;my/=sw
  let xy=0,xx=0
  for(let i=0;i<points.length;i++){
    const dx=points[i].device_s-mx,dy=points[i].reference_s-my
    xy+=weights[i]*dx*dy;xx+=weights[i]*dx*dx
  }
  if(xx<=1e-18)throw Error('Insufficient device time span for drift estimation.')
  const scale=xy/xx
  return {offset:my-scale*mx,scale}
}
export function fitClock(anchors:Anchor[],mode:ClockMode):ClockFit{
  if(anchors.length>1500)throw Error('Too many clock anchors (max 1,500).')
  const active=anchors.filter(a=>a.included)
  const minimum=mode==='affine'?3:1
  if(active.length<minimum)throw Error('Clock model needs at least '+minimum+' enabled anchor(s).')
  for(const a of anchors){
    if(!isFiniteNumber(a.reference_s)||!isFiniteNumber(a.device_s)||
      a.reference_s<0||a.device_s<0)throw Error('Anchor times must be finite nonnegative numbers.')
  }
  if(active.length>1){
    const chronological=[...active].sort((a,b)=>a.device_s-b.device_s)
    for(let i=1;i<chronological.length;i++){
      if(chronological[i].device_s-chronological[i-1].device_s<=1e-10 ||
         chronological[i].reference_s-chronological[i-1].reference_s<=1e-10)
        throw Error('Crossed or duplicate clock anchors: verify correspondence order or device clock resets.')
    }
  }
  let scale=1,offset=median(active.map(a=>a.reference_s-a.device_s))
  if(mode==='affine'){
    scale=medianSlope(active)
    if(!isFiniteNumber(scale)||scale<=0||scale>2)throw Error('Implausible clock slope. Check anchor matching.')
    offset=median(active.map(a=>a.reference_s-scale*a.device_s))
    // Robust regression: initialize with a pairwise slope estimator, then use
    // Huber weights against large residuals, keeping all observations auditable.
    for(let iter=0;iter<24;iter++){
      const residual=active.map(a=>a.reference_s-(offset+scale*a.device_s))
      const center=median(residual)
      const mad=median(residual.map(x=>Math.abs(x-center)))
      const sigma=Math.max(1e-6,1.4826*mad)
      const cutoff=1.5*sigma
      const weights=residual.map(r=>Math.min(1,cutoff/Math.max(1e-12,Math.abs(r-center))))
      const next=weightedRegression(active,weights)
      if(!Number.isFinite(next.scale)||next.scale<=0||next.scale>2)
        throw Error('Clock slope became implausible. Inspect anchor pairs.')
      if(Math.abs(next.scale-scale)<1e-11&&Math.abs(next.offset-offset)<1e-8){
        offset=next.offset;scale=next.scale;break
      }
      offset=next.offset;scale=next.scale
    }
  }
  const activeResidual=active.map(a=>1000*(a.reference_s-(offset+scale*a.device_s)))
  const center=median(activeResidual),mad=median(activeResidual.map(r=>Math.abs(r-center)))
  const threshold=Math.max(3,3*1.4826*mad)
  const residuals=anchors.map(a=>{
    const predicted_s=offset+scale*a.device_s
    const residual_ms=1000*(a.reference_s-predicted_s)
    return {id:a.id,reference_s:a.reference_s,device_s:a.device_s,predicted_s,
      residual_ms,included:a.included,outlier:a.included&&Math.abs(residual_ms-center)>threshold}
  })
  const window_s:[number,number]=[
    Math.min(...active.map(x=>x.device_s)),Math.max(...active.map(x=>x.device_s))
  ]
  const errors=activeResidual.map(Math.abs)
  const warnings:string[]=[]
  if(active.length<5&&mode==='affine')warnings.push('Fewer than five anchors: the drift fit is highly sensitive to pairing errors.')
  if(mode==='affine'&&window_s[1]-window_s[0]<10)
    warnings.push('Short anchor span (<10 s): ppm drift is poorly constrained over a longer recording.')
  if(Math.abs((scale-1)*1e6)>1000)
    warnings.push('Estimated drift exceeds 1,000 ppm. Check clock units and event matching.')
  if(activeResidual.some(r=>Math.abs(r-center)>threshold))
    warnings.push('Residual outliers detected: inspect the paired anchors and acquisition hardware.')
  if(mode==='offset')warnings.push('Offset-only model assumes identical clock rates (no drift correction).')
  warnings.push('The fit estimates relative timestamp alignment; it cannot measure physical sensor or stimulus latency.')
  return {
    mode,offset_s:offset,scale,drift_ppm:(scale-1)*1e6,
    n:active.length,excluded:anchors.length-active.length,
    outliers:residuals.filter(r=>r.outlier).length,
    rmse_ms:Math.sqrt(activeResidual.reduce((sum,r)=>sum+r*r,0)/active.length),
    median_abs_ms:median(errors),max_abs_ms:Math.max(...errors),
    residuals,window_s,warnings
  }
}
export function correctDeviceEvents(events:ExternalEvent[],fit:ClockFit):CorrectedEvent[]{
  if(events.length>20000)throw Error('Too many device events to export.')
  return events.map(ev=>{
    if(!isFiniteNumber(ev.device_s)||ev.device_s<0||
       !isFiniteNumber(ev.duration_s)||ev.duration_s<0)
      throw Error('Invalid device event.')
    return {...ev,reference_s:fit.offset_s+fit.scale*ev.device_s,
      reference_duration_s:fit.scale*ev.duration_s,
      extrapolated:ev.device_s<fit.window_s[0]||ev.device_s>fit.window_s[1]}
  })
}
export type ResidualGroup={
  label:string;n:number;mean_ms:number;median_ms:number;mad_ms:number;rmse_ms:number
}
/** Descriptive residual grouping, not a sensor-latency measurement. */
export function residualByLabel(anchors:Anchor[],fit:ClockFit):ResidualGroup[]{
  const groups=new Map<string,number[]>()
  const lookup=new Map(fit.residuals.map(r=>[r.id,r]))
  for(const anchor of anchors){
    if(!anchor.included)continue
    const r=lookup.get(anchor.id)
    if(!r)continue
    const key=anchor.label.trim()||'unlabeled'
    if(!groups.has(key))groups.set(key,[])
    groups.get(key)!.push(r.residual_ms)
  }
  return [...groups].map(([label,values])=>{
    const med=median(values)
    return {label,n:values.length,
      mean_ms:values.reduce((a,b)=>a+b,0)/values.length,
      median_ms:med,mad_ms:median(values.map(v=>Math.abs(v-med))),
      rmse_ms:Math.sqrt(values.reduce((sum,v)=>sum+v*v,0)/values.length)}
  }).sort((a,b)=>b.n-a.n||a.label.localeCompare(b.label)).slice(0,100)
}

export function residualByCondition(anchors:Anchor[],fit:ClockFit,
  definitions:TriggerDefinition[]):ResidualGroup[]{
  const codeToConditions=new Map<number,string[]>()
  for(const definition of definitions){
    if(!Number.isSafeInteger(definition.code))continue
    codeToConditions.set(definition.code,
      [...new Set(definition.conditions.map(x=>x.trim()).filter(Boolean))])
  }
  const lookup=new Map(fit.residuals.map(x=>[x.id,x]))
  const grouped=new Map<string,number[]>()
  for(const anchor of anchors){
    if(!anchor.included||anchor.code===undefined)continue
    const residual=lookup.get(anchor.id)
    if(!residual)continue
    for(const condition of codeToConditions.get(anchor.code)||[]){
      if(!grouped.has(condition))grouped.set(condition,[])
      grouped.get(condition)!.push(residual.residual_ms)
    }
  }
  return [...grouped].map(([label,values])=>{
    const med=median(values)
    return {label,n:values.length,
      mean_ms:values.reduce((sum,value)=>sum+value,0)/values.length,
      median_ms:med,mad_ms:median(values.map(v=>Math.abs(v-med))),
      rmse_ms:Math.sqrt(values.reduce((sum,v)=>sum+v*v,0)/values.length)}
  }).sort((a,b)=>b.n-a.n||a.label.localeCompare(b.label)).slice(0,100)
}

export function anchorsTSV(anchors:Anchor[],fit:ClockFit):string{
  const lookup=new Map(fit.residuals.map(x=>[x.id,x]))
  return asTSV(['reference_s','device_s','code','label','included','fitted_reference_s','residual_ms','outlier'],
    anchors.map(a=>[a.reference_s,a.device_s,a.code??null,a.label,a.included,
      lookup.get(a.id)?.predicted_s,lookup.get(a.id)?.residual_ms,lookup.get(a.id)?.outlier]))
}
export function correctedTSV(events:CorrectedEvent[]):string{
  return asTSV(['onset','duration','trial_type','value','original_device_s','extrapolated'],
    events.map(e=>[e.reference_s,e.reference_duration_s,e.label,e.code??null,
      e.device_s,e.extrapolated]))
}
export function alignmentReport(anchors:Anchor[],fit:ClockFit,events:CorrectedEvent[]){
  return {schema:'neurocanvas.clock-alignment.v1',generated_at:new Date().toISOString(),
    model:fit.mode,offset_seconds:fit.offset_s,device_to_reference_scale:fit.scale,
    clock_drift_ppm:fit.drift_ppm,
    residual_rmse_ms:fit.rmse_ms,residual_median_absolute_ms:fit.median_abs_ms,
    residual_maximum_absolute_ms:fit.max_abs_ms,
    enabled_anchors:fit.n,excluded_anchors:fit.excluded,residual_outliers:fit.outliers,
    anchor_device_range_s:fit.window_s,
    extrapolated_events:events.filter(e=>e.extrapolated).length,
    warnings:[...fit.warnings],
    anchors:anchors.map(a=>({
      reference_s:a.reference_s,device_s:a.device_s,code:a.code??null,label:a.label,included:a.included,
      residual_ms:fit.residuals.find(r=>r.id===a.id)?.residual_ms
    })),
    provenance:'No raw physiological samples. Independent acquisition clock mapping; not a measured physical transmission delay.'}
}
