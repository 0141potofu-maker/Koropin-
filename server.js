const http=require('http'),fs=require('fs'),path=require('path'),{Server}=require('socket.io');
const srv=http.createServer((q,s)=>{if(q.url.split('?')[0]!=='/'){s.writeHead(404);return s.end()}s.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});fs.createReadStream(path.join(__dirname,'public/index.html')).pipe(s)});
const io=new Server(srv),rooms={},R=26,DT=1/60,TYPES=['white','red','yellow','blue','green'];
const d6=()=>1+Math.floor(Math.random()*6);
const onTable=(t,x,y)=>t==='circle'?Math.hypot(x-400,y-400)<=375:t==='long'?Math.abs(x-400)<=235&&Math.abs(y-400)<=390:Math.abs(x-400)<=345&&Math.abs(y-400)<=345;
const face=p=>Math.max(1,p.face-(p.cursed?2:0));
const alive=r=>r.players.filter(p=>p.lives>0);
const send=r=>io.to(r.code).emit('state',{code:r.code,table:r.table,phase:r.phase,host:r.host,turn:r.cur&&r.cur.id,left:r.left,moving:!!r.sim,deadline:r.deadline,now:Date.now(),carried:r.carried,
 players:r.players.map(p=>({id:p.id,name:p.name,type:p.type,face:p.face,eff:face(p),cursed:p.cursed,lives:p.lives,x:p.x,y:p.y,a:p.a,rolling:!!r.sim&&p===r.cur&&r.shot.tum*r.shot.pow>.2&&Math.hypot(p.vx,p.vy)>60,revived:p.revived}))});
const say=(r,m)=>io.to(r.code).emit('msg',m);
function place(r,p){for(let i=0;i<200;i++){const a=Math.random()*6.28,d=30+Math.random()*90;p.x=400+Math.cos(a)*d;p.y=400+Math.sin(a)*d;p.a=Math.random()*6.28;p.w=0;if(alive(r).every(o=>o===p||o.x==null||Math.hypot(o.x-p.x,o.y-p.y)>R*2.6))return}}
function start(r){r.phase='play';r.sim=null;r.players.forEach(p=>Object.assign(p,{lives:3,face:d6(),cursed:false,revived:false,carry:0,x:null}));r.players.forEach(p=>place(r,p));
 r.order=r.players.map(p=>({p,k:p.face+Math.random()/2})).sort((a,b)=>a.k-b.k).map(o=>o.p);r.idx=-1;say(r,'せーの！中央でサイコロを振った');next(r)}
function next(r){clearTimeout(r.timer);const a=alive(r);if(a.length<=1){r.phase='end';r.cur=null;say(r,a[0]?`🏆 ${a[0].name} の勝ち！`:'引き分け');return send(r)}
 do{r.idx=(r.idx+1)%r.order.length}while(r.order[r.idx].lives<=0);
 const p=r.cur=r.order[r.idx],f=face(p),others=a.filter(o=>o!==p).map(face),lo=Math.min(...others),hi=Math.max(...others);let n=f;
 if(p.type==='white'){n=f===lo||f===hi?5:4}
 if(p.type==='red'){const b=f<lo?2:f>hi?1:0;n+=b;if(b)say(r,`🔥 ${p.name} 行動+${b}`)}
 if(p.carry){n+=p.carry;say(r,`💧 ${p.name} 持ち越し+${p.carry}`);p.carry=0}
 r.left=n;r.carried=0;wait(r)}
function wait(r){clearTimeout(r.timer);r.deadline=Date.now()+30000;r.timer=setTimeout(()=>{say(r,'時間切れ、1回パス');spend(r)},30000);send(r)}
function spend(r){r.left--;r.left>0&&r.cur.lives>0?wait(r):next(r)}
function flick(r,dx,dy,pow,hx,hy){clearTimeout(r.timer);const p=r.cur,tum=Math.max(0,-hy),sl=Math.max(0,hy),v=1100*pow*(1+.12*tum),len=Math.hypot(dx,dy)||1;
 r.players.forEach(o=>Object.assign(o,{vx:0,vy:0,fell:false,sx:o.x,sy:o.y,hit:false,w:0}));p.w=hx*(12+30*pow);p.vx=dx/len*v;p.vy=dy/len*v;
 r.shot={hx,pow,tum,fr:600*(1+.45*sl-.12*tum),ticks:0};r.sim=setInterval(()=>step(r),1000*DT);send(r)}
