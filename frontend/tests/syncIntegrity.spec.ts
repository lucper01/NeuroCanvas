import { test,expect } from '@playwright/test'

test.describe('NeuroCanvas v0.7 scientific interoperability',()=>{
  test.use({locale:'fr-FR'})
  const navigate=async(page:import('@playwright/test').Page,isMobile:boolean,title:string)=>{
    if(isMobile)await page.getByRole('button',{name:'Menu',exact:true}).click()
    await page.getByRole('button',{name:title,exact:true}).click()
  }

  test('audits acquisition, fits multimodal clock drift and exports all provenance',
    async({page,isMobile})=>{
      await page.goto('/')
      await navigate(page,isMobile,'Sync & Integrity Lab')
      const workbench=page.locator('.sync-workbench')
      await expect(workbench).toBeVisible()
      await expect(workbench.getByRole('heading',{name:'Diagnostic de l’acquisition'})).toBeVisible()
      await expect(workbench.getByText('Données synthétiques')).toBeVisible()

      const audit=page.waitForEvent('download')
      await workbench.getByRole('button',{name:'JSON',exact:true}).click()
      expect((await audit).suggestedFilename()).toBe('neurocanvas_integrity.json')

      await workbench.getByRole('tab',{name:'Synchronisation multimodale'}).click()
      await workbench.getByRole('button',{name:'Démonstration synthétique'}).click()
      await expect(workbench.getByRole('heading',{name:'Estimation temporelle'})).toBeVisible()
      await expect(workbench.locator('.sync-residual-plot .main-svg').first()).toBeVisible()
      await expect(workbench.getByRole('heading',{name:'Résidus par condition regroupée'})).toBeVisible()
      await expect(workbench.getByText('Visual',{exact:true}).first()).toBeVisible()
      await expect(workbench.locator('.sync-group-report').first().locator('tbody tr')).toHaveCount(3)
      await expect(workbench.locator('.sync-table-wrap').last().locator('tbody tr')).toHaveCount(24)
      await workbench.getByRole('checkbox',{name:'Utiliser la paire demo-16'}).uncheck()
      await expect(workbench.getByText('23',{exact:true}).first()).toBeVisible()

      const exported=page.waitForEvent('download')
      await workbench.getByRole('button',{name:'Rapport d’alignement JSON'}).click()
      expect((await exported).suggestedFilename()).toBe('neurocanvas_clock_alignment.json')
      const events=page.waitForEvent('download')
      await workbench.getByRole('button',{name:'Événements corrigés'}).click()
      expect((await events).suggestedFilename()).toBe('neurocanvas_aligned_events.tsv')
    })

  test('imports explicit anchor CSV and prepares honest BIDS-oriented sidecars',
    async({page,isMobile})=>{
      await page.goto('/')
      await navigate(page,isMobile,'Sync & Integrity Lab')
      const studio=page.locator('.sync-workbench')
      await studio.getByRole('tab',{name:'Synchronisation multimodale'}).click()
      await studio.locator('input[type=file]').first().setInputFiles({
        name:'anchors.csv',mimeType:'text/csv',
        buffer:Buffer.from('reference_s,device_s,label,included\n1.25,1.0,11,true\n2.25,2.0,12,true\n3.25,3.0,11,true')
      })
      await expect(studio.getByRole('heading',{name:'Estimation temporelle'})).toBeVisible()
      await expect(studio.locator('.sync-table-wrap').last().locator('tbody tr')).toHaveCount(3)

      await navigate(page,isMobile,'Export & Reproducibility')
      await expect(page.getByRole('heading',{name:'Interopérabilité BIDS : événements et canaux'})).toBeVisible()
      await page.getByRole('button',{name:'Préparer les métadonnées'}).click()
      await expect(page.getByText('sub-anonymous_task-signals_events.tsv')).toBeVisible()
      const files=page.locator('.bids-file-list')
      await expect(files.locator(':scope > div')).toHaveCount(5)
      const zipped=page.waitForEvent('download')
      await page.getByRole('button',{name:'Télécharger toutes les métadonnées (ZIP)'}).click()
      expect((await zipped).suggestedFilename()).toBe('sub-anonymous_task-signals_metadata.zip')
      const download=page.waitForEvent('download')
      await files.locator('button').first().click()
      expect((await download).suggestedFilename()).toBe('sub-anonymous_task-signals_events.tsv')
      await expect(page.getByText('Aucun signal physiologique n’est inclus.',{exact:false})).toBeVisible()
    })
})
