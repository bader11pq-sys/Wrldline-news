(()=>{
const root=document.getElementById('timeAtlas');if(!root)return;
const $=s=>root.querySelector(s);
const base=root.dataset.base||'atlas-data/';
const cv=$('canvas'),labels=$('.za-labels'),slider=$('#zaRange'),card=$('.za-card'),q=$('#zaSearch'),results=$('.za-results');
const ERAS=[['العالم القديم',-3000,'#b58b45'],['العصر الكلاسيكي',-500,'#a65b40'],['العصور الوسطى',500,'#468a8f'],['بدايات العصر الحديث',1492,'#5b67ad'],['العصر الحديث',1800,'#82569f']];
const DEG=Math.PI/180;
const num=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
const yl=y=>y<0?num(-y)+' ق.م':num(y)+' م';
let idx,data=[],year,sel=null,lon0=45,lat0=25,zoom=1,timer=null,token=0;
const cache=new Map();
const name=n=>idx.names[n]?.[0]||n;
const hue=s=>{let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))>>>0;return h%360};

const gl=cv.getContext('webgl',{antialias:true});
if(!gl){card.textContent='متصفحك لا يدعم العرض ثلاثي الأبعاد (WebGL).';return}
const TW=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE),innerWidth<700?2048:4096),TH=TW/2;
const tex=document.createElement('canvas');tex.width=TW;tex.height=TH;const t=tex.getContext('2d');
const sh=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s};
const pr=gl.createProgram();
gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,`precision highp float;uniform sampler2D m;uniform vec2 res;uniform float R,l0,f0;
void main(){vec2 p=(gl_FragCoord.xy-res*.5)/R;float r=length(p);
 if(r>1.){float g=exp(-(r-1.)*18.)*.55;gl_FragColor=vec4(.25,.5,.9,1.)*g;return;}
 float z=sqrt(1.-r*r);
 float y=p.y*cos(f0)+z*sin(f0),d=z*cos(f0)-p.y*sin(f0);
 float lat=asin(clamp(y,-1.,1.)),lon=l0+atan(p.x,d);
 vec3 c=texture2D(m,vec2(fract(lon/6.2831853+.5),.5-lat/3.14159265)).rgb;
 float light=.45+.65*max(dot(vec3(p,z),normalize(vec3(-.35,.4,.85))),0.);
 c=c*light+vec3(.2,.4,.8)*pow(1.-z,3.)*.6;
 float a=smoothstep(1.,1.-1.5/R,r);gl_FragColor=vec4(c*a,a);}`));
gl.linkProgram(pr);gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
const loc=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
for(const[k,v]of[['MIN_FILTER','LINEAR'],['WRAP_S','CLAMP_TO_EDGE'],['WRAP_T','CLAMP_TO_EDGE']])gl.texParameteri(gl.TEXTURE_2D,gl['TEXTURE_'+k],gl[v]);
const U=n=>gl.getUniformLocation(pr,n);

