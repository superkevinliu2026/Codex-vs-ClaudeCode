const http=require('http'),fs=require('fs'),path=require('path'),{spawn}=require('child_process'),crypto=require('crypto');
const PORT=3500,DIR=__dirname,DB='/tmp/codex-data.json',TMP='/tmp/codex-tts',MIME={
  '.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.wav':'audio/wav','.json':'application/json','.png':'image/png','.mp3':'audio/mpeg'
};
process.on('uncaughtException',(e)=>console.error('Uncaught:',e.message));process.on('unhandledRejection',(e)=>console.error('Unhandled:',e));
if(!fs.existsSync(TMP))fs.mkdirSync(TMP);
function load(){try{return JSON.parse(fs.readFileSync(DB,'utf8'))}catch(e){return[]}}
function save(d){try{fs.writeFileSync(DB,JSON.stringify(d,null,2),'utf8')}catch(e){}}

http.createServer((req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');
  var u=new URL(req.url,'http://localhost:'+PORT),p=u.pathname;

  // TTS - use temp file with timeout
  if(p==='/tts'){
    var text=u.searchParams.get('text')||'';
    if(!text.trim()){res.writeHead(400);res.end('');return}
    var id=crypto.randomBytes(4).toString('hex'),aiff=path.join(TMP,'t-'+id+'.aiff'),wav=path.join(TMP,'t-'+id+'.wav');
    var say=spawn('say',['-o',aiff,text]);
    var t=setTimeout(()=>{try{say.kill('SIGKILL')}catch(e){};try{res.writeHead(500);res.end('Timeout')}catch(e){}},10000);
    say.on('close',c=>{
      clearTimeout(t);
      if(c!==0){try{res.writeHead(500);res.end('say failed')}catch(e){};try{fs.unlinkSync(aiff)}catch(e){};return}
      try{
        var conv=require('child_process').execFileSync('/usr/bin/afconvert',['-f','WAVE','-d','LEI16',aiff,wav],{timeout:8000});
        var stat=fs.statSync(wav);
        res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':stat.size});
        var rs=fs.createReadStream(wav);rs.pipe(res);
        rs.on('end',()=>setTimeout(()=>{try{fs.unlinkSync(aiff);fs.unlinkSync(wav)}catch(e){}},500));
      }catch(e){try{res.writeHead(500);res.end('convert failed')}catch(e2){};try{fs.unlinkSync(aiff)}catch(e){}}
    });
    say.on('error',()=>{clearTimeout(t);try{res.writeHead(500);res.end('say error')}catch(e){};try{fs.unlinkSync(aiff)}catch(e){}});
    return;
  }

  // API
  if(p==='/api/results'&&req.method==='GET'){
    var d=load();if(!d.length){d=[
      {id:0,name:'孙雨萱',enName:'Sunny',age:4,phone:'138-0010-0010',level:'Starter',score:{listening:60,speaking:55,reading:65},date:'2026-06-19',followup:'待联系',notes:[]},
      {id:1,name:'张子轩',enName:'Kevin',age:7,phone:'138-0003-0003',level:'Flyers',score:{listening:88,speaking:75,reading:90},date:'2026-06-18',followup:'已邀约试听',notes:[{status:'已联系',note:'电话沟通',time:'2026-06-18 10:00'}]},
      {id:2,name:'赵雨桐',enName:'Amy',age:4,phone:'138-0004-0004',level:'Starter',score:{listening:55,speaking:50,reading:60},date:'2026-06-18',followup:'已报名',notes:[{status:'已联系',note:'家长很感兴趣',time:'2026-06-18 09:00'},{status:'已报名',note:'已报名英语启蒙班',time:'2026-06-19 10:30'}]}
    ];save(d)}
    res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(d));return;
  }
  if(p==='/api/results'&&req.method==='POST'){var b='';req.on('data',c=>b+=c);req.on('end',()=>{
    try{var d=load(),r=JSON.parse(b);r.id=d.length;r.followup='待联系';r.notes=[];d.push(r);save(d);
    res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true,id:r.id}))}
    catch(e){res.writeHead(400);res.end(JSON.stringify({error:e.message}))}});return;}
  var pm=p.match(/^\/api\/results\/(\d+)$/);
  if(pm&&req.method==='PUT'){var b2='';req.on('data',c=>b2+=c);req.on('end',()=>{
    try{var d=load(),up=JSON.parse(b2),idx=d.findIndex(r=>r.id===parseInt(pm[1]));
    if(idx<0){res.writeHead(404);res.end('');return}
    if(up.followup)d[idx].followup=up.followup;
    if(up.note){d[idx].notes=d[idx].notes||[];d[idx].notes.push({status:up.followup,note:up.note,time:new Date().toISOString().slice(0,16).replace('T',' ')});}
    save(d);res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true}))}
    catch(e){res.writeHead(400);res.end(JSON.stringify({error:e.message}))}});return;}

  // Static files
  if(p==='/backend'){var bp=path.join(DIR,'后台管理系统.html');
    if(!fs.existsSync(bp)){res.writeHead(404);res.end('');return}
    var bd=fs.readFileSync(bp);res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Content-Length':bd.length});res.end(bd);return}
  var fp=p==='/'?path.join(DIR,'前端测评系统.html'):path.join(DIR,p.replace(/^\//,''));
  var resolved=path.resolve(fp);
  if(!resolved.startsWith(DIR)){res.writeHead(403);res.end('Forbidden');return}
  if(!fs.existsSync(resolved)){res.writeHead(404);res.end('Not found');return}
  var ext=path.extname(resolved),ct=MIME[ext]||'application/octet-stream';
  try{var dd=fs.readFileSync(resolved);res.writeHead(200,{'Content-Type':ct,'Content-Length':dd.length});res.end(dd)}
  catch(e){res.writeHead(500);res.end('Error')}
}).listen(PORT,()=>console.log('Server running on port '+PORT));
