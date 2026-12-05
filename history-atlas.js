(()=>{
const root=document.getElementById('timeAtlas');if(!root)return;
const $=s=>root.querySelector(s);
const base=root.dataset.base||'atlas-data/';
const cv=$('canvas'),labels=$('.za-labels'),slider=$('#zaRange'),card=$('.za-card'),q=$('#zaSearch'),results=$('.za-results');
const ERAS=[['العالم القديم','Ancient',-3000,'#b58b45'],['العصر الكلاسيكي','Classical',-500,'#a65b40'],['العصور الوسطى','Medieval',500,'#468a8f'],['بدايات العصر الحديث','Early modern',1492,'#5b67ad'],['العصر الحديث','Modern',1800,'#82569f']];
let en=document.documentElement.lang==='en';
const S={
 search:['ابحث عن دولة أو إمبراطورية','Search a state or empire'],prev:['السابق','Previous'],next:['التالي','Next'],play:['تشغيل','Play'],pause:['إيقاف','Pause'],
 full:['ملء الشاشة','Full screen'],spin:['دوران','Rotate'],title:['أطلس الخريطة الزمنية','Time map atlas'],
 hint:['اضغط على أي دولة أو إمبراطورية لعرض ظهورها عبر الزمن. اسحب لتدوير الكرة.','Tap any state or empire to follow it through time. Drag to rotate the globe.'],
 span:['تظهر في خرائط الأطلس من {a} إلى {b}','Appears on atlas maps from {a} to {b}'],absent:['لا تظهر في خريطة السنة المعروضة.','Not on the map for this year.'],
 part:['تتبع: ','Part of: '],prec:['دقة الحدود: ','Border precision: '],p3:['محددة بموجب قانون دولي','set by international law'],p2:['متوسطة','moderate'],p1:['تقريبية','approximate'],
 clear:['إلغاء التحديد','Clear selection'],none:['لا توجد نتيجة بهذا الاسم','No match for that name'],
 errYear:['تعذّر تحميل خريطة هذه السنة. تحقق من الاتصال ثم أعد المحاولة.','This year could not load. Check your connection and try again.'],
 errData:['تعذّر تحميل بيانات الأطلس.','The atlas data could not load.'],noGl:['متصفحك لا يدعم العرض ثلاثي الأبعاد (WebGL).','Your browser does not support 3D (WebGL).'],
 note:['الخرائط لقطات لسنوات محددة، والحدود القديمة تقريبية ومحل خلاف بين المؤرخين، والخط المتقطع يعني حدوداً غير دقيقة. البيانات برخصة GPL-3.0 مع تبسيط الأشكال وإضافة أسماء عربية:','Maps are snapshots of specific years. Early borders are approximate and debated; dashed lines mark imprecise borders. GPL-3.0 data, simplified, with Arabic names added:']};
const tr=k=>S[k][en?1:0];
const DEG=Math.PI/180;
const num=n=>en?String(n):String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
const yl=y=>y<0?num(-y)+(en?' BC':' ق.م'):num(y)+(en?' AD':' م');
let idx,data=[],year,sel=null,lon0=45,lat0=25,zoom=1,timer=null,token=0;
const cache=new Map();
const name=n=>en?n:idx.names[n]?.[0]||n;
const PAL=['#c8695a','#d9915a','#d6b45c','#a9b565','#6faa72','#52a596','#5499b5','#6a82bd','#8d77b8','#b36f9f','#c9737e','#a88a68','#7f9a8c','#b9a06f'];
const color=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return PAL[h%PAL.length]};
let land=[];
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
let spin=!calm,fade=1,fadeStart=0;

const gl=cv.getContext('webgl',{antialias:true});
if(!gl){card.textContent=tr('noGl');return}
const TW=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE),innerWidth<700?2048:4096),TH=TW/2;
const tex=document.createElement('canvas');tex.width=TW;tex.height=TH;const t=tex.getContext('2d');
const sh=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s};
const pr=gl.createProgram();
gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,`precision highp float;uniform sampler2D m,o;uniform vec2 res;uniform float R,l0,f0,k;
float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){vec2 p=(gl_FragCoord.xy-res*.5)/R;float r=length(p);
 if(r>1.){float g=exp(-(r-1.)*22.)*.6;gl_FragColor=vec4(.36,.62,1.,1.)*g;return;}
 float z=sqrt(1.-r*r);
 float y=p.y*cos(f0)+z*sin(f0),d=z*cos(f0)-p.y*sin(f0);
 float lat=asin(clamp(y,-1.,1.)),lon=l0+atan(p.x,d);
 vec2 uv=vec2(fract(lon/6.2831853+.5),.5-lat/3.14159265);
 vec3 c=mix(texture2D(o,uv).rgb,texture2D(m,uv).rgb,k);
 vec3 w=vec3(cos(lat)*sin(lon),sin(lat),cos(lat)*cos(lon));
 float sea=step(c.r*1.9,c.b)*step(c.r,.2);
 float rel=n(w*28.)*.6+n(w*74.)*.4;
 c*=mix(.86+rel*.28,1.,sea);
 vec3 N=vec3(p,z),L=normalize(vec3(-.45,.45,.77));
 c*=.5+.62*max(dot(N,L),0.);
 c+=sea*vec3(.25,.4,.6)*pow(max(dot(reflect(-L,N),vec3(0,0,1)),0.),24.)*.35;
 c+=vec3(.3,.55,1.)*pow(1.-z,2.6)*.55;
 float a=smoothstep(1.,1.-1.5/R,r);gl_FragColor=vec4(c*a,a);}`));