const X=l=>(l+180)/360*TW,Y=f=>(90-f)/180*TH;
function path(f){t.beginPath();for(const poly of f.p)for(const ring of poly){ring.forEach(([l,a],i)=>i?t.lineTo(X(l),Y(a)):t.moveTo(X(l),Y(a)));t.closePath()}}
function paint(){
 t.fillStyle='#0b1d3a';t.fillRect(0,0,TW,TH);
 t.strokeStyle='rgba(150,180,230,.16)';t.lineWidth=1;t.beginPath();
 for(let l=-180;l<=180;l+=30){t.moveTo(X(l),0);t.lineTo(X(l),TH)}
 for(let a=-60;a<=60;a+=30){t.moveTo(0,Y(a));t.lineTo(TW,Y(a))}t.stroke();
 t.lineJoin='round';
 for(const f of data){path(f);t.fillStyle=`hsl(${hue(f.s)} 42% ${sel&&sel!==f.n?34:52}%)`;t.fill('evenodd');
  t.setLineDash(f.q<2?[6,5]:[]);t.strokeStyle='rgba(8,15,27,.8)';t.lineWidth=TW/3000;t.stroke()}
 t.setLineDash([]);
 const s=data.find(f=>f.n===sel);if(s){path(s);t.fillStyle='#f2d675';t.fill('evenodd');t.strokeStyle='#fff';t.lineWidth=TW/1200;t.stroke()}
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,tex);draw();
}
let W=0,H=0,R=0,queued=false;
function draw(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;
 const dpr=Math.min(devicePixelRatio||1,2);W=cv.clientWidth;H=cv.clientHeight;R=Math.min(W,H)*.46*zoom;
 if(cv.width!==Math.round(W*dpr)){cv.width=Math.round(W*dpr)}if(cv.height!==Math.round(H*dpr)){cv.height=Math.round(H*dpr)}
 gl.viewport(0,0,cv.width,cv.height);gl.uniform2f(U('res'),cv.width,cv.height);gl.uniform1f(U('R'),R*dpr);
 gl.uniform1f(U('l0'),lon0*DEG);gl.uniform1f(U('f0'),lat0*DEG);gl.drawArrays(gl.TRIANGLES,0,3);place()})}
function project(l,a){const d=(l-lon0)*DEG,f=a*DEG,f0=lat0*DEG;
 const z=Math.sin(f0)*Math.sin(f)+Math.cos(f0)*Math.cos(f)*Math.cos(d);
 return[W/2+R*Math.cos(f)*Math.sin(d),H/2-R*(Math.cos(f0)*Math.sin(f)-Math.sin(f0)*Math.cos(f)*Math.cos(d)),z]}
function place(){
 const boxes=[],frag=document.createDocumentFragment();
 const order=[...data].sort((a,b)=>(b.n===sel)-(a.n===sel)||b.a-a.a);
 for(const f of order){if(boxes.length>=(W<600?9:18))break;
  const[x,y,z]=project(...f.c);if(z<.35&&f.n!==sel||z<0||x<30||x>W-30||y<10||y>H-10)continue;
  const w=name(f.n).length*7+8;if(boxes.some(b=>Math.abs(b[0]-x)<(b[2]+w)/2&&Math.abs(b[1]-y)<18))continue;
  boxes.push([x,y,w]);const e=document.createElement('span');e.textContent=name(f.n);e.dir='auto';e.style.left=x+'px';e.style.top=y+'px';frag.append(e)}
 labels.replaceChildren(frag)}

function unproject(x,y){const px=(x-W/2)/R,py=(H/2-y)/R,r2=px*px+py*py;if(r2>1)return null;
 const z=Math.sqrt(1-r2),f0=lat0*DEG,a=Math.asin(py*Math.cos(f0)+z*Math.sin(f0)),l=lon0+Math.atan2(px,z*Math.cos(f0)-py*Math.sin(f0))/DEG;
 return[((l+540)%360)-180,a/DEG]}
function inRing(r,x,y){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[a,b]=r[i],[d,e]=r[j];if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c}return c}
function hit(l,a){for(let i=data.length-1;i>=0;i--)if(data[i].p.some(p=>inRing(p[0],l,a)&&!p.slice(1).some(h=>inRing(h,l,a))))return data[i];return null}

