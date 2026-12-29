/* Bob Map — spoiler-gated 3D star map + family tree for the Bobiverse.
   All story data lives in /data/*.csv (see data/README.md). Nothing appears before the chapter that reveals it. */
"use strict";
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const le=(a,b)=>a[0]<b[0]||(a[0]===b[0]&&a[1]<=b[1]);
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const MN=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmtY=y=>y<2100?String(Math.floor(y)):MN[Math.min(11,Math.floor((y%1)*12))]+" "+Math.floor(y);

// ---------- CSV ----------
function parseCSV(text){
  const rows=[]; let row=[], f="", q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){ if(c==='"'){ if(text[i+1]==='"'){f+='"';i++;} else q=false; } else f+=c; }
    else if(c==='"') q=true; else if(c===','){row.push(f);f="";} else if(c==='\n'||c==='\r'){ if(c==='\r'&&text[i+1]==='\n') i++; row.push(f); rows.push(row); row=[]; f=""; } else f+=c; }
  if(f!==""||row.length){row.push(f);rows.push(row);}
  const head=(rows.shift()||[]).map(h=>h.trim());
  return rows.filter(r=>r.some(v=>v.trim()!=="")).map(r=>Object.fromEntries(head.map((h,i)=>[h,(r[i]||"").trim()])));
}
const FILES=["books","chapters","systems","bobs","trips","events","milestones","facts","background_stars","regions"];

// ---------- model (filled from CSVs) ----------
let REGIONS=[], BOOKS={}, NBOOKS=0, BOBS=[], SYSTEMS=[], TRIPS=[], FIRSTS=[], FACTS=[], POS3={}, SCOL={}, NEIGHBORS=[], ROSTER={};
let CHIDX={}; // "book|chapterLabel" -> index (reading order within book)
const chName=(b,i)=>{const c=BOOKS[b]&&BOOKS[b].ch[i-1]; if(!c) return "Ch "+i; const m=String(c.label).match(/^(\d+)\.(\d+)$/); return m?`Part ${m[1]} · Ch ${m[2]}`:"Ch "+c.label;};
const chYear=(b,i)=>{const c=BOOKS[b]&&BOOKS[b].ch[i-1]; return c?c.year:null;};
function parseDate(s){const m=String(s||"").match(/^(\d{4})(?:-(\d{1,2}))?/); if(!m) return null; return +m[1]+((m[2]?+m[2]:6.5)-0.5)/12;}
function ref(book,chap,warnWhere){const b=+book; if(!b) return null; const k=b+"|"+String(chap).trim(); if(CHIDX[k]==null){ console.warn("Unknown chapter",k,warnWhere); return null;} return [b,CHIDX[k]];}

function buildModel(D){
  // books + chapters
  D.books.forEach(r=>{BOOKS[+r.book]={title:r.title,confidence:(r.confidence||"medium").toLowerCase(),verified:!/^n/i.test(r.verified||"yes"),ch:[]};});
  D.chapters.forEach(r=>{const b=+r.book; if(!BOOKS[b]) return; const bk=BOOKS[b]; bk.ch.push({label:r.chapter,pov:r.pov,date:r.date,place:r.place,year:parseDate(r.date)}); CHIDX[b+"|"+r.chapter]=bk.ch.length;});
  NBOOKS=Math.max(...Object.keys(BOOKS).map(Number).filter(b=>BOOKS[b].ch.length));
  for(const b in BOOKS){ // fill missing dates from neighbours so the timeline never breaks
    const ch=BOOKS[b].ch; ch.forEach((c,i)=>{ if(c.year==null){ const p=ch.slice(0,i).reverse().find(x=>x.year!=null), n=ch.slice(i+1).find(x=>x.year!=null); c.year=p&&n?(p.year+n.year)/2:(p||n||{year:2133}).year; c.guessed=true; } });
    BOOKS[b].chapters=ch.length;
    BOOKS[b].label=i=>{const c=ch[i-1]; return [c.pov,c.date&&!c.guessed?fmtY(c.year):"",c.place].filter(Boolean).join(" · ");};
  }
  // systems
  D.systems.forEach(r=>{const at=ref(r.first_book,r.first_chapter,r.name); if(!at) return;
    const ra=+r.ra_hours/12*Math.PI, de=+r.dec_degrees*Math.PI/180, d=+r.distance_ly;
    POS3[r.name]=[d*Math.cos(de)*Math.cos(ra),d*Math.cos(de)*Math.sin(ra),d*Math.sin(de)];
    if(r.color) SCOL[r.name]=r.color;
    SYSTEMS.push({name:r.name,at,e:[],approx:/^y/i.test(r.approximate||""),unsure:/^low/i.test(r.confidence||"")});});
  const sysBy=Object.fromEntries(SYSTEMS.map(s=>[s.name,s]));
  // bobs
  D.bobs.forEach(r=>{const at=ref(r.first_book,r.first_chapter,r.name); if(!at) return;
    BOBS.push({id:r.name,name:r.name,gen:r.generation?+r.generation:null,parent:r.parent||null,parentNote:r.parent_note||"",at,kind:/replicant/i.test(r.type)?"other":"bob",e:[],unsure:/^low/i.test(r.confidence||"")});
    if(r.home_system) ROSTER[r.name]=[r.home_system,r.home_since?+r.home_since:null];});
  const bobBy=Object.fromEntries(BOBS.map(b=>[b.id,b]));
  for(const id in ROSTER) if(ROSTER[id][1]==null){const b=bobBy[id]; ROSTER[id][1]=chYear(b.at[0],b.at[1]);}
  // events (Bob histories, system notes, status changes)
  D.events.forEach(r=>{const at=ref(r.book,r.chapter,r.who); if(!at) return;
    if(bobBy[r.who]) bobBy[r.who].e.push([at[0],at[1],r.location||null,r.text,(r.status||"").toLowerCase()||undefined]);
    else if(sysBy[r.who]) sysBy[r.who].e.push([at[0],at[1],r.text]);
    else console.warn("Event for unknown name",r.who);});
  BOBS.forEach(b=>b.e.sort((x,y)=>x[0]-y[0]||x[1]-y[1])); SYSTEMS.forEach(s=>s.e.sort((x,y)=>x[0]-y[0]||x[1]-y[1]));
  // trips
  D.trips.forEach(r=>{ if(!bobBy[r.bob]) return console.warn("Trip for unknown Bob",r.bob);
    const dest=r.reveal_book?ref(r.reveal_book,r.reveal_chapter,r.bob):null, dep=r.departure_reveal_book?ref(r.departure_reveal_book,r.departure_reveal_chapter,r.bob):null;
    TRIPS.push({bob:r.bob,from:r.from||null,to:r.to||null,t0:r.depart_year?+r.depart_year:null,t1:r.arrive_year?+r.arrive_year:null,dest,dep,unsure:/^low/i.test(r.confidence||"")});});
  D.milestones.forEach(r=>{const at=ref(r.book,r.chapter,r.place); if(at) FIRSTS.push({at,y:+r.year,where:r.place,text:r.text});});
  D.facts.forEach(r=>{const at=ref(r.book,r.chapter,"fact"); if(at) FACTS.push({at,text:r.text});});
  NEIGHBORS=D.background_stars.map(r=>[+r.ra_hours,+r.dec_degrees,+r.distance_ly]);
  D.regions.forEach(r=>{const at=ref(r.first_book,r.first_chapter,r.name); if(!at) return; const ra=+r.ra_hours/12*Math.PI, de=+r.dec_degrees*Math.PI/180, d=+r.distance_ly;
    REGIONS.push({name:r.name,at,p:[d*Math.cos(de)*Math.cos(ra),d*Math.cos(de)*Math.sin(ra),d*Math.sin(de)],radius:+r.view_radius_ly||100});});
}

