const http=require('http'),fs=require('fs'),path=require('path'),{Server}=require('socket.io');
const srv=http.createServer((q,s)=>{if(q.url.split('?')[0]!=='/'){s.writeHead(404);return s.end()}s.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});fs.createReadStream(path.join(__dirname,'public/index.html')).pipe(s)});
const io=new Server(srv),rooms={},R=26,DT=1/60,TYPES=['white','red','yellow','blue','green','small','wood','black','plain','gold','fancy','d20','rubber','ice','bomb','d3'];
const MASS={small:.45,wood:.6,gold:4,boss:5,d3:.5},SIZE={small:18,wood:21,boss:75,d3:22},ROLL={boss:.2,wood:1.6,black:1.6,gold:.35,d20:2,d3:.25};
const roll=p=>1+Math.floor(Math.random()*(p.type==='d20'?20:p.type==='d3'?3:6)),mult=p=>p.type==='d20'?4:1;
const onTable=(r,x,y)=>{const s=r.size||1;return inTable(r.table,650+(x-650)/s,650+(y-650)/s)};
const inTable=(t,x,y)=>t==='circle'?Math.hypot(x-650,y-650)<=640:t==='long'?Math.abs(x-650)<=400&&Math.abs(y-650)<=640:Math.abs(x-650)<=600&&Math.abs(y-650)<=600;
const eff=(r,p)=>p.type==='d3'?p.face:Math.max(1,p.face-mult(p)*((p.cursed?2:0)+alive(r).filter(o=>o.hex===p.id).length+alive(r).filter(o=>o.wood==='all').length)+(p.wood==='plus'?1:0));
const alive=r=>r.players.filter(p=>p.lives>0);
const send=r=>io.to(r.code).emit('state',{code:r.code,table:r.table,size:r.size||1,wallN:r.wallN||4,raid:!!r.raid,bossType:r.bossType||'wood',walls:!!r.walls,obs:r.obs||[],phase:r.phase,host:r.host,turn:r.cur&&r.cur.id,left:r.left,moving:!!r.sim,used:r.used,deadline:r.deadline,now:Date.now(),carried:r.carried,
 players:r.players.map(p=>({id:p.id,gomu:p.gomu,boom:p.boom,iced:p.iced,ready:p.ready,rank:p.rank,name:p.name,type:p.type,face:p.face,eff:eff(r,p),r:SIZE[p.type]||26,wood:p.wood,cursed:p.cursed,lives:p.lives,x:p.x,y:p.y,a:p.a,rolling:!!r.sim&&p===r.cur&&r.shot.tum*r.shot.pow>.2&&Math.hypot(p.vx,p.vy)>60,revived:p.revived}))});
const say=(r,m)=>io.to(r.code).emit('msg',m);
function makeWalls(r){r.obs=[];if(!r.walls)return;for(let i=0;i<2000&&r.obs.length<(r.wallN||4);i++){const h=Math.random()<.5,w=h?150:36,ht=h?36:150,cx=650+(Math.random()-.5)*1200*(r.size||1),cy=650+(Math.random()-.5)*1200*(r.size||1);
 const fits=[-1,1].every(a=>[-1,1].every(b=>onTable(r,cx+a*(w/2+55),cy+b*(ht/2+55))));
 if(fits&&Math.hypot(cx-650,cy-650)>230&&r.obs.every(o=>Math.hypot(o.x+o.w/2-cx,o.y+o.h/2-cy)>190))r.obs.push({x:cx-w/2,y:cy-ht/2,w,h:ht})}}
function bounce(r,o){const rad=SIZE[o.type]||R;for(const w of r.obs){const near=()=>[Math.max(w.x,Math.min(w.x+w.w,o.x)),Math.max(w.y,Math.min(w.y+w.h,o.y))];
 let[cx,cy]=near(),d=Math.hypot(o.x-cx,o.y-cy);if(!d){o.x-=o.vx*DT;o.y-=o.vy*DT;[cx,cy]=near();d=Math.hypot(o.x-cx,o.y-cy)}
 if(!d||d>=rad)continue;const nx=(o.x-cx)/d,ny=(o.y-cy)/d,vn=o.vx*nx+o.vy*ny;o.x=cx+nx*rad;o.y=cy+ny*rad;if(vn<0){const e=o.type==='rubber'||o.gomu?2.2:1.8;o.vx-=e*vn*nx;o.vy-=e*vn*ny;o.w+=(o.vx*ny-o.vy*nx)*.01}}}
