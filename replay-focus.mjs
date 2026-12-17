// Read-only replay. No MCP dependency, no report written into the archive.
// Each observation starts in a fresh context. Record focus before pressing Enter.
import {readFile} from 'node:fs/promises';
import {chromium, firefox, webkit} from 'playwright';
import {serve} from './serve.mjs';
import assert from 'node:assert/strict';

const engines = {chromium, firefox, webkit};
const engine = process.env.BROWSER || 'chromium';
assert.ok(Object.hasOwn(engines,engine),'BROWSER=chromium|firefox|webkit');
const {activation}=JSON.parse(await readFile(new URL('preuves/2026-10-08/controle-v21/results/measurements.json',import.meta.url)));
assert.equal(activation.length,9);
const tab=engine==='webkit' && process.platform==='darwin' ? 'Alt+Tab' : 'Tab';
const server=await serve({port:0});
const base='http://127.0.0.1:'+server.address().port+'/html-aria-agent-demo/';
const rows=[];
let browser;
try {
  browser=await engines[engine].launch({channel:process.env.CHANNEL||undefined});
  for (const {variant,method,count,beforeActivation} of activation) {
    assert.ok(['b','c','c-tabindex-minus-one'].includes(variant));
    assert.ok(['click','press','tab'].includes(method));
    const context=await browser.newContext({serviceWorkers:'block'});
    try {
      await context.route('**/*',route=>route.request().url().startsWith(base) ? route.continue() : route.abort());
      const page=await context.newPage();
      await page.goto(base+variant[0]+'.html');
      const command=page.locator('#command');
      if(variant==='c-tabindex-minus-one') await command.evaluate(el=>el.tabIndex=-1);
      const counter=page.locator('#count');
      assert.equal(await counter.innerText(),'0');
      const stops=[];
      if(method==='click') await command.click();
      if(method==='press') await command.press('Enter');
      if(method==='tab'){
        for(let i=0;i<2;i++){
          await page.keyboard.press(tab);
          stops.push(await page.evaluate(()=>document.activeElement.id));
        }
        await page.keyboard.press('Enter');
      }
      const observed=await counter.innerText();
      const match=observed===count && (method!=='tab'||(stops[0]==='start'&&stops[1]===beforeActivation.id));
      rows.push({variant,method,stops,observed,expected:count,match});
    } finally {await context.close();}
  }
  console.log(JSON.stringify({date:new Date().toISOString(),engine,version:browser.version(),platform:process.platform,tab,rows},null,2));
  if(rows.some(row=>!row.match)) process.exitCode=1;
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