// ---------- state ----------
let showUnverified=store.get("bobmap.showUnverified",false);
const bookList=()=>Object.keys(BOOKS).map(Number).filter(b=>BOOKS[b].ch.length&&(showUnverified||BOOKS[b].verified)).sort((a,b)=>a-b);
let pos=[1,1], T=0, playing=false, speed=3, sel=null, hover=null, V=null, galaxy=false;
let show={names:true,neigh:true,grid:true,routes:true};
const W3=p=>new THREE.Vector3(p[0],p[2],-p[1]); // celestial north = up
let SPOS={};

// ---------- spoiler gate ----------
function buildView(){
  const un=a=>a&&le(a,pos);
  let maxY=-1; for(let b=1;b<=pos[0];b++){ if(!BOOKS[b]) continue; const n=b<pos[0]?BOOKS[b].chapters:pos[1]; for(let c=1;c<=n;c++){const y=chYear(b,c); if(y!=null&&y>maxY) maxY=y;}}
  const stars=SYSTEMS.filter(s=>un(s.at)&&POS3[s.name]).map(s=>s.name);
  const bobs={};
  for(const b of BOBS){ if(!un(b.at)) continue;
    const home=ROSTER[b.id]||null, segs=[];
    for(const t of TRIPS){ if(t.bob!==b.id) continue;
      const dest=un(t.dest), dep=t.dep?un(t.dep):dest;
      if(dest&&t.to&&!t.from){ segs.push({kind:"move",to:t.to,t0:t.t1}); continue; }
      let t0=t.t0; if(t0==null&&t.from&&t.to&&POS3[t.from]&&POS3[t.to]){const a=POS3[t.from],c=POS3[t.to]; t0=t.t1-(Math.hypot(a[0]-c[0],a[1]-c[1],a[2]-c[2])+0.5);}
      if(dest&&t.to&&t.t1!=null) segs.push({kind:"trip",from:t.from,to:t.to,t0,t1:t.t1,est:t.t0==null,unsure:t.unsure});
      else if(dep&&t0!=null) segs.push({kind:"gone",from:t.from,t0});
    }
    segs.sort((a,c)=>a.t0-c.t0);
    const status=[]; for(const e of b.e){ if(e[4]&&un([e[0],e[1]])) status.push([chYear(e[0],e[1]),e[4]]); }
    bobs[b.id]={b,home:home?home[0]:null,born:home?home[1]:chYear(b.at[0],b.at[1]),segs,status};
  }
  const ms=FIRSTS.filter(f=>un(f.at)&&f.y>=2133);
  const losses=[]; for(const id in bobs) for(const s of bobs[id].status) if(s[1]==="lost") losses.push(s[0]);
  const facts=FACTS.filter(f=>un(f.at));
  const regions=REGIONS.filter(r=>un(r.at));
  return {maxY,stars,bobs,ms,losses,facts,regions,minY:Math.min(2133,maxY)};
}
function bobAt(m,t){
  if(t<m.born) return null;
  let st="active"; for(const s of m.status) if(s[0]<=t) st=s[1];
  let at=m.home, tr=null, gone=false;
  for(const s of m.segs){ if(s.t0>t) break;
    if(s.kind==="move"){at=s.to;gone=false;}
    else if(s.kind==="gone"){gone=true;at=null;}
    else { gone=false; if(t<s.t1){tr=s;at=null;} else {at=s.to;tr=null;} } }
  if(tr) return {transit:tr,f:(t-tr.t0)/(tr.t1-tr.t0),status:st};
  if(gone) return {gone:true,status:st};
  return {at,status:st};
}
function starKnown(name,t){
  if(name==="Sol") return true;
  for(const id in V.bobs){const m=V.bobs[id]; if(m.home===name&&m.born<=t) return true;
    for(const s of m.segs) if((s.kind==="trip"&&s.to===name&&s.t1<=t)||(s.kind==="move"&&s.to===name&&s.t0<=t)) return true;}
  return false;
}