gl.linkProgram(pr);gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
const loc=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
const mkTex=unit=>{gl.activeTexture(gl['TEXTURE'+unit]);const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);
 for(const[k,v]of[['MIN_FILTER','LINEAR'],['WRAP_S','CLAMP_TO_EDGE'],['WRAP_T','CLAMP_TO_EDGE']])gl.texParameteri(gl.TEXTURE_2D,gl['TEXTURE_'+k],gl[v]);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array(3));return x};
let texNew=mkTex(0),texOld=mkTex(1);
const U=n=>gl.getUniformLocation(pr,n);
gl.uniform1i(U('m'),0);gl.uniform1i(U('o'),1);

const X=l=>(l+180)/360*TW,Y=f=>(90-f)/180*TH;
function trace(rings){for(const ring of rings){ring.forEach(([l,a],i)=>i?t.lineTo(X(l),Y(a)):t.moveTo(X(l),Y(a)));t.closePath()}}
function path(f){t.beginPath();for(const poly of f.p)trace(poly)}
function paint(change){
 const u=TW/4096;
 if(change){[texNew,texOld]=[texOld,texNew];gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,texOld)}
 t.shadowBlur=0;t.globalAlpha=1;t.setLineDash([]);t.lineJoin='round';
 const sea=t.createLinearGradient(0,0,0,TH);sea.addColorStop(0,'#0a1c38');sea.addColorStop(.5,'#103058');sea.addColorStop(1,'#0a1c38');
 t.fillStyle=sea;t.fillRect(0,0,TW,TH);
 t.strokeStyle='rgba(150,190,240,.13)';t.lineWidth=u;t.beginPath();
 for(let l=-180;l<=180;l+=30){t.moveTo(X(l),0);t.lineTo(X(l),TH)}
 for(let a=-60;a<=60;a+=30){t.moveTo(0,Y(a));t.lineTo(TW,Y(a))}t.stroke();
 t.beginPath();trace(land);
 t.strokeStyle='rgba(80,150,220,.16)';for(const w of[22,12]){t.lineWidth=w*u;t.stroke()}
 t.strokeStyle='rgba(205,228,255,.6)';t.lineWidth=3*u;t.stroke();
 t.fillStyle='#5d6357';t.fill();t.strokeStyle='#5d6357';t.lineWidth=.8*u;
 for(const r of land){t.beginPath();trace([r]);t.fill()}
 for(const f of data){path(f);t.globalAlpha=sel&&sel!==f.n?.45:.93;t.fillStyle=color(f.s);t.fill('evenodd');
  t.globalAlpha=1;t.setLineDash(f.q<2?[7*u,6*u]:[]);t.strokeStyle='rgba(20,24,30,.55)';t.lineWidth=1.6*u;t.stroke()}
 t.setLineDash([]);
 const s=data.find(f=>f.n===sel);if(s){path(s);t.shadowColor='#ffe9a0';t.shadowBlur=38*u;t.fillStyle='#f6da78';t.fill('evenodd');t.fill('evenodd');t.shadowBlur=0;t.strokeStyle='#fffbe8';t.lineWidth=3.5*u;t.stroke()}
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texNew);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,tex);
 if(change&&!calm){fade=0;fadeStart=performance.now()}else{fade=1;if(change){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,texNew)}}
 draw();
}
let W=0,H=0,R=0,queued=false;
function draw(){if(queued)return;queued=true;requestAnimationFrame(now=>{queued=false;
 if(fade<1){fade=Math.min(1,Math.max(0,(now-fadeStart)/450))}gl.uniform1f(U('k'),fade);
 const dpr=Math.min(devicePixelRatio||1,2);W=cv.clientWidth;H=cv.clientHeight;R=Math.min(W,H)*.45*zoom;
 if(cv.width!==Math.round(W*dpr)){cv.width=Math.round(W*dpr)}if(cv.height!==Math.round(H*dpr)){cv.height=Math.round(H*dpr)}
 gl.viewport(0,0,cv.width,cv.height);gl.uniform2f(U('res'),cv.width,cv.height);gl.uniform1f(U('R'),R*dpr);
 gl.uniform1f(U('l0'),lon0*DEG);gl.uniform1f(U('f0'),lat0*DEG);gl.drawArrays(gl.TRIANGLES,0,3);place();if(fade<1)draw()})}