function place(r,p){for(let i=0;i<200;i++){const a=Math.random()*6.28,d=p.boss?0:r.inRaid?130+Math.random()*90:30+Math.random()*90;p.x=650+Math.cos(a)*d;p.y=650+Math.sin(a)*d;p.a=Math.random()*6.28;p.w=0;if(alive(r).every(o=>o===p||o.x==null||Math.hypot(o.x-p.x,o.y-p.y)>(SIZE[o.type]||R)+(SIZE[p.type]||R)+14))return}}
function bossFlick(r){const b=r.cur,t=alive(r).filter(o=>!o.boss&&o.x!=null).sort((a,c)=>Math.hypot(a.x-b.x,a.y-b.y)-Math.hypot(c.x-b.x,c.y-b.y))[0];
 if(!t)return next(r);const d=Math.hypot(t.x-b.x,t.y-b.y),a=Math.atan2(t.y-b.y,t.x-b.x)+(Math.random()-.5)*.2;
 flick(r,Math.cos(a),Math.sin(a),Math.min(1,b.gomu?Math.sqrt(2040*(d+Math.random()*20))/770:Math.sqrt(1200*(d+Math.random()*120))/1100),0,0)}
function start(r){r.players=r.players.filter(o=>!o.boss);r.inRaid=!!r.raid;const n=r.players.length,each=r.inRaid?(n===4?1:6/n):3;r.players.forEach(o=>o.mass=o.type==='gold'?({2:1.8,3:2.8}[n]||4):0);if(r.inRaid)r.players.push({id:'boss',name:r.bossType==='gomu'?'ボス大ゴム':'ボス木',type:'boss',boss:true,gomu:r.bossType==='gomu'});makeWalls(r);r.phase='play';r.sim=null;r.players.forEach(p=>Object.assign(p,{lives:p.boss?1:p.type==='gold'?Math.max(1,Math.floor(each/2)):each,face:roll(p),hex:null,wood:null,boom:3,iced:0,cursed:false,revived:false,carry:0,x:null}));[...r.players].reverse().forEach(p=>place(r,p));
 r.order=r.players.map(p=>({p,k:p.face+Math.random()/2})).sort((a,b)=>a.k-b.k).map(o=>o.p);r.idx=-1;say(r,'せーの！中央でサイコロを振った');next(r)}
function endTurn(r){clearTimeout(r.timer);const p=r.cur;if(p.iced)p.iced--;
 if(p.type!=='bomb'||p.lives<=0||--p.boom>0)return next(r);p.boom=3;if(p.x==null)return next(r);
 say(r,`💣 ${p.name} の爆弾が爆発！`);r.players.forEach(o=>Object.assign(o,{vx:0,vy:0,w:0,fell:false,sx:o.x,sy:o.y,hit:false}));
 for(const o of r.players)if(o!==p&&o.lives>0&&o.x!=null){const d=Math.hypot(o.x-p.x,o.y-p.y)||1;if(d<260){const v=1000*(1-d/320)/Math.sqrt(o.mass||MASS[o.type]||1);o.vx=(o.x-p.x)/d*v;o.vy=(o.y-p.y)/d*v;o.w=8}}
 r.boom=true;r.shot={hx:0,pow:0,tum:0,fr:600,ticks:0};r.sim=setInterval(()=>step(r),1000*DT);send(r)}
