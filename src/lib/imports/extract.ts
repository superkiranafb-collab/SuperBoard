"use client";
export type ImportSheet={name:string;table:string[][]};
export type ExtractedImport={sheets:ImportSheet[];warnings:string[];ocr:boolean;fileHash:string};
export function parseDelimited(text:string,delimiter?:string):string[][]{
 const delim=delimiter || (text.split(/\r?\n/)[0]?.includes("\t")?"\t":",");const rows:string[][]=[];let row:string[]=[],cell="",quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(ch===delim&&!quoted){row.push(cell);cell="";}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(c=>c.trim()))rows.push(row);row=[];cell="";}else cell+=ch;}
 if(quoted)throw Error("An opening quote has no closing quote in the CSV/TSV.");row.push(cell);if(row.some(c=>c.trim()))rows.push(row);return rows;
}
export function toTsv(table:string[][]){return table.map(row=>row.map(c=>/[\t\n"\r]/.test(c)?`"${c.replace(/"/g,'""')}"`:c).join("\t")).join("\n");}
type TextBox={x:number;y:number;right:number;text:string};
function boxesToTable(boxes:TextBox[],tolerance=4){
 const groups:{y:number;cells:TextBox[]}[]=[];for(const b of boxes.sort((a,b)=>a.y-b.y||a.x-b.x)){if(!b.text.trim())continue;const g=groups.find(g=>Math.abs(g.y-b.y)<=tolerance);if(g)g.cells.push(b);else groups.push({y:b.y,cells:[b]});}
 return groups.sort((a,b)=>a.y-b.y).map(g=>{const cells:string[]=[];let right=-Infinity;for(const b of g.cells.sort((a,b)=>a.x-b.x)){if(cells.length&&b.x-right<12)cells[cells.length-1]+=" "+b.text;else cells.push(b.text);right=b.right;}return cells;});
}
const scripts=new Map<string,Promise<void>>();
function loadScript(path:string){let promise=scripts.get(path);if(!promise){promise=new Promise<void>((resolve,reject)=>{const script=document.createElement("script");script.src=path;script.onload=()=>resolve();script.onerror=()=>{scripts.delete(path);reject(Error("Could not load the file reader. Refresh and retry."));};document.head.appendChild(script);});scripts.set(path,promise);}return promise;}
export async function extractImportFile(file:File,progress:(s:string)=>void,forceOcr=false):Promise<ExtractedImport>{
 if(file.size>12*1024*1024)throw Error("Maximum upload size is 12 MB. Split larger files.");
 const buffer=await file.arrayBuffer();const digest=await crypto.subtle.digest("SHA-256",buffer);const fileHash=Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,"0")).join("");const ext=file.name.split('.').at(-1)?.toLowerCase();
 const warnings:string[]=[];let ocr=false;const sheets:ImportSheet[]=[];
 if(ext==="csv"){sheets.push({name:"CSV",table:parseDelimited(new TextDecoder().decode(buffer).replace(/^\uFEFF/,""))});}
 else if(ext==="xlsx"){
  progress("Reading Excel workbook…");await loadScript("/import-workers/exceljs.min.js");const {Workbook}=(window as unknown as {ExcelJS:typeof import("exceljs")}).ExcelJS;const wb=new Workbook();await wb.xlsx.load(buffer);wb.eachSheet(sheet=>{if(sheet.state!=="visible"||sheet.name==="Instructions")return;const table:string[][]=[];if(sheet.rowCount>510||sheet.columnCount>60)throw Error("Each sheet must have at most 500 data rows and 60 columns. Split the workbook.");sheet.eachRow({includeEmpty:true},row=>{const values:string[]=[];for(let i=1;i<=sheet.columnCount;i++){const cell=row.getCell(i);if(cell.type===6)throw Error("Excel formulas are not evaluated. Paste values only before uploading.");values.push(cell.value instanceof Date?cell.value.toISOString().slice(0,10):cell.text||"");}table.push(values);});if(table.some(r=>r.some(Boolean)))sheets.push({name:sheet.name,table});});
 }else if(ext==="pdf"){
  progress("Reading PDF…");const pdfModulePath="/import-workers/pdf.min.mjs";const pdfjs:typeof import("pdfjs-dist")=await import(/* webpackIgnore: true */ pdfModulePath);pdfjs.GlobalWorkerOptions.workerSrc="/import-workers/pdf.worker.min.mjs";const pdf=await pdfjs.getDocument({data:buffer,isEvalSupported:false}).promise;
  if(pdf.numPages>20){await pdf.destroy();throw Error("PDFs are limited to 20 pages. Split longer documents.");}
  let worker:Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>|null=null;const combined:string[][]=[];
  try{for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){
   progress(`Reading PDF page ${pageNo}/${pdf.numPages}…`);const page=await pdf.getPage(pageNo);const content=await page.getTextContent();const boxes:TextBox[]=content.items.filter((x):x is import("pdfjs-dist/types/src/display/api").TextItem=>"str"in x).map(t=>({x:t.transform[4],y:-t.transform[5],right:t.transform[4]+t.width,text:t.str}));
   if(forceOcr||boxes.reduce((s,b)=>s+b.text.trim().length,0)<35){
    ocr=true;progress(`OCR page ${pageNo}/${pdf.numPages} — this can take a minute…`);
    if(!worker){await loadScript("/import-workers/tesseract.min.js");const {createWorker}=(window as unknown as {Tesseract:typeof import("tesseract.js")}).Tesseract;worker=await createWorker("eng",1,{workerPath:"/import-workers/tesseract-worker.min.js",corePath:"/import-workers/tesseract-core-simd-lstm.wasm.js",langPath:"/import-workers",logger:m=>{if(m.status==="recognizing text")progress(`OCR page ${pageNo}/${pdf.numPages}: ${Math.round(m.progress*100)}%`);}});}
    const scale=Math.min(2,2200/page.getViewport({scale:1}).width);const viewport=page.getViewport({scale});const canvas=document.createElement("canvas");canvas.width=viewport.width;canvas.height=viewport.height;await page.render({canvasContext:canvas.getContext("2d")!,viewport}).promise;
    const result=await worker.recognize(canvas,{}, {blocks:true});const ocrBoxes:TextBox[]=[];for(const block of result.data.blocks||[])for(const paragraph of block.paragraphs)for(const line of paragraph.lines)for(const word of line.words)ocrBoxes.push({x:word.bbox.x0/scale,y:word.bbox.y0/scale,right:word.bbox.x1/scale,text:word.text});
    combined.push(...(ocrBoxes.length?boxesToTable(ocrBoxes,6):result.data.text.split('\n').filter(Boolean).map(l=>l.split(/\s{2,}|\t/))));canvas.width=1;canvas.height=1;if(result.data.confidence<80)warnings.push(`Page ${pageNo}: OCR confidence is low; verify every value.`);
   }else combined.push(...boxesToTable(boxes));page.cleanup();
  }}finally{await worker?.terminate();await pdf.destroy();}
  sheets.push({name:"PDF extraction",table:combined});warnings.push("PDF layouts are not standardized. Select the real table header, remove repeated headers/totals, and review every column. Use the editable table if extraction is misaligned.");if(ocr)warnings.push("English OCR was used. It can misread names, numbers, decimals and dates. Other languages require manual correction.");
 }else throw Error("Use .xlsx, UTF-8 .csv, or .pdf. Save legacy .xls workbooks as .xlsx first.");
 if(!sheets.length)throw Error("No readable data found.");if(sheets.some(s=>s.table.length>520))throw Error("Too many extracted rows. Split into at most 500 records per import.");return {sheets,warnings,ocr,fileHash};
}