function el(tag,text){const e=document.createElement(tag);if(text)e.textContent=text;return e}
function info(){
 card.replaceChildren();
 if(!sel){card.append(el('p','اضغط على أي دولة أو إمبراطورية لعرض ظهورها عبر الزمن. اسحب لتدوير الكرة.'));
  const big=el('div');big.className='za-chips';for(const f of data.slice(0,10)){const b=el('button',name(f.n));b.onclick=()=>choose(f.n,true);big.append(b)}card.append(big);return}
 const [ar,ys]=idx.names[sel],f=data.find(d=>d.n===sel);
 const h=el('h2',ar||sel);h.dir='auto';card.append(h);
 if(ar){const p=el('p',sel);p.dir='ltr';p.style.textAlign='right';card.append(p)}
 card.append(el('p',`تظهر في خرائط الأطلس من ${yl(ys[0])} إلى ${yl(ys.at(-1))}`));
 if(!f)card.append(el('p','لا تظهر في خريطة السنة المعروضة.'));
 else{if(f.s!==f.n)card.append(el('p','تتبع: '+name(f.s)));card.append(el('p','دقة الحدود: '+(f.q>=3?'محددة بموجب قانون دولي':f.q==2?'متوسطة':'تقريبية')))}
 const c=el('div');c.className='za-chips';for(const y of ys){const b=el('button',yl(y));b.setAttribute('aria-pressed',y===year);b.onclick=()=>go(idx.years.indexOf(y));c.append(b)}
 const x=el('button','إلغاء التحديد');x.onclick=()=>choose(null);c.append(x);card.append(c)}
function fly(){const f=data.find(d=>d.n===sel);if(f){lon0=f.c[0];lat0=Math.max(-70,Math.min(70,f.c[1]))}}
function choose(n,move){sel=n;if(move)fly();paint();info()}

async function go(i,move){
 i=Math.max(0,Math.min(idx.years.length-1,i));const y=idx.years[i],mine=++token;
 slider.value=i;
 try{if(!cache.has(y)){const r=await fetch(base+y+'.json');if(!r.ok)throw 0;cache.set(y,await r.json())}}
 catch{card.textContent='تعذّر تحميل خريطة هذه السنة. تحقق من الاتصال ثم أعد المحاولة.';stop();return}
 if(mine!==token)return;
 year=y;data=cache.get(y);$('.za-year').textContent=yl(y);slider.setAttribute('aria-valuetext',yl(y));
 const era=ERAS.filter(e=>y>=e[1]).length-1;root.querySelectorAll('.za-eras button').forEach((b,k)=>b.setAttribute('aria-pressed',k===era));
 if(move)fly();paint();info();
}
function stop(){clearInterval(timer);timer=null;$('#zaPlay').textContent='تشغيل'}
$('#zaPlay').onclick=()=>{if(timer)return stop();if(+slider.value>=idx.years.length-1)go(0);$('#zaPlay').textContent='إيقاف';
 timer=setInterval(()=>{const i=+slider.value+1;if(i>=idx.years.length)return stop();go(i)},1500)};
$('#zaPrev').onclick=()=>{stop();go(+slider.value-1)};$('#zaNext').onclick=()=>{stop();go(+slider.value+1)};
slider.oninput=()=>{stop();go(+slider.value)};
const setZoom=z=>{zoom=Math.max(.8,Math.min(6,z));draw()};
$('#zaIn').onclick=()=>setZoom(zoom*1.3);$('#zaOut').onclick=()=>setZoom(zoom/1.3);
const pts=new Map();let moved=0;
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);if(!pts.size)moved=0;pts.set(e.pointerId,[e.clientX,e.clientY])};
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
 for(const[n,[a,ys]]of m){const b=el('button',`${a||n} · ${yl(ys[0])}`);b.onclick=()=>{results.hidden=true;q.value=a||n;stop();sel=n;
   go(idx.years.indexOf(ys.includes(year)?year:ys[0]),true)};results.append(b)}
 if(!m.length)results.append(el('button','لا توجد نتيجة بهذا الاسم'))};
new ResizeObserver(draw).observe($('.za-stage'));
(async()=>{try{idx=await(await fetch(base+'index.json')).json()}catch{card.textContent='تعذّر تحميل بيانات الأطلس.';return}
 slider.max=idx.years.length-1;
 ERAS.forEach(([label,from,color])=>{const b=el('button',label);b.style.borderBottomColor=color;b.onclick=()=>{stop();go(idx.years.findIndex(y=>y>=from))};$('.za-eras').append(b)});
 go(idx.years.indexOf(1279))})();
})();