// ---------- three.js ----------
const stage=$("stage"), canvas=$("gl");
let renderer, scene, camera, controls, gridGroup, neighGroup, bobGroup, starObj={}, bobObj={}, tripLines=[];
const RINGS=[10,20,30,40,50];
let HOME_CAM, HOME_TGT, fly=null;
function initScene(){
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  scene=new THREE.Scene();
  camera=new THREE.PerspectiveCamera(50,1,0.1,2000);
  HOME_CAM=new THREE.Vector3(30,22,40); HOME_TGT=new THREE.Vector3(6,-2,-6);
  camera.position.copy(HOME_CAM);
  controls=new THREE.OrbitControls(camera,canvas);
  controls.enableDamping=true; controls.dampingFactor=0.08; controls.target.copy(HOME_TGT); controls.minDistance=4; controls.maxDistance=260; controls.rotateSpeed=0.7;
  controls.touches={ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN};
  const c=document.createElement("canvas");c.width=c.height=64;const g=c.getContext("2d");const r=g.createRadialGradient(32,32,0,32,32,32);
  r.addColorStop(0,"rgba(255,255,255,1)");r.addColorStop(.25,"rgba(255,255,255,.85)");r.addColorStop(.55,"rgba(255,255,255,.22)");r.addColorStop(1,"rgba(255,255,255,0)");g.fillStyle=r;g.fillRect(0,0,64,64);
  const GLOW=new THREE.CanvasTexture(c);
  window.sprite=(color,size,op=1)=>{const m=new THREE.SpriteMaterial({map:GLOW,color:new THREE.Color(color),transparent:true,opacity:op,depthWrite:false,blending:THREE.AdditiveBlending});const s=new THREE.Sprite(m);s.scale.set(size,size,1);return s;};
  gridGroup=new THREE.Group(); scene.add(gridGroup);
  for(const rr of RINGS){const pts=[];for(let i=0;i<=128;i++){const a=i/128*Math.PI*2;pts.push(new THREE.Vector3(Math.cos(a)*rr,0,Math.sin(a)*rr));}
    gridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0x24304b,transparent:true,opacity:.9})));}
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2;gridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(Math.cos(a)*10,0,Math.sin(a)*10),new THREE.Vector3(Math.cos(a)*50,0,Math.sin(a)*50)]),new THREE.LineBasicMaterial({color:0x1a2440})));}
  neighGroup=new THREE.Group(); scene.add(neighGroup);
  for(const [ra,dec,d] of NEIGHBORS){const rr=dec*Math.PI/180,a=ra/12*Math.PI;const p=W3([d*Math.cos(rr)*Math.cos(a),d*Math.cos(rr)*Math.sin(a),d*Math.sin(rr)]);const s=sprite("#9aa6c0",0.9,.45);s.position.copy(p);neighGroup.add(s);}
  SPOS=Object.fromEntries(Object.entries(POS3).map(([k,p])=>[k,W3(p)]));
  for(const name in SPOS){const grp=new THREE.Group();grp.position.copy(SPOS[name]);
    const core=sprite(SCOL[name]||"#ffe9a8",name==="Sol"?2.6:2.0); grp.add(core);
    grp.visible=false; scene.add(grp); starObj[name]={g:grp,core};}
  bobGroup=new THREE.Group(); scene.add(bobGroup);
  buildGalaxy(GLOW);
}
// Schematic Milky Way (general astronomy, not story data): disk in the galactic plane around Sagittarius A*.
let galaxyGroup, regionObj={};
function eqXYZ(raDeg,decDeg,d){const a=raDeg*Math.PI/180,b=decDeg*Math.PI/180; return [d*Math.cos(b)*Math.cos(a),d*Math.cos(b)*Math.sin(a),d*Math.sin(b)];}
function buildGalaxy(GLOW){
  galaxyGroup=new THREE.Group(); galaxyGroup.visible=false; scene.add(galaxyGroup);
  const C=W3(eqXYZ(266.41684,-29.00781,26670)), n=W3(eqXYZ(192.85948,27.12825,1)).normalize();
  let u=C.clone().negate().normalize(); u.sub(n.clone().multiplyScalar(u.dot(n))).normalize(); const v=new THREE.Vector3().crossVectors(n,u);
  const N=26000, pos=new Float32Array(N*3), col=new Float32Array(N*3), g=()=>{let x=0;for(let i=0;i<4;i++)x+=Math.random();return x/2-1;};
  const pitch=Math.tan(19*Math.PI/180);
  for(let i=0;i<N;i++){ let r,th,h;
    if(i<N*0.18){ r=Math.abs(g())*5500; th=Math.random()*Math.PI*2; h=g()*1800*(1-r/6000); }
    else { r=Math.min(52000,2500-Math.log(1-Math.random()*0.985)*11000); const arm=i%4; th=arm*Math.PI/2+Math.log(r/2500)/pitch+g()*0.9; h=g()*350; }
    const p=C.clone().add(u.clone().multiplyScalar(Math.cos(th)*r)).add(v.clone().multiplyScalar(Math.sin(th)*r)).add(n.clone().multiplyScalar(h));
    pos.set([p.x,p.y,p.z],i*3);
    const k=Math.min(1,r/26000), c=new THREE.Color().setRGB(1-0.35*k,0.86-0.1*k,0.62+0.38*k); col.set([c.r,c.g,c.b],i*3); }
  const geo=new THREE.BufferGeometry(); geo.setAttribute("position",new THREE.BufferAttribute(pos,3)); geo.setAttribute("color",new THREE.BufferAttribute(col,3));
  galaxyGroup.add(new THREE.Points(geo,new THREE.PointsMaterial({size:420,map:GLOW,vertexColors:true,transparent:true,opacity:.55,depthWrite:false,blending:THREE.AdditiveBlending,sizeAttenuation:true})));
  const sol=sprite("#ffe9a8",1800); galaxyGroup.add(sol);
}
function setGalaxy(on){
  galaxy=on; galaxyGroup.visible=on; gridGroup.visible=!on&&show.grid; neighGroup.visible=!on&&show.neigh; bobGroup.visible=!on;
  camera.near=on?20:0.1; camera.far=on?600000:2000; camera.updateProjectionMatrix(); controls.maxDistance=on?260000:260; controls.minDistance=on?50:4;
  $("tGalaxy").textContent=on?"Local":"Galaxy"; $("tGalaxy").setAttribute("aria-pressed",on);
  $("galRegions").hidden=!on; renderRegions(); sel=null; hover=null; lastReadT=-1;
  if(on){ const C=W3(eqXYZ(266.41684,-29.00781,26670)), n=W3(eqXYZ(192.85948,27.12825,1)).normalize();
    fly={p0:camera.position.clone(),t0:controls.target.clone(),p1:C.clone().add(n.clone().multiplyScalar(85000)).add(C.clone().negate().normalize().multiplyScalar(30000)),t1:C.clone(),s:performance.now(),dur:1400}; }
  else resetView();
}
function renderRegions(){
  if(galaxyGroup&&V){ for(const k in regionObj){ regionObj[k].visible=false; }
    for(const r of V.regions){ if(Math.hypot(...r.p)<1) continue; if(!regionObj[r.name]){const sp=sprite("#ffb547",Math.max(1400,r.radius*0.8)); sp.position.copy(W3(r.p)); galaxyGroup.add(sp); regionObj[r.name]=sp;} regionObj[r.name].visible=true; } }
  $("galRegions").innerHTML=V?V.regions.map(r=>`<button type="button" data-region="${esc(r.name)}">${esc(r.name)}</button>`).join(""):""; }
function goRegion(name){ const r=V.regions.find(x=>x.name===name); if(!r) return;
  if(Math.hypot(...r.p)<1) { setGalaxy(false); return; }
  const c=W3(r.p), off=camera.position.clone().sub(controls.target).setLength(r.radius*2.6); fly={p0:camera.position.clone(),t0:controls.target.clone(),p1:c.clone().add(off),t1:c,s:performance.now(),dur:1400}; }
