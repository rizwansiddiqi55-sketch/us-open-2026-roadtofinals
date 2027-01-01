/* TennisByte match simulator engine. No page code here, so it can be tested in Node.
   Strength comes from official ranking points; the surface changes how much the serve helps. Everything else is chance. */
(function(root){
  var SERVE={atp:{hard:.64,clay:.615,grass:.665},wta:{hard:.565,clay:.55,grass:.585}};
  var ACE={atp:{hard:.13,clay:.09,grass:.16},wta:{hard:.055,clay:.035,grass:.07}};
  var K=.75, FORM={tired:-.4,normal:0,hot:.4};
  function pGame(p,a,b){ // server wins the game from a-b points
    if(a>=4&&a-b>=2)return 1; if(b>=4&&b-a>=2)return 0;
    if(a>=3&&b>=3){var d=p*p/(p*p+(1-p)*(1-p));return a===b?d:a>b?p+(1-p)*d:p*d;}
    return p*pGame(p,a+1,b)+(1-p)*pGame(p,a,b+1);
  }
  function firstServes(n){return n%4===0||n%4===3;} // does the tie-break's first server serve point n (from 0)?
  function pTB(sA,sB,a,b,aFirst,T){ // A wins the tie-break
    var memo={};
    function f(a,b){
      if(a>=T&&a-b>=2)return 1; if(b>=T&&b-a>=2)return 0;
      if(a===b&&a>=T-1){var w=sA*(1-sB),l=(1-sA)*sB;return w/(w+l);}
      var k=a+'-'+b; if(k in memo)return memo[k];
      var p=(firstServes(a+b)===aFirst)?sA:1-sB;
      return memo[k]=p*f(a+1,b)+(1-p)*f(a,b+1);
    }
    return f(a,b);
  }
  function pSet(sA,sB,g,h,aServes,T){ // A wins the set from g-h games at the start of a game
    var hA=pGame(sA,0,0),hB=pGame(sB,0,0),memo={};
    function f(g,h,s){
      if(g===7||(g===6&&h<=4))return 1; if(h===7||(h===6&&g<=4))return 0;
      if(g===6&&h===6)return pTB(sA,sB,0,0,s,T);
      var k=g+'-'+h+s; if(k in memo)return memo[k];
      var p=s?hA:1-hB; return memo[k]=p*f(g+1,h,!s)+(1-p)*f(g,h+1,!s);
    }
    return f(g,h,aServes);
  }
  function pMatch(sA,sB,need,T,i,j){ // from i-j sets; T = target of the deciding-set tie-break
    var q=pSet(sA,sB,0,0,true,7),z=pSet(sA,sB,0,0,true,T);
    return (function f(i,j){if(i===need)return 1;if(j===need)return 0;var p=(i===need-1&&j===need-1)?z:q;return p*f(i+1,j)+(1-p)*f(i,j+1);})(i||0,j||0);
  }
  function setup(o){ // o: tour, surface, slam, a:{points,form}, b:{...}
    var base=SERVE[o.tour][o.surface],need=(o.slam&&o.tour==='atp')?3:2,T=o.slam?10:7;
    var x=K*Math.log(o.a.points/o.b.points)+(FORM[o.a.form]||0)-(FORM[o.b.form]||0),target=1/(1+Math.exp(-x));
    target=Math.min(.985,Math.max(.015,target));
    var lo=-.25,hi=.25; for(var i=0;i<40;i++){var m=(lo+hi)/2; if(pMatch(base+m,base-m,2,7)<target)lo=m;else hi=m;}
    return {tour:o.tour,surface:o.surface,sA:base+lo,sB:base-lo,need:need,T:T,ace:ACE[o.tour][o.surface]};
  }
  function odds(c){return pMatch(c.sA,c.sB,c.need,c.T);}
  function blank(){return {points:0,aces:0,df:0,winners:0,ue:0,bp:0,bpw:0};}
  function start(c,rnd){
    rnd=rnd||Math.random;
    return {c:c,rnd:rnd,sets:[],games:[0,0],pts:[0,0],won:[0,0],server:rnd()<.5?0:1,tb:false,tbFirst:0,over:false,winner:-1,stats:[blank(),blank()],longest:0,n:0};
  }
  function deciding(m){return m.won[0]===m.c.need-1&&m.won[1]===m.c.need-1;}
  function tbT(m){return deciding(m)?m.c.T:7;}
  function serverNow(m){return m.tb?(firstServes(m.pts[0]+m.pts[1])?m.tbFirst:1-m.tbFirst):m.server;}
  function breakPoint(m){if(m.tb||m.over)return false;var s=m.server,r=m.pts[1-s],v=m.pts[s];return r>=3&&r-v>=1;}
  function point(m){ // plays one point, changes m, returns what happened
    if(m.over)return null;
    var R=m.rnd,c=m.c,s=serverNow(m),p=s===0?c.sA:c.sB,sw=R()<p,w=sw?s:1-s,l=1-w,kind,shots,u=R(),bp=breakPoint(m);
    if(sw&&u<c.ace){kind='ace';shots=1;}
    else if(!sw&&u<(c.tour==='atp'?.085:.11)){kind='df';shots=0;}
    else{
      u=R();kind=u<.36?'winner':u<.72?'unforced':'forced';
      shots=2+Math.floor(-Math.log(1-R()*.985)*3.1);
      var last=kind==='winner'?w:l; // who hits the last ball; the server hits shots 1,3,5...
      if(((shots%2===1)?s:1-s)!==last)shots++;
    }
    var S=m.stats;S[w].points++;if(kind==='ace'){S[w].aces++;S[w].winners++;}if(kind==='df')S[l].df++;if(kind==='winner')S[w].winners++;if(kind==='unforced')S[l].ue++;
    if(bp){S[1-s].bp++;if(w!==s)S[1-s].bpw++;}
    m.longest=Math.max(m.longest,shots);m.n++;m.pts[w]++;
    var ev={server:s,winner:w,kind:kind,shots:shots,bp:bp,game:false,set:false,match:false,broke:false,tb:m.tb},a=m.pts[w],b=m.pts[l],T=m.tb?tbT(m):4;
    if(a>=T&&a-b>=2){
      ev.game=true;ev.broke=!m.tb&&w!==s;m.games[w]++;var tbp=m.tb?m.pts.slice():null;m.pts=[0,0];
      var nextServer=m.tb?1-m.tbFirst:1-m.server;
      var g=m.games[w],h=m.games[l];
      if(m.tb||(g>=6&&g-h>=2)){ev.set=true;m.sets.push({g:m.games.slice(),tb:tbp});m.won[w]++;m.games=[0,0];m.tb=false;if(m.won[w]===c.need){m.over=true;m.winner=w;ev.match=true;}}
      else if(g===6&&h===6){m.tb=true;m.tbFirst=nextServer;ev.toTB=true;}
      m.server=nextServer;
    }
    return ev;
  }
  function live(m){ // exact chance that player A wins from here
    if(m.over)return m.winner===0?1:0;
    var c=m.c,T=tbT(m),st;
    if(m.tb)st=pTB(c.sA,c.sB,m.pts[0],m.pts[1],m.tbFirst===0,T);
    else{var s=m.server,p=pGame(s===0?c.sA:c.sB,m.pts[s],m.pts[1-s]);if(s===1)p=1-p;st=p*pSet(c.sA,c.sB,m.games[0]+1,m.games[1],s!==0,T)+(1-p)*pSet(c.sA,c.sB,m.games[0],m.games[1]+1,s!==0,T);}
    return st*pMatch(c.sA,c.sB,c.need,c.T,m.won[0]+1,m.won[1])+(1-st)*pMatch(c.sA,c.sB,c.need,c.T,m.won[0],m.won[1]+1);
  }
  function label(m){ // points as [A,B] text
    if(m.tb)return [String(m.pts[0]),String(m.pts[1])];
    var N=['0','15','30','40'],a=m.pts[0],b=m.pts[1]; if(a>=3&&b>=3)return a===b?['40','40']:a>b?['AD','40']:['40','AD']; return [N[a],N[b]];
  }
  function finish(m){while(!m.over)point(m);return m;}
  function many(c,n,rnd){var w=0,sc={};for(var i=0;i<n;i++){var m=finish(start(c,rnd));if(m.winner===0)w++;var k=m.won.join('-');sc[k]=(sc[k]||0)+1;}return {n:n,a:w,scores:sc};}
  var api={setup:setup,odds:odds,start:start,point:point,live:live,label:label,finish:finish,many:many,serverNow:serverNow,breakPoint:breakPoint};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MatchSim=api;
})(this);
