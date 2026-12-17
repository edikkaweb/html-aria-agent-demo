import {readFile, writeFile, rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {staticHTML} from './observations-view.js';
const root = new URL('.', import.meta.url);
export async function renderObservations({check=false}={}) {
  const measurementFile='preuves/2026-10-08/controle-v21/results/measurements.json';
  const observations=JSON.parse(await readFile(new URL('observations.json',root),'utf8'));
  const {activation}=JSON.parse(await readFile(new URL(measurementFile,root),'utf8'));
  if (activation.length!==9) throw new Error('Nine activation records required');
  const generated = new Map();
  for (const name of ['index','index-en']) {
    const template=await readFile(new URL(name+'.template.html',root),'utf8');
    for (const marker of ['OBSERVATIONS','ACTIVATION']) {
      if(template.split('<!-- '+marker+' -->').length!==2) throw new Error('Expected one '+marker+' marker');
    }
    const table=['b','c','c-tabindex-minus-one'].map((variant,i)=>{
      const label=['B · div + ARIA','C · button','C · button <code>tabindex="-1"</code>'][i];
      const counts=['click','press','tab'].map(method=>{
        const values=activation.filter(row=>row.variant===variant && row.method===method);
        if(values.length!==1 || !/^[01]$/.test(values[0].count)) throw new Error('Missing or ambiguous activation');
        return '<td>'+Number(values[0].count)+'</td>';
      });
      return '<tr><th scope="row">'+label+'</th>'+counts.join('')+'</tr>';
    }).join('\n');
    generated.set(name+'.html',template.replace('<!-- OBSERVATIONS -->',()=>staticHTML(observations,name==='index-en')).replace('<!-- ACTIVATION -->',table));
  }
  const files = ['index.template.html','index-en.template.html',...generated.keys(),'favicon.svg','observations.json',measurementFile,'replay-focus.mjs','replay-2026-12-17.json','observations-view.js','results.js','presentation.css','render-observations.mjs'];
  const hashes = {};
  for (const file of files) hashes[file] = createHash('sha256').update(generated.get(file) ?? await readFile(new URL(file,root))).digest('hex');
  const manifest = JSON.stringify({scope:'Présentation générée uniquement ; ne valide pas les variantes et ne modifie aucun relevé.',method:'SHA-256 des octets ; manifeste exclu de lui-même.',sources:['observations.json',measurementFile],selection:'date UTC décroissante, puis index décroissant, sans filtrage de statut',hashes},null,2)+'\n';
  for(const [file,content] of [...generated,['presentation-manifest.json',manifest]]) {
    if(check) {if(await readFile(new URL(file,root),'utf8')!==content) throw new Error(`${file} doit être régénéré`);}
    else {await writeFile(new URL(file+'.tmp',root),content);await rename(new URL(file+'.tmp',root),new URL(file,root));}
  }
}
if (process.argv[1]===fileURLToPath(import.meta.url)) {
  await renderObservations({check:process.argv.includes('--check')});
  console.log('Présentation statique et manifeste : cohérents.');
}
