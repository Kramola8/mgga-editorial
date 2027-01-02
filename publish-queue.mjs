// Merge small, source-checked news files and render an atomic magazine edition.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';

const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const sha256 = b => createHash('sha256').update(b).digest('hex');
const fail = m => { throw new Error(m); };
const exact = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o,k));
const str = (s,n) => typeof s === 'string' && s.trim().length > 0 && s.length <= n;
const slug = s => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(s);
const date = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s+'T00:00:00Z')) && new Date(s+'T00:00:00Z').toISOString().slice(0,10) === s;
const source = s => {
  if (!exact(s,['name','url']) || !str(s.name,120) || !str(s.url,700)) return false;
  try { const u = new URL(s.url); return u.protocol === 'https:' && !u.username && !u.password && !!u.hostname; }
  catch { return false; }
};
const valid = a => exact(a,['id','cat','date','title','sub','time','paragraphs','sources']) &&
  slug(a.id) && a.cat==='news' && date(a.date) && str(a.title,180) && str(a.sub,400) &&
  Number.isInteger(a.time) && a.time>=1 && a.time<=30 &&
  Array.isArray(a.paragraphs) && a.paragraphs.length>=1 && a.paragraphs.length<=14 && a.paragraphs.every(p=>str(p,1800)) &&
  Array.isArray(a.sources) && a.sources.length>=1 && a.sources.length<=6 && a.sources.every(source);
const normTitle = s => s.normalize('NFKC').toLocaleLowerCase('ru').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const normUrl = s => {
  const u = new URL(s); u.hash='';
  for(const k of [...u.searchParams.keys()]) if(k.startsWith('utm_')) u.searchParams.delete(k);
  u.searchParams.sort(); return u.href.replace(/\/$/,'');
};
// A rolling Steam feed can contain many different announcements. Only event URLs are unique.
const recurringSteamFeed = raw => {
  try {
    const u = new URL(raw);
    if(u.protocol !== 'https:' || u.username || u.password || u.port) return false;
    return (u.hostname === 'store.steampowered.com' &&
      /^\/(?:updated\/all|oldnews|news\/app\/\d+)\/?$/.test(u.pathname)) ||
      (u.hostname === 'steamcommunity.com' &&
      /^\/(?:app\/\d+\/allnews|games\/\d+\/announcements)\/?$/.test(u.pathname));
  } catch { return false; }
};
const decode = file => {
  const env = read(file);
  const b = Buffer.from(env.bundle,'base64');
  if(env.schema!==1 || sha256(b)!==env.sha256) fail('Invalid release checksum: '+file);
  return JSON.parse(gunzipSync(b,{maxOutputLength:40_000_000}).toString('utf8'));
};
const feed = read('editorial.json');
const prior = structuredClone(feed);
if(feed.schema!==1 || !Array.isArray(feed.snapshot?.articles) || !Array.isArray(feed.guides) ||
   feed.guides.length!==14 || !Number.isFinite(Date.parse(feed.version))) fail('Unexpected editorial schema');