function project(l,a){const d=(l-lon0)*DEG,f=a*DEG,f0=lat0*DEG;
 const z=Math.sin(f0)*Math.sin(f)+Math.cos(f0)*Math.cos(f)*Math.cos(d);
 return[W/2+R*Math.cos(f)*Math.sin(d),H/2-R*(Math.cos(f0)*Math.sin(f)-Math.sin(f0)*Math.cos(f)*Math.cos(d)),z]}
function place(){
 const boxes=[],frag=document.createDocumentFragment();
 const order=[...data].sort((a,b)=>(b.n===sel)-(a.n===sel)||b.a-a.a);
 for(const f of order){if(boxes.length>=(W<600?9:18))break;
  const[x,y,z]=project(...f.c);if(z<.35&&f.n!==sel||z<0||x<30||x>W-30||y<10||y>H-10)continue;
  const w=name(f.n).length*7+8;if(boxes.some(b=>Math.abs(b[0]-x)<(b[2]+w)/2&&Math.abs(b[1]-y)<18))continue;
  boxes.push([x,y,w]);const e=document.createElement('span');e.textContent=name(f.n);e.dir='auto';e.style.fontSize=Math.max(11,Math.min(16,10+Math.sqrt(f.a)/9))+'px';if(f.n===sel)e.className='on';e.style.left=x+'px';e.style.top=y+'px';frag.append(e)}
 labels.replaceChildren(frag)}

function unproject(x,y){const px=(x-W/2)/R,py=(H/2-y)/R,r2=px*px+py*py;if(r2>1)return null;
 const z=Math.sqrt(1-r2),f0=lat0*DEG,a=Math.asin(py*Math.cos(f0)+z*Math.sin(f0)),l=lon0+Math.atan2(px,z*Math.cos(f0)-py*Math.sin(f0))/DEG;
 return[((l+540)%360)-180,a/DEG]}
function inRing(r,x,y){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[a,b]=r[i],[d,e]=r[j];if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c}return c}
function hit(l,a){for(let i=data.length-1;i>=0;i--)if(data[i].p.some(p=>inRing(p[0],l,a)&&!p.slice(1).some(h=>inRing(h,l,a))))return data[i];return null}

