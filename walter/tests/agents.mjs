import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import {pathToFileURL} from 'node:url'
const browser = await chromium.launch({ channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-networking']})
const errors=[]
const offline=process.argv.includes('offline')
const live=process.argv.includes('run')
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 page.setDefaultTimeout(7500)
 page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
 const preview=async name=>{
   await page.waitForTimeout(540)
   const size=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.body.scrollHeight])
   console.log(name,size)
   await page.screenshot({path:resolve('../../work/live/'+(offline?'file-':'')+name+'.png')})
   assert.equal(size[0],size[1])
 }
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 await page.goto((offline?pathToFileURL(resolve('../../outputs/Walter.html')).href:process.env.ROOM||'http://127.0.0.1:5194/')+'#agents/CMP-ECP-003')
 await page.getByText('Hold the switch',{exact:true}).waitFor()
 if(live){
   const done=page.waitForResponse(r=>r.url().endsWith('/api/agents')&&r.request().method()==='POST',{timeout:75000})
   await click('Run agents')
   const response=await done
   assert.equal(response.status(),200)
   const report=await response.json()
   console.log(report.mode,report.trace.scores)
   assert.equal(report.trace.scores.live_sends,0)
   assert.ok(report.trace.steps.length>=9)
   await page.getByText('Completed run',{exact:true}).waitFor()
 }
 await preview('agents')
 await page.locator('.agStep>button').nth(3).click()
 await page.locator('.agDetail').getByText(/shipments/).waitFor()
 await click('Signals'); await preview('signals')
 await click('Business case'); await page.getByText('€3,150',{exact:true}).waitFor(); await preview('economics')
 await page.getByLabel('Cases each month').fill('30')
 await page.getByText('−€2,115',{exact:true}).waitFor()
 await click('Reset')
 await click('Run history'); await preview('trace')
 await click('Review')
 await page.getByLabel('Review part').selectOption('CMP-ECP-001')
 await page.locator('.agDecision').waitFor()
 await preview('alert')
 const dispatch=page.getByRole('button',{name:'Review dispatch request'})
 if(await dispatch.count()){
   await dispatch.click();assert.match(await page.getByLabel('Dispatch request').inputValue(),/020-48113304/)
   await page.keyboard.press('Escape')
 }
 for(const width of [1280,1024,390,340]){
   await page.setViewportSize({width,height:844})
   await preview('agent-'+width)
   if(width===390)for(const tab of ['Signals','Business case','Run history','Review']){await click(tab);await preview('mobile-'+tab)}
 }
 await page.setViewportSize({width:1440,height:900})
 await page.getByLabel('Review part').selectOption('CMP-ECP-003')
 await click('Review correction draft')
 assert.match(await page.getByLabel('Review draft').inputValue(),/rev C/)
 await click('Add question')
 await page.getByRole('button',{name:'Added to draft'}).waitFor()
 await page.keyboard.press('Escape')
 await click('Compare sourcing')
 await page.locator('.routeSelect').first().waitFor()
 assert.match(page.url(),/#paths/)
 assert.deepEqual(errors,[])
} finally{await browser.close()}