function rebuildBobs(){
  bobGroup.clear(); bobObj={}; tripLines=[];
  for(const id in V.bobs){const s=sprite("#5fd4ff",0.9); s.visible=false; bobGroup.add(s); bobObj[id]=s;}
  for(const id in V.bobs) for(const sg of V.bobs[id].segs){ if(sg.kind!=="trip") continue;
    const a=SPOS[sg.from], b=SPOS[sg.to]; if(!a||!b) continue;
    const full=new THREE.Line(new THREE.BufferGeometry().setFromPoints([a,b]),new THREE.LineDashedMaterial({color:0x5fd4ff,dashSize:.5,gapSize:.6,transparent:true,opacity:.28}));
    full.computeLineDistances();
    const done=new THREE.Line(new THREE.BufferGeometry().setFromPoints([a.clone(),a.clone()]),new THREE.LineBasicMaterial({color:0x5fd4ff,transparent:true,opacity:.85}));
    done.frustumCulled=false; bobGroup.add(full); bobGroup.add(done); tripLines.push({id,sg,full,done,a,b}); }
}
function fitHome(){const pts=["Sol",...V.stars].filter(n=>SPOS[n]).map(n=>SPOS[n]); const c=new THREE.Vector3(); pts.forEach(p=>c.add(p)); c.divideScalar(pts.length);
  let r=4; pts.forEach(p=>r=Math.max(r,p.distanceTo(c))); const asp=Math.max(.6,Math.min(1.6,(stage.clientWidth||400)/(stage.clientHeight||500)));
  HOME_TGT=c; HOME_CAM=c.clone().add(new THREE.Vector3(.62,.42,.66).normalize().multiplyScalar(r*(asp<1?2.7/asp*.75:2.0)+6));}

// ---------- labels ----------
const labelsEl=$("labels"); let labelPool=[], frameItems=[];
function placeLabels(items){
  while(labelPool.length<items.length){const d=document.createElement("div");d.className="lab";labelsEl.appendChild(d);labelPool.push(d);}
  const w=stage.clientWidth,h=stage.clientHeight, v=new THREE.Vector3(), boxes=[];
  const order=items.map((it,i)=>i).sort((a,b)=>(items[a].pri||9)-(items[b].pri||9));
  const hit=bx=>boxes.some(o=>bx[0]<o[2]&&bx[2]>o[0]&&bx[1]<o[3]&&bx[3]>o[1]);
  order.forEach((i,k)=>{const it=items[i], d=labelPool[k];
    v.copy(it.p).project(camera); if(v.z>1||v.z<-1){d.style.display="none";it.sx=null;return}
    const x=(v.x+1)/2*w, y=(1-v.y)/2*h; it.sx=x; it.sy=y;
    if(!it.html){d.style.display="none";return}
    const dy=it.dy==null?9:it.dy;
    const cands=(lines,cw)=>{const hh=lines*13.5; return [
      {bx:[x-cw/2,y+dy,x+cw/2,y+dy+hh],l:x,t:y+dy,tf:"translate(-50%,0)",al:"center"},
      {bx:[x-cw/2,y-dy-hh,x+cw/2,y-dy],l:x,t:y-dy-hh,tf:"translate(-50%,0)",al:"center"},
      {bx:[x+10,y-hh/2,x+10+cw,y+hh/2],l:x+10,t:y-hh/2,tf:"none",al:"left"},
      {bx:[x-10-cw,y-hh/2,x-10,y+hh/2],l:x-10,t:y-hh/2,tf:"translate(-100%,0)",al:"right"}];};
    const lens=it.lens||[8];
    let opts=cands(lens.length,Math.max(...lens)*6.6+6).map(c=>({...c,html:it.html}));
    if(it.short) opts=opts.concat(cands(1,lens[0]*6.6+6).map(c=>({...c,html:it.short})));
    let pick=it.pri===0?opts[0]:it.kind==="ring"?(hit(opts[0].bx)?null:opts[0]):opts.find(o=>!hit(o.bx));
    if(!pick&&it.pri<=2) pick=opts.find(o=>o.html===it.short&&o.al==="center")||null;
    if(!pick){d.style.display="none";return}
    if(it.kind!=="ring") boxes.push(pick.bx);
    d.style.display="block"; d.className="lab "+(it.cls||""); d.style.left=pick.l+"px"; d.style.top=pick.t+"px"; d.style.transform=pick.tf; d.style.textAlign=pick.al;
    if(d._h!==pick.html){d.innerHTML=pick.html;d._h=pick.html;} });
  for(let k=order.length;k<labelPool.length;k++) labelPool[k].style.display="none";
}

// ---------- per frame ----------
function updateScene(){
  const t=T, items=[];
  for(const name in starObj){const o=starObj[name], vis=V.stars.includes(name)&&!galaxy; o.g.visible=vis; if(vis) o.core.material.opacity=starKnown(name,t)?1:.32;}
  const atSys={}, transit=[], gone=[];
  for(const id in V.bobs){const m=V.bobs[id], s=bobObj[id], st=bobAt(m,t);
    if(!st){s.visible=false;continue}
    if(st.gone){s.visible=false;gone.push({id,m,st});continue}
    if(st.transit){const a=SPOS[st.transit.from],b=SPOS[st.transit.to]; s.position.lerpVectors(a,b,st.f); s.visible=true; s.scale.set(1.3,1.3,1);
      s.material.color.set(st.status==="lost"?"#ff6b6b":"#5fd4ff"); transit.push({id,m,st,p:s.position.clone()}); continue}
    if(st.at&&SPOS[st.at]&&V.stars.includes(st.at)) (atSys[st.at]=atSys[st.at]||[]).push({id,m,st});
    else {s.visible=false; gone.push({id,m,st,nowhere:true});}
  }
  const now=performance.now()/1000;
  for(const name in atSys){const list=atSys[name], c=SPOS[name];
    list.forEach((x,i)=>{const s=bobObj[x.id], n=list.length, r=0.75+0.12*Math.floor(i/10), a=i/Math.min(n,10)*Math.PI*2+now*0.25;
      s.position.set(c.x+Math.cos(a)*r,c.y+Math.sin(a*1.3)*0.15,c.z+Math.sin(a)*r); s.visible=true; s.scale.set(.75,.75,1);
      const lost=x.st.status==="lost"; s.material.color.set(lost?"#ff6b6b":x.st.status==="missing"?"#ffb547":"#5fd4ff"); s.material.opacity=lost?.55:1;});}
  for(const tl of tripLines){const st=bobAt(V.bobs[tl.id],t); const on=st&&st.transit===tl.sg, past=!on&&show.routes&&t>=tl.sg.t1;
    tl.full.visible=on; tl.done.visible=on||past;
    if(on||past){const p=tl.done.geometry.attributes.position; const q=on?new THREE.Vector3().lerpVectors(tl.a,tl.b,st.f):tl.b; p.setXYZ(1,q.x,q.y,q.z); p.needsUpdate=true; tl.done.material.opacity=on?.85:.16;}}
  if(galaxy){ for(const r of V.regions){const isHov=hover&&hover.kind==="region"&&hover.id===r.name; items.push({kind:"region",id:r.name,p:W3(r.p),cls:"sel",pri:1,lens:[r.name.length],html:`<div class="n">${esc(r.name)}</div>`});}
    frameItems=items; placeLabels(items); return {atSys,transit,gone}; }
  for(const name of V.stars){const list=(atSys[name]||[]).filter(x=>x.st.status!=="lost"); const known=starKnown(name,t), isSel=sel&&sel.kind==="star"&&sel.id===name, isHov=hover&&hover.kind==="star"&&hover.id===name;
    const nm=list.map(x=>x.m.b.name); const sub=nm.length?(nm.length>3?nm.slice(0,3).join(", ")+" +"+(nm.length-3):nm.join(", ")):"";
    const full=`<div class="n">${esc(name)}</div>${sub?`<div class="b">${esc(sub)}</div>`:""}`, short=`<div class="n">${esc(name)}</div>`;
    const open=isSel||isHov;
    items.push({kind:"star",id:name,p:SPOS[name],cls:(known?"":"dim")+(isSel?" sel":""),pri:open?0:known?2:4,lens:open&&sub?[name.length,sub.length*0.9]:[name.length],short:null,html:open?full:show.names?short:""});}
  const groups={}; for(const x of transit){const k=x.st.transit.from+x.st.transit.to+x.st.transit.t0; (groups[k]=groups[k]||[]).push(x);}
  for(const k in groups){const g=groups[k], isSel=sel&&sel.kind==="bob"&&g.some(x=>x.id===sel.id), isHov=hover&&hover.kind==="bob"&&g.some(x=>x.id===hover.id), txt=g.map(x=>x.m.b.name).join(" & ")+" → "+g[0].st.transit.to;
    items.push({kind:"bob",id:g[0].id,p:g[0].p,cls:"tr"+(isSel?" sel":""),dy:7,pri:0,lens:[txt.length],html:isSel||isHov?`<div class="n">${esc(txt)}</div>`:""});}
  if(show.grid) for(const r of RINGS) items.push({kind:"ring",p:new THREE.Vector3(r,0,0),cls:"ring",dy:0,pri:6,lens:[5],html:r+" ly"});
  frameItems=items; placeLabels(items);
  return {atSys,transit,gone};
}