const oldIds = new Set(feed.snapshot.articles.map(a=>a.id));
if(oldIds.size!==feed.snapshot.articles.length) fail('Existing article IDs are not unique');
const previousRelease = fs.existsSync('release.json') ? decode('release.json') : null;
const releasedIds = new Set(previousRelease?.articleIds ?? []);
const fixedIds = new Set(feed.guides.map(g=>g.id));
const now = new Date();
const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
if (!date(today)) fail('Cannot determine Moscow date');
const dir='news-inbox';
const files=fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort():[];
if(files.length>100)fail('News queue too large');
const consumed=[];
const added=[];
const rejected=[];
for(const file of files){
  const full=path.join(dir,file);
  try {
    const stat=fs.lstatSync(full);
    if (!stat.isFile() || stat.size>100_000) fail('Invalid queue file');
    const article=read(full);
    if(!valid(article)||file!==article.id+'.json') fail('Invalid news schema or filename');
    const existing=feed.snapshot.articles.find(a=>a.id===article.id);
    if(existing){
      if(!isDeepStrictEqual(existing,article)) fail('ID exists with different content');
      consumed.push(full); console.log('Already published:',article.id); continue;
    }
    if(fixedIds.has(article.id)||releasedIds.has(article.id))fail('Article ID already in published catalog');
    const age=(Date.parse(today+'T00:00:00Z')-Date.parse(article.date+'T00:00:00Z'))/86400000;
    if(age<0||age>3)fail('News date outside 0–3 day publication window');
    const urls=new Set(article.sources.filter(s=>!recurringSteamFeed(s.url)).map(s=>normUrl(s.url)));
    const duplicate=feed.snapshot.articles.find(a=>normTitle(a.title)===normTitle(article.title) ||
      (a.cat==='news' && a.sources?.some(s=>urls.has(normUrl(s.url)))));
    if(duplicate)fail('Possible duplicate of '+duplicate.id);
    if(feed.snapshot.articles.length>=500)fail('Article limit 500 reached');
    feed.snapshot.articles.unshift(article);
    consumed.push(full); added.push(article.id);
  } catch(e) { rejected.push(file+': '+e.message); }
}
if(added.length){
  const version=now.toISOString();
  if(Date.parse(version)<=Date.parse(prior.version))fail('Current UTC is not newer than the editorial version');
  feed.version=version; feed.snapshot.checkedAt=version;
}
const remaining=feed.snapshot.articles.filter(a=>oldIds.has(a.id));
if(!isDeepStrictEqual(remaining,prior.snapshot.articles))fail('Existing articles unexpectedly changed');
if(!isDeepStrictEqual(feed.guides,prior.guides)||feed.guideVersion!==prior.guideVersion||
  !isDeepStrictEqual(feed.snapshot.releases,prior.snapshot.releases)||
  !isDeepStrictEqual(feed.snapshot.offers,prior.snapshot.offers))fail('Unrelated editorial content changed');

const tempDir=fs.mkdtempSync('.mgga-publish-');
const candidate=path.resolve(tempDir,'editorial.json');
const output=path.resolve(tempDir,'release.json');
try {
  if(added.length)fs.writeFileSync(candidate,JSON.stringify(feed,null,2)+'\n');
  else fs.copyFileSync('editorial.json',candidate);
  const raw=fs.readFileSync(candidate);
  const rendered=spawnSync(process.execPath,['render.mjs',candidate,output],{stdio:'inherit',timeout:120000});
  if(rendered.error||rendered.status!==0)fail('Renderer failed');
  const release=decode(output);
  if(release.sourceHash!==sha256(raw)||release.version!==feed.version||release.guideVersion!==feed.guideVersion)fail('Rendered release does not match candidate');
  const finalIds=new Set(release.articleIds);
  if(finalIds.size!==release.articleIds.length)fail('Duplicate rendered article IDs');
  for(const id of [...feed.snapshot.articles.map(a=>a.id),...fixedIds,...releasedIds]){
    if(!finalIds.has(id)||!Object.hasOwn(release.files,'_pages/article/'+id+'.html'))fail('Article missing from release: '+id);
  }
  for(const id of added){
    const href='/article/'+id;
    if(!release.files['sitemap.xml']?.includes(href)||
       !release.files['_pages/category/news.html']?.includes(href))fail('News missing from sitemap or news feed: '+id);
  }
  // Small read-only index for scheduled editors; keep it in the same validated commit.
  const lookup={schema:1,version:feed.version,articles:feed.snapshot.articles.map(a=>({id:a.id,cat:a.cat,date:a.date,title:a.title,...(a.cat==='news'?{sources:(a.sources??[]).map(s=>s.url)}:{})})),fixedGuideIds:feed.guides.map(g=>g.id)};
  const lookupPath=path.resolve(tempDir,'news-index.json');
  fs.writeFileSync(lookupPath,JSON.stringify(lookup)+'\n');
  if(added.length) fs.renameSync(candidate,'editorial.json');
  fs.renameSync(output,'release.json');
  fs.renameSync(lookupPath,'news-index.json');
  for(const f of consumed)fs.unlinkSync(f);
  console.log('MGGA version:',feed.version,'added:',added.length,'articles:',finalIds.size,'fixed guides:',fixedIds.size);
  for(const id of added)console.log('Published ID:',id);
  for(const reason of rejected)console.log('::warning::Rejected news queue item: '+reason.replace(/[\r\n]/g,' '));
  if(rejected.length){
    console.log('Unprocessed entries remain in news-inbox for correction.');
    if(!added.length&&!consumed.length)process.exitCode=2;
  }
} finally { fs.rmSync(tempDir,{recursive:true,force:true}); }
