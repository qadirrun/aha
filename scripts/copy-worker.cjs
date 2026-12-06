const fs=require('node:fs');const path=require('node:path');
const base=path.dirname(require.resolve('pdfjs-dist/package.json'));
const out=path.join(__dirname,'../public/pdfjs');fs.mkdirSync(out,{recursive:true});
for(const file of ['pdf.min.mjs','pdf.worker.min.mjs'])fs.copyFileSync(path.join(base,'build',file),path.join(out,file));
for(const dir of ['cmaps','standard_fonts','wasm'])if(fs.existsSync(path.join(base,dir)))fs.cpSync(path.join(base,dir),path.join(out,dir),{recursive:true});
