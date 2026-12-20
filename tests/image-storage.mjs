import assert from "node:assert/strict";
import {imageDir,ensureImages,repairImages,durablePath} from "../beyond-quick-import/image-storage.mjs";
import {uploadArt} from "../beyond-quick-import/artwork.mjs";
import {portraitPath} from "../beyond-quick-import/library.mjs";
const dirs=new Set(),files=[],uploads=[],writes=[],locks=[];
const api={
 async browse(type,path){if(!dirs.has(path))throw Error("missing");return {files}},
 async createDirectory(type,path){assert(!dirs.has(path));dirs.add(path)},
 async upload(type,path,file){assert.equal(path,imageDir);uploads.push(path);files.push(path+"/"+file.name);return {path:files.at(-1)}}
};
globalThis.foundry={applications:{apps:{FilePicker:{implementation:api}}},utils:{randomID:()=>"aB01234567"}};
await Promise.all([ensureImages(),ensureImages()]);
assert.deepEqual([...dirs],["quick-imports-art",imageDir]);
const saved=await uploadArt(new Blob(["abc"],{type:"image/png"}),"Bandit");
await ensureImages();
assert.equal(files[0],saved);
assert.equal(portraitPath("Bandit.png"),imageDir+"/Bandit.png");
const old="modules/beyond-quick-import/imgs/";
files.push(imageDir+"/Old%20Art.webp");
assert.equal(await durablePath(old+"Old Art.webp"),files[1]);
await assert.rejects(durablePath(old+"lost.png"));
const actor={id:"one",img:old+"Old Art.webp",prototypeToken:{texture:{src:old+"lost.png"}}};
const pack={locked:true,collection:"quick-imports-library.monster",getIndex:async()=>[actor],getDocument:async()=>actor,configure:async o=>locks.push(o.locked)};
globalThis.game={user:{isGM:true},actors:[actor,{id:"other",img:"icons/test.png"}],packs:new Map([[pack.collection,pack]]),scenes:[{tokens:[{id:"token",texture:{src:old+"Old Art.webp"}}],updateEmbeddedDocuments:async(t,c)=>writes.push(c)}]};
globalThis.Actor={updateDocuments:async c=>writes.push(c)};
globalThis.confirm=()=>false;
await repairImages();assert.equal(writes.length,0);
globalThis.confirm=()=>true;
assert.match(await repairImages(),/lost.png/);
assert.deepEqual(locks,[false,true]);
assert.equal(writes.length,3);
assert.deepEqual(writes[0],[{_id:"one",img:files[1]}]);
assert.equal(writes[2][0]["texture.src"],files[1]);
api.upload=async()=>{throw Error("no permission")};
const warn=console.warn;console.warn=()=>{};
await assert.rejects(uploadArt(new Blob(["abc"],{type:"image/png"}),"Test"),/permissions/);
console.warn=warn;
assert.deepEqual(uploads,[imageDir]);
