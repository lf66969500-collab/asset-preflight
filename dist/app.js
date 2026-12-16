/* SPDX-License-Identifier: MIT */
'use strict';
(() => {
const $ = id => document.getElementById(id);
const presets = {custom:['','','',false],poster:['3:4','1080','1440',false],horizontal:['4:3','1200','900',false],cover:['9:16','1080','1920',false],square:['1:1','1080','1080',false],logo:['','','',true]};
const maxBatch=60,maxBytes=25*1024*1024,maxAlpha=16e6;
let items=[], busy=false;
const typeName={png:'PNG',jpeg:'JPG',webp:'WebP'};
function node(tag,cls,content){const el=document.createElement(tag);if(cls)el.className=cls;if(content!=null)el.textContent=content;return el;}
function setting(){
 const text=$('ratio').value, p=text.split(':').map(Number);
 function size(id){const e=$(id);return e.value===''?null:Number(e.value);}
 return {minWidth:size('minw'),minHeight:size('minh'),ratioWidth:text?p[0]:null,ratioHeight:text?p[1]:null,requireAlpha:$('alpha').checked};
}
function status(s){$('status').textContent=s;}
function apply(p){
 if(busy)return;
 $('preset').value=p;
 const [r,w,h,a]=presets[p];$('ratio').value=r;$('minw').value=w;$('minh').value=h;$('alpha').checked=a;render();
}
function background(rec){
 const a=rec.alpha;if(!a)return rec.alphaNote||'未检查透明度';
 if(a.kind==='no-alpha')return '无透明通道';
 if(a.kind==='opaque')return '全图不透明';
 if(a.bounds===null)return '全图透明（无可见内容）';
 if(a.kind==='transparent-padding')return '透明留边，内容区不透明';
 return '含透明像素 · '+Math.round(100*(a.transparent+a.translucent)/(rec.w*rec.h))+'%';
}
function grade(rec,opt){
 if(rec.error)return {label:'无法检查',cls:'bad',why:[rec.error]};
 const valid=AssetCheck.validateDimensions(rec.w,rec.h,opt);
 const why=valid.issues.map(i=>i.message);
 if(rec.alpha?.bounds===null)why.push('图片没有可见内容。');
 if(opt.requireAlpha&&rec.alpha&&!rec.alpha.transparent&&!rec.alpha.translucent)why.push('需要透明像素。');
 if(why.length)return {label:'需检查',cls:'warn',why};
 if(!rec.alpha)return {label:'部分检查',cls:'warn',why:[rec.alphaNote||'未检查透明度。']};
 return {label:'通过',cls:'good',why:[]};
}
function render(){
 const opt=setting(), rows=$('rows');rows.textContent='';
 let pass=0, review=0, bad=0;
 for(const rec of items){
  const g=grade(rec,opt);
  if(g.cls==='good')pass++;else if(g.cls==='bad')bad++;else review++;
  const row=node('article','row');const file=node('div');file.append(node('div','filename',rec.name));
  if(!rec.error)file.append(node('div','detail',typeName[rec.format]+' · '+rec.w+' × '+rec.h+' px · '+simplify(rec.w,rec.h)));
  const detail=node('div','issues detail');detail.append(node('div',null,rec.error?g.why[0]:background(rec)));
  if(!rec.error)for(const reason of g.why)if(reason!==rec.alphaNote)detail.append(node('div',null,reason));
  row.append(file,detail,node('span','tag '+g.cls,g.label));rows.append(row);
 }
 $('results').hidden=!items.length;
 $('summary').textContent=items.length+' 张 · '+pass+' 张通过 · '+review+' 张需留意 · '+bad+' 张无法检查';
 $('csv').disabled=!items.length||busy;
}
function simplify(w,h){let a=w,b=h;while(b)[a,b]=[b,a%b];return w/a+':'+h/a;}
function fromCanvas(file, format){
 return new Promise((resolve,reject)=>{
  const objectURL=URL.createObjectURL(new Blob([file],{type:format==='jpeg'?'image/jpeg':'image/'+format}));
  const img=new Image();
  img.onload=()=>{URL.revokeObjectURL(objectURL);resolve(img)};
  img.onerror=()=>{URL.revokeObjectURL(objectURL);reject(new Error('图片解析失败，文件可能不完整。'))};
  img.src=objectURL;
 });
}
function animated(b,format){
 if(format==='webp')return b[15]===88&&Boolean(b[20]&2);
 if(format!=='png')return false;
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 for(let i=8;i+8<=b.length;){const n=v.getUint32(i),type=String.fromCharCode(...b.subarray(i+4,i+8));if(type==='acTL')return true;if(type==='IDAT'||type==='IEND')return false;i+=n+12;}
 return null;
}
async function inspect(file){
 if(file.size>maxBytes)throw new Error('单张超过 25 MB，未读取。');
 const head=new Uint8Array(await file.slice(0,256*1024).arrayBuffer());
 const format=AssetCheck.detectFormat(head);
 if(!format)throw new Error('格式不支持。请选 PNG、JPG 或 WebP。');
 if(format==='png'&&head.length>=24){
  const v=new DataView(head.buffer);if(v.getUint32(16)*v.getUint32(20)>96e6)throw new Error('图像过大，未解码。');
 }
 const img=await fromCanvas(file,format), w=img.naturalWidth,h=img.naturalHeight;
 if(!w||!h)throw new Error('图片尺寸无效。');
 const rec={name:file.name,format,w,h};
 const ani=animated(head,format);
 if(format==='jpeg')rec.alpha=AssetCheck.inspectAlpha(null,w,h);
 else if(ani!==false)rec.alphaNote=ani?'动画图：未检查透明度。':'无法确认是否是动画，未检查透明度。';
 else if(w*h>maxAlpha)rec.alphaNote='超过 1600 万像素，未检查透明度。';
 else {
  const canvas=document.createElement('canvas');
  try{canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);rec.alpha=AssetCheck.inspectAlpha(ctx.getImageData(0,0,w,h).data,w,h);}
  catch{rec.alphaNote='浏览器未能读取像素，未检查透明度。';}
  finally{canvas.width=0;canvas.height=0;}
 }
 return rec;
}
function lock(v){busy=v;for(const id of ['choose','demo','clear','reset','preset','ratio','minw','minh','alpha'])$(id).disabled=v;$('drop').setAttribute('aria-busy',String(v));}
async function add(files){
 if(busy||!files.length)return;
 const list=Array.from(files).slice(0,Math.max(0,maxBatch-items.length));
 if(!list.length){status('已满 60 张，请先清空再添加。');return;}
 lock(true);
 try{
  for(let i=0;i<list.length;i++){
   const file=list[i];status('正在检查 '+(i+1)+' / '+list.length+' 张…');
   try{items.push(await inspect(file));}catch(e){items.push({name:file.name,error:e.message||'图片无法读取。'});}
  }
  status('已检查 '+list.length+' 张。'+(files.length>list.length?' 达到 60 张上限，其余未加入。':' 更改左侧规格会立即更新结果。'));
 }finally{lock(false);render();}
}
function sample(name,w,h,transparent){
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle=transparent?'#174c36':'#ecf2e8';
 if(transparent){x.fillRect(w/8,h/4,w*0.75,h/2);x.fillStyle='#fff';x.font='bold 54px sans-serif';x.fillText('LOGO',w/3,h/2+16);}
 else{x.fillRect(0,0,w,h);x.fillStyle='#174c36';x.fillRect(w/10,h/10,w*0.8,h*0.8);}
 return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(new File([b],name,{type:'image/png'})):reject(new Error('无法生成样图。'))));
}
function q(field){let s=String(field??'');if(/^[\s\u200B\uFEFF]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
function exportReport(){
 if(!items.length||busy)return;
 const opt=setting(), lines=[['文件','格式','宽','高','比例','透明度','结果','问题']];
 for(const rec of items){const g=grade(rec,opt);lines.push([rec.name,typeName[rec.format],rec.w,rec.h,rec.w?simplify(rec.w,rec.h):'',rec.error?'':background(rec),g.label,g.why.join('；')]);}
 const blob=new Blob(['\uFEFF'+lines.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob);const link=node('a');link.href=url;link.download='asset-preflight.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$('preset').addEventListener('change',e=>apply(e.target.value));
for(const id of ['ratio','minw','minh','alpha'])$(id).addEventListener('input',()=>{$('preset').value='custom';render()});
$('reset').onclick=()=>apply('custom');
$('choose').onclick=()=>$('files').click();
$('files').onchange=e=>{const list=Array.from(e.target.files);e.target.value='';void add(list);};
$('demo').onclick=async()=>{
 if(busy)return;lock(true);
 try{
  const d=await Promise.all([sample('竖版海报-合格.png',1080,1440,false),sample('横图误当竖图.png',900,600,false),sample('真实透明底-Logo.png',480,480,true)]);
  lock(false);apply('poster');await add(d);
 }catch(e){lock(false);status(e.message);}
};
$('clear').onclick=()=>{if(busy)return;items=[];status('已清空。原文件没有改动。');render();};
$('csv').onclick=exportReport;
const drop=$('drop');
for(const event of ['dragenter','dragover'])drop.addEventListener(event,e=>{e.preventDefault();if(!busy)drop.setAttribute('data-over','');});
drop.addEventListener('dragleave',e=>{if(!e.relatedTarget||!drop.contains(e.relatedTarget))drop.removeAttribute('data-over');});
drop.addEventListener('drop',e=>{e.preventDefault();drop.removeAttribute('data-over');void add(e.dataTransfer.files);});
window.addEventListener('dragover',e=>{if(Array.from(e.dataTransfer?.types||[]).includes('Files'))e.preventDefault();});
window.addEventListener('drop',e=>{if(Array.from(e.dataTransfer?.types||[]).includes('Files'))e.preventDefault();});
})();