// ---------- readouts ----------
let lastReadT=-1, treeSig="";
function readouts(state){
  $("hud").innerHTML=`${fmtY(T)}<small>${T>=V.maxY-0.01?"your reading point":"story time"}</small>`;
  // counters (as of the timeline position)
  let act=0,lost=0,gen=0; const genOf=b=>b.gen||(b.parent&&BOBS.find(x=>x.id===b.parent)?(genOf(BOBS.find(x=>x.id===b.parent))||0)+1:0);
  for(const id in V.bobs){const m=V.bobs[id]; if(m.b.kind==="other") continue; const st=bobAt(m,T); if(!st&&m.born>T) continue;
    const s=st?st.status:"active"; if(s==="lost") lost++; else if(s==="active") act++; gen=Math.max(gen,genOf(m.b));}
  $("cActive").textContent=act; $("cLost").textContent=lost; $("cGen").textContent=gen;
  $("cSys").textContent=V.stars.filter(n=>n!=="Sol"&&starKnown(n,T)).length;
  // who's where
  let h="";
  const names=Object.keys(state.atSys).sort((a,b)=>state.atSys[b].length-state.atSys[a].length);
  for(const n of names) h+=`<div class="sysrow"><b data-star="${esc(n)}">${esc(n)}</b><div class="chips">${state.atSys[n].map(x=>`<span class="chip${x.st.status==="lost"?" lost":""}" data-bob="${esc(x.id)}">${esc(x.m.b.name)}</span>`).join("")}</div></div>`;
  if(state.transit.length) h+=`<div class="sysrow"><b>In transit</b><div class="chips">${state.transit.map(x=>`<span class="chip tr" data-bob="${esc(x.id)}">${esc(x.m.b.name)} → ${esc(x.st.transit.to)}</span>`).join("")}</div></div>`;
  const g=state.gone.filter(x=>!x.nowhere); if(g.length) h+=`<div class="sysrow"><b>Left · ???</b><div class="chips">${g.map(x=>`<span class="chip unk" data-bob="${esc(x.id)}">${esc(x.m.b.name)}</span>`).join("")}</div></div>`;
  const nw=state.gone.filter(x=>x.nowhere); if(nw.length) h+=`<div class="sysrow"><b>Somewhere</b><div class="chips">${nw.map(x=>`<span class="chip unk" data-bob="${esc(x.id)}">${esc(x.m.b.name)}</span>`).join("")}</div></div>`;
  $("where").innerHTML=h||'<p class="empty">No Bobs yet.</p>';
  renderInfo(state); renderPicked();
  // tree (redrawn only when something visible changed)
  const sig=Object.keys(V.bobs).map(id=>{const st=bobAt(V.bobs[id],T); return id+":"+(st?(st.status+(st.transit?">"+st.transit.to:st.gone?"?":st.at)):"-");}).join("|")+"|"+(sel?sel.id:"");
  if(sig!==treeSig){treeSig=sig; $("tree").innerHTML=treeSVG();}
}
function renderInfo(state){
  const box=$("infoBox");
  if(!sel){box.innerHTML=`<h2>Details</h2><p class="empty">Tap a star or a Bob.</p>`;return}
  if(sel.kind==="star"){const n=sel.id, p=POS3[n], d=Math.hypot(...p).toFixed(1), ee=POS3["Epsilon Eridani"]; const s=SYSTEMS.find(x=>x.name===n);
    const here=(state.atSys[n]||[]);
    const notes=s?s.e.filter(e=>le([e[0],e[1]],pos)&&(chYear(e[0],e[1])||0)<=T+0.001):[];
    const dee=ee&&n!=="Sol"&&n!=="Epsilon Eridani"?" · "+Math.hypot(p[0]-ee[0],p[1]-ee[1],p[2]-ee[2]).toFixed(1)+" ly from ε Eri":"";
    box.innerHTML=`<h3>${esc(n)}</h3><p class="meta">${n==="Sol"?"Home":d+" ly from Sol"}${dee}${s&&s.approx?" · position approx.":""}</p>
      <div class="chips">${here.length?here.map(x=>`<span class="chip${x.st.status==="lost"?" lost":""}" data-bob="${esc(x.id)}">${esc(x.m.b.name)}</span>`).join(""):'<span class="empty">Nobody home.</span>'}</div>
      ${notes.length?`<ol>${notes.map(e=>`<li><span class="ch">${fmtY(chYear(e[0],e[1]))}</span> ${esc(e[2])}</li>`).join("")}</ol>`:""}`;
  } else {const m=V.bobs[sel.id]; if(!m){sel=null;return renderInfo(state)} const st=bobAt(m,T);
    let where=!st?"Not born yet":st.gone?"Left · destination unknown":st.transit?`${st.transit.from} → ${st.transit.to} · ${Math.round(st.f*100)}% · arrives ${fmtY(st.transit.t1)}`:st.at||"Location unknown";
    if(st&&st.status==="lost") where+=" · lost"; if(st&&st.status==="missing") where+=" · missing";
    const par=m.b.parent&&V.bobs[m.b.parent]?V.bobs[m.b.parent].b.name:m.b.kind==="other"?"not a Bob":m.b.id==="Bob"?"the original":"?";
    const log=m.b.e.filter(e=>le([e[0],e[1]],pos)&&(chYear(e[0],e[1])||0)<=T+0.001);
    const est=st&&st.transit&&st.transit.est?` <button class="i" type="button" data-tip="estimated" aria-label="Estimated trip">i</button>`:"";
    box.innerHTML=`<h3>${esc(m.b.name)}${m.b.unsure?' <span class="unsure">unconfirmed</span>':""}</h3><p class="meta">${m.b.gen||m.b.parent?"Gen "+(genLabel(m.b)||"?")+" · ":""}from ${esc(par)}</p><p style="margin:0 0 4px">${esc(where)}${est}</p>
      ${log.length?`<ol>${log.map(e=>`<li><span class="ch">${fmtY(chYear(e[0],e[1]))}</span> ${esc(e[3])}</li>`).join("")}</ol>`:""}`;}
}
// What you tapped, named on the map itself; the full notes are below it
function renderPicked(){ const p=$("picked"); if(!sel||galaxy){p.hidden=true;return}
  const h=$("infoBox").querySelector("h3"), m=sel.kind==="bob"?$("infoBox").querySelectorAll("p")[1]:$("infoBox").querySelector(".meta");
  p.hidden=false; p.innerHTML=`<b>${esc(h.firstChild.textContent)}</b><span>${esc(m?m.firstChild.textContent:"")}</span><button type="button">More</button>`; }
