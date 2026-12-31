/* MGGA_CALENDAR_PERSONAL_V1_BEGIN */
(() => {
'use strict';
const byId=id=>document.getElementById(id), $=(sel,root=document)=>root.querySelector(sel);
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
const safeId=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{0,119}$/.test(x);
const key='mgga-followed-games-v1';
const readFavorites=()=>{try{const v=JSON.parse(localStorage.getItem(key)||'[]');return new Set(Array.isArray(v)?v.filter(safeId):[])}catch{return new Set()}};
const types={release:'Релизы',event:'События',season:'Сезоны',patch:'Патчи',sale:'Распродажи',giveaway:'Раздачи'};
const categories={news:'Новости',guides:'Гайды',reviews:'Обзоры',lists:'Подборки',gameplay:'Игры',indie:'Инди',gamedev:'Геймдев'};
const dates=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Moscow'});
function day(zone,now=new Date()){
 try{const v=Object.fromEntries(new Intl.DateTimeFormat('en-US',{year:'numeric',month:'2-digit',day:'2-digit',...(zone==='local'?{}:{timeZone:zone})}).formatToParts(now).map(p=>[p.type,p.value]));return v.year+'-'+v.month+'-'+v.day}
 catch{return now.toISOString().slice(0,10)}
}
function current(e,now=new Date()){
 return typeof e.end==='string'&&e.end>=day(e.zone,now)&&(!e.endsAt||Date.parse(e.endsAt)>+now)
}
const match=(item,favs)=>Array.isArray(item.games)&&item.games.some(id=>favs.has(id));
const dateText=v=>{try{const parsed=new Date(v.length===10?v+'T12:00:00Z':v);return dates.format(parsed)}catch{return ''}};
const link=(url,text,cls)=>{const a=node('a',cls,text);a.href=url;return a};
const tag=(text)=>node('span','mgga-feed-tag',text);
function external(url,text){
 try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)return null;const a=link(u.href,text,'more');a.target='_blank';a.rel='noopener noreferrer';return a}catch{return null}
}
function filterSelect(label,values,value,onChange){
 const l=node('label','mgga-filter-label',label),s=node('select');s.setAttribute('aria-label',label);
 for(const [id,name] of values){const option=node('option','',name);option.value=id;s.append(option)}
 s.value=value;s.addEventListener('change',()=>onChange(s.value));l.append(s);return l;
}
function calendarControls(data){
 const controls=byId('mgga-calendar-controls'),root=byId('calendar-list');
 if(!controls||!root||!Array.isArray(data.events))return;
 const rows=data.events.filter(e=>safeId(e.id)&&byId('cal-'+e.id));
 let type='all',month='all',mine=false;
 const grid=node('div','filters mgga-calendar-filters');
 let typesAvailable=[...new Set(rows.map(e=>e.type))],months=[...new Set(rows.map(e=>e.end.slice(0,7)))];
 const monthName=new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'});
 grid.append(filterSelect('Тип',[['all','Все события'],...typesAvailable.map(t=>[t,types[t]||t])],type,v=>{type=v;render()}),
 filterSelect('Месяц',[['all','Все месяцы'],...months.map(m=>[m,monthName.format(new Date(m+'-01T12:00:00Z'))])],month,v=>{month=v;render()}));
 const mineButton=node('button','button','Мои игры');mineButton.type='button';mineButton.addEventListener('click',()=>{mine=!mine;render()});grid.append(mineButton);
 const empty=node('p','status-note mgga-calendar-empty');empty.setAttribute('aria-live','polite');controls.append(grid,empty);
 function render(){
  const favorites=readFavorites();mineButton.setAttribute('aria-pressed',String(mine));mineButton.classList.toggle('accent',mine);
  let visible=0;
  for(const e of rows){const row=byId('cal-'+e.id);const show=current(e)&&(type==='all'||e.type===type)&&(month==='all'||e.end.startsWith(month))&&(!mine||match(e,favorites));row.hidden=!show;if(show)visible++;}
  for(const section of root.querySelectorAll('.mgga-calendar-month'))section.hidden=![...section.querySelectorAll('.mgga-calendar-row')].some(r=>!r.hidden);
  empty.hidden=visible>0;
  empty.textContent=mine&&!favorites.size?'Сначала отметьте игры звёздочкой в каталоге.':'Нет подтверждённых дат для выбранных фильтров.';
 }
 render();window.addEventListener('storage',e=>{if(e.key===key||e.key===null)render()});window.addEventListener('pageshow',render);
}
function articleRow(a,names){
 const item=node('article','list-row mgga-feed-row'),body=node('div');
 const meta=node('p','meta');meta.append(tag(categories[a.cat]||'Материал'),node('span','',a.modifiedAt?'Обновлено '+dateText(a.modifiedAt):dateText(a.date)));
 const heading=node('h3');heading.append(link('/article/'+a.id,a.title));body.append(meta,heading);
 if(a.sub)body.append(node('p','',a.sub));
 const games=node('div','topic-nav mgga-feed-games');for(const id of a.games)if(names.has(id))games.append(link('/game/'+id,names.get(id),'game-tag'));body.append(games);item.append(body);
 // Article bookmarks remain managed by the site's existing saved-article flow,
 // so no duplicate bookmark state or event handlers are introduced.
 return item;
}
function smallEvent(e){
 const row=node('article','mgga-feed-event'),meta=node('p','meta');meta.append(tag(types[e.type]||'Событие'),node('span','',e.start===e.end?'Дата: '+dateText(e.end):'До '+dateText(e.end)));
 const h=node('h3','',e.title);row.append(meta,h);if(e.deadline)row.append(node('p','meta',e.deadline));const a=external(e.url,'Официальный источник');if(a)row.append(a);return row;
}
function personal(data){
 const home=byId('mgga-personal-home'),root=byId('mgga-personal-feed');if(!home&&!root)return;
 if(!Array.isArray(data.games)||!Array.isArray(data.articles)||!Array.isArray(data.events))return;
 const games=data.games.filter(g=>safeId(g.id)&&typeof g.name==='string'),names=new Map(games.map(g=>[g.id,g.name]));
 const articles=data.articles.filter(a=>safeId(a.id)&&Array.isArray(a.games)&&typeof a.title==='string');
 let cat='all',selectedGame='all',limit=12;
 const clear=n=>n.replaceChildren();
 function render(){
  const favorites=new Set([...readFavorites()].filter(id=>names.has(id)));
  if(selectedGame!=='all'&&!favorites.has(selectedGame))selectedGame='all';
  const matches=articles.filter(a=>match(a,favorites));
  if(home){
   clear(home);if(!favorites.size){home.append(node('p','status-note','Отметьте любимые игры звёздочкой — здесь появятся их новые материалы.'),link('/games','Выбрать игры','button accent'));return}
   const list=node('div','article-list');matches.slice(0,3).forEach(a=>list.append(articleRow(a,names)));home.append(list,link('/my-games','Вся моя лента','button'));if(!matches.length)home.prepend(node('p','status-note','Для выбранных игр пока нет материалов.'));return;
  }
  clear(root);
  if(!favorites.size){const box=node('div','empty');box.append(node('h2','','Выберите любимые игры'),node('p','','Добавляйте игры в избранное звёздочкой в каталоге. Здесь появятся новости, гайды и календарь.'),link('/games','Открыть каталог','button accent'));root.append(box);return}
  const chips=node('div','topic-nav');
  for(const id of favorites)chips.append(link('/game/'+id,names.get(id),'chip'));
  root.append(chips);
  const filters=node('div','filters mgga-calendar-filters');
  filters.append(filterSelect('Игра',[['all','Все мои игры'],...[...favorites].map(id=>[id,names.get(id)])],selectedGame,v=>{selectedGame=v;limit=12;render()}),
  filterSelect('Материалы',[['all','Все материалы'],...Object.entries(categories).filter(([id])=>matches.some(a=>a.cat===id))],cat,v=>{cat=v;limit=12;render()}));root.append(filters);
  const selection=selectedGame==='all'?favorites:new Set([selectedGame]);
  const events=data.events.filter(e=>match(e,selection)&&current(e)).slice(0,5);
  if(events.length){const panel=node('section','section mgga-personal-events');const header=node('div','section-head');header.append(node('h2','','Ближайшие события'),node('span','line'),link('/calendar','Календарь','more'));const cards=node('div','mgga-feed-events');events.forEach(e=>cards.append(smallEvent(e)));panel.append(header,cards);root.append(panel);}
  const rows=matches.filter(a=>match(a,selection)&&(cat==='all'||a.cat===cat));
  const list=node('div','article-list');rows.slice(0,limit).forEach(a=>list.append(articleRow(a,names)));root.append(list);
  if(!rows.length)root.append(node('p','status-note','Нет материалов для этого фильтра.'));
  if(rows.length>limit){const more=node('button','button','Показать ещё');more.type='button';more.addEventListener('click',()=>{limit+=12;render();const next=root.querySelectorAll('.mgga-feed-row h3 a')[limit-12];if(next)next.focus()});root.append(more)}
 }
 render();window.addEventListener('storage',e=>{if(e.key===key||e.key===null)render()});window.addEventListener('pageshow',render);
}
function init(){const d=byId('magazine-filter-data');if(!d)return;let data;try{data=JSON.parse(d.textContent)}catch{return}calendarControls(data);personal(data)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
/* MGGA_CALENDAR_PERSONAL_V1_END */