function next(r){clearTimeout(r.timer);r.boom=false;const a=alive(r);const boss=a.some(o=>o.boss),hum=a.some(o=>!o.boss);
 if(r.inRaid?!boss||!hum:a.length<=1){r.phase='end';r.cur=null;r.players.forEach(o=>o.ready=false);say(r,r.inRaid?(boss?'💀 ボスの勝ち…':'🏆 討伐成功！'):a[0]?`🏆 ${a[0].name} の勝ち！`:'引き分け');return send(r)}
 do{r.idx=(r.idx+1)%r.order.length}while(r.order[r.idx].lives<=0);
 const p=r.cur=r.order[r.idx];p.wood=null;r.used=false;if(p.x==null)place(r,p);const f=eff(r,p),others=a.filter(o=>o!==p&&(!r.inRaid||!!o.boss!==!!p.boss)).map(o=>eff(r,o)),lo=Math.min(...others),hi=Math.max(...others);let n=f;
 if(p.type==='white'){n=f===lo||f===hi?5:4}
 if(p.type==='red'){const b=f<lo?2:f>hi?1:0;n+=b;if(b)say(r,`🔥 ${p.name} 行動+${b}`)}
 for(const o of a)if(o!==p&&(!r.inRaid||!!o.boss!==!!p.boss)&&p.type!=='d3'&&o.type==='small'&&f>eff(r,o)){n-=2*mult(p);say(r,`🐜 ${o.name} の小ささで ${p.name} の行動−${2*mult(p)}`)}
 if(p.carry){n+=p.carry;say(r,`💧 ${p.name} 持ち越し+${p.carry}`);p.carry=0}
 r.left=Math.max(1,n);r.carried=0;wait(r)}
function wait(r){clearTimeout(r.timer);r.deadline=Date.now()+30000;if(r.cur.boss){r.timer=setTimeout(()=>bossFlick(r),1400);return send(r)}r.timer=setTimeout(()=>{say(r,'時間切れ、1回パス');spend(r)},30000);send(r)}
function spend(r){r.left--;r.left>0&&r.cur.lives>0?wait(r):endTurn(r)}
function flick(r,dx,dy,pow,hx,hy){clearTimeout(r.timer);r.used=true;const p=r.cur,tum=Math.max(0,-hy),sl=Math.max(0,hy),v=1100*pow*(1+.12*tum)*(p.type==='gold'||p.boss?.7:p.type==='d3'?1.35:1),len=Math.hypot(dx,dy)||1;
 r.players.forEach(o=>Object.assign(o,{vx:0,vy:0,fell:false,sx:o.x,sy:o.y,hit:false,w:0}));p.w=hx*(12+30*pow);p.vx=dx/len*v;p.vy=dy/len*v;
 r.shot={hx,pow,tum,fr:600*(1+.45*sl-.12*tum),ticks:0};r.sim=setInterval(()=>step(r),1000*DT);send(r)}
