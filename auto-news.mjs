// Independent, conservative Steam patch bulletin fallback. No AI or API key required.
import fs from 'node:fs';
import assert from 'node:assert/strict';

const APPS = [
  [570,'Dota 2'],[730,'Counter-Strike 2'],[230410,'Warframe'],
  [2694490,'Path of Exile 2'],[413150,'Stardew Valley'],[105600,'Terraria'],
  [1086940,'Baldur’s Gate 3'],[1643320,'S.T.A.L.K.E.R. 2'],[1623730,'Palworld'],
  [2379780,'Balatro'],[1145360,'Hades'],[1145350,'Hades II'],
  [1868140,'DAVE THE DIVER'],[753640,'Outer Wilds'],[582660,'Black Desert'],
  [2186680,'Warhammer 40,000: Rogue Trader'],[2767030,'Marvel Rivals'],
  [238960,'Path of Exile'],[1422450,'Deadlock'],[4009490,'Arctic Drive']
];
const date = d => new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const mention = d => new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'long',year:'numeric'}).format(d);
const norm = s => s.normalize('NFKC').toLowerCase().replace(/[^a-zа-яё0-9]+/g,' ').trim();
const exactSteamId = u => {
  try {
    const p=new URL(u);
    if(p.protocol!=='https:'||p.username||p.password||p.port) return null;
    const store=p.hostname==='store.steampowered.com'&&p.pathname.match(/^\/news\/app\/(\d+)\/view\/(\d+)\/?$/);
    const community=p.hostname==='steamcommunity.com'&&p.pathname.match(/^\/games\/(\d+)\/announcements\/detail\/(\d+)\/?$/);
    const group=p.hostname==='steamcommunity.com'&&p.pathname.match(/^\/gid\/(\d+)\/announcements\/detail\/(\d+)\/?$/);
    const newsGroup=p.hostname==='store.steampowered.com'&&p.pathname.match(/^\/news\/group\/(\d+)\/view\/(\d+)\/?$/);
    if(store||community)return {app:(store||community)[1],gid:(store||community)[2]};
    if(group||newsGroup)return {app:null,gid:(group||newsGroup)[2]};
    const legacy=['steamstore-a.akamaihd.net','store.steampowered.com'].includes(p.hostname)&&p.pathname.match(/^\/news\/externalpost\/steam_community_announcements\/(\d+)\/?$/);
    if(legacy)return {app:null,gid:legacy[1],legacy:true};
    return null;
  } catch { return null; }
};
const topics = [
  [/\b(crash(?:es|ing)?|freeze|freezing|stability)\b/i,'стабильность и сбои'],
  [/\b(performance|framerate|frame rate|fps|stutter(?:ing)?)\b/i,'производительность'],
  [/\b(matchmaking|multiplayer|disconnect(?:ion|ed)?|network|latency)\b/i,'сетевой режим'],
  [/\b(balance|damage|cooldown|buff(?:ed)?|nerf(?:ed)?)\b/i,'боевой баланс'],
  [/\b(inventory|items?|equipment|crafting)\b/i,'предметы и инвентарь'],
  [/\b(quests?|missions?|objectives?)\b/i,'задания'],
  [/\b(interface|hud|ui|menus?)\b/i,'интерфейс'],
  [/\b(audio|sound|music)\b/i,'звук'],
  [/\b(localization|translations?|subtitles?)\b/i,'локализация'],
  [/\b(saves?|saving|savegame|progression)\b/i,'сохранения и прогресс']
];
function bulletin(app, game, item, now) {
  if(!item || item.feedname!=='steam_community_announcements' ||
      !/^\d{10,25}$/.test(String(item.gid)) ||
      !Number.isInteger(item.date) || typeof item.title!=='string' || typeof item.contents!=='string')return null;
  const t=item.title.trim();
  if (t.length>150 || /[\r\n<>]/.test(t)) return null;
  if(!/\b(?:patch(?:\s+notes)?|hotfix|update|version)\b/i.test(t))return null;
  if(/\b(preview|beta|test|upcoming|roadmap|coming|teaser|planned|maintenance|delay|trailer|devlog|sale|discount)\b/i.test(t))return null;
  // Require a specific version, not vague promotional updates or an inferred release date.
  const vm=t.match(/\b(?:patch(?:\s+notes)?|hotfix|update|version)\s*(?:#|v(?:ersion)?\.?\s*)?(\d{1,4}(?:\.\d{1,6}){1,4}[a-z]?)\b/i)
    ||t.match(/\bv(\d{1,4}(?:\.\d{1,6}){1,4}[a-z]?)\b/i)
    ||t.match(/\b(\d{1,4}(?:\.\d{1,6}){1,4}[a-z]?)\s+(?:patch|hotfix|update)\b/i);
  if(!vm)return null;
  const version=vm[1];
  const source=exactSteamId(item.url);
  if(!source||(source.app!==null&&source.app!==String(app))||(source.legacy&&source.gid!==String(item.gid)))return null;
  const timestamp=new Date(item.date*1000);
  if(!Number.isFinite(+timestamp)||+timestamp>+now||+now-+timestamp>72*3600*1000)return null;
  const contents=item.contents.replace(/<[^>]*>/g,' ').replace(/\[[^\]]{1,200}\]/g,' ').replace(/https?:\/\/\S+/g,' ');
  if(contents.length<80 || !/\b(fix(?:ed|es)?|resolved|improved|adjusted|added|changed|updated|removed)\b/i.test(contents))return null;
  const found=topics.filter(([r])=>r.test(contents)).map(([,label])=>label);
  if(found.length===0)return null;
  const canonical=source.app===null&&!source.legacy?item.url:'https://store.steampowered.com/news/app/'+app+'/view/'+source.gid;
  const kind=/\bhotfix\b/i.test(t)?'Hotfix':'Патч';
  return {id:'steam-patch-'+app+'-'+source.gid,cat:'news',date:date(timestamp),
    title:game+': '+kind+' '+version+' — официальные заметки',
    sub:'Краткая автоматическая сводка по официальной публикации Steam от '+mention(timestamp)+'.',
    time:1,paragraphs:[
      mention(timestamp)+' в официальной ленте '+game+' опубликованы заметки к версии '+version+'. Этот номер указан непосредственно в названии сообщения.',
      'Темы, которые упоминаются в описании: '+found.slice(0,5).join(', ')+'. Это тематический указатель, а не перечень подтверждённых исправлений: конкретные изменения и условия установки следует сверить с полным текстом разработчиков по ссылке ниже.',
      'Автоматическая сводка MGGA. Не является результатом самостоятельного тестирования патча; сведения о других платформах не проверялись.'
    ],sources:[{name:game+' — официальная лента Steam',url:canonical}]};
}
function duplicate(a, articles) {
  const sid=exactSteamId(a.sources[0].url);
  const v=a.title.match(/\b(\d+(?:\.\d+)+[a-z]?)\b/i)?.[1];
  const game=a.title.split(': '+(a.title.includes(': Hotfix ')?'Hotfix':'Патч'))[0];
  return articles.some(b=>b.id===a.id||norm(b.title)===norm(a.title)||
    (b.cat==='news'&&(b.sources??[]).some(s=>{
      const x=exactSteamId(typeof s==='string'?s:s.url);
      return x&&x.gid===sid.gid&&(x.app===sid.app||x.app===null||sid.app===null);
    }))||
    (b.cat==='news'&&v&&norm(b.title).includes(norm(game))&&
      new RegExp('(?:^|[^0-9.])'+v.replaceAll('.','\\.')+'(?:$|[^0-9.a-z])','i').test(b.title)));
}
async function readApp(app,game,now){
  const url=new URL('https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/');
  url.search=new URLSearchParams({appid:String(app),count:'8',maxlength:'12000',feeds:'steam_community_announcements'}).toString();
  const response=await fetch(url,{headers:{accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('HTTP '+response.status);
  const raw=await response.text();
  if(raw.length>1_500_000)throw Error('Too large');
  const payload=JSON.parse(raw).appnews;
  if(Number(payload?.appid)!==app||!Array.isArray(payload.newsitems))throw Error('Unexpected Steam response');
  const list=payload.newsitems.map(i=>bulletin(app,game,i,now)).filter(Boolean);
  const fresh=payload.newsitems.filter(i=>Number.isInteger(i.date)&&now-i.date*1000>=0&&now-i.date*1000<=72*3600*1000);
  console.log('Steam app',app,'items',payload.newsitems.length,'fresh',fresh.length,'official',fresh.filter(i=>i.feedname==='steam_community_announcements').length,'direct',fresh.filter(i=>exactSteamId(i.url)).length,'eligible',list.length);
  if(fresh.length && list.length===0) console.log('Fresh official source URL shapes:',fresh.map(i=>{try{const u=new URL(i.url);return u.protocol+'//'+u.hostname+u.pathname.replace(/\d+/g,'{id}')}catch{return 'invalid'}}).join(', '));
  return list;
}
function selfTest(){
  const now=new Date('2027-01-01T12:00:00Z');
  const sample={gid:'661629802033188442',feedname:'steam_community_announcements',is_external_url:false,date:Math.floor(+now/1000)-60,title:'Patch 1.2.3',url:'https://steamcommunity.com/games/570/announcements/detail/661629802033188442',contents:'Fixed a number of crash and stability issues. Improved matchmaking and addressed interface issues in menus.'};
  const a=bulletin(570,'Dota 2',sample,now);
  assert(bulletin(570,'Dota 2',{...sample,title:'1.2.3 Hotfix'},now));
  assert(a && a.date==='2027-01-01' && a.title.includes('1.2.3') && a.paragraphs.length===3);
  assert(duplicate(a,[{id:'other',cat:'news',title:'Новости Dota 2',sources:[sample.url]}]));
  assert(bulletin(570,'Dota 2',{...sample,url:'https://steamcommunity.com/gid/103582791432250184/announcements/detail/661629802033188442'},now));
  assert(bulletin(570,'Dota 2',{...sample,url:'https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/661629802033188442'},now));
  assert(duplicate(a,[{id:'other',cat:'news',title:'Dota 2 получила обновление 1.2.3',sources:[]}]));
  for(const override of [{is_external_url:true,url:'https://example.com/news'},{title:'Preview Patch 1.2.3'},{title:'Patch notes'},{date:sample.date-4*86400},{contents:'Not enough information'}])assert.equal(bulletin(570,'Dota 2',{...sample,...override},now),null);
  console.log('Steam bulletin self-test passed (synthetic fixtures only)');
}
if(process.argv.includes('--self-test'))selfTest();
else{
  const feed=JSON.parse(fs.readFileSync('editorial.json','utf8'));
  if(feed.schema!==1||!Array.isArray(feed.snapshot?.articles)||feed.guides?.length!==14)throw Error('Unexpected editorial schema');
  const articles=feed.snapshot.articles;
  const now=new Date();
  // Do not compete with editorial writers or flood the front page.
  const dir='news-inbox';
  if(fs.existsSync(dir)&&fs.readdirSync(dir).some(f=>f.endsWith('.json'))){
    console.log('Fallback skipped: existing editorial queue will be processed first');
  }else if(articles.length>=500||articles.filter(a=>a.cat==='news'&&a.date===date(now)).length>=3){
    console.log('Fallback skipped: publication limit reached');
  }else{
    let good=0; const candidates=[];
    for(let k=0;k<APPS.length;k+=4){
      await Promise.all(APPS.slice(k,k+4).map(async ([app,game])=>{
        try{const list=await readApp(app,game,now);good++;candidates.push(...list);}
        catch(e){console.log('::warning::Steam app '+app+': '+String(e.message).replace(/[\r\n]/g,' '));}
      }));
    }
    if(!good)throw Error('All official Steam feeds failed; no publication attempted');
    const eligible=candidates.filter(a=>a.title.length<=180&&!duplicate(a,articles)).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
    let queued=false;
    for(const chosen of eligible.slice(0,3)){
      try{
        const wanted=exactSteamId(chosen.sources[0].url);
        const page=await fetch(chosen.sources[0].url,{signal:AbortSignal.timeout(15000),redirect:'follow'});
        const got=exactSteamId(page.url);
        await page.body?.cancel();
        if(!page.ok||!got||wanted.gid!==got.gid)throw Error('Official event link could not be confirmed: HTTP '+page.status);
        fs.mkdirSync(dir,{recursive:true});
        fs.writeFileSync(dir+'/'+chosen.id+'.json',JSON.stringify(chosen,null,2)+'\n',{flag:'wx'});
        console.log('Fallback queued:',chosen.id,chosen.sources[0].url);
        queued=true;break;
      }catch(e){console.log('::warning::Official event check for '+chosen.id+': '+String(e.message).replace(/[\r\n]/g,' '));}
    }
    if(!queued&&eligible.length)throw Error('No eligible candidate public event URL could be verified');
    if(!queued)console.log('No new eligible verified numbered patch; successful Steam feeds:',good,'of',APPS.length,'candidates before deduplication:',candidates.length);
  }
}