function genLabel(b){ if(b.gen) return b.gen; const p=b.parent&&BOBS.find(x=>x.id===b.parent); return p?(genLabel(p)||0)+1:null; }

// ---------- family tree diagram (as of the timeline position) ----------
function treeSVG(){
  const live={}; for(const id in V.bobs){const m=V.bobs[id]; const st=bobAt(m,T); if(st||m.born<=T) live[id]={m,st:st||{status:"active"}};}
  const kids={}, orph=[], oth=[];
  for(const id in live){const b=live[id].m.b; if(id==="Bob") continue; if(b.kind==="other"){oth.push(id);continue}
    if(b.parent&&live[b.parent]) (kids[b.parent]=kids[b.parent]||[]).push(id); else orph.push(id);}
  const P={}; let row=0;
  const lay=(id,d)=>{const k=kids[id]||[]; if(!k.length){P[id]={d,y:row++};return} k.forEach(c=>lay(c,d+1)); P[id]={d,y:(P[k[0]].y+P[k[k.length-1]].y)/2};};
  if(live.Bob) lay("Bob",0);
  if(orph.length){ if(row) row+=0.4; const s=row; kids["?"]=orph; orph.forEach(o=>lay(o,1)); P["?"]={d:0,y:(s+row-1)/2}; }
  if(oth.length){ if(row) row+=0.4; const s=row; kids["~"]=oth; oth.forEach(o=>lay(o,1)); P["~"]={d:0,y:(s+row-1)/2}; }
  if(!row) return '<p class="empty">No Bobs yet.</p>';
  const W=94,H=36,RY=44,TOP=24, maxD=Math.max(0,...Object.values(P).map(p=>p.d));
  const CX=Math.max(114,Math.min(280,($("tree").clientWidth-W-8)/Math.max(1,maxD))); // the columns spread to fill the page
  const X=d=>4+d*CX, Y=y=>TOP+y*RY, w=X(maxD)+W+4, h=TOP+row*RY;
  let o=`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Bob family tree">`;
  for(let d=0;d<=maxD;d++) o+=`<text class="t-col" x="${X(d)+W/2}" y="12" text-anchor="middle">Generation ${d+1}</text>`;
  for(const [p,ks] of Object.entries(kids)){ if(!P[p]) continue; const x1=X(P[p].d)+W, y1=Y(P[p].y)+H/2;
    ks.forEach(c=>{const x2=X(P[c].d), y2=Y(P[c].y)+H/2, mx=(x1+x2)/2; o+=`<path class="edge" d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}"/>`;}); }
  const short=l=>{l=(l||"—").replace("Omicron²","o²").replace(/Eridani/g,"Eri").replace("Epsilon","ε").replace("Centauri","Cen"); return l.length>16?l.slice(0,15)+"…":l;};
  for(const [id,p] of Object.entries(P)){ const x=X(p.d), y=Y(p.y);
    if(id==="?"||id==="~"){ o+=`<g class="n-g unk"><rect class="n-box" x="${x}" y="${y}" width="${W}" height="${H}" rx="4"/><text class="t-name" x="${x+W/2}" y="${y+22}" text-anchor="middle">${id==="?"?"parent ?":"not Bobs"}</text></g>`; continue; }
    const L=live[id], st=L.st, loc=st.transit?"→ "+st.transit.to:st.gone?"???":st.at;
    const cls=["n-g",st.status==="lost"?"lost":"",st.status==="missing"?"missing":"",st.transit?"tr":"",L.m.b.kind==="other"?"other":"",sel&&sel.id===id?"sel":""].join(" ");
    o+=`<g class="${cls}" data-bob="${esc(id)}" tabindex="0" role="button" aria-label="${esc(L.m.b.name)}"><rect class="n-box" x="${x}" y="${y}" width="${W}" height="${H}" rx="4"/><text class="t-name" x="${x+9}" y="${y+15}">${esc(L.m.b.name)}</text><text class="t-loc" x="${x+9}" y="${y+28}">${esc(short(loc))}</text></g>`;
  }
  return o+"</svg>";
}

