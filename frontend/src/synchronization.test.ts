import { describe,expect,it } from 'vitest'
import type { EventMark } from './types'
import { alignmentReport,anchorsTSV,correctDeviceEvents,correctedTSV,
  fitClock,pairOrdinal,parseAnchorTable,parseDeviceEvents,tsvCell } from './synchronization'
import type { Anchor } from './synchronization'

describe('Robust clock synchronization',()=>{
  const offset=.238
  const ppm=55
  const slope=1+ppm/1e6
  const anchors:Anchor[]=Array.from({length:36},(_,i)=>{
    const device_s=4+3.1*i
    return {id:'a'+i,device_s,
      reference_s:offset+slope*device_s+.00025*Math.sin(i*.7)+(i===25?.02:0),
      label:i%2?'S 12':'S 11',included:true}
  })
  it('recovers clock offset and drift without being dominated by one missing/bad pulse',()=>{
    const fit=fitClock(anchors,'affine')
    expect(fit.n).toBe(36)
    expect(fit.offset_s).toBeCloseTo(offset,2)
    expect(Math.abs(fit.drift_ppm-ppm)).toBeLessThan(12)
    expect(fit.outliers).toBeGreaterThan(0)
    expect(fit.rmse_ms).toBeGreaterThan(1)
    expect(fit.warnings.join(' ')).toContain('physical')
    expect(fit.residuals).toHaveLength(36)
    expect(fit.window_s).toEqual([4,4+35*3.1])
  })
  it('keeps all residuals while excluding manually marked anchors',()=>{
    const copy=anchors.map(a=>({...a}))
    copy[25].included=false
    const fit=fitClock(copy,'affine')
    expect(fit.n).toBe(35)
    expect(fit.excluded).toBe(1)
    expect(fit.residuals.find(x=>x.id==='a25')?.included).toBe(false)
    expect(fit.rmse_ms).toBeLessThan(1)
    expect(anchorsTSV(copy,fit)).toContain('reference_s\tdevice_s')
    const report=alignmentReport(copy,fit,[])
    expect(report.enabled_anchors).toBe(35)
    expect(JSON.stringify(report)).not.toContain('samples')
  })
  it('fits a single-anchor offset but never a single-anchor affine drift',()=>{
    const one=[anchors[0]]
    const fit=fitClock(one,'offset')
    expect(fit.scale).toBe(1)
    expect(fit.drift_ppm).toBe(0)
    expect(fit.offset_s).toBeCloseTo(anchors[0].reference_s-anchors[0].device_s)
    expect(()=>fitClock(one,'affine')).toThrow(/at least 3/)
  })
  it('rejects invalid anchors or non-increasing clock transforms',()=>{
    expect(()=>fitClock(anchors.map(a=>({...a,device_s:5})),'affine')).toThrow()
    expect(()=>fitClock([{...anchors[0],reference_s:NaN}],'offset')).toThrow(/finite/)
    expect(()=>fitClock(anchors.map(a=>({...a,reference_s:-a.device_s+120})),'affine')).toThrow(/slope/)
  })
  it('transforms event onsets/durations and reports extrapolation explicitly',()=>{
    const fit=fitClock(anchors,'affine')
    const corrected=correctDeviceEvents([
      {device_s:10, duration_s:.25,label:'S 11',code:11},
      {device_s:123,duration_s:0,label:'S 12',code:12}
    ],fit)
    expect(corrected[0].reference_s).toBeCloseTo(offset+slope*10,3)
    expect(corrected[0].reference_duration_s).toBeCloseTo(.25*slope,5)
    expect(corrected[0].extrapolated).toBe(false)
    expect(corrected[1].extrapolated).toBe(true)
    expect(correctedTSV(corrected)).toContain('original_device_s')
  })
  it('imports verified explicit pairs and events with tab or quoted CSV',()=>{
    const parsed=parseAnchorTable('reference_s;device_s;label;included\n1.25;1.0;"S;11";true\n2.25;2.0;S12;no')
    expect(parsed).toHaveLength(2)
    expect(parsed[0].label).toBe('S;11')
    expect(parsed[1].included).toBe(false)
    expect(parseDeviceEvents('device_s,label,code,duration_s\n1.2,"Stimulus, 11",11,0.2\n2.5,B,12,0'))
      .toMatchObject([{device_s:1.2,label:'Stimulus, 11',code:11,duration_s:.2}])
    expect(()=>parseAnchorTable('reference_s,device_s\n1,2\n3')).toThrow(/column count/)
    expect(()=>parseDeviceEvents('foo,code\n12,11')).toThrow(/device_s/)
  })
  it('pairs by code occurrence but warns about repeated or missing triggers',()=>{
    const reference:EventMark[]=[
      {time:2,label:'S11',code:11,duration:0},
      {time:4,label:'S11',code:11,duration:0},
      {time:6,label:'S12',code:12,duration:0},
      {time:8,label:'S11',code:11,duration:0}
    ]
    const device=[
      {device_s:1,duration_s:0,label:'S11',code:11},
      {device_s:3,duration_s:0,label:'S12',code:12},
      {device_s:5,duration_s:0,label:'S11',code:11}
    ]
    const paired=pairOrdinal(reference,device)
    expect(paired.anchors).toHaveLength(3)
    expect(paired.unmatchedReference).toBe(1)
    expect(paired.warnings.join(' ')).toContain('Repeated')
    expect(paired.warnings.join(' ')).toContain('Ordinal')
  })
  it('protects formula-like text before TSV export',()=>{
    expect(tsvCell('=HYPERLINK("https://x")')).toMatch(/^'/)
    expect(tsvCell('-malicious')).toMatch(/^'/)
    expect(tsvCell('Stim 11')).toBe('Stim 11')
    expect(tsvCell(-12)).toBe('-12')
    expect(tsvCell('sample\tsecret')).toBe('sample secret')
  })
})