function step(r){const s=r.shot,ds=r.players.filter(o=>o.lives>0&&o.x!=null&&!o.fell);
 for(const o of ds){o.a+=o.w*DT;o.w-=Math.sign(o.w)*Math.min(Math.abs(o.w),18*DT);const sp=Math.hypot(o.vx,o.vy);if(!sp)continue;const k=Math.max(0,sp-s.fr*(o.gomu?1.7:o.type==='ice'||o.iced&&o.type!=='d3'?.6:1)*DT)/sp;o.vx*=k;o.vy*=k;
  if(o===r.cur&&!o.hit){const c=s.hx*.6*DT,x=o.vx;o.vx=x*Math.cos(c)-o.vy*Math.sin(c);o.vy=x*Math.sin(c)+o.vy*Math.cos(c)}
  o.x+=o.vx*DT;o.y+=o.vy*DT}
 for(let i=0;i<ds.length;i++)for(let j=i+1;j<ds.length;j++){const a=ds[i],b=ds[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,sum=(SIZE[a.type]||R)+(SIZE[b.type]||R);if(d>=sum)continue;
  const nx=dx/d,ny=dy/d,push=(sum-d)/2;if(a.type==='black')a.hex=b.id;if(b.type==='black')b.hex=a.id;a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push;
  const rel=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;if(rel<=0)continue;const bo=a.type==='rubber'||b.type==='rubber'?1.3:1;let ix=nx*rel*.95*bo,iy=ny*rel*.95*bo;
  for(const[u,t2]of[[a,b],[b,a]])if(u.type==='ice'&&t2.type!=='ice')t2.iced=t2===r.cur?2:1;
  const t=a===r.cur?b:b===r.cur?a:null;if(t){const c=(t===b?1:-1),g=s.hx*.6,x=ix;ix=x*Math.cos(g)-iy*Math.sin(g);iy=x*Math.sin(g)+iy*Math.cos(g);r.cur.hit=true}
  const tg=(b.vx-a.vx)*ny-(b.vy-a.vy)*nx;a.w+=tg*.02;b.w+=tg*.02;const ma=r.boom&&a===r.cur?1e6:(a.gomu?4:a.mass||MASS[a.type]||1)+(a.stored||0)*1.5,mb=r.boom&&b===r.cur?1e6:(b.gomu?4:b.mass||MASS[b.type]||1)+(b.stored||0)*1.5,m=2/(1/ma+1/mb);const k=g=>g.gomu?(r.cur===g?.5:1.1):1,ka=k(b),kb=k(a);a.vx-=ix*m/ma*ka;a.vy-=iy*m/ma*ka;b.vx+=ix*m/mb*kb;b.vy+=iy*m/mb*kb;a.hit=b.hit=true}
 for(const o of ds)bounce(r,o);
 for(const o of ds)if(!onTable(r,o.x,o.y))o.fell=true;
 s.ticks++;if(ds.every(o=>o.fell||Math.hypot(o.vx,o.vy)<1&&Math.abs(o.w)<1)||s.ticks>600)finish(r);else if(s.ticks%2===0)send(r)}
function finish(r){clearInterval(r.sim);r.sim=null;const p=r.cur,s=r.shot;let self=p.fell;
 if(self&&p.type==='fancy'&&r.players.some(o=>o!==p&&o.fell)){self=p.fell=false;p.x=p.sx;p.y=p.sy;say(r,`✨ ${p.name} は華麗に復活！`)}
 for(const o of r.players.filter(o=>o.lives>0&&o.x!=null)){
  if(self&&o!==p){if(o.fell){o.x=o.sx;o.y=o.sy;say(r,`${o.name} は復活（同時落ち）`)}}
  else if(o.fell){
   if(o.type==='yellow'&&o!==p&&!p.cursed&&p.type!=='d3'){p.cursed=true;say(r,`⚡ ${p.name} の出目がずっと−2`)}
   if(o.type==='green'&&!o.revived){o.revived=true;const q=onTable(r,o.sx,o.sy);o.x=q?o.sx:650;o.y=q?o.sy:650;say(r,`🌿 ${o.name} が復活！`)}
   else{o.lives=Math.max(0,o.lives-(o.type==='fancy'&&o!==p?2:1));say(r,`💥 ${o.name} が落下（残り${o.lives}）`);o.x=null;if(r.inRaid&&!o.boss&&!p.fell){const bs=r.players.find(q=>q.boss);if(!bs.gomu){bs.stored=(bs.stored||0)+1;say(r,`📦 ${o.name} を収納！ボス木の重さが${5+bs.stored*1.5}に増えた`)}}}}
  const chance=(o===p?.08+.8*s.tum*s.pow:o.hit?.25:0)*(ROLL[o.type]||1)*(r.boom&&o===p?0:1);if(o.gomu&&o===p&&!r.boom){o.face=roll(o);say(r,`🎲 ${o.name} の出目が${o.face}に`);continue}if(Math.random()<chance){o.face=roll(o);say(r,`🎲 ${o.name} の出目が${o.face}に`)}}
 if(r.boom){r.boom=false;return next(r)}const ko=r.players.some(o=>o!==p&&o.fell);if(!self&&ko)say(r,`🎯 落としたので ${p.name} のターン終了`);if(self||ko)endTurn(r);else spend(r)}
io.on('connection',so=>{let r,me;
 const num=v=>Math.max(0,Math.min(6,v|0));so.on('rank',v=>{if(me){me.rank=num(v);send(r)}});
 so.on('join',({name,code,type,rank}={})=>{if(me)return;code=String(code||'').trim().slice(0,12);if(!code)return so.emit('msg','合言葉を入れてね');
  const t=rooms[code]||(rooms[code]={code,players:[],table:'square',phase:'lobby',host:so.id});
  if(t.phase==='play'||t.players.filter(o=>!o.boss).length>=4)return so.emit('msg','この部屋は満員か対戦中だよ');
  r=t;me={id:so.id,rank:num(rank),name:String(name||'').slice(0,8)||'名無し',type:TYPES.includes(type)?type:'white',lives:3,face:1};r.players.push(me);so.join(code);send(r)});
 so.on('table',t=>{if(r&&so.id===r.host&&r.phase!=='play'&&['square','circle','long'].includes(t)){r.table=t;r.players.forEach(o=>o.ready=false);send(r)}});
 so.on('walls',v=>{if(r&&so.id===r.host&&r.phase!=='play'){r.walls=!!v;r.obs=[];r.players.forEach(o=>o.ready=false);send(r)}});
 so.on('type',t=>{if(me&&r.phase!=='play'&&TYPES.includes(t)){me.type=t;me.ready=false;send(r)}});
 so.on('ready',()=>{if(!me||r.phase==='play')return;me.ready=!me.ready;const h=r.players.filter(o=>!o.boss);
  if(h.every(o=>o.ready)&&h.length>=2){if(false){me.ready=false;so.emit('msg','レイドは2〜3人で遊べるよ')}else return start(r)}send(r)});
 so.on('bossType',v=>{if(r&&so.id===r.host&&r.phase!=='play'&&['wood','gomu'].includes(v)){r.bossType=v;r.players.forEach(o=>o.ready=false);send(r)}});
 so.on('opt',(k,v)=>{if(r&&so.id===r.host&&r.phase!=='play'&&({size:[.75,1,1.5,2],wallN:[4,8,12]})[k]?.includes(v)){r[k]=v;r.obs=[];r.players.forEach(o=>o.ready=false);send(r)}});
 so.on('raid',v=>{if(r&&so.id===r.host&&r.phase!=='play'){r.raid=!!v;r.players.forEach(o=>o.ready=false);send(r)}});
 const mine=()=>r&&r.phase==='play'&&!r.sim&&r.cur===me;
 so.on('flick',d=>{if(mine()&&d&&[d.dx,d.dy,d.pow,d.hx,d.hy].every(Number.isFinite)){const c=(v,a,b)=>Math.max(a,Math.min(b,v));flick(r,d.dx,d.dy,c(d.pow,.05,1),c(d.hx,-1,1),c(d.hy,-1,1))}});
 so.on('wood',m=>{if(mine()&&me.type==='wood'&&!r.used&&!me.wood&&(m==='all'||m==='plus')){me.wood=m;r.left=Math.max(1,r.left+(m==='plus'?1:-1));send(r)}});
 so.on('reroll',()=>{if(mine()&&me.type==='d20'&&!r.used){me.face=roll(me);say(r,`🎰 ${me.name} が振り直して${me.face}`);next(r)}});
 so.on('carry',()=>{if(mine()&&me.type==='blue'&&r.carried<3&&r.left>0){r.used=true;r.carried++;me.carry++;spend(r)}});
 so.on('disconnect',()=>{if(!r)return;r.players=r.players.filter(o=>o!==me);if(!r.players.some(o=>!o.boss)){clearTimeout(r.timer);clearInterval(r.sim);delete rooms[r.code];return}
  if(r.host===so.id)r.host=r.players[0].id;
  if(r.phase==='play'){me.lives=0;say(r,`${me.name} が抜けた`);if(r.cur===me||alive(r).length<2){clearInterval(r.sim);r.sim=null;next(r);return}}send(r)})});
srv.listen(process.env.PORT||3000);