function el(tag,text){const e=document.createElement(tag);if(text)e.textContent=text;return e}
function info(){
 card.replaceChildren();
 if(!sel){card.append(el('p',tr('hint')));
  const big=el('div');big.className='za-chips';for(const f of data.slice(0,10)){const b=el('button',name(f.n));b.onclick=()=>choose(f.n,true);big.append(b)}card.append(big);return}
 const [ar,ys]=idx.names[sel],f=data.find(d=>d.n===sel);
 const h=el('h2',name(sel));h.dir='auto';card.append(h);
 if(ar&&!en){const p=el('p',sel);p.dir='ltr';p.style.textAlign='right';card.append(p)}
 card.append(el('p',tr('span').replace('{a}',yl(ys[0])).replace('{b}',yl(ys.at(-1)))));
 if(!f)card.append(el('p',tr('absent')));
 else{if(f.s!==f.n)card.append(el('p',tr('part')+name(f.s)));card.append(el('p',tr('prec')+tr(f.q>=3?'p3':f.q==2?'p2':'p1')))}
 const c=el('div');c.className='za-chips';for(const y of ys){const b=el('button',yl(y));b.setAttribute('aria-pressed',y===year);b.onclick=()=>go(idx.years.indexOf(y));c.append(b)}
 const x=el('button',tr('clear'));x.onclick=()=>choose(null);c.append(x);card.append(c)}
function fly(){const f=data.find(d=>d.n===sel);if(f){lon0=f.c[0];lat0=Math.max(-70,Math.min(70,f.c[1]))}}
function choose(n,move){sel=n;if(n)setSpin(false);if(move)fly();paint();info()}

async function go(i,move){
 i=Math.max(0,Math.min(idx.years.length-1,i));const y=idx.years[i],mine=++token;
 slider.value=i;
 try{if(!cache.has(y)){const r=await fetch(base+y+'.json');if(!r.ok)throw 0;cache.set(y,await r.json())}}
 catch{card.textContent=tr('errYear');stop();return}
 if(mine!==token)return;
 const change=year!==y;year=y;data=cache.get(y);$('.za-year').textContent=yl(y);slider.setAttribute('aria-valuetext',yl(y));
 const era=ERAS.filter(e=>y>=e[2]).length-1;root.querySelectorAll('.za-eras button').forEach((b,k)=>b.setAttribute('aria-pressed',k===era));
 if(move)fly();paint(change);info();
}
function stop(){clearInterval(timer);timer=null;$('#zaPlay').textContent=tr('play')}
$('#zaPlay').onclick=()=>{if(timer)return stop();if(+slider.value>=idx.years.length-1)go(0);$('#zaPlay').textContent=tr('pause');
 timer=setInterval(()=>{const i=+slider.value+1;if(i>=idx.years.length)return stop();go(i)},1500)};
$('#zaPrev').onclick=()=>{stop();go(+slider.value-1)};$('#zaNext').onclick=()=>{stop();go(+slider.value+1)};
slider.oninput=()=>{stop();go(+slider.value)};
const setZoom=z=>{zoom=Math.max(.8,Math.min(6,z));draw()};
$('#zaIn').onclick=()=>setZoom(zoom*1.3);$('#zaOut').onclick=()=>setZoom(zoom/1.3);
const pts=new Map();let moved=0;
cv.onpointerdown=e=>{setSpin(false);cv.setPointerCapture(e.pointerId);if(!pts.size)moved=0;pts.set(e.pointerId,[e.clientX,e.clientY])};
cv.onpointermove=e=>{const p=pts.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];
 if(pts.size===2){const o=[...pts].find(([k])=>k!==e.pointerId)[1],a=Math.hypot(p[0]-o[0],p[1]-o[1]),b=Math.hypot(e.clientX-o[0],e.clientY-o[1]);if(a)setZoom(zoom*b/a);moved=99}
 else{moved+=Math.abs(dx)+Math.abs(dy);lon0-=dx/R/DEG;lat0=Math.max(-85,Math.min(85,lat0+dy/R/DEG));draw()}
 pts.set(e.pointerId,[e.clientX,e.clientY])};
