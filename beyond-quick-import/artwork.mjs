// Never read a DDB session. Only inspect explicitly pasted data, never the live clipboard.
const root="modules/beyond-quick-import/imgs";
const types={"image/png":"png","image/jpeg":"jpg","image/webp":"webp","image/gif":"gif","image/avif":"avif"};
const limit=16*1024*1024;
export function artURL(value){
 try{
 const u=new URL(/^\/avatars\//i.test(value)?"https://www.dndbeyond.com"+value:value);
 if(u.protocol!=="https:"||u.port||u.username||u.password)return "";
 if(!/(^|\.)dndbeyond\.com$|^media(?:-waterdeep)?\.cursecdn\.com$/i.test(u.hostname))return "";
 if(!/\.(png|jpg|jpeg|webp|gif|avif)$/i.test(u.pathname)||/\/(?:icons?|badges?|avatars?\/default)\//i.test(u.pathname))return "";
 u.hash="";return u.href;
 }catch{return ""}
}
export function images(html){
 const template=document.createElement("template");template.innerHTML=html;
 const links=new Set();
 const find=selector=>template.content.querySelectorAll(selector);
 for(const img of [...find("a[data-lightbox],img.monster-image"),...find("img,a[href],[style*='url('],source[srcset]")]){
 if(["width","height"].some(k=>Number(img.getAttribute(k))>0&&Number(img.getAttribute(k))<64))continue;
 const attr=k=>img.getAttribute(k)||"";
 const link=[img.closest("a")?.getAttribute("href"),attr("data-original"),attr("data-src"),attr("src"),
 ...attr("srcset").split(",").reverse().map(v=>v.trim().split(/\s/)[0]),attr("style").match(/url\(['"]?([^'")]+)/i)?.[1]].map(artURL).find(Boolean);
 if(link&&!/\/thumbnails\/\d+\/\d+\/\d{1,2}\/\d{1,2}\//.test(link))links.add(link);
 if(links.size===8)break;
 }
 return [...links];
}
function check(file){
 if(!Object.hasOwn(types,file.type)||!file.size||file.size>limit)throw Error("Choose a PNG, JPEG, WebP, GIF or AVIF image up to 16 MB.");
}
async function imageBlob(value){
 if(typeof value!=="string"){check(value);return value}
 try{
 const url=new URL(value);
 if(url.protocol!=="https:"||url.username||url.password)throw Error();
 const r=await fetch(url.href,{credentials:"omit",referrerPolicy:"no-referrer",redirect:"follow",signal:AbortSignal.timeout(15000)});
 if(!r.ok||Number(r.headers.get("content-length"))>limit)throw Error();
 const file=await r.blob();check(file);return file;
 }catch{throw Error("Could not download this artwork. Right-click the picture on D&D Beyond, choose Copy Image, then paste it here with Ctrl+V. You can also remove the portrait.")}
}
export async function uploadArt(value,name){
 const blob=await imageBlob(value);
 const stem=name.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/gi,"-").replace(/^-|-$/g,"").slice(0,65)||"Portrait";
 const file=new File([blob],stem+"-"+foundry.utils.randomID(10)+"."+types[blob.type],{type:blob.type});
 const Picker=foundry.applications.apps.FilePicker.implementation;
 const send=async path=>{
 const result=await Picker.upload("data",path,file,{},{notify:false});
 if(!result?.path||result.error||/^(?:[a-z]+:|\/\/)/i.test(result.path))throw Error("Upload rejected");
 return result.path;
 };
 try{return await send(root)}catch{
 const fallback="quick-imports-art";
 try{
 try{await Picker.browse("data",fallback)}catch{await Picker.createDirectory("data",fallback)}
 return await send(fallback);
 }catch{throw Error("Foundry could not upload the portrait. Check upload permissions and storage. Clear the portrait to import without it.")}
 }
}
export function localizer(){
 const copies=new Map();
 return async (value,name)=>{
 const path=String(value??"").trim();
 if(!/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(path))return path;
 if(!/^https:\/\//i.test(path))throw Error("Use an HTTPS image or paste the picture itself with Copy Image.");
 if(!copies.has(path))copies.set(path,uploadArt(path,name));
 try{return await copies.get(path)}catch(e){copies.delete(path);throw e}
 };
}
export function applyPortrait(data,path){
 if(!path)return;
 data.prototypeToken??={};
 const t=data.prototypeToken;
 t.texture={...t.texture,src:path};
 t.randomImg=false;
 if(t.ring?.subject){t.ring.subject={...t.ring.subject,texture:null}}
}
export function artwork(d,body){
 const panel=document.createElement("div");
 panel.style.cssText="border:1px dashed #91a2b1;padding:9px;border-radius:6px;line-height:1.4";
 panel.innerHTML='<div style="display:flex;gap:10px;align-items:center"><img hidden alt="Portrait" referrerpolicy="no-referrer" style="width:80px;height:80px;object-fit:contain"><div style="flex:1"><strong>Portrait</strong><div role="status"></div></div></div><select hidden aria-label="Choose copied artwork"></select><div style="display:flex;gap:5px;margin-top:6px"><button type="button">Choose file</button><button type="button" hidden>Remove</button></div><input hidden type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif">';
 panel.tabIndex=0;body.after(panel);
 const [choose,remove]=panel.querySelectorAll("button"),image=panel.querySelector("img"),select=panel.querySelector("select"),input=panel.querySelector("input"),hint=panel.querySelector('[role="status"]');
 const manual=()=>d.querySelector('[name="art"]');
 let current=null,local="",saved="",upload=null;
 function release(){if(local)URL.revokeObjectURL(local);local=""}
 function reset(){
 release();current=null;saved="";upload=null;select.hidden=true;select.replaceChildren();remove.hidden=true;image.hidden=true;image.removeAttribute("src");
 hint.textContent="Drop an image here, paste with Ctrl+V, or choose a file.";
 }
 function set(value){
 if(typeof value!=="string")check(value);
 release();saved="";upload=null;current=value;
 const field=manual();if(field){field.value="";field.oninput?.()}
 image.hidden=remove.hidden=false;
 image.onerror=()=>{if(current===value)hint.textContent="Preview unavailable. Use Copy Image and paste the actual picture."};
 image.src=typeof value==="string"?value:(local=URL.createObjectURL(value));
 hint.textContent="Import will save a copy in Foundry.";
 }
 function pick(values){
 if(!values.length)return;
 reset();
 try{
 set(values[0]);
 if(values.length>1){
 select.hidden=false;
 values.forEach((_,i)=>select.add(new Option("Image "+(i+1)+" of "+values.length,String(i))));
 select.onchange=()=>set(values[Number(select.value)]);
 hint.textContent="Multiple images copied. Check the selected portrait.";
 }
 }catch(e){hint.textContent=e.message}
 }
 reset();remove.onclick=reset;choose.onclick=()=>input.click();
 input.onchange=()=>{pick([...input.files]);input.value=""};
 d.addEventListener("close",release);
 function accept(e,drop){
 const data=drop?e.dataTransfer:e.clipboardData;if(!data)return;
 const text=data.getData("text/plain")||"";
 const files=Array.from(data.files??[]).filter(f=>f.type.startsWith("image/"));
 if(!files.length)for(const item of Array.from(data.items??[])){
 if(item.kind==="file"&&item.type.startsWith("image/")){const f=item.getAsFile();if(f)files.push(f)}
 }
 const combined=e.target===body&&(/\b(Armor Class|Hit Points|AC|HP)\b/i.test(text)&&text.length>40||text.trim().split(/\r?\n/).length>3);
 const links=images(data.getData("text/html")||"");
 const direct=[text.trim(),data.getData("text/uri-list"),data.getData("text/x-moz-url")].flatMap(v=>(v||"").split(/\r?\n/)).map(v=>artURL(v.trim())).find(Boolean);
 const values=files.length?files:links.length?links:direct?[direct]:[];
 if(combined){
 if(values.length)pick(values);
 else if(current&&body.value.trim()&&body.value.trim()!==text.trim())reset();
 if(!current)hint.textContent="No artwork detected. Right-click the picture, choose Copy Image, then press Ctrl+V here.";
 if(files.length||drop){e.preventDefault();body.value=text;body.dispatchEvent(new Event("input",{bubbles:true}))}
 return;
 }
 if(!values.length)return;
 e.preventDefault();e.stopPropagation();pick(values);
 if(!d.querySelector("section").hidden)panel.scrollIntoView({block:"nearest"});
 }
 d.addEventListener("paste",e=>accept(e,false),true);
 d.addEventListener("dragover",e=>{if(e.dataTransfer?.types?.includes("Files")||panel.contains(e.target)||e.dataTransfer?.types?.includes("text/uri-list"))e.preventDefault()},true);
 d.addEventListener("drop",e=>{e.preventDefault();e.stopPropagation();accept(e,true)},true);
 return {
 reset,
 get ready(){return !!current},
 async save(name){
 if(!current)return "";
 if(saved)return saved;
 const value=current;
 upload??=uploadArt(value,name);
 let path;
 try{path=await upload}catch(e){if(current===value)upload=null;throw e}
 if(current!==value||!d.isConnected)throw Error("Portrait selection changed. Check the preview and retry.");
 saved=path;hint.textContent="Uploaded to "+path;return path;
 }
 };
}
