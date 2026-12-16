/* SPDX-License-Identifier: MIT */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AssetCheck=api;})(globalThis,function(){
'use strict';
function detectFormat(v){const b=ArrayBuffer.isView(v)?new Uint8Array(v.buffer,v.byteOffset,v.byteLength):v instanceof ArrayBuffer?new Uint8Array(v):null;if(!b)return null;
const has=(at,seq)=>seq.every((n,i)=>b[at+i]===n);
if(has(0,[137,80,78,71,13,10,26,10]))return 'png';if(has(0,[255,216,255]))return 'jpeg';
if(has(0,[82,73,70,70])&&has(8,[87,69,66,80])&&[32,76,88].some(n=>has(12,[86,80,56,n])))return 'webp';return null;}
const validSize=(w,h)=>Number.isSafeInteger(w)&&w>0&&Number.isSafeInteger(h)&&h>0&&Number.isSafeInteger(w*h);
function inspectAlpha(rgba,width,height){if(!validSize(width,height))throw new RangeError('Invalid dimensions');const pixels=width*height;
if(rgba===null)return {kind:'no-alpha',transparent:0,translucent:0,opaque:pixels,bounds:{x:0,y:0,width,height}};
if(!(rgba instanceof Uint8Array||rgba instanceof Uint8ClampedArray)||rgba.length!==4*pixels)throw new RangeError('Invalid RGBA length or type');
let transparent=0,translucent=0,opaque=0,left=width,right=-1,top=height,bottom=-1;
for(let y=0,i=3;y<height;y++)for(let x=0;x<width;x++,i+=4){const a=rgba[i];if(a===0){transparent++;continue;}if(a===255)opaque++;else translucent++;if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y;}
const bounds=right<0?null:{x:left,y:top,width:right-left+1,height:bottom-top+1};
const kind=opaque===pixels?'opaque':bounds&&translucent===0&&opaque===bounds.width*bounds.height?'transparent-padding':'partial';return {kind,transparent,translucent,opaque,bounds};}
function validateDimensions(w,h,o={}){const issues=[];const add=(code,message)=>issues.push({code,message});
if(!validSize(w,h)){add('invalid-dimensions','宽高必须是正整数。');return {ok:false,issues,ratio:null};}
const ratio=w/h;
for(const [k,code,v,f,label] of [['minWidth','min-width',w,(n,l)=>n<l,'宽度低于下限'],['minHeight','min-height',h,(n,l)=>n<l,'高度低于下限'],['maxWidth','max-width',w,(n,l)=>n>l,'宽度超过上限'],['maxHeight','max-height',h,(n,l)=>n>l,'高度超过上限'],['maxPixels','max-pixels',w*h,(n,l)=>n>l,'像素总量超过上限']]){const l=o[k];if(l==null)continue;if(!Number.isSafeInteger(l)||l<1)add('invalid-option',k+' 必须是正整数。');else if(f(v,l))add(code,label+'（'+v+' / '+l+'）。');}
if(o.minWidth>o.maxWidth||o.minHeight>o.maxHeight)add('invalid-option','最小尺寸不能大于最大尺寸。');
const {ratioWidth:rw,ratioHeight:rh,ratioTolerance:t=0.01}=o;
if(rw!=null||rh!=null){if(!validSize(rw,rh)||!Number.isFinite(t)||t<0||t>1)add('invalid-option','目标比例或相对容差无效。');else if(Math.abs(ratio/(rw/rh)-1)>t+Number.EPSILON*4)add('ratio','宽高比不符合 '+rw+':'+rh+'。');}
return {ok:issues.length===0,issues,ratio};}
return Object.freeze({detectFormat,inspectAlpha,validateDimensions});});