cv.onpointerup=e=>{pts.delete(e.pointerId);if(moved<6){const b=cv.getBoundingClientRect(),g=unproject(e.clientX-b.left,e.clientY-b.top);choose(g&&hit(...g)?.n||null)}};
cv.onpointercancel=e=>pts.delete(e.pointerId);
cv.addEventListener('wheel',e=>{e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.0012))},{passive:false});
cv.onkeydown=e=>{const k={ArrowLeft:[-8,0],ArrowRight:[8,0],ArrowUp:[0,8],ArrowDown:[0,-8]}[e.key];if(k){e.preventDefault();lon0+=k[0];lat0=Math.max(-85,Math.min(85,lat0+k[1]));draw()}};
const norm=s=>s.toLowerCase().replace(/[ً-ْ]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي');
q.oninput=()=>{const v=norm(q.value.trim());results.replaceChildren();results.hidden=v.length<2;if(results.hidden)return;
 const m=Object.entries(idx.names).filter(([n,[a]])=>norm(n+' '+a).includes(v)).sort((a,b)=>b[1][1].length-a[1][1].length).slice(0,12);
 for(const[n,[a,ys]]of m){const b=el('button',`${name(n)} · ${yl(ys[0])}`);b.onclick=()=>{results.hidden=true;q.value=name(n);stop();sel=n;
   go(idx.years.indexOf(ys.includes(year)?year:ys[0]),true)};results.append(b)}
 if(!m.length)results.append(el('button',tr('none')))};
function setSpin(v){spin=v;$('#zaSpin').setAttribute('aria-pressed',v)}
$('#zaSpin').onclick=()=>setSpin(!spin);
let last=0;(function turn(now){const dt=Math.min(50,now-last||0);last=now;if(spin&&!document.hidden){lon0+=dt*.004;draw()}requestAnimationFrame(turn)})(0);
const full=$('#zaFull');if(!root.requestFullscreen)full.hidden=true;
full.onclick=()=>document.fullscreenElement?document.exitFullscreen():root.requestFullscreen().catch(()=>{});
function eras(){const box=$('.za-eras');box.replaceChildren();
 ERAS.forEach(([ar,english,from,c])=>{const b=el('button',en?english:ar);b.type='button';b.style.borderBottomColor=c;b.setAttribute('aria-pressed',year!==undefined&&ERAS.filter(e=>year>=e[2]).at(-1)[2]===from);b.onclick=()=>{stop();go(idx.years.findIndex(y=>y>=from))};box.append(b)})}
function localize(){root.dir=en?'ltr':'rtl';root.lang=en?'en':'ar';
 q.placeholder=tr('search');q.setAttribute('aria-label',tr('search'));
 for(const[id,k]of[['#zaPrev','prev'],['#zaNext','next'],['#zaFull','full'],['#zaSpin','spin']])$(id).textContent=tr(k);
 $('#zaPlay').textContent=tr(timer?'pause':'play');$('#zaNote').textContent=tr('note')+' ';
 const h=document.getElementById('zaTitle');if(h)h.textContent=tr('title')}
new MutationObserver(()=>{const v=document.documentElement.lang==='en';if(v===en)return;en=v;localize();if(!idx||year===undefined)return;eras();$('.za-year').textContent=yl(year);info();draw()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
localize();
new ResizeObserver(draw).observe($('.za-stage'));
(async()=>{const json=async u=>{const r=await fetch(base+u);if(!r.ok)throw 0;return r.json()};
 try{[idx,land]=await Promise.all([json('index.json'),json('land.json')])}catch{card.textContent=tr('errData');return}
 slider.max=idx.years.length-1;eras();
 const want=+(new URLSearchParams(location.search).get('year')??1279);
 go(Math.max(0,idx.years.indexOf(idx.years.includes(want)?want:1279)));setSpin(spin)})();
})();
