(function(){
  var M=window.MatchSim,$=function(i){return document.getElementById(i);},CA='#2f6fed',CB='#e0662b';
  var data=null,tour='atp',m=null,A,B,cfg,playing=false,speed=1,anim=null,raf=0,prev=0,wait=0,sayGame='';
  var calm=window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches;
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function last(n){var p=String(n).split(' ');return p.length>1?p.slice(1).join(' '):n;}
  function pct(x){var p=Math.round(x*100);if(x>0&&p<1)return '<1%';if(x<1&&p>99)return '>99%';return p+'%';}
  // ---------- set-up ----------
  function fill(a,b){var h=data[tour].map(function(p,i){return '<option value="'+i+'">'+p.rank+'. '+esc(p.name)+' ('+esc(p.country)+')</option>';}).join('');$('pa').innerHTML=h;$('pb').innerHTML=h;$('pa').value=a;$('pb').value=b;odds();}
  function setTour(t){tour=t;document.querySelectorAll('#tour button').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.v===t);});}
  function read(){A=data[tour][+$('pa').value];B=data[tour][+$('pb').value];var slam=$('fm').value==='1';
    cfg=M.setup({tour:tour,surface:$('sf').value,slam:slam,a:{points:A.points,form:$('fa').value},b:{points:B.points,form:$('fb').value}});return A!==B;}
  function bars(p,a,b,bar){$(a).textContent=A.name+' '+pct(p);$(b).textContent=pct(1-p)+' '+B.name;$(bar).style.width=(p*100)+'%';}
  function odds(){$('kr').innerHTML='';var ok=read();$('go').disabled=$('k').disabled=!ok;bars(M.odds(cfg),'oa','ob','obar');
    $('odn').textContent=ok?'Chance of winning. Best of '+(cfg.need*2-1)+' sets'+(cfg.T===10?', with a 10-point tie-break in the final set.':'.'):'Choose two different players.';}
  function k1000(){read();var r=M.many(cfg,1000),n=cfg.need,rows=Object.keys(r.scores).sort(function(x,y){return r.scores[y]-r.scores[x];});
    $('kr').innerHTML='<p><b>'+esc(A.name)+'</b> won '+r.a+' and <b>'+esc(B.name)+'</b> won '+(1000-r.a)+' of 1,000 simulated matches.</p><p class="upd">By sets: '+rows.map(function(x){var s=x.split('-');return +s[0]===n?esc(last(A.name))+' '+s[0]+'-'+s[1]+' ('+r.scores[x]+')':esc(last(B.name))+' '+s[1]+'-'+s[0]+' ('+r.scores[x]+')';}).join(', ')+'</p>';}
  // ---------- court ----------
  var cv=$('cv'),g=cv.getContext('2d'),COL={hard:['#1d4f8f','#2f6fb8'],clay:['#a8502a','#c96a3b'],grass:['#2f6b34','#47894a']};
  var X0=150,X1=850,Y0=80,Y1=420,NX=500,pos=[[130,250],[870,250]],ball=null;
  function line(a,b,c,d){g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke();}
  function draw(){var c=COL[cfg.surface],z=cv.clientWidth<500?1.6:1;g.fillStyle=c[0];g.fillRect(0,0,1000,500);g.fillStyle=c[1];g.fillRect(X0,Y0,X1-X0,Y1-Y0);g.strokeStyle='#fff';g.lineWidth=3;g.strokeRect(X0,Y0,X1-X0,Y1-Y0);
    var s=42;line(X0,Y0+s,X1,Y0+s);line(X0,Y1-s,X1,Y1-s);var sx=188;line(NX-sx,Y0+s,NX-sx,Y1-s);line(NX+sx,Y0+s,NX+sx,Y1-s);line(NX-sx,250,NX+sx,250);g.lineWidth=5;g.strokeStyle='#e9eef8';line(NX,Y0-18,NX,Y1+18);
    [0,1].forEach(function(i){var p=pos[i];g.fillStyle='rgba(0,0,0,.28)';g.beginPath();g.ellipse(p[0]+4,p[1]+6,19*z,19*z,0,0,7);g.fill();g.fillStyle=i?CB:CA;g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.arc(p[0],p[1],18*z,0,7);g.fill();g.stroke();
      g.save();g.translate(p[0],p[1]);g.rotate(i?2.5:.65);g.scale(z,z);g.strokeStyle='#fff';g.lineWidth=4;line(18,0,30,0);g.beginPath();g.ellipse(42,0,13,9,0,0,7);g.stroke();g.restore();});
    g.font='600 '+(z>1?40:24)+'px Oswald,Arial,sans-serif';g.fillStyle='#fff';g.textAlign='left';g.fillText(last(A.name),16,z>1?46:34);g.textAlign='right';g.fillText(last(B.name),984,z>1?46:34);
    if(ball){g.fillStyle='rgba(0,0,0,.3)';g.beginPath();g.arc(ball[0]+3,ball[1]+5,7*z,0,7);g.fill();g.fillStyle='#e4f244';g.beginPath();g.arc(ball[0],ball[1]-ball[2],(8+ball[2]/18)*z,0,7);g.fill();}}
  function rnd(a,b){return a+Math.random()*(b-a);}
  function rally(e,pts){ // turn a point into ball flights
    var s=e.server,ev=(pts[0]+pts[1])%2===0,dir=s===0?1:-1,base=[s===0?132:868,ev===(s===0)?300:200],legs=[],from=base,who=s;
    pos[s]=base.slice();pos[1-s]=[s===0?885:115,ev===(s===0)?170:330];
    if(e.kind==='df'){legs.push({a:base,b:[NX-dir*6,rnd(215,285)],h:30,t:420,run:null},{a:base,b:[NX-dir*6,rnd(215,285)],h:26,t:420,run:null});return {legs:legs,i:0,t:0};}
    var shots=e.shots;for(var i=0;i<shots;i++){var d=who===0?1:-1,lastShot=i===shots-1,to,h=i?52:34,end=lastShot?e.kind:'';
      if(i===0)to=[NX+d*172,ev===(s===0)?rnd(140,235):rnd(265,360)];else to=[who===0?rnd(700,820):rnd(180,300),rnd(135,365)];
      if(lastShot&&(end==='unforced'||end==='forced')){if(Math.random()<.45){to=[NX-d*6,to[1]];h=10;}else to=Math.random()<.5?[who===0?rnd(868,900):rnd(100,132),to[1]]:[to[0],Math.random()<.5?rnd(56,70):rnd(430,444)];}
      if(lastShot&&end==='winner')to=[who===0?rnd(770,835):rnd(165,230),pos[1-who]&&Math.random()<.5?rnd(132,160):rnd(340,368)];
      var good=!lastShot||end==='ace'||end==='winner',out=good?[to[0]+d*(lastShot?150:65),to[1]+(to[1]-from[1])*(lastShot?.35:.18)]:null;
      if(out)out[1]=Math.max(50,Math.min(450,out[1]));
      legs.push({a:from,b:to,h:h,t:i===0?360:520,c:out,run:lastShot?(good?'miss':null):1-who,who:who});
      from=out||to;who=1-who;}
    return {legs:legs,i:0,t:0};}
  function step(dt){ // returns true when the rally is over
    var L=anim.legs[anim.i];anim.t+=dt;var k1=L.t,k2=L.c?L.t*.42:0,tot=k1+k2,t=Math.min(anim.t,tot);
    if(t<=k1){var u=t/k1;ball=[L.a[0]+(L.b[0]-L.a[0])*u,L.a[1]+(L.b[1]-L.a[1])*u,4*L.h*u*(1-u)];}else{var v=(t-k1)/k2;ball=[L.b[0]+(L.c[0]-L.b[0])*v,L.b[1]+(L.c[1]-L.b[1])*v,60*v*(1-v)];}
    if(L.c&&L.run!==null){var w=L.run==='miss'?1-L.who:L.run,q=L.run==='miss'?.035:.12,tx=L.c[0]+(w?14:-14),f=1-Math.pow(1-q,dt/16);tx=w?Math.max(560,Math.min(900,tx)):Math.max(100,Math.min(440,tx));pos[w][0]+=(tx-pos[w][0])*f;pos[w][1]+=(L.c[1]-pos[w][1])*f;
      if(L.who!==undefined){var o=L.who;pos[o][0]+=((o?875:125)-pos[o][0])*.03;pos[o][1]+=(250-pos[o][1])*.03;}}
    if(anim.t>=tot){anim.i++;anim.t=0;if(anim.i>=anim.legs.length)return true;}return false;}
  // ---------- score ----------
  function score(){var l=M.label(m),sv=m.over?-1:M.serverNow(m);function r(i){var P=i?B:A;return '<tr><td><span class="dot" style="background:'+(i?CB:CA)+'"></span>'+esc(P.name)+'<i class="'+(sv===i?'on':'')+'" title="Serving"></i></td>'+m.sets.map(function(s){return '<td>'+s.g[i]+(s.tb&&s.tb[i]<s.tb[1-i]?'<sup>'+s.tb[i]+'</sup>':'')+'</td>';}).join('')+(m.over?'':'<td>'+m.games[i]+'</td><td class="pt">'+l[i]+'</td>')+'</tr>';}
    $('sb').innerHTML=r(0)+r(1);bars(M.live(m),'la','lb','lbar');
    var s=m.stats,R=[['Points won','points'],['Aces','aces'],['Double faults','df'],['Winners (with aces)','winners'],['Unforced errors','ue']];
    $('stt').innerHTML='<tr><th>'+esc(last(A.name))+'</th><th></th><th>'+esc(last(B.name))+'</th></tr>'+R.map(function(x){return '<tr><td>'+s[0][x[1]]+'</td><td>'+x[0]+'</td><td>'+s[1][x[1]]+'</td></tr>';}).join('')+'<tr><td>'+s[0].bpw+'/'+s[0].bp+'</td><td>Break points won</td><td>'+s[1].bpw+'/'+s[1].bp+'</td></tr><tr><td colspan="3">Longest rally: '+m.longest+(m.longest===1?' shot':' shots')+'</td></tr>';}
  function nm(i){return last((i?B:A).name);}
  function text(e){var w=nm(e.winner),l=nm(1-e.winner),t=e.kind==='ace'?'Ace from '+w+'!':e.kind==='df'?'Double fault from '+l+'.':e.kind==='winner'?w+' hits a winner after '+e.shots+' shots.':e.kind==='forced'?w+' forces the error after '+e.shots+' shots.':'Unforced error from '+l+'.';
    if(e.match)t+=' Game, set and match, '+w+'!';else if(e.set)t+=' '+w+' wins the set.';else if(e.toTB)t+=' 6-6: tie-break.';else if(e.broke)t+=' Break of serve!';else if(e.game)t+=' Game, '+w+'.';else if(M.breakPoint(m))t+=' Break point for '+nm(1-m.server)+'.';return t;}
  function log(e){if(!e.game)return;var x;if(e.set){var s=m.sets[m.sets.length-1],q=s.g;x='<b>Set '+m.sets.length+': '+esc(nm(e.winner))+' wins it '+q[e.winner]+'-'+q[1-e.winner]+(s.tb?' ('+s.tb[e.winner]+'-'+s.tb[1-e.winner]+')':'')+'</b>';}else x=esc(nm(e.winner))+(e.broke?' <b>breaks serve</b>':' holds serve')+'. Games '+m.games[0]+'-'+m.games[1]+'.';
    var p=document.createElement('p');p.innerHTML=x;$('log').insertBefore(p,$('log').firstChild);sayGame=p.textContent;}
  function scoreText(w){return m.sets.map(function(s){return s.g[w]+'-'+s.g[1-w]+(s.tb?'('+Math.min(s.tb[0],s.tb[1])+')':'');}).join(' ');}
  function done(){stop();var w=m.winner,P=w?B:A,L=w?A:B;ball=null;pos=[[130,250],[870,250]];draw();$('win').hidden=false;$('win').innerHTML='&#127942; '+esc(P.name)+' beats '+esc(L.name)+'<br>'+scoreText(w)+' <span class="tag">SIMULATED</span>';$('gm').textContent='Simulated result: '+P.name+' beats '+L.name+' '+scoreText(w);$('ctl').hidden=true;$('again').hidden=$('share').hidden=false;$('say').textContent='';}
  function play1(show){var pts=m.pts.slice(),e=M.point(m);log(e);if(show)anim=rally(e,pts);return e;}
  function after(e){score();$('say').textContent=text(e);if(e.game)$('gm').textContent=sayGame;if(m.over)done();}
  // ---------- loop ----------
  var cur=null;
  function loop(ts){raf=0;if(!playing)return;var dt=Math.min(50,prev?ts-prev:16)*speed;prev=ts;
    if(wait>0){wait-=dt;}
    else if(anim){if(step(dt)){anim=null;wait=cur.game?1300:750;after(cur);if(m.over)return;}}
    else{cur=play1(!calm);if(calm){after(cur);if(m.over)return;wait=900;}}
    draw();raf=requestAnimationFrame(loop);}
  function run(){if(m.over||playing)return;playing=true;prev=0;$('pause').textContent='PAUSE';raf=requestAnimationFrame(loop);}
  function stop(){playing=false;if(raf)cancelAnimationFrame(raf);raf=0;$('pause').textContent='RESUME';}
  function settle(){if(anim){anim=null;ball=null;after(cur);}}
  function begin(){read();if(A===B)return;stop();m=M.start(cfg);anim=null;cur=null;wait=500;ball=null;pos=[[130,250],[870,250]];$('log').innerHTML='';$('win').hidden=true;$('ctl').hidden=false;$('again').hidden=$('share').hidden=true;$('setup').hidden=true;$('match').hidden=false;$('say').textContent=nm(m.server)+' serves first.';score();draw();var nv=document.querySelector('.tbnav'),off=nv&&/sticky|fixed/.test(getComputedStyle(nv).position)?nv.offsetHeight:0;window.scrollTo({top:Math.max(0,$('match').getBoundingClientRect().top+window.pageYOffset-off-4),behavior:'instant'});run();}
  function setSpeed(f){speed=f;$('sp1').setAttribute('aria-pressed',f===1);$('sp2').setAttribute('aria-pressed',f!==1);}
  $('go').onclick=begin;$('again').onclick=begin;$('k').onclick=k1000;
  $('pause').onclick=function(){playing?stop():run();};$('sp1').onclick=function(){setSpeed(1);};$('sp2').onclick=function(){setSpeed(4);};
  $('sg').onclick=function(){settle();if(m.over)return;var e;do{e=play1(false);}while(!e.game);cur=e;after(e);if(!m.over){wait=600;draw();}};
  $('se').onclick=function(){anim=null;while(!m.over)play1(false);score();done();};
  $('back').onclick=function(){stop();anim=null;$('match').hidden=true;$('setup').hidden=false;odds();window.scrollTo({top:0,behavior:'instant'});};
  $('share').onclick=function(){var w=m.winner,P=w?B:A,L=w?A:B,u='https://tennisbyte.com/simulator?t='+tour+'&a='+encodeURIComponent(A.name)+'&b='+encodeURIComponent(B.name)+'&s='+cfg.surface,t='In my TennisByte simulation, '+P.name+' beats '+L.name+' '+scoreText(w)+' ('+cfg.surface+'). Who wins yours? '+u,b=this;
    if(navigator.share)navigator.share({text:t}).catch(function(){});else if(navigator.clipboard)navigator.clipboard.writeText(t).then(function(){b.textContent='COPIED';setTimeout(function(){b.textContent='SHARE';},1800);}).catch(function(){});};
  $('rnd').onclick=function(){var n=data[tour].length,a=Math.floor(Math.random()*n),b=(a+1+Math.floor(Math.random()*(n-1)))%n;fill(a,b);};
  document.querySelectorAll('#tour button').forEach(function(b){b.onclick=function(){setTour(b.dataset.v);if(data)fill(0,1);};});
  ['pa','pb','fa','fb','sf','fm'].forEach(function(i){$(i).onchange=function(){if(data)odds();};});
  function ready(d){function ok(l){return (l||[]).filter(function(p){return p&&p.name&&p.points>0;});}
    data={atp:ok(d.atp),wta:ok(d.wta)};if(data.atp.length<2||data.wta.length<2)throw 0;
    var q=new URLSearchParams(location.search);if(q.get('t')==='wta')setTour('wta');if(/^(hard|clay|grass)$/.test(q.get('s')||''))$('sf').value=q.get('s');
    function f(n,z){var i=data[tour].findIndex(function(p){return p.name===n;});return i<0?z:i;}var a=f(q.get('a'),0),b=f(q.get('b'),a===1?0:1);if(a===b)b=a?0:1;fill(a,b);$('rnd').disabled=false;
    var u=d.atpUpdated&&new Date(d.atpUpdated);if(u&&!isNaN(u))$('src').textContent='Ranking points from ESPN, '+u.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})+'.';}
  function get(u){return fetch(u).then(function(r){if(!r.ok)throw 0;return r.json();}).then(ready);}
  get('/api/rankings').catch(function(){return get('/data/rankings-snapshot.json');}).catch(function(){$('odn').textContent='The player list could not be loaded. Please refresh the page.';});
})();