// ---------- info popovers ----------
const TIPS={
  about:()=>`<span class="hand">Hi! I'm a fan project.</span><p>A spoiler-free companion to Dennis E. Taylor's <b>Bobiverse</b> books: a to-scale 3D star map and Bob family tree.</p><p>Not affiliated with the author. Data is paraphrased by fans. Please buy the books.</p><p><a href="https://github.com/deanpenner/Bobiverse-Tracker">Source and data on GitHub</a>. Anyone can suggest fixes.</p>`,
  reading:()=>`<span class="hand">No spoilers, promise.</span><p>Pick the last chapter you finished. Only things revealed up to there show up.</p><p>Chapters jump around in time, so the timeline stops at the latest story date you've read and hides anything from chapters you haven't reached.</p><p>Chapter names stay hidden until you reach them, since they name the narrating Bob.</p>`,
  counts:()=>`<span class="hand">Named Bobs only.</span><p>Counts follow the timeline. Most clones are never named, so the real total is higher.</p>${V&&V.facts.length?V.facts.map(f=>`<p><b>Book note:</b> ${esc(f.text)}</p>`).join(""):""}`,
  map:()=>`<span class="hand">To scale!</span><p>Real star positions, 1 unit = 1 light-year. The grid is Earth's equator projected into space.</p><p>Trips animate once you reach the chapter that reveals them. If the books don't give dates, the trip is estimated at about 1 ly per year.</p><p>Faint lines = finished trips. Dim stars = not reached yet. Hover or tap a star to see who's there.</p>${V&&V.regions.some(r=>Math.hypot(...r.p)>1)?"<p>The Galaxy view is a schematic Milky Way; distant places sit at their real directions and distances.</p>":""}`,
  tree:()=>`<span class="hand">Who cloned whom.</span><p>Columns are generations; Bob is Gen 1. Follows the timeline.</p><p>Blue outline = travelling · red dashed = lost · amber dashed = missing. Tap a Bob for details.</p>`,
  estimated:()=>`<span class="hand">Educated guess.</span><p>The books don't describe this trip, so its route and timing are estimated at about 1 light-year per year.</p>`,
  unverified:()=>`<span class="hand">Unverified books.</span><p>Books ${Object.keys(BOOKS).filter(b=>!BOOKS[b].verified&&BOOKS[b].ch.length).join(", ")} come from fan sources that haven't been checked against the books yet. Expect gaps and mistakes.</p>`,
  conf:()=>{const c=BOOKS[pos[0]].confidence; return c==="low"?`<span class="hand">Here be dragons.</span><p>Data for this book was researched online and couldn't be fully verified. Expect gaps and mistakes. Corrections welcome!</p>`:`<span class="hand">Fan-sourced.</span><p>Data for this book comes from fan wikis and timelines. Small details may be approximate.</p>`;},
};
const pop=$("pop"); let popFor=null;
function openTip(btn){ const k=btn.dataset.tip; if(!TIPS[k]) return; if(popFor===btn) return closeTip();
  closeTip(); $("popBody").innerHTML=TIPS[k](); pop.hidden=false; popFor=btn; btn.setAttribute("aria-expanded","true");
  if(k==="counts"){ const d=$("factDot"); d.hidden=true; if(V) store.set("bobmap.factsSeen",V.facts.length); }
  const r=btn.getBoundingClientRect(), pw=pop.offsetWidth, ph=pop.offsetHeight;
  let left=Math.min(Math.max(8,r.left+window.scrollX-pw/2+r.width/2),window.scrollX+document.documentElement.clientWidth-pw-8);
  let top=r.bottom+window.scrollY+8; if(r.bottom+ph+16>window.innerHeight&&r.top>ph+16) top=r.top+window.scrollY-ph-8;
  pop.style.left=left+"px"; pop.style.top=top+"px"; }
function closeTip(){ if(popFor) popFor.setAttribute("aria-expanded","false"); popFor=null; pop.hidden=true; }
document.addEventListener("click",e=>{const b=e.target.closest("[data-tip]"); if(b){e.stopPropagation(); openTip(b); return;} if(!e.target.closest("#pop")) closeTip();},true);
document.addEventListener("keydown",e=>{ if(e.key==="Escape") closeTip(); });