function step(r){const s=r.shot,ds=r.players.filter(o=>o.lives>0&&!o.fell);
 for(const o of ds){o.a+=o.w*DT;o.w-=Math.sign(o.w)*Math.min(Math.abs(o.w),18*DT);const sp=Math.hypot(o.vx,o.vy);if(!sp)continue;const k=Math.max(0,sp-s.fr*DT)/sp;o.vx*=k;o.vy*=k;
  if(o===r.cur&&!o.hit){const c=s.hx*.6*DT,x=o.vx;o.vx=x*Math.cos(c)-o.vy*Math.sin(c);o.vy=x*Math.sin(c)+o.vy*Math.cos(c)}
  o.x+=o.vx*DT;o.y+=o.vy*DT}
 for(let i=0;i<ds.length;i++)for(let j=i+1;j<ds.length;j++){const a=ds[i],b=ds[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;if(d>=R*2)continue;
  const nx=dx/d,ny=dy/d,push=(R*2-d)/2;a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push;
  const rel=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;if(rel<=0)continue;let ix=nx*rel*.95,iy=ny*rel*.95;
  const t=a===r.cur?b:b===r.cur?a:null;if(t){const c=(t===b?1:-1),g=s.hx*.6,x=ix;ix=x*Math.cos(g)-iy*Math.sin(g);iy=x*Math.sin(g)+iy*Math.cos(g);r.cur.hit=true}
  const tg=(b.vx-a.vx)*ny-(b.vy-a.vy)*nx;a.w+=tg*.02;b.w+=tg*.02;a.vx-=ix;a.vy-=iy;b.vx+=ix;b.vy+=iy;a.hit=b.hit=true}
 for(const o of ds)if(!onTable(r.table,o.x,o.y))o.fell=true;
 s.ticks++;if(ds.every(o=>o.fell||Math.hypot(o.vx,o.vy)<1&&Math.abs(o.w)<1)||s.ticks>600)finish(r);else if(s.ticks%2===0)send(r)}
function finish(r){clearInterval(r.sim);r.sim=null;const p=r.cur,s=r.shot,self=p.fell;
 for(const o of r.players.filter(o=>o.lives>0)){
  if(self&&o!==p){if(o.fell){o.x=o.sx;o.y=o.sy;say(r,`${o.name} は復活（同時落ち）`)}}
  else if(o.fell){
   if(o.type==='yellow'&&o!==p&&!p.cursed){p.cursed=true;say(r,`⚡ ${p.name} の出目がずっと−2`)}
   if(o.type==='green'&&!o.revived){o.revived=true;const q=onTable(r.table,o.sx,o.sy);o.x=q?o.sx:400;o.y=q?o.sy:400;say(r,`🌿 ${o.name} が復活！`)}
   else{o.lives--;say(r,`💥 ${o.name} が落下（残り${o.lives}）`);o.x=null;if(o.lives>0)place(r,o)}}
  const chance=o===p?.08+.8*s.tum*s.pow:o.hit?.25:0;if(Math.random()<chance){o.face=d6();say(r,`🎲 ${o.name} の出目が${o.face}に`)}}
 if(self)next(r);else spend(r)}
io.on('connection',so=>{let r,me;
 so.on('join',({name,code,type}={})=>{if(me)return;code=String(code||'').trim().slice(0,12);if(!code)return so.emit('msg','合言葉を入れてね');
  const t=rooms[code]||(rooms[code]={code,players:[],table:'square',phase:'lobby',host:so.id});
  if(t.phase==='play'||t.players.length>=4)return so.emit('msg','この部屋は満員か対戦中だよ');
  r=t;me={id:so.id,name:String(name||'').slice(0,8)||'名無し',type:TYPES.includes(type)?type:'white',lives:3,face:1};r.players.push(me);so.join(code);send(r)});
 so.on('table',t=>{if(r&&so.id===r.host&&r.phase!=='play'&&['square','circle','long'].includes(t)){r.table=t;send(r)}});
 so.on('start',()=>{if(r&&so.id===r.host&&r.phase!=='play'&&r.players.length>=2)start(r)});
 const mine=()=>r&&r.phase==='play'&&!r.sim&&r.cur===me;
 so.on('flick',d=>{if(mine()&&d&&[d.dx,d.dy,d.pow,d.hx,d.hy].every(Number.isFinite)){const c=(v,a,b)=>Math.max(a,Math.min(b,v));flick(r,d.dx,d.dy,c(d.pow,.05,1),c(d.hx,-1,1),c(d.hy,-1,1))}});
 so.on('carry',()=>{if(mine()&&me.type==='blue'&&r.carried<3&&r.left>0){r.carried++;me.carry++;spend(r)}});
 so.on('disconnect',()=>{if(!r)return;r.players=r.players.filter(o=>o!==me);if(!r.players.length){clearTimeout(r.timer);clearInterval(r.sim);delete rooms[r.code];return}
  if(r.host===so.id)r.host=r.players[0].id;
  if(r.phase==='play'){me.lives=0;say(r,`${me.name} が抜けた`);if(r.cur===me||alive(r).length<2){clearInterval(r.sim);r.sim=null;next(r);return}}send(r)})});
srv.listen(process.env.PORT||3000);
