import {build} from 'esbuild'
import fs from 'node:fs'
const read = path=>fs.readFileSync(path,'utf8')
const data = path=>fs.readFileSync(path).toString('base64')
const result=await build({entryPoints:['src/game.js'],write:false,bundle:true,format:'iife',target:'es2020',minify:true,legalComments:'inline'})
let html=read('src/shell.html').replace('/*style*/',()=>read('src/ui.css')).replace('/*logic*/',()=>result.outputFiles[0].text.replaceAll('</script', '<\\/script'))
  .replace('@title',()=>read('assets/title.svg'))
  .replace('@art',()=>data('assets/pier.png'))
  .replace('FONT_DATA',()=>data('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2'))
const thirdParty=['three/LICENSE','lucide/LICENSE','@fontsource/barlow-condensed/LICENSE'].map(x=>x+'\n'+read('node_modules/'+x)).join('\n\n')
const licenses=read('LICENSE')+'\n'+thirdParty
html=html.replace('<!--licenses-->',()=>'<script type="text/plain" id="licenses">'+licenses+'</script>')
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync('dist/index.html',html)
fs.mkdirSync('docs',{recursive:true})
fs.writeFileSync('docs/THIRD_PARTY_NOTICES.txt',thirdParty)
console.log('dist/index.html', Buffer.byteLength(html))
