import {readFileSync, writeFileSync} from 'node:fs';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g,'\n').trim();
const code = ['parse', 'report', 'app'].map(name => read('src/'+name+'.js')).join('\n');
const demo = JSON.stringify(read('examples/rover.log')).replaceAll('<','\\u003c');
const html = read('src/shell.html')
  .replace('/* STYLE */', () => '\n'+read('src/style.css')+'\n')
  .replace('/* SCRIPTS */', () => '\nconst EXAMPLE = '+demo+';\n'+code+'\n');
writeFileSync(new URL('index.html', import.meta.url), html+'\n');