// ---------- controls ----------
function renderControls(){
  $("bookSeg").innerHTML=bookList().map(b=>`<button type="button" data-b="${b}" aria-pressed="${b===pos[0]}" title="${esc(BOOKS[b].title)}">Book ${b}</button>`).join("");
  const hasUnv=Object.values(BOOKS).some(b=>b.ch.length&&!b.verified);
  $("unvBtn").hidden=!hasUnv; $("unvBtn").textContent=showUnverified?"Hide unverified books":"Show unverified books"; $("unvBtn").setAttribute("aria-pressed",showUnverified);
  const bk=BOOKS[pos[0]], s=$("chapter"); s.innerHTML="";
  for(let i=1;i<=bk.chapters;i++){const o=document.createElement("option");o.value=i;o.textContent=chName(pos[0],i)+(i<=pos[1]?" · "+bk.label(i):"");s.appendChild(o);}
  s.value=pos[1];
  const c=$("conf"); c.hidden=bk.confidence==="high"; c.className="conf"+(bk.confidence==="low"?" low":""); c.textContent=bk.confidence==="low"?"rough data":"fan-sourced"; c.dataset.tip="conf"; c.setAttribute("role","button"); c.tabIndex=0;
}
function setPos(p){
  const firstTime=!V, prevStars=V?V.stars.length:0;
  pos=p; renderControls();
  V=buildView(); rebuildBobs(); fitHome();
  if(firstTime){camera.position.copy(HOME_CAM);controls.target.copy(HOME_TGT);} else if(!galaxy&&V.stars.length!==prevStars) resetView(); // refit when stars appear or disappear
  const yr=$("year"); yr.min=V.minY; yr.max=V.maxY; T=V.maxY; yr.value=T;
  $("yMin").textContent=fmtY(V.minY); $("yMax").textContent=fmtY(V.maxY);
  const span=V.maxY-V.minY||1, tk=[];
  for(const e of V.ms) if(e.y>=V.minY) tk.push(`<i style="left:${(e.y-V.minY)/span*100}%" title="${esc(e.where)}"></i>`);
  for(const y of V.losses) if(y>=V.minY) tk.push(`<i class="lost" style="left:${(y-V.minY)/span*100}%"></i>`);
  $("ticks").innerHTML=tk.join("");
  $("factDot").hidden=!(V.facts.length>store.get("bobmap.factsSeen",0));
  const galOk=V.regions.some(r=>Math.hypot(...r.p)>1); $("tGalaxy").hidden=!galOk; if(galaxy&&!galOk) setGalaxy(false); else renderRegions();
  if(sel&&sel.kind==="bob"&&!V.bobs[sel.id]) sel=null; if(sel&&sel.kind==="star"&&!V.stars.includes(sel.id)) sel=null;
  stop(); lastReadT=-1; treeSig="";
}
function stop(){playing=false;$("play").textContent="▶";$("play").setAttribute("aria-label","Play");}
function resetView(){fly={p0:camera.position.clone(),t0:controls.target.clone(),p1:HOME_CAM.clone(),t1:HOME_TGT.clone(),s:performance.now()};}
function focusOn(v){const off=camera.position.clone().sub(controls.target); off.setLength(Math.min(off.length(),40)); fly={p0:camera.position.clone(),t0:controls.target.clone(),p1:v.clone().add(off),t1:v.clone(),s:performance.now()};}
function select(kind,id,focus){sel={kind,id}; lastReadT=-1; if(focus){ if(kind==="star") focusOn(SPOS[id]); else {const s=bobObj[id]; if(s&&s.visible) focusOn(s.position);} }}
function wire(){
  $("play").onclick=()=>{ if(playing) return stop(); if(T>=V.maxY-0.01) T=V.minY; playing=true; $("play").textContent="❚❚"; $("play").setAttribute("aria-label","Pause"); };
  $("year").oninput=e=>{T=+e.target.value; stop(); lastReadT=-1;};
  $("speed").onchange=e=>speed=+e.target.value;
  $("bookSeg").onclick=e=>{const b=+(e.target.dataset&&e.target.dataset.b); if(!b||b===pos[0]) return; setPos([b,b<pos[0]?BOOKS[b].chapters:1]);};
  $("chapter").onchange=e=>setPos([pos[0],+e.target.value]);
  $("prev").onclick=()=>{ const books=bookList(); if(pos[1]>1) setPos([pos[0],pos[1]-1]); else {const i=books.indexOf(pos[0]); if(i>0) setPos([books[i-1],BOOKS[books[i-1]].chapters]);} };
  $("next").onclick=()=>{ const books=bookList(); if(pos[1]<BOOKS[pos[0]].chapters) setPos([pos[0],pos[1]+1]); else {const i=books.indexOf(pos[0]); if(i<books.length-1) setPos([books[i+1],1]);} };
  $("unvBtn").onclick=()=>{ showUnverified=!showUnverified; store.set("bobmap.showUnverified",showUnverified);
    if(!showUnverified&&!BOOKS[pos[0]].verified){ const v=bookList(); const last=v[v.length-1]; setPos([last,BOOKS[last].chapters]); } else renderControls(); };
  const tog=(id,key,fn)=>{$(id).onclick=()=>{show[key]=!show[key];$(id).setAttribute("aria-pressed",show[key]);fn&&fn();lastReadT=-1;};};
  tog("tNames","names"); tog("tRoutes","routes"); tog("tNeigh","neigh",()=>neighGroup.visible=show.neigh); tog("tGrid","grid",()=>gridGroup.visible=show.grid);
  $("picked").onclick=e=>{ if(e.target.closest("button")) $("infoBox").scrollIntoView({behavior:"smooth",block:"start"}); };
  $("tReset").onclick=()=>galaxy?setGalaxy(true):resetView();
  $("tGalaxy").onclick=()=>setGalaxy(!galaxy);
  $("galRegions").onclick=e=>{const b=e.target.closest("[data-region]"); if(b) goRegion(b.dataset.region);};
  canvas.addEventListener("pointermove",e=>{ if(e.pointerType!=="mouse"||e.buttons) return; const r=canvas.getBoundingClientRect(), x=e.clientX-r.left, y=e.clientY-r.top; let best=null,bd=26;
    for(const it of frameItems){ if(it.kind==="ring"||it.sx==null) continue; const d=Math.hypot(it.sx-x,it.sy-y); if(d<bd){bd=d;best=it;} }
    hover=best?{kind:best.kind,id:best.id}:null; canvas.style.cursor=best?"pointer":""; });
  canvas.addEventListener("pointerleave",()=>{hover=null;});
  document.addEventListener("click",e=>{ if(e.target.closest("[data-tip]")) return; const s=e.target.closest("[data-star]"),b=e.target.closest("[data-bob]");
    if(s) select("star",s.dataset.star,true); else if(b){ select("bob",b.dataset.bob,true); if(b.closest("#tree")) $("infoBox").scrollIntoView({behavior:"smooth",block:"nearest"}); }});
  $("tree").addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){const b=e.target.closest("[data-bob]"); if(b){e.preventDefault(); select("bob",b.dataset.bob,true);}}});
  let down=null;
  canvas.addEventListener("pointerdown",e=>{down={x:e.clientX,y:e.clientY,t:performance.now()};});
  canvas.addEventListener("pointerup",e=>{ if(!down) return; const dx=e.clientX-down.x, dy=e.clientY-down.y, quick=performance.now()-down.t<450; down=null;
    if(Math.hypot(dx,dy)>8||!quick) return;
    const r=canvas.getBoundingClientRect(), x=e.clientX-r.left, y=e.clientY-r.top; let best=null,bd=30;
    for(const it of frameItems){ if(it.kind==="ring"||it.sx==null) continue; const d=Math.hypot(it.sx-x,it.sy-y); if(d<bd){bd=d;best=it;} }
    if(!best){ const v=new THREE.Vector3(); for(const id in bobObj){const s=bobObj[id]; if(!s.visible) continue; v.copy(s.position).project(camera); const d=Math.hypot((v.x+1)/2*r.width-x,(1-v.y)/2*r.height-y); if(d<bd){bd=d;best={kind:"bob",id};}} }
    if(best&&best.kind==="region") goRegion(best.id); else if(best) select(best.kind,best.id,false); else {sel=null;lastReadT=-1;} });
  window.addEventListener("resize",()=>{resize(); treeSig=""; lastReadT=-1;});
}
function resize(){const w=stage.clientWidth,h=stage.clientHeight; renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix();}
let last=performance.now();
function loop(now){
  const dt=Math.min(.1,(now-last)/1000); last=now;
  if(playing){T=Math.min(V.maxY,T+dt*speed); $("year").value=T; if(T>=V.maxY) stop();}
  if(fly){const k=Math.min(1,(now-fly.s)/(fly.dur||700)), e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2; camera.position.lerpVectors(fly.p0,fly.p1,e); controls.target.lerpVectors(fly.t0,fly.t1,e); if(k>=1) fly=null;}
  controls.update();
  const state=updateScene();
  if(Math.abs(T-lastReadT)>0.04||lastReadT<0){ readouts(state); lastReadT=T; }
  renderer.render(scene,camera);
  requestAnimationFrame(loop);
}

// ---------- boot ----------
(async function boot(){
  try{
    const texts=await Promise.all(FILES.map(f=>fetch("data/"+f+".csv",{cache:"no-cache"}).then(r=>{ if(!r.ok) throw new Error(f+".csv: HTTP "+r.status); return r.text(); })));
    const D={}; FILES.forEach((f,i)=>D[f]=parseCSV(texts[i]));
    buildModel(D);
  }catch(err){
    $("loading").innerHTML=location.protocol==="file:"?"Open this page through a local web server<br><small>(see README: “Preview it on your computer”)</small>":"Couldn't load the data files.<br><small>"+esc(err.message)+"</small>";
    console.error(err); return;
  }
  if(typeof THREE==="undefined"){ $("loading").textContent="Couldn't load the 3D engine. Check your connection."; return; }
  $("loading").hidden=true;
  initScene(); wire(); resize();
  setPos([1,1]); requestAnimationFrame(loop); // always open at the very start, so nothing is spoiled
})();
