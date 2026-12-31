import fs from "node:fs";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
import {fileURLToPath} from "node:url";
// One HTML renderer is used by the Worker and browser filters.
// Game names are curated, articles are grouped from their current titles.
const GAME_TOPICS=[
 {id:"pokemon-go",name:"Pokémon GO",aliases:["Pokémon GO","Pokemon GO"]},
 {"id":"hearthstone","name":"Hearthstone","aliases":["Hearthstone","Хартстоун","Хертстоун","Хёртстоун"],"requested":true,"description":"Колоды, гайды Standard и Battlegrounds, механики и обновления Hearthstone."},
 {id:"path-of-exile-2",name:"Path of Exile 2",aliases:["Path of Exile 2","PoE 2","PoE2","ПОЕ 2","ПОЕ2"]},
 {id:"marvel-strike-force",name:"Marvel Strike Force",aliases:["Marvel Strike Force","MSF","Марвел Страйк Форс"]},
 {id:"minecraft",name:"Minecraft",aliases:["Minecraft","Майнкрафт"]},
 {id:"warframe",name:"Warframe",aliases:["Warframe","Варфрейм"]},
 {id:"stardew-valley",name:"Stardew Valley",aliases:["Stardew Valley"]},
 {id:"terraria",name:"Terraria",aliases:["Terraria","Террария"]},
 {id:"baldurs-gate-3",name:"Baldur’s Gate 3",aliases:["Baldur’s Gate 3","Baldur's Gate 3","Baldurs Gate 3","BG3"]},
 {id:"stalker-2",name:"S.T.A.L.K.E.R. 2",aliases:["S.T.A.L.K.E.R. 2","STALKER 2","Сталкер 2"]},
 {id:"genshin-impact",name:"Genshin Impact",aliases:["Genshin Impact","Геншин Импакт"]},
 {id:"palworld",name:"Palworld",aliases:["Palworld"]},
 {id:"balatro",name:"Balatro",aliases:["Balatro"]},
 {id:"hades",name:"Hades",aliases:["Hades"],exclude:["Hades II","Hades 2"]},
 {id:"hades-2",name:"Hades II",aliases:["Hades II","Hades 2"]},
 {id:"dave-the-diver",name:"DAVE THE DIVER",aliases:["DAVE THE DIVER"]},
 {id:"outer-wilds",name:"Outer Wilds",aliases:["Outer Wilds"]},
 {id:"dungeon-clawler",name:"Dungeon Clawler",aliases:["Dungeon Clawler"]},
 {id:"escape-the-backrooms",name:"Escape the Backrooms",aliases:["Escape the Backrooms"]},
 {id:"era-one",name:"ERA ONE",aliases:["ERA ONE"]},
 {id:"fate-extra-record",name:"Fate/Extra Record",aliases:["Fate/Extra Record"]},
 {id:"task-bar-dragons",name:"TASK BAR & DRAGONS",aliases:["TASK BAR & DRAGONS"]},
 {id:"avatar-legends",name:"Avatar Legends: The Fighting Game",aliases:["Avatar Legends: The Fighting Game"]},
 {id:"mega-man-dual-override",name:"Mega Man: Dual Override",aliases:["Mega Man: Dual Override"]},
 {"id":"dota-2","name":"Dota 2","aliases":["Dota 2","Dota2","Дота 2","Дота2","Дота"],"requested":true,"description":"Гайды по героям, сборки, позиции, патчи и киберспорт Dota 2."},
 {"id":"cs2","name":"Counter-Strike 2 (CS2)","aliases":["Counter-Strike 2","Counter Strike 2","CounterStrike2","CS2","CS 2","КС2","КС 2","Контр Страйк 2"],"requested":true,"description":"Настройки CS2, игровые карты, тренировки, обновления и киберспорт."},
 {"id":"star-wars-galaxy-of-heroes","name":"Star Wars: Galaxy of Heroes","aliases":["Star Wars: Galaxy of Heroes","Galaxy of Heroes","SWGOH","SW GOH","Галактика героев","Звездные войны Галактика героев","Звёздные войны Галактика героев"],"requested":true,"description":"Команды SWGOH, контрсоставы, моды, флот и игровые события."},
 {"id":"deadlock","name":"Deadlock","aliases":["Deadlock","Дедлок","Дэдлок"],"requested":true,"description":"Герои Deadlock, сборки, патчи и информация о доступе к игре Valve."},
 {"id":"magic-chess","name":"Magic Chess: Go Go","aliases":["Magic Chess: Go Go","Magic Chess","MagicChess","MCGG","Мэджик Чесс","Магик Чесс","Магические шахматы"],"requested":true,"description":"Командиры MCGG, синергии, сборки, экономика и сезонные обновления."},
 {"id":"mobile-legends","name":"Mobile Legends: Bang Bang","aliases":["Mobile Legends: Bang Bang","Mobile Legends","Mobile Legend","MLBB","Мобайл Легендс","Мобайл Легенд","Мобильные легенды"],"requested":true,"description":"Герои MLBB, билды, эмблемы, роли, обновления и киберспорт."},
 {"id":"league-of-legends","name":"League of Legends (LoL)","aliases":["League of Legends","LoL","Лига легенд","Лигу легенд","Лига Легенд"],"requested":true,"description":"Чемпионы LoL, позиции, сборки, руны, патчи и киберспорт."}
];
const gameTopicIds=new Set(GAME_TOPICS.map(g=>g.id));
const normalizeGameTitle=t=>" "+String(t).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()+" ";
function titleGames(title){const t=normalizeGameTitle(title);return GAME_TOPICS.filter(g=>g.aliases.some(x=>t.includes(normalizeGameTitle(x)))&&!(g.exclude||[]).some(x=>t.includes(normalizeGameTitle(x))));}
function magazineRoute(pathname, search=""){
 const path=pathname.replace(/\/+$/,"")||"/";
 if(path==="/")return {route:"home",val:"",path:"/"};
 if(path==="/articles")return {route:"all",val:"",path};
 if(path==="/games")return {route:"games",val:"",path};
 const game=path.match(/^\/game\/([a-z0-9-]{1,100})$/);
 if(game&&gameTopicIds.has(game[1]))return {route:"game",val:game[1],path};
 if(["/releases","/calendar","/my-games","/free","/saved","/search","/about","/contact","/privacy","/rules"].includes(path))return {route:path.slice(1),val:path==="/search"?new URLSearchParams(search).get("q")||"":"",path};
 const match=path.match(/^\/(article|category)\/([a-z0-9][a-z0-9-]{0,99})$/);
 return match?{route:match[1],val:match[2],path}:{route:"missing",val:"",path};
}
function legacyMagazinePath(hash){
 const raw=hash.replace(/^#/,"");
 if(raw==="home")return "/";
 if(raw==="all")return "/articles";
 if(["releases","free","about","saved"].includes(raw))return "/"+raw;
 if(/^(article|category)\/[a-z0-9][a-z0-9-]{0,99}$/.test(raw))return "/"+raw;
 if(raw.startsWith("search/")){try{return "/search?q="+encodeURIComponent(decodeURIComponent(raw.slice(7)))}catch{return "/search"}}
 return null;
}
// Maintainer-controlled sponsor placements. Keep both empty until a campaign
// is approved, checked for required disclosures and the site is public.
// No remote scripts, pixels or arbitrary markup are supported.
const SPONSOR_PLACEMENTS = Object.freeze({home:null,article:null});
function sponsorSlot(placement,preview=false){
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 if(preview)return '<aside class="sponsor-slot sponsor-preview" aria-label="Предпросмотр рекламного места"><div><span class="sponsor-label">Реклама · макет</span><h3>Место для партнёрского проекта</h3><p>Здесь будет короткое описание предложения и сведения о рекламодателе.</p></div><span class="button">Перейти к партнёру</span></aside>';
 const campaign=SPONSOR_PLACEMENTS[placement];
 if(!campaign||!campaign.title||!campaign.description||!campaign.disclosure||!campaign.url)return "";
 try{const link=new URL(campaign.url);if(link.protocol!=="https:"||link.username||link.password)return "";
 return '<aside class="sponsor-slot" aria-label="Реклама"><div><span class="sponsor-label">Реклама</span><h3>'+escape(campaign.title)+'</h3><p>'+escape(campaign.description)+'</p><p class="sponsor-disclosure">'+escape(campaign.disclosure)+'</p></div><a class="button" target="_blank" rel="sponsored noopener noreferrer" href="'+escape(link.href)+'">К партнёру</a></aside>';
 }catch{return ""}
}
// Managed guide IDs remain stable across patches, including legacy patch-specific slugs.
const MANAGED_GUIDES = [
  {
    "id": "dota2-tier-list-742",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Dota 2: тир-лист героев 7.42 — кого брать в рейтинг",
    "sub": "Сильные герои Доты 2 по статистике побед, популярность, размер выборки и варианты для разных позиций.",
    "time": 4,
    "intro": "Сильнейшие герои для рейтинга в патче 7.42a — Abaddon, Meepo и Omniknight. Мы распределили персонажей по доле побед в 2,48 млн рейтинговых матчей за семь дней по данным Blunder на 23 декабря: S — от 53%, A — от 51 до 53%, B — от 49 до 51%.",
    "sections": [
      {
        "title": "S-тир — герои с высоким общим винрейтом",
        "table": {
          "headers": [
            "Герой",
            "Победы",
            "Матчи героя",
            "Выбор"
          ],
          "rows": [
            [
              "Abaddon",
              "56,2%",
              "289 тыс.",
              "11,6%"
            ],
            [
              "Meepo",
              "55,7%",
              "54,5 тыс.",
              "2,2%"
            ],
            [
              "Omniknight",
              "54,9%",
              "199 тыс.",
              "8,0%"
            ],
            [
              "Wraith King",
              "54,6%",
              "320 тыс.",
              "12,9%"
            ],
            [
              "Riki",
              "54,3%",
              "245 тыс.",
              "9,9%"
            ],
            [
              "Spectre",
              "54,0%",
              "209 тыс.",
              "8,4%"
            ],
            [
              "Dazzle",
              "53,8%",
              "214 тыс.",
              "8,6%"
            ],
            [
              "Shadow Shaman",
              "53,4%",
              "385 тыс.",
              "15,5%"
            ]
          ]
        }
      },
      {
        "title": "Варианты A и B для освоенной роли",
        "table": {
          "headers": [
            "Тир",
            "Герой",
            "Победы",
            "План выбора"
          ],
          "rows": [
            [
              "A",
              "Silencer",
              "52,9%",
              "Командный контроль, игра от своевременного ультимейта."
            ],
            [
              "A",
              "Sand King",
              "52,5%",
              "Инициация и урон по области."
            ],
            [
              "A",
              "Legion Commander",
              "52,2%",
              "Давление с оффлейна и командная поддержка Дуэль."
            ],
            [
              "A",
              "Crystal Maiden",
              "52,2%",
              "Контроль и помощь союзникам."
            ],
            [
              "A",
              "Sven",
              "51,5%",
              "Физический урон и фарм."
            ],
            [
              "B",
              "Juggernaut",
              "50,6%",
              "Знакомая сборка и гибкость действий керри."
            ]
          ]
        }
      },
      {
        "title": "Как выбрать героя на своей позиции",
        "paragraphs": [
          "На керри обратите внимание на Wraith King и Spectre, на сложной линии — на Abaddon и Sand King. Shadow Shaman и Crystal Maiden хорошо впишутся в роль поддержки. Meepo особенно силён в умелых руках, но управление несколькими копиями героя требует тренировки."
        ]
      },
      {
        "title": "Проверяйте драфт, а не только букву тира",
        "steps": [
          "При выборе керри проверьте, хватает ли уже вашей команде раннего темпа и контроля.",
          "Для поддержки оцените, чем будете помогать своему кору и начинать командные действия.",
          "Сравните данные отдельно для своего ранга на странице источника, если играете на конкретном уровне MMR.",
          "После обновления баланса проверьте изменения любимых героев; старый срез не заменяет новый."
        ]
      },
      {
        "title": "Как пользоваться статистикой",
        "paragraphs": [
          "Винрейт показывает долю побед в рейтинговых матчах. Сравнивайте героев своего ранга и подбирайте персонажа, который подходит вашей позиции и стилю игры."
        ]
      }
    ],
    "sources": [
      {
        "name": "Blunder — срез тир-листа 7.42, 23 декабря",
        "url": "https://blunder.gg/tier-list"
      },
      {
        "name": "Valve — официальное обновление 7.42a",
        "url": "https://www.dota2.com/newsentry/689774670193362169"
      }
    ]
  },
  {
    "id": "cs2-weapon-tier-list-economy",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Counter-Strike 2 (CS2): тир-лист оружия и закупок по экономике",
    "sub": "Что покупать в Премьер: основной закуп, ограниченный бюджет и экономический раунд. Цены в игровых долларах.",
    "time": 4,
    "intro": "Главное правило закупа в CS2 — играть от бюджета всей команды. S — основной выбор для полного закупа, A — выгодное оружие при меньшем бюджете, B — ситуативные покупки. Рейтинг редакции; цены сверены на 7 декабря 2026 года.",
    "sections": [
      {
        "title": "Основной закуп",
        "table": {
          "headers": [
            "Тир",
            "Игровой предмет",
            "Цена",
            "Условия"
          ],
          "rows": [
            [
              "S",
              "AK-47 (Террористы)",
              "$2 700",
              "Основная винтовка террористов."
            ],
            [
              "S",
              "M4A4 / M4A1-S (Спецназ)",
              "$2 900",
              "Выбор привычной винтовки за спецназ."
            ],
            [
              "S, по роли",
              "AWP",
              "$4 750",
              "Когда есть игрок на этой роли и остаток бюджета команды достаточен."
            ],
            [
              "A",
              "Галил AR (Террористы)",
              "$1 800",
              "Более доступный вариант, оставляющий средства под командный закуп."
            ],
            [
              "A",
              "Фамас (Спецназ)",
              "$1 950",
              "Бюджетный вариант для спецназа."
            ],
            [
              "A",
              "MAC-10 (Террористы) / MP9 (Спецназ)",
              "$1 050 / $1 250",
              "Дешёвый раунд, особенно против слабой экономики оппонента."
            ],
            [
              "B",
              "SSG 08",
              "$1 700",
              "Ситуативная покупка, требующая уверенного владения."
            ],
            [
              "B",
              "Дезерт Игл (Desert Eagle)",
              "$700",
              "Выручает при экономии, уступает основной винтовке."
            ]
          ]
        }
      },
      {
        "title": "Пример бюджета одного игрока",
        "table": {
          "headers": [
            "Условия",
            "Пример",
            "Итог"
          ],
          "rows": [
            [
              "Террористы: полный закуп",
              "AK-47 + броня со шлемом + дым + световая",
              "$4 200"
            ],
            [
              "Спецназ: полный закуп",
              "M4 + броня со шлемом + набор для разминирования + дым",
              "$4 600"
            ],
            [
              "Террористы: ограниченный",
              "Галил + броня + дым",
              "$2 750"
            ],
            [
              "Спецназ: ограниченный",
              "Фамас + броня",
              "$2 600"
            ]
          ]
        }
      },
      {
        "title": "Когда экономить",
        "paragraphs": [
          "Если четыре союзника не могут купить полноценный набор, одиночный дорогой закуп часто невыгоден. Сначала проверьте бюджет всей команды и план на следующий раунд. Экономический раунд может означать сохранение кредитов, а не обязательную покупку пистолета. Используйте игровое меню, чтобы прикинуть остаток средств."
        ]
      },
      {
        "title": "Почему AWP не является автоматическим выбором",
        "paragraphs": [
          "Она стоит существенно дороже основных винтовок. Если в результате покупка лишает команду средств на защиту и полезное снаряжение, выбирайте менее затратный план. Учитывайте, владеете ли вы этой игровой ролью и есть ли уже соответствующая покупка у союзника."
        ]
      },
      {
        "title": "Экономика команды",
        "paragraphs": [
          "Цены указаны для соревновательного режима и «Премьера». Сумма закупа зависит от сохранившейся экипировки: перед покупкой сверяйтесь с игровым меню."
        ]
      }
    ],
    "sources": [
      {
        "name": "Valve — Counter-Strike 2",
        "url": "https://www.counter-strike.net/cs2"
      },
      {
        "name": "MGame — экономика CS2, цены из игровых файлов 7 декабря",
        "url": "https://cs2.mgame.gg/guides/economy-guide"
      },
      {
        "name": "cs2.gs — игровые цены и характеристики",
        "url": "https://cs2.gs/weapons/"
      }
    ]
  },
  {
    "id": "swgoh-gac-5v5-tier-list-s86",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Star Wars: Galaxy of Heroes — тир-лист команд Великой арены 5×5, сезон 86",
    "sub": "Лучшие атакующие пятёрки и перспективные команды для развития аккаунта.",
    "time": 4,
    "intro": "Тир-лист атакующих отрядов Великой арены 5×5 на 86-й сезон. Четыре лидера категории S определены по рейтингу Эло в отчёте SWGOH.GG за декабрь 2026 года. Дополнительные составы A и B распределены по приоритету прокачки.",
    "sections": [
      {
        "title": "S — лидирующие атакующие составы в мета-отчёте",
        "table": {
          "headers": [
            "Команда (лидер + четыре героя)",
            "Эло",
            "Победы",
            "Бои"
          ],
          "rows": [
            [
              "The Stranger, Barriss Offee, Maul (Hate-Fueled), Starkiller, Visas Marr",
              "2315",
              "92,3%",
              "22,6 тыс."
            ],
            [
              "Ahsoka Tano, Ezra Bridger (Exile), General Syndulla, Huyang, Padawan Sabine Wren",
              "2285",
              "85,2%",
              "23,4 тыс."
            ],
            [
              "Supreme Leader Kylo Ren, Rey (Dark Side Vision), Sith Trooper, General Hux, Kylo Ren (Unmasked)",
              "2284",
              "89,7%",
              "86 тыс."
            ],
            [
              "Leia Organa, Admiral Raddus, Captain Drogan, Jyn Erso, R2-D2",
              "2271",
              "91,7%",
              "88 тыс."
            ]
          ]
        }
      },
      {
        "title": "Приоритеты развития вне верхушки рейтинга",
        "table": {
          "headers": [
            "Категория",
            "Состав",
            "Когда развивать"
          ],
          "rows": [
            [
              "A — следующий этап, при наличии лидера",
              "Lord Vader, CC-1119 Appo, Disguised Clone Trooper, CX-2, RC-1262 Scorch",
              "Если уже открыты ключевые персонажи, оценить оборонительное применение."
            ],
            [
              "A — готовая оборонительная связка",
              "Jabba the Hutt, Boba Fett, Boushh (Leia Organa), Krrsantan, Skiff Guard (Lando Calrissian)",
              "Для аккаунтов, уже близких к открытию галактической легенды."
            ],
            [
              "B — более ранняя цель",
              "Hera Syndulla, Captain Rex, Chopper, Kanan Jarrus, Sabine Wren",
              "Если не хватает дорогих легенд и нужна отдельная рабочая команда."
            ]
          ]
        }
      },
      {
        "title": "Почему выше — не обязательно выгоднее для аккаунта",
        "paragraphs": [
          "Лидеры рейтинга требуют больших вложений. Заканчивайте уже начатую галактическую легенду, прежде чем переключаться на новую команду. Jabba the Hutt особенно интересен для обороны: его пятёрка удержала позиции в 33% из 34,8 тыс. боёв в отчёте защиты SWGOH.GG."
        ]
      },
      {
        "title": "Как применять тир-лист",
        "steps": [
          "Перед раундом сопоставьте реликвии, скорость, моды, зеты и омикроны противника со своими.",
          "Проверьте текущий датакрон и конкретный контрпик, а не только имя лидера.",
          "Оставляйте редкие универсальные команды для наиболее трудных целей; более доступные отряды используйте там, где их хватает.",
          "Переход сезона к формату 3×3 потребует пересмотреть составы: нельзя переносить пятёрки на тройки простым удалением двух персонажей."
        ]
      },
      {
        "title": "Приоритеты на сезон",
        "paragraphs": [
          "Сочетайте сильный атакующий отряд с надёжной защитой. Для развития недорогой команды рекомендуем отдельный гайд по Phoenix."
        ]
      }
    ],
    "sources": [
      {
        "name": "SWGOH.GG — мета-отчёт GAC, сезон 86",
        "url": "https://swgoh.gg/gac/"
      },
      {
        "name": "SWGOH.GG — рейтинги атакующих пятёрок",
        "url": "https://swgoh.gg/tier-list/gac/"
      },
      {
        "name": "SWGOH.GG — популярные команды, Attack/Defense",
        "url": "https://swgoh.gg/gac/squads/"
      },
      {
        "name": "SWGOH.GG — Phoenix",
        "url": "https://swgoh.gg/factions/phoenix/"
      }
    ]
  },
  {
    "id": "deadlock-tier-list-december-2026",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Deadlock: тир-лист героев на декабрь 2026 — кто выигрывает чаще",
    "sub": "Статистика 44 героев в текущем срезе: лучшие результаты, популярность и альтернативы для разных задач.",
    "time": 4,
    "intro": "Graves, Seven и Paige — лидеры нашего декабрьского списка. В основе рейтинга — 613,2 тыс. матчей всех рангов по данным Lockdex с 20 по 23 декабря. Категории отражают силу героев в обычном режиме, отдельно от «Уличной потасовки».",
    "sections": [
      {
        "title": "S-тир: лидеры выборки",
        "table": {
          "headers": [
            "Герой",
            "Победы",
            "Выбор",
            "Матчи героя"
          ],
          "rows": [
            [
              "Graves",
              "56,5%",
              "40,3%",
              "247 тыс."
            ],
            [
              "Seven",
              "56,4%",
              "39,6%",
              "243 тыс."
            ],
            [
              "Paige",
              "56,2%",
              "31,8%",
              "195 тыс."
            ],
            [
              "Rat King",
              "55,8%",
              "35,8%",
              "220 тыс."
            ],
            [
              "Haze",
              "54,6%",
              "45,2%",
              "277 тыс."
            ],
            [
              "Baba",
              "53,8%",
              "8,4%",
              "51 тыс."
            ],
            [
              "Victor",
              "53,1%",
              "26,5%",
              "162 тыс."
            ]
          ]
        }
      },
      {
        "title": "A–D: альтернативы и сложные выборы",
        "table": {
          "headers": [
            "Тир источника",
            "Герой",
            "Победы",
            "Выбор"
          ],
          "rows": [
            [
              "A",
              "Lady Geist",
              "52,8%",
              "25,5%"
            ],
            [
              "A",
              "Dynamo",
              "52,6%",
              "29,1%"
            ],
            [
              "A",
              "Abrams",
              "51,8%",
              "33,7%"
            ],
            [
              "A",
              "Ivy",
              "51,3%",
              "19,5%"
            ],
            [
              "B",
              "Infernus",
              "49,5%",
              "35,7%"
            ],
            [
              "B",
              "Kelvin",
              "49,7%",
              "8,4%"
            ],
            [
              "C",
              "Shiv",
              "46,9%",
              "57,9%"
            ],
            [
              "C",
              "Bebop",
              "48,1%",
              "46,1%"
            ],
            [
              "D",
              "Pocket",
              "44,2%",
              "19,1%"
            ]
          ]
        }
      },
      {
        "title": "Выбор под команду",
        "paragraphs": [
          "Начните с Graves, Seven или Paige, если хотите освоить одного из лидеров патча. Для командного контроля подойдёт Dynamo, для игры на передней линии — Abrams. Infernus — отличный выбор для тех, кто любит длительное давление."
        ]
      },
      {
        "title": "Популярность не равна силе",
        "paragraphs": [
          "Shiv очень популярен: он появляется в 57,9% матчей, но выигрывает реже большинства лидеров списка. Оцените его задачи и свой опыт, прежде чем брать его в рейтинг."
        ]
      },
      {
        "title": "Как пользоваться срезом",
        "paragraphs": [
          "Для соло-игры держите двух-трёх освоенных героев, которые выполняют разные задачи. Сравните данные по собственному рангу и результатам после очередного обновления, а в повторе найдите одну систематическую ошибку. Deadlock активно меняется, поэтому этот материал отражает момент проверки, а не обещает неизменную мету."
        ]
      }
    ],
    "sources": [
      {
        "name": "Lockdex — тир-лист, 23 декабря, все ранги",
        "url": "https://lockdex.io/tier-list"
      },
      {
        "name": "Valve — Deadlock, официальная страница игры",
        "url": "https://store.steampowered.com/app/1422450/Deadlock/"
      }
    ]
  },
  {
    "id": "magic-chess-tier-list-season-8",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Magic Chess: Go Go — тир-лист составов и командиров сезона 8.1",
    "sub": "Лучшие составы и командиры восьмого сезона: Призраки, Титаны, Хвост Феи и альтернативы.",
    "time": 4,
    "intro": "В сезоне 8.1 рекомендуем прежде всего Призраков и Титанов: они дают сильный план на раннюю и позднюю игру. В рейтинге MGGA учитываем силу синергий, доступность ключевых фигур, экономику и возможности перехода к другим составам.",
    "sections": [
      {
        "title": "Рекомендуемые составы по ситуации",
        "table": {
          "headers": [
            "Тир / приоритет",
            "Синергия",
            "Основной герой",
            "Условие перехода"
          ],
          "rows": [
            [
              "S — сильный план при удачном старте",
              "Призраки (SPECTRE) ×6",
              "Valentina + Alpha",
              "Ранние двухзвёздочные Призраки и возможность подняться до дорогих фигур."
            ],
            [
              "S — гибкий план",
              "Титаны (Titan) ×6",
              "Pharsa или Bruno; Balmond позднее",
              "Есть ранние Титаны и соответствующие предметы."
            ],
            [
              "A — рабочая альтернатива",
              "Хвост Феи (Fairy Tail) ×6 + Маги",
              "Lucy, Natsu",
              "Доступны участники коллаборации и магические предметы."
            ],
            [
              "A — при доступе к дорогим героям",
              "Звездочёты (Stargazer) ×6 / Вестники рассвета (Dawnbringer)",
              "Eudora или Nana",
              "Подходящие ранние герои, достаточно экономики."
            ],
            [
              "A — альтернатива",
              "Мастера оружия (Weapon Master) + Маги эха (Echomancer)",
              "Thamuz",
              "Пришли подходящие фигуры и предметы для физического урона."
            ],
            [
              "B — только с подходящим командиром",
              "Ледяные всадники (Frostrider) с Popol and Kupa",
              "Popol",
              "Сначала проверить условия связки и расстановку."
            ]
          ]
        }
      },
      {
        "title": "Почему Призраки ценит ранние улучшения",
        "paragraphs": [
          "Призраки награждают за ранние улучшения фигур до двух звёзд: при шести Призраках двухзвёздочная Valentina открывает Альфу. Не расходуйте всё золото на обновление магазина, если необходимая фигура ещё слишком редка. Пользуйтесь преимуществом уже активной синергии."
        ]
      },
      {
        "title": "Как выбрать между Титанами и Хвост Феи",
        "paragraphs": [
          "Если на старте появились Grock и Helcurt, развивайте Титанов. Хвост Феи — хорошая магическая альтернатива с Lucy. Комбинированные составы лучше собирать при достаточном уровне и сильной экономике."
        ]
      },
      {
        "title": "Лучшие командиры",
        "table": {
          "headers": [
            "Тир источника (4 декабря)",
            "Примеры",
            "Комментарий"
          ],
          "rows": [
            [
              "S",
              "Alice, Fanny, Harley, Lukas",
              "Сильный выбор для ранга «Легенда» и выше."
            ],
            [
              "A",
              "Odette, Popol and Kupa, Nana, Chou",
              "Выбор под конкретный состав и условия навыка."
            ],
            [
              "B",
              "Angela, Gusion, Yu Zhong",
              "Не исключать при удачных предметах и знакомой стратегии."
            ]
          ]
        }
      },
      {
        "title": "Как читать рейтинг",
        "paragraphs": [
          "Командиров распределили по оценке mcggdb на 4 декабря. Suyou в сезоне 8.1 интересен отдельной механикой преобразования героя в предмет. Если соперники собирают тот же состав, выгоднее перейти на другие сильные фигуры. Главное — здоровье, экономика и сила команды."
        ]
      }
    ],
    "sources": [
      {
        "name": "MOONTON — Grand Magic Clash, сезон 8",
        "url": "https://en.moonton.com/news/401.html"
      },
      {
        "name": "Magic Chess — официальный обзор 8.1",
        "url": "https://www.youtube.com/watch?v=izoU_sh3WMc"
      },
      {
        "name": "mcggdb — рекомендованные составы сезона",
        "url": "https://www.mcggdb.com/s8/comps/"
      },
      {
        "name": "mcggdb — механика SPECTRE",
        "url": "https://www.mcggdb.com/s8/synergies/spectre/"
      },
      {
        "name": "mcggdb — оценка командиров от 4 декабря",
        "url": "https://www.mcggdb.com/commanders/"
      },
      {
        "name": "MCGG META — пример Frostrider",
        "url": "https://mcggmeta.com/en/builds/popol-kupa-frostrider-4433"
      }
    ]
  },
  {
    "id": "mlbb-tier-list-2238",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Mobile Legends: Bang Bang — тир-лист героев сезона 43, патч 2.2.38",
    "sub": "Примеры героев на Линия опыта, Лес, Центр, Линия золота и Роум: победы, баны и популярность в Мифическая слава.",
    "time": 4,
    "intro": "Masha, Bruno и Marcel выделяются в патче 2.2.38. Ниже наш список сильных героев для каждой позиции на основе семидневного среза Xenpai Kart в ранге «Мифическая слава» на 23 декабря.",
    "sections": [
      {
        "title": "SS-тир: примеры по пяти ролям",
        "table": {
          "headers": [
            "Роль",
            "Герой",
            "Победы",
            "Баны",
            "Выбор"
          ],
          "rows": [
            [
              "Линия опыта",
              "Masha",
              "59,42%",
              "57,23%",
              "0,58%"
            ],
            [
              "Линия опыта",
              "Aulus",
              "53,95%",
              "5,71%",
              "0,52%"
            ],
            [
              "Лес / линия опыта",
              "Freya",
              "53,16%",
              "20,33%",
              "1,34%"
            ],
            [
              "Лес",
              "Saber",
              "53,04%",
              "22,20%",
              "1,03%"
            ],
            [
              "Центр",
              "Valir",
              "53,26%",
              "6,37%",
              "1,31%"
            ],
            [
              "Центр",
              "Xavier",
              "52,63%",
              "3,72%",
              "2,43%"
            ],
            [
              "Центр",
              "Eudora",
              "50,87%",
              "29,95%",
              "1,60%"
            ],
            [
              "Линия золота",
              "Bruno",
              "55,33%",
              "2,03%",
              "1,29%"
            ],
            [
              "Линия золота",
              "Obsidia",
              "52,74%",
              "65,71%",
              "2,07%"
            ],
            [
              "Роум",
              "Marcel",
              "56,75%",
              "66,38%",
              "0,32%"
            ],
            [
              "Роум",
              "Floryn",
              "54,38%",
              "17,46%",
              "1,27%"
            ],
            [
              "Роум",
              "Belerick",
              "50,98%",
              "56,66%",
              "1,53%"
            ]
          ]
        }
      },
      {
        "title": "S–B: дополнительные и ситуативные варианты",
        "table": {
          "headers": [
            "Тир источника",
            "Роль",
            "Герой",
            "Победы",
            "Выбор"
          ],
          "rows": [
            [
              "S",
              "Линия золота",
              "Irithel",
              "53,55%",
              "0,47%"
            ],
            [
              "S",
              "Центр",
              "Lunox",
              "51,91%",
              "0,88%"
            ],
            [
              "S",
              "Роум",
              "Minotaur",
              "54,19%",
              "1,13%"
            ],
            [
              "S",
              "Лес / линия опыта",
              "Lukas",
              "51,91%",
              "0,69%"
            ],
            [
              "A",
              "Центр",
              "Cecilion",
              "50,74%",
              "0,68%"
            ],
            [
              "A",
              "Лес",
              "Ling",
              "51,00%",
              "0,94%"
            ],
            [
              "A",
              "Линия золота",
              "Melissa",
              "52,08%",
              "0,34%"
            ],
            [
              "A",
              "Роум",
              "Angela",
              "49,73%",
              "1,94%"
            ],
            [
              "B",
              "Линия опыта",
              "Thamuz",
              "48,73%",
              "0,54%"
            ],
            [
              "B",
              "Центр",
              "Vexana",
              "48,73%",
              "0,95%"
            ],
            [
              "B",
              "Линия золота",
              "Beatrix",
              "49,84%",
              "0,84%"
            ],
            [
              "B",
              "Роум",
              "Tigreal",
              "45,67%",
              "1,73%"
            ]
          ]
        }
      },
      {
        "title": "Что брать в разных ролях",
        "paragraphs": [
          "На линии опыта советуем Машу, если она доступна. На линии золота Bruno запрещают намного реже, чем Обсидию. В центре хороши Valir и Xavier; в роуме Floryn обеспечивает поддержку, а Belerick — контроль и крепкую переднюю линию."
        ]
      },
      {
        "title": "А что с Dori и банами",
        "paragraphs": [
          "Hirara возглавляет список запретов с 82,23%. Dori — интересный новый маг с контролем пространства; для неё у нас есть отдельная сборка и описание навыков."
        ]
      },
      {
        "title": "Как собрать личный пул",
        "steps": [
          "Выберите двух героев на основной роли, желательно с разной зависимостью от состава союзников.",
          "Добавьте одного героя для запасной позиции, которого не запрещают слишком часто.",
          "Сравнивайте данные своего ранга, если играете в Эпик, Легенда или Мифик: высокоранговые решения не всегда работают без координации.",
          "После патча пересмотрите выбранных героев, особенно тех, чьи навыки или предметы изменились."
        ]
      },
      {
        "title": "Кого добавить в запас",
        "paragraphs": [
          "Категории взяты из рейтинга Xenpai Kart. В личном наборе держите героев с хорошим процентом побед и невысокой частотой запретов. Так вы чаще сможете играть на любимой позиции."
        ]
      }
    ],
    "sources": [
      {
        "name": "Xenpai Kart — статистика героев Mythical Glory, 23 декабря",
        "url": "https://www.xenpaikart.in/mlbb-stats"
      },
      {
        "name": "Liquipedia — обновление 2.2.38 от 16 декабря",
        "url": "https://liquipedia.net/mobilelegends/Patch_2.2.38"
      }
    ]
  },
  {
    "id": "lol-tier-list-2624",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "League of Legends (LoL): тир-лист чемпионов патча 26.24 по пяти ролям",
    "sub": "Кого выбирать на топе, в лесу, на миде, позиции Стрелок и поддержки — статистика Изумруд и выше с числом матчей.",
    "time": 4,
    "intro": "Для рейтинга патча 26.24 мы выделяем сильных чемпионов на всех пяти позициях. Основа — 244 756 одиночных и парных матчей ранга «Изумруд» и выше по данным LOLValue на 23 декабря 2026 года. Категории S+ и S сохранены из таблицы источника.",
    "sections": [
      {
        "title": "Топ и лес",
        "table": {
          "headers": [
            "Роль",
            "Тир",
            "Чемпион",
            "Победы",
            "Игр"
          ],
          "rows": [
            [
              "Верхняя линия",
              "S+",
              "Quinn",
              "54,7%",
              "2 390"
            ],
            [
              "Верхняя линия",
              "S",
              "Malphite",
              "51,5%",
              "17 652"
            ],
            [
              "Верхняя линия",
              "S",
              "Fiora",
              "51,7%",
              "11 914"
            ],
            [
              "Лес",
              "S+",
              "Sion",
              "53,4%",
              "13 716"
            ],
            [
              "Лес",
              "S",
              "Lillia",
              "52,4%",
              "11 556"
            ],
            [
              "Лес",
              "S",
              "Bel'Veth",
              "52,7%",
              "7 795"
            ]
          ]
        }
      },
      {
        "title": "Центральная линия и нижняя линия (Стрелок)",
        "table": {
          "headers": [
            "Роль",
            "Тир",
            "Чемпион",
            "Победы",
            "Игр"
          ],
          "rows": [
            [
              "Центр",
              "S+",
              "Gwen",
              "55,3%",
              "1 609"
            ],
            [
              "Центр",
              "S",
              "Annie",
              "53,0%",
              "7 255"
            ],
            [
              "Центр",
              "S",
              "Kayle",
              "54,6%",
              "1 594"
            ],
            [
              "Стрелок",
              "S+",
              "Kog'Maw",
              "53,9%",
              "6 438"
            ],
            [
              "Стрелок",
              "S",
              "Yasuo",
              "52,0%",
              "5 391"
            ],
            [
              "Стрелок",
              "S",
              "Veigar",
              "53,5%",
              "2 483"
            ]
          ]
        }
      },
      {
        "title": "Поддержка",
        "table": {
          "headers": [
            "Тир",
            "Чемпион",
            "Победы",
            "Игр"
          ],
          "rows": [
            [
              "S+",
              "Taric",
              "54,3%",
              "3 179"
            ],
            [
              "S",
              "Thresh",
              "51,6%",
              "32 473"
            ],
            [
              "S",
              "Alistar",
              "51,6%",
              "17 611"
            ],
            [
              "S",
              "Rell",
              "52,0%",
              "10 502"
            ]
          ]
        }
      },
      {
        "title": "Как учесть роль и размер выборки",
        "paragraphs": [
          "Quinn и Gwen выделяются высокой долей побед, а у Malphite и Annie заметно больше сыгранных матчей. На нижней линии можно рассмотреть Veigar, если команде не хватает магического урона. Kog'Maw особенно нуждается в грамотном позиционировании и поддержке."
        ]
      },
      {
        "title": "Какие чемпионы удобны для старта",
        "paragraphs": [
          "Если вы уверенно играете Garen, не меняйте его только из-за места в рейтинге. Malphite и Annie хороши для начала освоения своих позиций. Taric защищает союзников в затяжной драке, а Thresh помогает начинать атаки и спасать партнёров."
        ]
      },
      {
        "title": "Выбирайте под свой ранг",
        "paragraphs": [
          "Для игроков ниже Изумруда приоритет — простота освоения и стабильность. Следите за изменениями баланса Riot и освойте двух чемпионов на основной позиции."
        ]
      }
    ],
    "sources": [
      {
        "name": "LOLValue — тир-лист 26.24, Emerald+, 23 декабря",
        "url": "https://lolvalue.com/lol-tier-list"
      },
      {
        "name": "Riot Games — обновление 26.24",
        "url": "https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-24-notes/"
      }
    ]
  },
  {
    "id": "dota2-juggernaut-carry-742",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Dota 2: сборка для Juggernaut на керри в патче 7.42",
    "sub": "Предметы на Juggernaut, варианты развития после Боевой топор (Battle Fury), прокачка и план игры на первой позиции.",
    "time": 4,
    "intro": "Juggernaut — отличный герой для освоения керри. В патче 7.42 на спокойной линии рекомендуем Боевой топор, чтобы ускорить фарм. В матчах из выборки Blunder он часто появляется на 15–16-й минуте.",
    "sections": [
      {
        "title": "Что покупать",
        "table": {
          "headers": [
            "Этап",
            "Предметы",
            "Зачем"
          ],
          "rows": [
            [
              "Линия",
              "Топорик (Quelling Blade), Танго, Волшебная палочка (Magic Stick) по ситуации",
              "Добивания, восстановление и ресурсы против частых заклинаний."
            ],
            [
              "Первые покупки",
              "Повязка призрака (Wraith Band), Волшебный жезл (Magic Wand), Сапоги силы (Power Treads) или Фазовые сапоги (Phase Boots)",
              "Статы и мобильность: выбирайте ботинки под условия линии."
            ],
            [
              "Ускорение фарма",
              "Боевой топор (Battle Fury)",
              "Быстрее разбирать волны и лесные лагеря, если есть пространство."
            ],
            [
              "Средняя игра",
              "Яша → Манта",
              "Мобильность, дополнительное давление на линии, снятие подходящих эффектов."
            ],
            [
              "Ситуационно",
              "Кинжал скачка (Blink Dagger), Посох чёрного короля (Black King Bar), Бабочка",
              "Вход в бой, защита от подходящего контроля или усиление атак."
            ]
          ]
        }
      },
      {
        "title": "Два плана вместо одной жёсткой сборки",
        "paragraphs": [
          "Если линия спокойная, берите Боевой топор (Battle Fury), забирайте волны и ближайшие лагеря. Если противник навязывает ранние драки, рассмотрите Молнии (Maelstrom) для более быстрого выхода в бой.",
          "Манта помогает снять подходящие эффекты; Посох чёрного короля защищает от части контроля. Кинжал скачка пригодится, если нужно добраться до приоритетной цели."
        ]
      },
      {
        "title": "Порядок прокачки способностей",
        "paragraphs": [
          "В начале развивайте Вращение клинка (Blade Fury), при необходимости возьмите очко в Лечебный тотем (Healing Ward). Затем улучшайте Танец клинка (Blade Dance) и берите Удары во все стороны (Omnislash), когда они доступны. Во время вращения избегайте опасных физических атак."
        ]
      },
      {
        "title": "Как реализовать преимущество",
        "steps": [
          "До первого большого предмета ищите безопасные волны; не отдавайте жизнь ради одного лагеря.",
          "Во время Удары во все стороны (Omnislash) учитывайте, что близкие крипы и другие враги могут перехватывать прыжки. Ищите момент, когда цель изолирована.",
          "Ставьте Лечебный тотем (Healing Ward) так, чтобы союзники получали лечение, а противник не мог сразу уничтожить тотем.",
          "После победы в драке переходите к башне или другой командной цели."
        ]
      },
      {
        "title": "Проверка результата",
        "paragraphs": [
          "После трёх матчей сравните время покупки первого большого предмета, количество смертей до него и вклад в уничтожение башен. Так проще понять, где теряется темп."
        ]
      }
    ],
    "sources": [
      {
        "name": "Valve — Juggernaut, способности",
        "url": "https://www.dota2.com/hero/juggernaut"
      },
      {
        "name": "Valve — обновление 7.42",
        "url": "https://www.dota2.com/newsentry/689773669992367212?l=latam"
      },
      {
        "name": "Blunder — покупки Juggernaut, патч 7.42",
        "url": "https://blunder.gg/heroes/juggernaut/build"
      }
    ]
  },
  {
    "id": "cs2-fps-latency-settings",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Counter-Strike 2 (CS2): настройки FPS, чувствительности и задержки",
    "sub": "Практический порядок настройки графики, монитора и мыши без сомнительных оптимизаторов и универсальных обещаний FPS.",
    "time": 4,
    "intro": "Для CS2 важнее устойчивые кадры и предсказуемое управление, чем максимальный FPS на пустой карте. Ниже — стартовый профиль для самостоятельного сравнения. Он не требует правки системного реестра, выключения защиты Windows или скачивания чужих конфигов.",
    "sections": [
      {
        "title": "Стартовый профиль для сравнения",
        "table": {
          "headers": [
            "Настройка",
            "С чего начать",
            "Что проверить"
          ],
          "rows": [
            [
              "Разрешение",
              "Родное разрешение монитора; затем сравнить 4:3 при желании",
              "Читаемость дальних целей и плавность."
            ],
            [
              "Частота монитора",
              "Максимальная штатная частота, доступная в Windows и игре",
              "Не остались ли на 60 Гц по умолчанию."
            ],
            [
              "MSAA",
              "2x либо выключено для сравнения",
              "Мерцание контуров и загрузка видеокарты."
            ],
            [
              "Тени",
              "Не отключать вслепую: сначала сравнить настройки на карте",
              "Видимость игровых теней и стабильность FPS."
            ],
            [
              "NVIDIA Reflex",
              "Включено при наличии поддерживаемой видеокарты",
              "Отклик мыши и стабильность кадров."
            ],
            [
              "Лимит FPS",
              "Сравнить без ограничения и с устойчивым пределом",
              "Подёргивания, нагрев и ощущение задержки."
            ]
          ]
        }
      },
      {
        "title": "Чувствительность: отталкивайтесь от eDPI",
        "paragraphs": [
          "Умножьте DPI мыши на чувствительность в CS2. Например, 800 × 1,0 = 800 eDPI, а 400 × 2,0 — тоже 800. Это полезная отправная точка, а не норма для всех. При одинаковом eDPI проверьте, что настройки устройства не меняются автоматически.",
          "Выберите такое значение, при котором комфортно разворачиваться и точно доводить прицел на небольшое расстояние. Тестируйте несколько дней, не меняя чувствительность после каждого проигранного матча."
        ]
      },
      {
        "title": "Как сравнивать производительность",
        "steps": [
          "Зайдите на одну и ту же карту или повторяемую тренировочную сцену. Используйте одинаковые настройки и похожее движение в каждом замере.",
          "Запишите средний FPS и просадки; если инструмент показывает время кадра и 1% low, фиксируйте и их. Измерьте не менее двух повторов.",
          "Меняйте один параметр за раз. Если после понижения разрешения FPS почти не растёт, не считайте, что виновата видеокарта: ограничение может быть связано с процессором или другой частью системы.",
          "Оставьте вариант, который стабильно работает и не ухудшает видимость соперников."
        ]
      },
      {
        "title": "Что делать при резких рывках",
        "paragraphs": [
          "Отдельно проверьте сетевые показатели и время кадра. Высокий пинг или потери пакетов не исправляются снижением разрешения. Если рывки связаны с кадрами, проверьте температуру, фоновые процессы, официальные обновления драйвера и свободное место. Reflex снижает часть задержки на совместимых системах, но не устраняет все причины."
        ]
      },
      {
        "title": "Контрольная тренировка",
        "paragraphs": [
          "В конце выполните одну короткую сессию по остановке и точным одиночным выстрелам, затем матч с привычными настройками. Сохраните старый профиль, чтобы откатить неудачные изменения. Не устанавливайте неизвестные оптимизаторы."
        ]
      }
    ],
    "sources": [
      {
        "name": "Valve — Counter-Strike 2",
        "url": "https://www.counter-strike.net/cs2"
      },
      {
        "name": "NVIDIA — поддержка Reflex в Counter-Strike 2",
        "url": "https://www.nvidia.com/en-us/geforce/news/gfecnt/20239/counter-strike-2-released-featuring-nvidia-reflex/"
      }
    ]
  },
  {
    "id": "swgoh-phoenix-captain-rex",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Star Wars: Galaxy of Heroes — команда Phoenix с Captain Rex",
    "sub": "Кого поставить в отряд из пяти героев, какие моды дать Captain Rex и как развивать Phoenix для Великой арены.",
    "time": 4,
    "intro": "Phoenix с Captain Rex — отличный вариант для развития уже знакомой фракции. Не путайте его с персонажем CT-7567 \"Rex\". В отчёте SWGOH.GG команда выиграла 77,1% из 3359 атак на Великой арене 5×5.",
    "sections": [
      {
        "title": "Пятёрка Phoenix",
        "table": {
          "headers": [
            "Персонаж",
            "Назначение",
            "На что обратить внимание"
          ],
          "rows": [
            [
              "Hera Syndulla",
              "Лидер",
              "Её лидерская способность связывает уникальные эффекты команды."
            ],
            [
              "Captain Rex",
              "Ключевой атакующий",
              "Быстрые ходы, дополнительные атаки и взаимодействие с особыми способностями Phoenix."
            ],
            [
              "Chopper",
              "Поддержка",
              "Снятие усилений, командные эффекты и провокация по ситуации."
            ],
            [
              "Kanan Jarrus",
              "Танк",
              "Защита команды и выживаемость."
            ],
            [
              "Sabine Wren",
              "Атакующий",
              "Урон и давление на противника."
            ]
          ]
        }
      },
      {
        "title": "Приоритет вложений",
        "paragraphs": [
          "Сначала доведите до рабочего уровня всех пяти, иначе персонаж с самым слабым снаряжением станет лёгкой целью. Затем ускоряйте Captain Rex и повышайте живучесть танка. Уникальная способность Captain Rex особенно важна для синергии Phoenix: перед дорогими улучшениями прочитайте условия каждого уровня и режим, в котором действует омикрон. Не расходуйте омикроны исключительно ради боёв с ИИ."
        ]
      },
      {
        "title": "Моды: стартовая схема",
        "table": {
          "headers": [
            "Кому",
            "Приоритет"
          ],
          "rows": [
            [
              "Captain Rex",
              "Набор скорости + здоровья; стрелка на скорость, вторичные скорость и эффективность."
            ],
            [
              "Hera Syndulla",
              "Скорость и здоровье, чтобы чаще помогать команде и переживать атаки."
            ],
            [
              "Chopper",
              "Скорость, здоровье или защита по доступным модам."
            ],
            [
              "Kanan Jarrus",
              "Здоровье, защита, устойчивость к эффектам; не отдавайте лучшие моды скорости в ущерб Captain Rex."
            ],
            [
              "Sabine Wren",
              "Урон и скорость; проверьте, хватает ли выживаемости."
            ]
          ]
        }
      },
      {
        "title": "Как атаковать на Великой арене",
        "paragraphs": [
          "Выберите отряд соперника, которому можете помешать развитием последовательности ходов и дополнительными атаками. Не пытайтесь пробить любую команду с большим превосходством по реликвиям. Если противник накладывает эффекты, блокирующие дополнительные атаки, проверьте реальные взаимодействия комплектов способностей и временных датакронов."
        ]
      },
      {
        "title": "Атака или защита",
        "paragraphs": [
          "Phoenix лучше оставить для атак: в отчёте SWGOH.GG эта пятёрка удержала лишь 10,4% оборонительных боёв. Подбирайте противников без существенного превосходства по реликвиям и записывайте удачные контрсоставы."
        ]
      }
    ],
    "sources": [
      {
        "name": "SWGOH.GG — Phoenix, команды и статистика",
        "url": "https://swgoh.gg/factions/phoenix/"
      },
      {
        "name": "SWGOH.GG — Captain Rex, описание комплекта",
        "url": "https://swgoh.gg/units/captain-rex/"
      },
      {
        "name": "SWGOH.GG — данные модов Captain Rex",
        "url": "https://swgoh.gg/units/captain-rex/data/mods/"
      },
      {
        "name": "SWGOH.GG — анонс способностей Captain Rex",
        "url": "https://swgoh.gg/news/kit-reveal-captain-rex/"
      }
    ]
  },
  {
    "id": "deadlock-infernus-build",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Deadlock: билд для Infernus через горение и спиритический урон",
    "sub": "С чего начать закуп Infernus, зачем поддерживать Тление и как адаптировать предметы к контролю соперников.",
    "time": 4,
    "intro": "Infernus раскрывается в долгих перестрелках за счёт Тления. Наша сборка помогает быстро накопить горение, продлить его и выжить, пока эффект наносит урон. В основе — подборка MetaBot за 12–19 декабря 2026 года.",
    "sections": [
      {
        "title": "Пример сборки по этапам",
        "table": {
          "headers": [
            "Этап",
            "Предметы",
            "Задача"
          ],
          "rows": [
            [
              "Начало",
              "Добавочный спиритизм, Спешная стрельба, Увеличенный магазин",
              "Усилить спиритический урон и обеспечить достаточную серию попаданий."
            ],
            [
              "Середина",
              "Улучшенный спиритизм, Спиритическая кража здоровья (Spirit Lifesteal), Гигантский магазин (Titanic Magazine)",
              "Развить профильный урон, восстановление и продолжительность стрельбы."
            ],
            [
              "Продолжение",
              "Увеличитель длительности → Превосходная длительность, Токсичные пули (Toxic Bullets)",
              "Дольше поддерживать эффекты и давить на выживаемость врага."
            ],
            [
              "Поздняя игра",
              "Спешные заряды, Растущее воздействие, Безграничный спиритизм",
              "Усилить устойчивое давление в длинной драке."
            ]
          ]
        }
      },
      {
        "title": "Приоритет способностей",
        "paragraphs": [
          "Тление накапливается при попаданиях из оружия. Новые попадания продлевают горение, а способности обновляют его длительность. В первую очередь рекомендуем полностью развивать Тление, затем — Пламенный рывок. Продолжайте стрельбу, пока сохраняете безопасную позицию."
        ]
      },
      {
        "title": "План на линию и середину матча",
        "steps": [
          "Сначала получайте души и следите за ресурсами, не бегите через всю линию ради одного врага.",
          "Когда противник оказывается под огнём, держите подходящую дистанцию. Удалённые попадания хуже накапливают Тление из-за падения урона.",
          "Используйте Пламенный рывок для выгодной смены позиции и давления, не расходуйте его без плана отхода.",
          "Закупайте предметы под ближайшую задачу. Если вас регулярно выводят из боя контролем до срабатывания горения, ранняя защитная покупка может быть важнее накопления урона."
        ]
      },
      {
        "title": "Как менять билд",
        "paragraphs": [
          "Токсичные пули полезны против героев с сильным восстановлением здоровья. Если вам мешают снимаемые ослабления, купите Развеивание магии. Подбирайте покупки под главную проблему последней драки."
        ]
      },
      {
        "title": "Что смотреть в повторе",
        "paragraphs": [
          "Проверьте, сколько времени удалось поддерживать горение, сколько душ потеряно из-за рискованных выходов и как часто смерть происходила с доступным способом отхода. Deadlock остаётся активно меняющейся игрой; проверяйте описание и дерево улучшений предметов в клиенте."
        ]
      }
    ],
    "sources": [
      {
        "name": "Valve — Deadlock, страница игры",
        "url": "https://store.steampowered.com/app/1422450/Deadlock/"
      },
      {
        "name": "Deadlock Wiki — Infernus, механика Afterburn",
        "url": "https://deadlock.wiki/Infernus"
      },
      {
        "name": "MetaBot — сборки Infernus, данные 12–19 декабря",
        "url": "https://metabot.gg/en/deadlock/hero/infernus/builds"
      }
    ]
  },
  {
    "id": "magic-chess-titan-season-8",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Magic Chess: Go Go — сборка Титанов в 8-м сезоне",
    "sub": "Как собрать Титаны 2/4/6, выбрать носителя меха, распределить предметы и не потратить всё золото на обновление магазина.",
    "time": 4,
    "intro": "В восьмом сезоне рекомендуем Титанов для устойчивой и сильной команды. На специальной клетке один герой становится усиленным мехом, а павшие союзные Титаны передают ему свои эффекты. Состав и цены — по базе mcggdb за декабрь 2026 года.",
    "sections": [
      {
        "title": "Шесть Титанов сезона",
        "table": {
          "headers": [
            "Герой",
            "Цена в золоте",
            "Место в плане"
          ],
          "rows": [
            [
              "Grock",
              "1",
              "Доступный ранний персонаж, кандидат на передний ряд."
            ],
            [
              "Helcurt",
              "2",
              "Дешёвый второй Титан для запуска синергии."
            ],
            [
              "Bruno",
              "3",
              "Кандидат на основной физический урон."
            ],
            [
              "Argus",
              "4",
              "Усиление передней линии."
            ],
            [
              "Pharsa",
              "4",
              "Вариант основного магического урона."
            ],
            [
              "Balmond",
              "5",
              "Поздний герой для естественного порога шести."
            ]
          ]
        }
      },
      {
        "title": "Как развивать доску",
        "steps": [
          "В начале выставьте двух доступных Титанов и поставьте выбранного героя на платформу меха. Если магазин предлагает другие сильные двухзвёздочные связки, не отказывайтесь от них лишь ради таблички Титаны.",
          "В середине стремитесь к четырём Титанам, но не жертвуйте выживаемостью всей команды. Поднимайте уровень, когда экономика позволяет найти дорогих героев.",
          "Выберите главного носителя предметов: Bruno при подходящем физическом снаряжении, Pharsa при магическом. Сравните их фактическую эффективность и расположение платформы в бою.",
          "Достигайте шести Титанов, если удаётся получить Balmond и сохранить боеспособную команду. Порог десяти требует дополнительных возможностей увеличить счётчик фракции; не планируйте его как гарантированный."
        ]
      },
      {
        "title": "Расположение и предметы",
        "paragraphs": [
          "Защищайте носителя урона от быстрых атак по заднему ряду, а более стойких героев ставьте ближе к передней линии. Выбор героя на платформу зависит от его звёзд, предметов и текущих эффектов синергии. Не переставляйте меха автоматически на самого дорогого персонажа.",
          "Сначала соберите полноценные предметы одной основной цели. Если урон уже достаточен, вкладывайте следующие компоненты в выживаемость фронта. Читайте актуальные описания предметов вместо переноса сборок из обычной Mobile Legends."
        ]
      },
      {
        "title": "Когда менять стратегию",
        "paragraphs": [
          "Если несколько игроков активно покупают Титанов, не обязательно конкурировать за одну и ту же трёхзвёздочную фигуру. При низком запасе здоровья улучшайте текущий состав, а не сохраняйте золото ради идеального позднего состава. Если пришли сильные герои другой синергии, переход может оказаться выгоднее."
        ]
      },
      {
        "title": "Сезон и командиры",
        "paragraphs": [
          "Suyou в обновлении 8.1 превращает героя в снаряжение, добавляющее ролевую синергию. Учитывайте доступные усиления командира при выборе состава и проверяйте, какие пороги синергий можно активировать."
        ]
      }
    ],
    "sources": [
      {
        "name": "MOONTON — Grand Magic Clash, сезон 8",
        "url": "https://en.moonton.com/news/401.html"
      },
      {
        "name": "mcggdb — Titan, герои и пороги синергии",
        "url": "https://www.mcggdb.com/s8/synergies/titan/"
      },
      {
        "name": "Magic Chess: Go Go — официальный обзор 8.1",
        "url": "https://www.youtube.com/watch?v=izoU_sh3WMc"
      }
    ]
  },
  {
    "id": "mlbb-dori-build-2238",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Mobile Legends: Bang Bang — гайд и сборка для Dori в патче 2.2.38",
    "sub": "Как играть на новом маге Dori на центральной линии: комбинации, эмблема, предметы и защита от врыва.",
    "time": 4,
    "intro": "Dori — маг с контролем пространства, которого стоит освоить в патче 2.2.38. Попадайте способностями по одной цели, накладывайте метки и меняйте позицию между применениями. Эта сборка помогает стабильно наносить урон и выживать против убийц.",
    "sections": [
      {
        "title": "Способности",
        "table": {
          "headers": [
            "Умение",
            "Как пользоваться"
          ],
          "rows": [
            [
              "Пассивное — Весёлая метка (Merry Mark)",
              "Попадание ставит метку, следующая способность по цели даёт дополнительный урон. Применение навыков помогает двигаться быстрее."
            ],
            [
              "1 — Робкая храбрость (Timid Courage)",
              "Отталкивание близких врагов и щит. Держите для защиты от врыва."
            ],
            [
              "2 — Вращение знамени (Banner Twirl)",
              "Урон кольцом и замедление. Основной инструмент давления и зачистки волн."
            ],
            [
              "3 — Звёздный парад (Starlit Parade)",
              "Урон и оглушение в большом кольце. Старайтесь попасть после замедления или контроля союзника."
            ]
          ]
        }
      },
      {
        "title": "Сборка на стабильный урон",
        "table": {
          "headers": [
            "Порядок",
            "Предмет",
            "Задача"
          ],
          "rows": [
            [
              "1",
              "Магические сапоги",
              "Чаще применять способности."
            ],
            [
              "2",
              "Зачарованный талисман",
              "Поддерживать ману и сокращать перезарядки."
            ],
            [
              "3",
              "Жезл молний",
              "Усилить урон в командных боях."
            ],
            [
              "4",
              "Кровавые крылья",
              "Добавить ресурс для выживания."
            ],
            [
              "5",
              "Священный кристалл",
              "Усилить магический урон."
            ],
            [
              "6",
              "Божественный меч",
              "Сохранить эффективность против магической защиты."
            ]
          ]
        }
      },
      {
        "title": "Эмблема и боевое заклинание",
        "paragraphs": [
          "Берите эмблему мага с талантами «Азарт» (Thrill), «Охотник за скидками» (Bargain Hunter) и «Смертельное воспламенение» (Lethal Ignition). При нехватке маны попробуйте «Нечистую ярость» (Impure Rage). Из боевых заклинаний советуем Вспышку для безопасной позиции или Огненный выстрел для добивания на расстоянии."
        ]
      },
      {
        "title": "Комбинация на линии",
        "steps": [
          "Примените второе умение так, чтобы попасть кольцом и наложить метку.",
          "Переместитесь на нужную дистанцию и используйте ультимейт для контроля и повторного попадания.",
          "При возможности снова примените второе умение. Первое оставьте на случай приближения убийцы.",
          "Перед дракой за объект очистите волну и идите с союзниками, а не через тёмную часть карты в одиночку."
        ]
      },
      {
        "title": "Когда заменять предметы",
        "paragraphs": [
          "Если соперники активно лечатся, купите Пылающий жезл раньше. Против магической защиты ускорьте покупку Божественного меча. Если убийца успевает устранить Dori до второго применения умения, Зимняя корона полезнее дополнительного урона."
        ]
      }
    ],
    "sources": [
      {
        "name": "MOONTON — новости Mobile Legends",
        "url": "https://www.mobilelegends.com/news/articleldetail?newsid=3774759"
      },
      {
        "name": "Liquipedia — текст обновления 2.2.38",
        "url": "https://liquipedia.net/mobilelegends/Patch_2.2.38"
      },
      {
        "name": "Bo3 — руководство по Dori, предметы и таланты",
        "url": "https://bo3.gg/es/mlbb/articles/mlbb-dori-guide"
      }
    ]
  },
  {
    "id": "lol-garen-top-build-2624",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "League of Legends (LoL): сборка для Garen на верхней линии в патче 26.24",
    "sub": "Предметы, руны, приоритет умений и план коротких разменов Garen на верхней линии.",
    "time": 4,
    "intro": "Garen — отличный выбор для освоения верхней линии: короткие размены, восстановление здоровья и контроль волн миньонов. На патче 26.24 по данным MetaBot он выиграл 50,6% из 29 386 игр в ранге «Изумруд» и выше.",
    "sections": [
      {
        "title": "Стандартный маршрут закупа",
        "table": {
          "headers": [
            "Этап",
            "Предметы",
            "Назначение"
          ],
          "rows": [
            [
              "Начало",
              "Щит Дорана + Зелье здоровья",
              "Устойчивость на линии, особенно против регулярного харасса."
            ],
            [
              "Первый большой предмет",
              "Костолом",
              "Урон и помощь с удержанием цели."
            ],
            [
              "Обувь",
              "Наголенники берсерка",
              "Скорость атак; проверяйте защитные альтернативы против тяжёлой линии."
            ],
            [
              "Следующий предмет",
              "Призрачный Танцор",
              "Усиление атак и мобильности."
            ],
            [
              "Ситуационно",
              "Глашатай смерти",
              "Пробивание брони и противодействие восстановлению здоровья."
            ],
            [
              "Защита",
              "Броня мертвеца или Сила природы",
              "Выбрать под преобладающий урон и необходимость сближаться."
            ]
          ]
        }
      },
      {
        "title": "Руны и заклинания",
        "paragraphs": [
          "Основная ветка — «Колдовство»: Натиск бури (Stormraider’s Surge), Мастер Аксиом, Быстрота, Надвигающаяся буря. Дополнительная ветка — «Храбрость»: Второе дыхание и Разрастание. Рекомендуем Скачок и Воспламенение для давления на линии. Телепорт помогает быстрее вернуться к волне и подключиться к союзникам."
        ]
      },
      {
        "title": "Как прокачивать способности",
        "paragraphs": [
          "В первую очередь улучшайте «Вердикт» (E), затем «Решающий удар» (Q) и «Храбрость» (W). «Демасийское правосудие» (R) берите при возможности. После короткого размена отойдите и дайте пассивной способности восстановить здоровье."
        ]
      },
      {
        "title": "План на верхней линии",
        "steps": [
          "Оцените, кто сильнее в длительном размене. Не врывайтесь в большую волну вражеских миньонов.",
          "Для короткого размена сблизьтесь через «Решающий удар» (Q), нанесите урон «Вердиктом» (E), а «Храбрость» (W) используйте при ответном уроне или контроле.",
          "После размена отойдите, восстановите здоровье и вернитесь к миньонам.",
          "«Демасийское правосудие» (R) используйте для добивания, когда хватает урона."
        ]
      },
      {
        "title": "После линии",
        "paragraphs": [
          "Если Garen выигрывает дуэли, давите боковую линию, но заранее проверьте карту и нейтральные цели. Если драка команды важнее, подготовьте волну и присоединитесь. Не копируйте предметы без оценки матчапа: против сильного магического урона защита может быть нужна до третьего атакующего предмета. При новом патче проверьте баланс и доступность рун."
        ]
      }
    ],
    "sources": [
      {
        "name": "Riot Games — патч 26.24",
        "url": "https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-24-notes/"
      },
      {
        "name": "Riot Games — Garen, способности",
        "url": "https://www.leagueoflegends.com/ru-ru/champions/garen/"
      },
      {
        "name": "MetaBot — Garen, сборки и руны патча 26.24",
        "url": "https://metabot.gg/en/league/champion/Garen/build"
      }
    ]
  }
];
const MANAGED_GUIDE_META = {
  "dota2-tier-list-742": {
    "game": "dota-2",
    "observedPatch": "7.42a",
    "contentPatch": "ветка 7.42",
    "kind": "tier-list"
  },
  "cs2-weapon-tier-list-economy": {
    "game": "cs2",
    "observedPatch": "срез декабря 2026",
    "contentPatch": "декабрь 2026",
    "kind": "tier-list"
  },
  "swgoh-gac-5v5-tier-list-s86": {
    "game": "star-wars-galaxy-of-heroes",
    "observedPatch": "GAC 86, 5×5",
    "contentPatch": "GAC 86, 5×5",
    "kind": "tier-list"
  },
  "deadlock-tier-list-december-2026": {
    "game": "deadlock",
    "observedPatch": "срез 20 декабря 2026",
    "contentPatch": "декабрь 2026",
    "kind": "tier-list"
  },
  "magic-chess-tier-list-season-8": {
    "game": "magic-chess",
    "observedPatch": "8.1",
    "contentPatch": "сезон 8 / 8.1",
    "kind": "tier-list"
  },
  "mlbb-tier-list-2238": {
    "game": "mobile-legends",
    "observedPatch": "2.2.38",
    "contentPatch": "2.2.38",
    "kind": "tier-list"
  },
  "lol-tier-list-2624": {
    "game": "league-of-legends",
    "observedPatch": "26.24",
    "contentPatch": "26.24",
    "kind": "tier-list"
  },
  "dota2-juggernaut-carry-742": {
    "game": "dota-2",
    "observedPatch": "7.42a",
    "contentPatch": "ветка 7.42",
    "kind": "guide"
  },
  "cs2-fps-latency-settings": {
    "game": "cs2",
    "observedPatch": "срез декабря 2026",
    "contentPatch": "декабрь 2026",
    "kind": "guide"
  },
  "swgoh-phoenix-captain-rex": {
    "game": "star-wars-galaxy-of-heroes",
    "observedPatch": "GAC 86, 5×5",
    "contentPatch": "GAC 86, 5×5",
    "kind": "guide"
  },
  "deadlock-infernus-build": {
    "game": "deadlock",
    "observedPatch": "срез 20 декабря 2026",
    "contentPatch": "декабрь 2026",
    "kind": "guide"
  },
  "magic-chess-titan-season-8": {
    "game": "magic-chess",
    "observedPatch": "8.1",
    "contentPatch": "сезон 8 / 8.1",
    "kind": "guide"
  },
  "mlbb-dori-build-2238": {
    "game": "mobile-legends",
    "observedPatch": "2.2.38",
    "contentPatch": "2.2.38",
    "kind": "guide"
  },
  "lol-garen-top-build-2624": {
    "game": "league-of-legends",
    "observedPatch": "26.24",
    "contentPatch": "26.24",
    "kind": "guide"
  }
};
function resolveManagedGuide(base,updates) {
 const rev=Array.isArray(updates)?updates.find(r=>r?.id===base.id):null;
 const meta=MANAGED_GUIDE_META[base.id];
 if(!rev)return {...base, freshness:{status:"snapshot",contentPatch:meta.contentPatch,observedPatch:meta.observedPatch,checkedAt:base.date}};
 const article=rev.article||base;
 return {...base,title:article.title,sub:article.sub,time:article.time,intro:article.intro,sections:article.sections,sources:article.sources,
 modifiedAt:rev.modifiedAt||null,
 freshness:{status:rev.status,contentPatch:rev.contentPatch,observedPatch:rev.observedPatch,checkedAt:rev.checkedAt,note:rev.note,source:rev.source}};
}

function createMagazine(snapshot, state={}){
 const editorial=snapshot||{articles:[],releases:[],offers:[],checkedAt:null};
 const scheduledEvents=state.calendarEvents||[];
 const dataReady=Boolean(snapshot),dataError=Boolean(state.dataError);
 const saved=state.saved||new Set();
 const releaseMonth=state.releaseMonth||"all",releasePlatform=state.releasePlatform||"all",offerType=state.offerType||"all";
const cats={news:"Новости",reviews:"Обзоры",lists:"Подборки",indie:"Инди",gameplay:"Игры",gamedev:"Геймдев",guides:"Гайды"};
const articles=[
  {
    "id": "game-world",
    "cat": "gameplay",
    "title": "Мир, в который хочется возвращаться",
    "sub": "Почему сильный игровой мир строится не только на масштабе, но и на деталях, свободе и ощущении открытия.",
    "time": 6,
    "img": "hero",
    "body": "\n<p>Бывает, что даже после выключения игры хочется представить, что происходит за границами изученной карты. Такое чувство создаёт не размер мира сам по себе, а то, как он разговаривает с игроком. Давайте разберём, из чего складывается это ощущение.</p>\n<h2>Открытие важнее размера</h2><p>Когда игрок замечает необычный силуэт на горизонте и сам решает отправиться к нему, он становится автором своего приключения. Даже маленькая локация может работать лучше огромной карты, если в ней есть вопросы, на которые хочется найти ответы. Неожиданная тропа, закрытая дверь, необычный звук — всё это помогает породить любопытство.</p>\n<h2>У мира должны быть собственные правила</h2><p>Если жители, враги и окружение реагируют на действия игрока закономерно, возникает доверие: мир кажется настоящим, хотя он выдуман. Хорошо, когда знание этих правил помогает находить новые решения. Например, удачный маршрут можно открыть, заметив привычку патруля, вместо того чтобы получать очередное указание с маркером.</p>\n<h2>Детали рассказывают историю</h2><p>Заброшенная мастерская, повреждённая мебель или следы на снегу могут рассказать о событиях без длинной кат-сцены. В этом есть особая сила игрового повествования: игрок не просто слушает историю, а собирает её сам.</p>\n<h2>Стоит оставить место для тишины</h2><p>Не каждую минуту необходимо заполнять сражениями, наградами и репликами. Иногда пауза позволяет осмыслить произошедшее и почувствовать атмосферу. Контраст между спокойствием и напряжением делает оба состояния заметнее.</p>\n<p><strong>Главное:</strong> интересный игровой мир не обязан быть бесконечным. Он должен давать повод оглядеться, задать вопрос и захотеть сделать следующий шаг.</p>"
  },
  {
    "id": "indie-magic",
    "cat": "indie",
    "title": "Почему маленькие игры оставляют большой след",
    "sub": "О свободе, смелых идеях и сильной индивидуальности инди-игр.",
    "time": 5,
    "img": "cover-0",
    "body": "\n<p>У игры необязательно должен быть огромный бюджет, чтобы она стала для нас особенной. Иногда достаточно одной необычной механики, честной истории или убедительного настроения.</p><h2>Одна сильная идея</h2><p>Маленькая команда не может бесконечно добавлять механики. Это ограничение может стать преимуществом: разработчикам приходится понимать, что именно делает их игру интересной. Хорошо, когда эту идею можно объяснить в одном предложении, а затем раскрывать её неожиданными способами.</p><h2>Узнаваемый голос</h2><p>Инди-игры дают простор необычным решениям — от специфического визуального стиля до нестандартного управления и повествования. Они не обязаны нравиться всем. Иногда способность обратиться к конкретному игроку создаёт намного более сильное впечатление, чем попытка понравиться каждому.</p><h2>Маленькая не значит простая</h2><p>Глубина появляется, когда механики взаимодействуют друг с другом и дают возможность экспериментировать. Даже несколько правил могут породить множество интересных ситуаций. Поэтому при выборе игры стоит смотреть не только на продолжительность, графику или число уровней, но и на то, что вы будете делать в процессе.</p>"
  },
  {
    "id": "first-adventure",
    "cat": "guides",
    "title": "Как выбрать игру, если не знаешь, во что играть",
    "sub": "Вместо бесконечного скролла — простой подход к выбору следующего приключения.",
    "time": 4,
    "img": "cover-1",
    "body": "\n<p>Иногда библиотека полна, список желаемого растёт, а вечером всё равно трудно запустить что-то новое. Попробуйте сначала выбрать не жанр, а то, какое впечатление вам хочется получить сегодня.</p><h2>Найдите своё настроение</h2><ul><li><strong>Отдохнуть:</strong> спокойная игра с понятными задачами, свободным темпом и минимумом давления.</li><li><strong>Испытать себя:</strong> тактическая игра, сложный платформер или проект с освоением механик.</li><li><strong>Погрузиться:</strong> приключение, исследование мира или история с выразительными персонажами.</li><li><strong>Играть вместе:</strong> кооператив с удобными по длительности сессиями.</li></ul><h2>Сравните с доступным временем</h2><p>Если у вас сорок минут, будет удобнее короткий забег или сессия с частыми сохранениями. Для большой сюжетной игры можно заранее выбрать вечер, когда не придётся останавливаться посреди важного эпизода.</p><h2>Дайте игре один честный шанс</h2><p>Посмотрите описание механик и, если есть такая возможность, попробуйте демоверсию. Не обязывайте себя заканчивать игру только потому, что начали её. Цель — удовольствие, а не выполнение ещё одного списка задач.</p>"
  },
  {
    "id": "prototype",
    "cat": "gamedev",
    "title": "От идеи до прототипа: с чего начинается игра",
    "sub": "Как превратить замысел в то, что можно впервые запустить и протестировать.",
    "time": 7,
    "img": "cover-2",
    "body": "\n<p>Путь от «было бы круто сделать такую игру» до первого играбельного билда проще, если не пытаться сразу построить целый мир. Первое испытание идеи — небольшой прототип.</p><h2>Сформулируйте игровой цикл</h2><p>Что игрок делает снова и снова? Например, исследует комнату, находит ресурсы, принимает решение и использует найденное в следующей комнате. Эта цепочка важнее большой сюжетной библии на первом этапе.</p><h2>Выберите минимальный объём</h2><p>Один уровень, один тип противника, одна цель. Временные изображения и простые звуки подойдут, пока вы проверяете механику. Список будущих идей лучше вести отдельно, чтобы они не мешали закончить эту версию.</p><h2>Попросите человека сыграть</h2><p>Наблюдайте, где он застревает, какие кнопки нажимает, какие правила понимает без объяснений. После игры спросите, что он хотел сделать, но не смог, и какой момент запомнил лучше всего.</p><h2>Меняйте сначала основу</h2><p>Если итог теста показывает, что главная механика не работает, добавление красивой графики проблему не решит. Лучше исправить правила, отклик управления и цели игрока, а затем думать о полноценной версии.</p><p>Прототип — не обещание выпустить игру. Это способ недорого проверить, есть ли в идее то, что действительно стоит развивать.</p>"
  },
  {
    "id": "roguelike-loop",
    "cat": "gameplay",
    "title": "Почему хочется начать ещё один забег",
    "sub": "Разбираем петлю рогалик: случайность, решения и чувство прогресса.",
    "time": 5,
    "body": "\n<p>Увлечение играми с повторяющимися забегами часто строится на одной интересной особенности: правила остаются узнаваемыми, а ситуация меняется. Игрок начинает не только с новым набором возможностей, но и с новым опытом.</p><h2>Случайность создаёт повод думать</h2><p>Интересно не просто получать случайные предметы, а адаптироваться к ним. Если игра ставит игрока перед выбором между разными сильными и слабыми сторонами, даже знакомый этап превращается в новую задачу.</p><h2>Не вся потеря — поражение</h2><p>Забег может закончиться, но понимание правил остаётся. Появляется ощущение личного роста: вы быстрее распознаёте угрозы, строите более надёжный план и замечаете возможности, которых не видели раньше.</p><h2>Честный следующий шанс</h2><p>Хороший забег заканчивается так, что игрок может осмыслить допущенные ошибки. Если результат зависит только от удачи, желание пробовать снова может исчезнуть. Поэтому важно, чтобы игрок чувствовал связь между решением и последствиями.</p>"
  },
  {
    "id": "difficulty-design",
    "cat": "gamedev",
    "title": "Сложность — это не просто больше здоровья",
    "sub": "Как игровые системы могут испытывать мастерство, а не только терпение игрока.",
    "time": 5,
    "body": "\n<p>Повышение здоровья врага делает бой длиннее, но не всегда интереснее. Сложность становится выразительной, когда заставляет игрока менять подход и использовать возможности системы.</p><h2>Дайте заметные сигналы</h2><p>Опасная атака должна иметь читаемый признак. Игроку интересно научиться распознавать его и реагировать, а не угадывать, что случится в следующую секунду.</p><h2>Сочетайте знакомые задачи</h2><p>Когда игрок уже освоил несколько механик, можно создать ситуацию, где ими нужно пользоваться вместе. Задача усложняется за счёт взаимодействия правил, а не произвольного ограничения.</p><h2>Предусмотрите разные решения</h2><p>Не все игроки одинаково быстры или любят одинаковый стиль игры. Если система допускает альтернативы — планирование, осторожность, риск или подготовку, — сложность превращается в пространство для решений.</p>"
  },
  {
    "id": "demo-checklist",
    "cat": "guides",
    "title": "На что смотреть в демоверсии игры",
    "sub": "Несколько признаков, которые помогают понять, стоит ли ждать полную версию.",
    "time": 4,
    "body": "\n<p>Демоверсия — удобный способ познакомиться с игрой без обязательств. Но не стоит оценивать её только по тому, насколько красиво выглядит первый экран.</p><h2>Проверьте управление</h2><p>Получается ли сделать то, что хочется? Удобно ли использовать клавиатуру или геймпад, читаются ли подсказки, достаточно ли настроек интерфейса?</p><h2>Оцените основной цикл</h2><p>Понравилось ли выполнять ключевое действие, даже когда оно повторяется? Если да, у игры есть хорошая основа. Если нет, обещание сотни часов контента может быть не слишком важным.</p><h2>Отдельно отметьте технические проблемы</h2><p>Демонстрационные версии могут содержать ошибки. Разделяйте замечания к производительности и управлению, недостатку контента и самой идее игры. Это поможет сформулировать более точное впечатление.</p>"
  }
];
const mark='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 4h12v17l-6-4-6 4z"/></svg>';
function safe(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function saveButton(a){return '<button class="save-btn" data-save="'+a.id+'" aria-label="Сохранить статью" aria-pressed="false">'+mark+'</button>'}
function tag(a){return '<a class="tag" href="/category/'+a.cat+'">'+cats[a.cat]+'</a>'}
function gameTags(a){return titleGames(a.title).map(g=>'<a class="game-tag" href="/game/'+g.id+'">'+safe(g.name)+'</a>').join("")}
function meta(a){return '<div class="meta">'+(a.date?'<time datetime="'+safe(a.date)+'">'+dateText(a.date)+'</time><span class="dot"></span>':"")+'<span>'+a.time+' мин чтения</span></div>'}
function card(a){const visual=a.img?'<img src="/assets/'+a.img+'.webp" alt="" loading="lazy" decoding="async">':'<span aria-hidden="true">'+({gamedev:"DEV.",gameplay:"PLAY.",guides:"GUIDE.",indie:"INDIE.",news:"NEWS.",reviews:"REVIEW.",lists:"TOP."}[a.cat])+'</span>';return '<article class="article-card"><a class="card-image '+(!a.img?'abstract '+({news:"news-art",reviews:"review-art",lists:"list-art"}[a.cat]||""):'')+'" href="/article/'+a.id+'" aria-label="'+safe(a.title)+'">'+visual+'</a><div class="card-body">'+tag(a)+'<h3><a href="/article/'+a.id+'">'+safe(a.title)+'</a></h3><p>'+safe(a.sub)+'</p><div class="card-bottom">'+meta(a)+saveButton(a)+'</div></div></article>'}
function listRow(a){return '<article class="list-row"><div>'+tag(a)+'<h3><a href="/article/'+a.id+'">'+safe(a.title)+'</a></h3><p>'+safe(a.sub)+'</p>'+meta(a)+'</div>'+saveButton(a)+'</article>'}
function chips(active){return '<nav class="topic-nav" aria-label="Рубрики"><a class="chip '+(active==="all"?"active":"")+'" href="/articles">Все статьи</a>'+Object.entries(cats).map(([id,name])=>'<a class="chip '+(active===id?"active":"")+'" href="/category/'+id+'">'+name+'</a>').join("")+'</nav>'}
function empty(title,desc){return '<div class="empty"><h2>'+safe(title)+'</h2><p>'+safe(desc)+'</p><a class="button accent" href="/articles">Все статьи</a></div>'}
function home(){const a=articles[0];return '<div class="container"><div class="section-intro"><div><div class="overline">Make Game Great Again.</div><h1>Игровой журнал</h1></div><p>Новости, гайды, обзоры и релизы игр.</p></div><section class="hero" aria-label="Главная статья"><div class="hero-content"><a class="tag" href="/category/gameplay">В фокусе · Игры</a><h2>'+safe(a.title)+'</h2><p>'+safe(a.sub)+'</p><div class="hero-actions"><a class="button accent" href="/article/'+a.id+'">Читать статью</a>'+meta(a)+saveButton(a)+'</div></div><span class="image-credit">Авторская иллюстрация MGGA</span></section>'+homeEditorial()+sponsorSlot('home')+'<section class="section" aria-labelledby="latest"><div class="section-head"><h2 id="latest">Разбираемся в играх</h2><span class="line"></span><a href="/articles" class="more">Все статьи</a></div><div class="card-grid">'+[articles[1],latest("guides")[0],latest("gamedev")[0]].filter(Boolean).map(card).join("")+'</div></section>'+extraEditorial()+gameHomeSection()+personalHome()+'<section class="section columns"><div><div class="section-head"><h2>Ещё почитать</h2><span class="line"></span></div><div class="article-list">'+articles.slice(4,7).map(listRow).join("")+'</div></div><aside class="about-box"><span class="logo">MGGA<span>.</span></span><h2>Игры — больше, чем развлечение.</h2><p>Независимый журнал о том, что делает игры интересными: идеи, механики, миры и люди, которые их создают.</p><a class="button" href="/about">О проекте</a></aside></section></div>'}
function collection(title,desc,items,cat,withChips=true){return '<div class="container"><div class="breadcrumb"><a href="/">Главная</a> / '+safe(title)+'</div><h1 class="collection-title">'+safe(title)+'</h1><p class="collection-desc">'+safe(desc)+'</p>'+(withChips?chips(cat):"")+(items.length?'<div class="collection-grid">'+items.map(card).join("")+'</div>':empty("Пока ничего не найдено","Попробуйте другую рубрику или поисковый запрос."))+'</div>'}
function communityBox(a){return '<section class="community" data-community="'+safe(a.id)+'" aria-labelledby="community-title"><h2 id="community-title">Как вам материал?</h2><div id="article-reactions" class="reaction-row" role="group" aria-label="Реакции на статью"><span class="status-note">Загружаем реакции…</span></div><div class="comment-heading"><h2>Комментарии <span id="comment-count"></span></h2></div><form id="comment-form" class="comment-form" method="post"><label for="comment-nickname">Ваше имя</label><input id="comment-nickname" name="nickname" autocomplete="nickname" minlength="2" maxlength="40" placeholder="Никнейм" required><label for="comment-body">Комментарий</label><textarea id="comment-body" name="body" minlength="2" maxlength="1500" rows="4" placeholder="Что думаете об этом?" required></textarea><p class="comment-hint">Без регистрации. Комментарии публикуются после проверки редакцией. Не указывайте личные данные. <a href="/rules">Правила комментариев</a> · <a href="/privacy">Конфиденциальность</a>.</p><button type="submit" class="button accent" id="comment-send" disabled>Отправить комментарий</button><p class="community-status" id="community-status" role="status" aria-live="polite"></p></form><div id="pending-comments"></div><div id="comments-list" aria-live="polite"><p class="status-note">Загружаем комментарии…</p></div><button class="button" id="comments-more" hidden>Показать ещё</button><noscript><p>Для комментариев и реакций требуется JavaScript.</p></noscript></section>'}

// Recommendation rules intentionally never claim popularity from editorial dates.
function guideAttention(a){
 if(a.cat!=="guides")return "";
 if(a.freshness?.status==="needs_review"||a.maintenance?.status==="needs_review")return "Требуется проверка актуальности";
 if(a.maintenance?.kind==="temporary"&&Date.parse(a.maintenance.expiresAt)<=Date.now())return "Указанный срок истёк — сведения требуют проверки";
 return "";
}
const relevanceStop=new Set("игра игры игре игру игровой игровые игрового играх игрок игроки игровой гайд гайда гайды патче патч обновление версия версии новички новичку новичков руководство материала материал журнал после делать чтобы который можно начале первый первые практические обзор обзоры новости статья советы этом этого этом через сборка сборки guide build game games".split(" "));
function relevanceWords(a){
 return new Set((a.title+" "+a.sub).toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)?.filter(w=>!relevanceStop.has(w)&&!/^[0-9]+$/.test(w))||[]);
}
function recentFirst(a,b){return (b.date||"").localeCompare(a.date||"")||a.id.localeCompare(b.id);}
function relatedSection(a){
 const games=titleGames(a.title).map(g=>gameMap.get(g.id)).filter(g=>g?.items.length);
 const ids=new Set(games.map(g=>g.id)), words=relevanceWords(a);
 const match=b=>[...relevanceWords(b)].filter(w=>words.has(w)).length;
 const overlap=b=>titleGames(b.title).filter(g=>ids.has(g.id)).length;
 const candidates=articles.filter(b=>b.id!==a.id&&!guideAttention(b));
 let picks=[];
 if(ids.size){
   const same=candidates.filter(b=>overlap(b)>0).sort((b,c)=>overlap(c)-overlap(b)||match(c)-match(b)||recentFirst(b,c));
   function take(cat,n){for(const b of same.filter(b=>b.cat===cat).slice(0,n))if(!picks.some(x=>x.id===b.id)&&picks.length<4)picks.push(b);}
   take("guides",2);
   // The news slot is the newest actual news for the same game, not a stale thematic match.
   const news=same.filter(b=>b.cat==="news").sort(recentFirst)[0];
   if(news)picks.push(news);
   take("reviews",1);
   for(const b of same)if(picks.length<4&&!picks.some(x=>x.id===b.id))picks.push(b);
 }else{
   picks=candidates.filter(b=>b.cat===a.cat&&match(b)>=2).sort((b,c)=>match(c)-match(b)||recentFirst(b,c)).slice(0,3);
 }
 const links=games.length?games.map(g=>'<a class="chip" href="/game/'+g.id+'">'+safe(g.name)+' — все материалы</a>').join(""):'<a class="chip" href="/category/'+a.cat+'">'+safe(cats[a.cat])+' — все материалы</a>';
 return '<section class="related" aria-labelledby="related-title"><div class="section-head"><h2 id="related-title">'+(picks.length?'Читайте также':games.length?'По этой игре':'Продолжить чтение')+'</h2><span class="line"></span></div>'+(picks.length?'<div class="article-list">'+picks.map(listRow).join("")+'</div>':"")+'<nav class="topic-nav" aria-label="Другие материалы">'+links+'</nav></section>';
}
function article(id){const a=articles.find(a=>a.id===id);if(!a&&!dataReady)return '<div class="container status-note">Загружаем материал…</div>';if(!a)return collection("Статья не найдена","Материал недоступен.",[],"all");return '<div class="container"><article class="article-page"><div class="breadcrumb"><a href="/">Главная</a> / <a href="/category/'+a.cat+'">'+cats[a.cat]+'</a> / Статья</div><header class="article-head">'+tag(a)+gameTags(a)+'<h1>'+safe(a.title)+'</h1><p class="lede">'+safe(a.sub)+'</p><div class="article-tools"><div class="meta"><span>Редакция MGGA</span><span class="dot"></span><time datetime="'+safe(a.date||"2026-12-23")+'">'+dateText(a.date||"2026-12-23")+'</time><span class="dot"></span><span>'+a.time+' мин чтения</span></div><div class="tool-group">'+saveButton(a)+'<button class="button" data-share>Поделиться</button></div></div></header>'+(a.img?'<div class="article-cover"><img src="/assets/'+a.img+'.webp" alt="Авторская игровая иллюстрация" decoding="async"></div><p class="article-caption">Иллюстрация MGGA · концепт-арт, не скриншот игры</p>':"")+'<div class="prose">'+a.body+'</div>'+sourcesHtml(a.sources)+sponsorSlot('article')+relatedSection(a)+communityBox(a)+'</article></div>'}
function about(){return '<div class="container"><div class="breadcrumb"><a href="/">Главная</a> / О проекте</div><article class="article-page"><header class="article-head"><div class="overline">Make Game Great Again</div><h1>О MGGA</h1><p class="lede">Журнал для людей, которым интересно не только играть, но и понимать игры.</p></header><div class="prose"><p>Мы создаём независимую площадку о видеоиграх. Нас интересует не количество часов, которое можно провести в игре, а впечатление, которое она оставляет.</p><h2>О чём пишем</h2><ul><li>Игры и их механики, дизайн уровней, игровые миры</li><li>Инди-проекты и необычные творческие решения</li><li>Геймдев — от первых идей до играбельных прототипов</li><li>Практические гайды для игроков</li></ul><h2>Как мы работаем с материалами</h2><p>В новостях отделяем подтверждённые сообщения от предположений и указываем первоисточники. Обзоры, подготовленные по открытым материалам, не выдаём за результаты собственного прохождения. Авторские иллюстрации не представляем как скриншоты. В подборках объясняем, кому может подойти игра, вместо одинаковых оценок для всех.</p><p>Рекламные предложения, если появятся, будут явно отделены от редакционных рекомендаций. Платное размещение не определяет редакционную оценку игры.</p><h2>Обсуждение материалов</h2><p>Оставляйте комментарии и реакции под статьями. Комментарии проверяются до публикации; редакция может удалять спам, оскорбления и личные данные. Для привязки реакций и своих комментариев к браузеру используется случайный локальный идентификатор. Не публикуйте контактные данные. Удалить свой комментарий можно из того же браузера, пока сохранён его идентификатор.</p><h2>Статистика посещений</h2><p>После отдельного согласия браузер отправляет учёт просмотра страницы, тип источника перехода и случайный идентификатор браузера. Содержимое поисковых запросов, полный адрес страницы-источника, IP-адрес и имя пользователя в нашу базу статистики не записываются. Сведения о браузерах хранятся до 90 дней при работающем сборе; отказ отключает новые записи и убирает локальный ключ. Выбор статистики можно изменить внизу страницы. Внешние счётчики не используются.</p><h2>Связаться с редакцией</h2><p>Есть замечание к статье, идея или техническая проблема? <a href="/contact">Отправьте сообщение редакции</a>.</p><h2>Следить за журналом</h2><p>Добавьте <a href="/rss.xml">RSS-ленту всех материалов</a> или <a href="/rss-news.xml">только игровых новостей</a> в привычное приложение для чтения.</p><h2>Что дальше</h2><p>MGGA начинается с редакционного журнала. В планах — отдельное направление по созданию индивидуальных оригинальных игр. По мере развития проекта здесь будут появляться новые рубрики и материалы.</p><a class="button accent" href="/articles">Перейти к журналу</a></div></article></div>'}
const fmt=new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"long",year:"numeric",timeZone:"Europe/Moscow"});
const fmtTime=new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"long",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Moscow"});
function dateText(d){const v=new Date(d.length===10?d+"T12:00:00Z":d);return Number.isNaN(+v)?"Дата уточняется":fmt.format(v)}
function shortDate(date){const [y,m,d]=date.split("-");const months=["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];return '<div class="release-date"><strong>'+Number(d)+'</strong><span>'+months[Number(m)-1]+'</span><span class="year">'+y+'</span></div>'}
function safeLink(v){try{const u=new URL(v);return u.protocol==="https:"?safe(u.href):"#"}catch{return "#"}}
function sourcesHtml(s){return s?.length?'<aside class="source-box"><h2>Источники</h2><ul>'+s.map(x=>'<li><a target="_blank" rel="noopener noreferrer" href="'+safeLink(x.url)+'">'+safe(x.name)+'</a></li>').join("")+'</ul></aside>':""}
function latest(cat){return articles.filter(a=>a.cat===cat).sort((a,b)=>(b.date||"").localeCompare(a.date||""))}
function dataStatus(){return !dataReady?'<p class="status-note">Загружаем материалы…</p>':dataError?'<p class="status-note">Не удалось загрузить текущую редакционную ленту. Попробуйте обновить страницу.</p>':""}
function checked(){return editorial.checkedAt?'<p class="last-checked">Проверено редакцией: '+safe(fmtTime.format(new Date(editorial.checkedAt)))+' мск</p>':""}
function today(){const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day}
function upcoming(){return [...editorial.releases].filter(r=>r.date>=today()).sort((a,b)=>a.date.localeCompare(b.date))}
function expired(o){return o.type==="giveaway"&&new Date(o.end).getTime()<=Date.now()}
function giveawayLabel(o){return expired(o)?"Раздача завершена":o.type==="giveaway"?"Временная раздача":o.type==="f2p"?"Условно-бесплатно":"Демоверсия"}
function miniRelease(r){return '<div class="mini-release">'+shortDate(r.date)+'<div><h4><a href="'+safeLink(r.url)+'" target="_blank" rel="noopener noreferrer">'+safe(r.title)+'</a></h4><p>'+r.platforms.map(safe).join(" · ")+' · '+safe(r.genre)+'</p></div></div>'}
function homeEditorial(){
 const news=latest("news"), up=upcoming().slice(0,3), offer=editorial.offers.find(o=>o.type==="giveaway"&&!expired(o))||editorial.offers.find(o=>o.type==="f2p")||editorial.offers.find(o=>!expired(o));
 return '<section class="news-section" aria-label="Актуальное"><div class="news-panel"><div class="section-head"><h2>Новости</h2><span class="line"></span><a class="more" href="/category/news">Все новости</a></div><div class="article-list">'+(news.length?news.slice(0,4).map(listRow).join(""):dataStatus()||'<p class="status-note">Ожидаем свежих подтверждённых новостей.</p>')+'</div></div><aside class="calendar-panel"><div class="data-panel"><h3>Ближайшие релизы</h3>'+(up.length?up.map(miniRelease).join(""):dataStatus()||'<p class="status-note">Даты уточняются</p>')+'<a class="button" href="/releases">Календарь релизов</a></div><div class="data-panel"><h3>Бесплатно</h3>'+(offer?'<div class="free-mini"><span class="tag">'+safe(giveawayLabel(offer))+'</span><strong>'+safe(offer.title)+'</strong><p>'+safe(offer.description)+'</p>'+(offer.end?'<p>До '+safe(fmtTime.format(new Date(offer.end)))+' мск</p>':'')+'</div>':dataStatus()||'<p class="status-note">Проверяем предложения.</p>')+'<a class="button accent" href="/free">Все предложения</a></div></aside></section>';
}
function extraEditorial(){
 const rev=latest("reviews"), lists=latest("lists");
 return '<section class="section"><div class="section-head"><h2>Обзоры игр</h2><span class="line"></span><a class="more" href="/category/reviews">Все обзоры</a></div>'+(rev.length?'<div class="card-grid">'+rev.slice(0,3).map(card).join("")+'</div>':dataStatus())+'</section><section class="section"><div class="section-head"><h2>Подборки</h2><span class="line"></span><a class="more" href="/category/lists">Все подборки</a></div><div class="article-list">'+(lists.length?lists.slice(0,3).map(listRow).join(""):dataStatus())+'</div></section><section class="section"><div class="section-head"><h2>Рубрики журнала</h2><span class="line"></span></div>'+chips("all")+'</section>';
}

const calendarTypes={release:"Релиз",event:"Событие",season:"Сезон",patch:"Патч",sale:"Распродажа",giveaway:"Раздача"};
function zonedDay(zone,date=new Date()){
 const opt={year:"numeric",month:"2-digit",day:"2-digit",...(zone==="local"?{}:{timeZone:zone})};
 const p=Object.fromEntries(new Intl.DateTimeFormat("en-US",opt).formatToParts(date).map(x=>[x.type,x.value]));
 return p.year+"-"+p.month+"-"+p.day;
}
function calendarEntries(){
 const releases=editorial.releases.map(r=>({id:"release-"+r.id,type:"release",games:titleGames(r.title).map(g=>g.id),title:r.title,start:r.date,end:r.date,zone:"Europe/Moscow",deadline:"",description:r.platforms.join(" · ")+" · "+r.genre,sourceName:r.sourceName,url:r.url}));
 const offers=editorial.offers.filter(o=>o.type==="giveaway"&&!expired(o)).map(o=>({id:"offer-"+o.id,type:"giveaway",games:titleGames(o.title).map(g=>g.id),title:o.title,start:null,end:zonedDay("Europe/Moscow",new Date(o.end)),zone:"Europe/Moscow",deadline:fmtTime.format(new Date(o.end))+" мск",endsAt:o.end,description:o.platform+" · "+o.description,sourceName:o.sourceName,url:o.url}));
 const events=scheduledEvents.map(e=>({...e,id:"event-"+e.id,games:e.game?[e.game]:[]}));
 return [...releases,...offers,...events].filter(e=>e.end>=zonedDay(e.zone)&&(!e.endsAt||Date.parse(e.endsAt)>Date.now())).sort((a,b)=>a.end.localeCompare(b.end)||a.id.localeCompare(b.id));
}
function eventRow(e,compact=false){
 const same=e.start===e.end, label=calendarTypes[e.type];
 const desc=(same?"Дата: ":e.start?dateText(e.start)+" — ":"До ")+dateText(e.end)+(e.deadline?" · "+e.deadline:"");
 const gameLinks=e.games.filter(id=>gameMap.get(id)?.items.length).map(id=>'<a class="game-tag" href="/game/'+safe(id)+'">'+safe(gameMap.get(id).name)+'</a>').join("");
 return '<div id="cal-'+safe(e.id)+'" class="mgga-calendar-row release-row">'+shortDate(e.end)+'<div><p class="meta"><span>'+safe(label)+'</span>'+gameLinks+'</p><h2>'+safe(e.title)+'</h2><p class="meta">'+safe(desc)+'</p><p>'+safe(e.description)+'</p></div><a class="button" href="'+safeLink(e.url)+'" target="_blank" rel="noopener noreferrer">Источник: '+safe(e.sourceName)+'</a></div>';
}
function calendarPage(){
 const entries=calendarEntries(),months=[...new Set(entries.map(e=>e.end.slice(0,7)))], formatter=new Intl.DateTimeFormat("ru-RU",{month:"long",year:"numeric",timeZone:"UTC"});
 const label=m=>formatter.format(new Date(m+"-01T12:00:00Z"));
 return '<div class="container"><div class="breadcrumb"><a href="/">Главная</a> / Календарь</div><h1 class="collection-title">Игровой календарь</h1><p class="collection-desc">Релизы, патчи, сезоны, события, раздачи и распродажи. Только объявленные даты, сроки и официальные источники.</p><nav class="topic-nav" aria-label="Разделы календаря"><a class="chip active" href="#calendar-list">Все даты</a><a class="chip" href="/releases">Только релизы</a><a class="chip" href="/free">Бесплатно</a><a class="chip" href="/my-games">Моя лента</a></nav><div id="mgga-calendar-controls"></div><div id="calendar-list">'+(months.length?months.map(m=>'<section class="section mgga-calendar-month" aria-labelledby="cal-month-'+m+'"><div class="section-head"><h2 id="cal-month-'+m+'">'+safe(label(m))+'</h2><span class="line"></span></div><div class="release-list">'+entries.filter(e=>e.end.startsWith(m)).map(e=>eventRow(e)).join("")+'</div></section>').join(""):'<p class="status-note">Пока нет подтверждённых ближайших дат.</p>')+'</div></div>';
}
function personalData(){
 return {games:activeGames.map(g=>({id:g.id,name:g.name,count:g.items.length})),articles:articles.filter(a=>titleGames(a.title).length&&!guideAttention(a)).map(a=>({id:a.id,title:a.title,sub:a.sub,cat:a.cat,date:a.date||"2026-12-23",modifiedAt:a.modifiedAt||a.maintenance?.modifiedAt||null,games:titleGames(a.title).map(g=>g.id)})).sort((a,b)=>((b.modifiedAt||b.date).localeCompare(a.modifiedAt||a.date)||a.id.localeCompare(b.id))),events:calendarEntries(),cats};
}
function personalPage(){
 return '<div class="container"><div class="breadcrumb"><a href="/">Главная</a> / Моя лента</div><h1 class="collection-title">Моя лента</h1><p class="collection-desc">Новости, гайды и ближайшие даты ваших игр. Выбор сохраняется только в вашем браузере.</p><div class="topic-nav"><a class="chip" href="/games">Выбрать игры</a><a class="chip" href="/saved">Сохранённые статьи</a><a class="chip" href="/calendar">Календарь</a></div><div id="mgga-personal-feed"><div class="empty"><h2>Ваши игры</h2><p>Отметьте звёздочкой интересные игры в каталоге.</p><a class="button accent" href="/games">Выбрать игры</a></div></div></div>';
}
function personalHome(){
 return '<section class="section" aria-labelledby="mgga-personal-home-title"><div class="section-head"><h2 id="mgga-personal-home-title">Моя лента</h2><span class="line"></span><a class="more" href="/my-games">Открыть</a></div><div id="mgga-personal-home"><p class="status-note">Выберите любимые игры, чтобы видеть связанные материалы в одном месте.</p><a class="chip" href="/games">Выбрать игры</a></div></section>';
}

function releasesPage(){
 const all=upcoming(), months=[...new Set(all.map(r=>r.date.slice(0,7)))], platform=[...new Set(all.flatMap(r=>r.platforms))];
 const entries=all.filter(r=>(releaseMonth==="all"||r.date.startsWith(releaseMonth))&&(releasePlatform==="all"||r.platforms.includes(releasePlatform)));
 const monthNames=new Intl.DateTimeFormat("ru-RU",{month:"long",year:"numeric",timeZone:"UTC"});
 const monthOptions=months.map(m=>'<option value="'+safe(m)+'" '+(m===releaseMonth?'selected':'')+'>'+safe(monthNames.format(new Date(m+"-01T12:00:00Z")))+'</option>').join("");
 const platformOptions=platform.map(p=>'<option value="'+safe(p)+'" '+(p===releasePlatform?'selected':'')+'>'+safe(p)+'</option>').join("");
 return '<div class="container"><div class="breadcrumb"><a href="/">Главная</a> / Релизы</div><h1 class="collection-title">Календарь релизов</h1><div class="topic-nav"><a class="chip" href="/calendar">Все игровые события</a></div><p class="collection-desc">Ближайшие игры с объявленными датами выпуска. Даты могут меняться; указаны только подтверждённые платформы.</p>'+checked()+'<div class="filters"><label>Месяц<select id="release-month"><option value="all">Все месяцы</option>'+monthOptions+'</select></label><label>Платформа<select id="release-platform"><option value="all">Все платформы</option>'+platformOptions+'</select></label></div>'+(entries.length?'<div class="release-list">'+entries.map(r=>'<article class="release-row">'+shortDate(r.date)+'<div><h2>'+safe(r.title)+'</h2><div class="meta"><span>'+r.platforms.map(safe).join(" · ")+'</span><span class="dot"></span><span>'+safe(r.genre)+'</span></div></div><a class="button" href="'+safeLink(r.url)+'" target="_blank" rel="noopener noreferrer">Источник: '+safe(r.sourceName)+'</a></article>').join("")+'</div>':dataStatus()||'<div class="empty"><h2>Нет релизов по этим фильтрам</h2><p>Выберите другой месяц или платформу.</p></div>')+'</div>';
}
function offerCard(o){const ended=expired(o);return '<article class="offer-card '+(ended?'expired':'')+'"><span class="tag">'+safe(giveawayLabel(o))+'</span><h2>'+safe(o.title)+'</h2><p class="platform">'+safe(o.platform)+'</p><p class="desc">'+safe(o.description)+'</p><p class="price">'+(ended?'Раздача закончилась':o.type==="giveaway"?"0 ₽":o.type==="demo"?"Бесплатное демо":"Бесплатный доступ")+'</p><p class="deadline">'+(o.end?(ended?'Завершилась ':'До ')+safe(fmtTime.format(new Date(o.end)))+' мск':o.type==="demo"?"Наличие зависит от магазина":'Без фиксированного срока · есть покупки')+'</p><a class="button '+(!ended?'accent':'')+'" href="'+safeLink(o.url)+'" target="_blank" rel="noopener noreferrer">'+(ended?'Проверить магазин':'Открыть '+safe(o.sourceName))+'</a></article>'}
function freePage(){
 const offers=editorial.offers.filter(o=>offerType==="all"||o.type===offerType);
 const active=offers.filter(o=>!expired(o)), ended=offers.filter(expired);
 const filters=[["all","Все"],["giveaway","Раздачи"],["f2p","Условно-бесплатно"],["demo","Демо"]];
 return '<div class="container"><div class="breadcrumb"><a href="/">Главная</a> / Бесплатно</div><h1 class="collection-title">Бесплатные игры</h1><p class="collection-desc">Временные раздачи, условно-бесплатные игры и демоверсии. Доступность зависит от вашего региона; проверяйте условия на официальной площадке.</p>'+checked()+'<div class="topic-nav" aria-label="Тип предложения">'+filters.map(([v,l])=>'<button class="chip '+(offerType===v?'active':'')+'" data-offer-filter="'+v+'" aria-pressed="'+(offerType===v)+'">'+l+'</button>').join("")+'</div>'+(active.length?'<div class="offer-grid">'+active.map(offerCard).join("")+'</div>':dataStatus()||'<div class="empty"><h2>Сейчас нет подтверждённых активных предложений</h2><p>Проверяйте раздел после обновления.</p></div>')+(ended.length?'<section class="section"><div class="section-head"><h2>Завершённые раздачи</h2><span class="line"></span></div><div class="offer-grid">'+ended.map(offerCard).join("")+'</div></section>':'')+'</div>';
}

 const searchGuides = [
 ...[
  {
    "id": "poe2-knight-whirlwind-budget",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Path of Exile 2: бюджетный Рыцарь через Вихрь для первых карт",
    "sub": "Билд Дуэлянта через Вихрь в PoE 2 1.0: парные мечи, стойки крови и песка, русские названия камней поддержки и приоритеты экипировки.",
    "time": 6,
    "intro": "На первых картах Атласа рекомендуем Рыцаря через Вихрь с двумя редкими мечами, физическим уроном и стойками крови и песка. Начните с доступных камней поддержки и постепенно улучшайте экипировку. Сборка рассчитана на персонажа после кампании (версия на 23 декабря 2026 года).",
    "sections": [
      {
        "title": "Почему два меча и как работают стойки",
        "paragraphs": [
          "Сам Вихрь допускает парные мечи или двуручный меч. Однако Отвага гладиатора, которую мы используем для подготовки Вихря, требует именно двух мечей. Поэтому в этом варианте не заменяем второй меч щитом или двуручным оружием.",
          "Во время поддержания Вихрь поражает ближайших врагов и позволяет двигаться. Начатый в стойке крови или песка, он получает дополнительные волны или диски на ограниченное время (по данным актуальной карточки умения — 6 секунд). Вихрь также взаимодействует со стихийными наземными эффектами; физическая сборка сознательно не пытается реализовать все эти бонусы одновременно.",
          "Отвага гладиатора расходует заряд ярости, если он есть, и активирует обе стойки. Без заряда стойки зависят от условий удара — парирования и подготовки врага к сильному оглушению. Не путайте заряд ярости с механикой Ярости."
        ]
      },
      {
        "title": "Умения и камни поддержки на русском",
        "paragraphs": [
          "Начните с двух-трёх доступных ячеек. Это не обязательный порядок максимальной прокачки: добавляйте камни после проверки расхода маны и требований характеристик. Перечисленные поддержки присутствуют в списках умений PoE2DB.",
          "Жестокость усиливает физический компонент ценой других типов урона. Если решите строить Вихрь вокруг стихийной земли, замените её и пересмотрите экипировку. Не вставляйте сразу все перечисленные поддержки: часть вариантов предназначена для замены, а не одновременного использования.",
          "Быстрые атаки II есть среди рекомендованных поддержек Вихря, но чрезмерная скорость атаки повышает расход маны. Сначала проверьте, удаётся ли поддерживать умение достаточно долго. Для Рыцаря около 60–65 уровня эти проверки важнее копирования дорогой финальной сборки."
        ],
        "table": {
          "headers": [
            "Умение",
            "Стартовые поддержки",
            "Что изменить после первых карт"
          ],
          "rows": [
            [
              "Вихрь",
              "Увеличенная область I; Жестокость I (только физический вариант)",
              "Для боёв вблизи проверить Бой вплотную I; при проблемах с передвижением — Мобильность"
            ],
            [
              "Отвага гладиатора",
              "Быстрые атаки I; Постоянный заряд",
              "Проверить Защитную стойку или Оглушение I, если требуется соответствующая механика"
            ],
            [
              "Знамя войны",
              "Без обязательных поддержек",
              "Проверять запас Духа и доступность установки; не добавлять поддержку, если она мешает удержанию ресурсов"
            ]
          ]
        }
      },
      {
        "title": "Пассивные умения и восхождение Рыцаря",
        "paragraphs": [
          "При выборе узлов двигайтесь от требований экипировки и текущих проблем: физический урон мечами, меткость, удобная скорость атаки, восстановление маны и жизнь/защита. Если персонаж часто падает на первых картах, отложите дальние узлы урона и улучшите доступную защиту.",
          "Восхождение Рыцарь даёт отдельные механики доблести, славы, знамен и оруженосца. Для самостоятельной атаки Вихрем не нужно сразу превращать сборку в билд призванного оруженосца. Проверьте в актуальном дереве ветку Возглавить крестовый поход (Lead the Crusade) (генерация славы) и Знаменосец (Bannerlord) (выбор штандарта), если собираетесь часто использовать знамёна. Это направление выбора, не готовый импорт дерева."
        ]
      },
      {
        "title": "Что покупать для бюджетного билда",
        "table": {
          "headers": [
            "Слот",
            "Приоритет"
          ],
          "rows": [
            [
              "Мечи",
              "Высокий физический урон за секунду, посильные требования силы и ловкости; не переплачивать за ненужный стихийный урон"
            ],
            [
              "Нагрудник и шлем",
              "Защита, жизнь и недостающие сопротивления"
            ],
            [
              "Перчатки",
              "Меткость, жизнь и сопротивления; скорость атаки только при достаточной мане"
            ],
            [
              "Сапоги",
              "Скорость передвижения плюс защитные характеристики"
            ],
            [
              "Кольца и амулет",
              "Недостающие сопротивления, характеристики, жизнь и решение проблем с маной"
            ]
          ]
        },
        "paragraphs": [
          "Для этого варианта не требуется заранее покупать уникальный предмет. Начинайте с редких вещей, решающих конкретную проблему.",
          "Точные цены в сферах зависят от лиги и момента покупки. Редкие предметы выбирайте по фильтру торговли и сравнивайте несколько предложений, не ориентируясь на неизвестные стоимости из чужих билдов. В первую очередь доведите сопротивления до доступных пределов, проверьте меткость и способность пережить обычный удар редкого врага."
        ]
      },
      {
        "title": "Как играть этим вариантом и почему знамя не ставится",
        "steps": [
          "Перед выходом из убежища активируйте нужные постоянные умения и проверьте, хватает ли Духа. Знамя войны требует удержания 30 Духа по базовой карточке умения.",
          "Накопите заряд для Отваги гладиатора выбранным умением, которое явно выдаёт заряд ярости; проверьте условие получения в подсказке. Примените Отвагу и начните Вихрь с действующими стойками.",
          "На обычных группах не тратьте все ресурсы на один длинный Вихрь. Используйте короткие отрезки, обновляйте стойки и уходите из опасных областей.",
          "Против редкого противника или босса установите Знамя войны, когда шкала славы заполнена. Бейтесь в пределах его ауры, пока это безопасно. Для установки само умение должно быть назначено на доступную кнопку.",
          "Если Вихрь прекращается раньше времени, временно снимите скорость атаки с поддержки и проверьте ману. Если смертей много, уменьшите сложность карты, улучшите защиту и меняйте по одному параметру."
        ],
        "paragraphs": [
          "Когда знамя не удаётся применить, проверьте в окне умений, активно ли оно, хватает ли свободного Духа, назначена ли кнопка и действительно ли набрана максимальная слава. Не путайте Штандарт восхождения с самим устанавливаемым Знаменем войны."
        ]
      }
    ],
    "sources": [
      {
        "name": "Grinding Gear Games — Full Release FAQ",
        "url": "https://pathofexile2.com/en/news/93"
      },
      {
        "name": "Grinding Gear Games — примечания к релизу 1.0",
        "url": "https://pathofexile2.com/community/post/683/comment/1453"
      },
      {
        "name": "PoE2DB — Вихрь (умение и поддержки)",
        "url": "https://poe2db.tw/ru/Cyclone"
      },
      {
        "name": "PoE2DB — Отвага гладиатора",
        "url": "https://poe2db.tw/ru/Gladiators_Prowess"
      },
      {
        "name": "PoE2DB — Знамя войны",
        "url": "https://poe2db.tw/ru/War_Banner"
      },
      {
        "name": "PoE2DB — Жестокость I",
        "url": "https://poe2db.tw/ru/Brutality_I"
      }
    ]
  },
  {
    "id": "msf-dd9-city-teams",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Marvel Strike Force: городские герои для Annihilus в DD9",
    "sub": "Кого прокачивать до 21-го тира для городских миссий 3–5 Тёмного измерения IX: кандидаты, роли, признаки допуска и экономия экипировки.",
    "time": 5,
    "intro": "На городские миссии 3–5 Тёмного измерения IX (DD9) нужна пятёрка героев с признаком «Городской» и экипировкой GT21. Мифические, эпические и легендарные персонажи исключены. Не вкладывайте ресурсы в героя только потому, что он состоит в популярной команде. Ниже — редакционная оценка кандидатов по официальным карточкам и описаниям команд на 23 декабря 2026 года; составы не проходили собственного тестового забега MGGA.",
    "sections": [
      {
        "title": "Какую пятёрку рассматривать в первую очередь",
        "paragraphs": [
          "Если уже развиты Hobgoblin и Vulture, не начинайте с нуля: проверьте их доступность в фильтре городских узлов DD9. Scopely относит обоих к Зловещая шестёрка. В качестве трёх дополнений предлагаем рассмотреть Riot, Venom и Toxin. Это подход к экономии ресурсов и выбору ролей, а не доказанный оптимальный состав.",
          "Прежде чем заказывать редкую экипировку для новой пятёрки, откройте сам узел 3–5, проверьте маркировку кандидатов и условия их способностей. Анонсы событий с особыми тегами и рейдовыми бонусами не означают, что эти бонусы действуют в Тёмном измерении."
        ],
        "table": {
          "headers": [
            "Кандидат",
            "Зачем взять",
            "Основание"
          ],
          "rows": [
            [
              "Riot",
              "Защитник, ослабление атаки врагов",
              "Городские / Защитник; официальная карточка"
            ],
            [
              "Venom",
              "Контроль, блокирование способностей и лечения",
              "Городской / Контролёр; официальная карточка"
            ],
            [
              "Toxin",
              "Урон и продление части отрицательных эффектов",
              "Городские / Боец; официальная карточка"
            ],
            [
              "Hobgoblin",
              "Использовать уже сделанные вложения, контроль эффектами",
              "Официальные описания команды и навыков; актуальный допуск проверить в игре"
            ],
            [
              "Vulture",
              "Использовать готового бойца; замедление и урон по ослабленным целям",
              "Официальные описания способностей; актуальный допуск проверить в игре"
            ]
          ]
        }
      },
      {
        "title": "Другие кандидаты, если не хватает поддержки",
        "paragraphs": [
          "Riot, Venom и Toxin относятся к симбиотам. Поэтому, если на волнах не хватает восстановления, можно рассмотреть городского Anti-Venom. В его карточке есть очистка блокировки лечения, лечение союзников и возможность воскресить симбиота. Scream тоже имеет Городские и инструменты снятия положительных эффектов и замедления. Эти двое — альтернативы под уже вложенные ресурсы, а не рекомендация срочно качать старых персонажей с нуля до GT21.",
          "Если развиваете Удивительные Мстители, обратите внимание на Spider-Woman (Julia): в опубликованном описании она Городской / Контролёр, часть умений помогает мешать противникам. При этом в том же анонсе Rachel Cole-Alves указана как Глобальный. Не считать всю Удивительные Мстители городским составом: актуальную маркировку необходимо перепроверять в ростере. Ищите эффекты, работающие именно вне рейдов."
        ]
      },
      {
        "title": "В каком порядке тратить ресурсы 21-го тира",
        "steps": [
          "Отфильтруйте персонажей по признаку «Городской», откройте карточки и исключите эпических, легендарных и мифических персонажей. Сначала выпишите тех, кто уже имеет GT21.",
          "Выберите недостающего защитника или источник восстановления, если отряд не переживает старт боя. Если выживания достаточно, следующий кандидат должен решать проблему контроля или урона.",
          "Сравните стоимость недостающих компонентов экипировки у каждого подходящего героя. Сохраните материалы для следующих групп, а не повышайте несколько запасных персонажей одновременно.",
          "В анонсированном на 27 декабря — 14 января событии Annihilus Heist заявлены очки за развитие героев, включая максимальный GT21. До старта проверьте актуальное расписание и условия в игре; отложить повышение имеет смысл только если вы действительно успеваете и это выгодно."
        ]
      },
      {
        "title": "Как оценить отряд после первой попытки",
        "list": [
          "Если отряд гибнет быстро, сначала выясните, какого защитного эффекта или восстановления не хватает. Недостаток урона не является причиной каждой неудачи.",
          "Если враги постоянно получают усиления и лечатся, используйте проверенные эффекты запрета лечения, снятия усилений и блокировки способностей.",
          "Если отдельные навыки не работают, перечитайте ограничения режима и условия числа союзников с заданным тегом.",
          "Не оценивайте пятёрку только по общей силе. Отмечайте фактический прогресс узла и расход ресурсов. При отсутствии прогресса меняйте план до следующего дорогого повышения."
        ],
        "paragraphs": [
          "Городская пятёрка — только часть пути к Аннигилусу. Следом нужны другие группы, поэтому цель — открыть очередные узлы с минимальными лишними вложениями, а не собрать все возможные команды. Общие требования остальных миссий разобраны в соседнем гайде MGGA."
        ]
      }
    ],
    "sources": [
      {
        "name": "Scopely — условия миссий Dark Dimension IX",
        "url": "https://marvelstrikeforce.com/ja/updates/the-annihilus-sagas-epic-conclusion"
      },
      {
        "name": "Scopely — персонажи Insidious Six",
        "url": "https://marvelstrikeforce.com/zhs/updates/blog-update-01-16-26"
      },
      {
        "name": "Scopely — Hobgoblin и его способности",
        "url": "https://marvelstrikeforce.com/de/updates/blog-update-09-05-25"
      },
      {
        "name": "Scopely — описание способностей Vulture",
        "url": "https://marvelstrikeforce.com/en/updates/blog-update-10-27-23"
      },
      {
        "name": "Scopely — Riot",
        "url": "https://marvelstrikeforce.com/en/characters/Riot"
      },
      {
        "name": "Scopely — Venom",
        "url": "https://marvelstrikeforce.com/en/characters/Venom"
      },
      {
        "name": "Scopely — Toxin",
        "url": "https://marvelstrikeforce.com/en/characters/Toxin"
      },
      {
        "name": "Scopely — Anti-Venom",
        "url": "https://marvelstrikeforce.com/en/characters/AntiVenom"
      },
      {
        "name": "Scopely — Scream",
        "url": "https://marvelstrikeforce.com/characters/Scream/abilities"
      },
      {
        "name": "Scopely — Amazing Avengers, первоначальные признаки",
        "url": "https://marvelstrikeforce.com/it/updates/blog-update-6-25-26"
      },
      {
        "name": "Scopely — анонс Annihilus Heist от 18 декабря",
        "url": "https://marvelstrikeforce.com/zhs/updates/blog-update-12-18-26"
      }
    ]
  },
  {
    "id": "warframe-void-relics",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Warframe: как открыть реликвии Бездны и получить Прайм-детали",
    "sub": "Пошаговый гайд новичку: где добывать обычные реликвии, как выбрать разлом Бездны, собрать 10 реагента и улучшить шанс редкой награды.",
    "time": 5,
    "intro": "Реликвию Бездны в Warframe открывают не из инвентаря, а в миссии разлома соответствующего типа. Выберите реликвию перед стартом, соберите 10 единиц реагента, выполните задание и выберите награду на экране результатов. Так можно получать чертежи и детали Прайм-снаряжения без покупки наборов за реальные деньги. Гайд посвящён обычным реликвиям Лит, Мезо, Нео и Акси; проверка источников — 23 декабря 2026 года.",
    "sections": [
      {
        "title": "Что такое реликвии и где их взять",
        "paragraphs": [
          "У каждой конкретной реликвии есть свой набор возможных наград. Если нужна определённая Прайм-деталь, ищите реликвию с этой деталью в списке наград.",
          "Первые реликвии собирайте в доступных миссиях Звёздной карты и Бездны. Они также встречаются в наградах некоторых бесконечных заданий и наборах за репутацию. Доступность и списки наград меняются.",
          "Даже если реликвия более высокого типа, её содержимое не обязано быть ценнее всех наград Лит. Смотрите конкретный список возможных предметов; старые реликвии могут оставаться в инвентаре после прекращения их обычного выпадения."
        ],
        "table": {
          "headers": [
            "Тип",
            "С чего начать"
          ],
          "rows": [
            [
              "Лит",
              "Вариант для первых открытий и доступных ранних миссий"
            ],
            [
              "Мезо",
              "Искать разлом соответствующего типа на пройденной карте"
            ],
            [
              "Нео",
              "Проверить доступные более продвинутые задания и текущие награды"
            ],
            [
              "Акси",
              "Целенаправленно искать нужную реликвию на доступных более сложных заданиях"
            ]
          ]
        }
      },
      {
        "title": "Как открыть реликвию: инструкция из шести шагов",
        "steps": [
          "В навигации Орбитера откройте список активных разломов Бездны. Выберите задание, на которое уже имеете доступ.",
          "Выберите миссию с типом реликвии, который хотите открыть. Разлом Лит не подходит для реликвии Акси.",
          "На экране выбора снарядите конкретную реликвию. Если идёте за определённой деталью, проверьте список наград ещё до запуска.",
          "Во время миссии уничтожайте заражённых энергией разлома противников и подбирайте реагент. Следите за счётчиком: нужно 10 единиц лично вам.",
          "Выполните цель задания. В бесконечной миссии следите за отдельным циклом открытия и выбором реликвии на следующий этап.",
          "На экране наград выберите нужный предмет. Если играли в отряде и другие участники успешно открыли реликвии, можно выбрать одну из предложенных ими наград."
        ],
        "paragraphs": [
          "Для новичка удобны относительно простые доступные разломы. В публичной группе не спешите к выходу, пока не набрали реагент, и следите за состоянием остальных участников. Сам факт прохождения задания без 10 реагента не даёт полноценного открытия."
        ]
      },
      {
        "title": "Когда улучшать реликвию следами Бездны",
        "paragraphs": [
          "На Орбитере через сегмент реликвий Бездны можно повысить качество реликвии за следы Бездны. Улучшение перераспределяет вероятности в пользу более редких наград, но не гарантирует конкретную деталь. Откройте карточку реликвии и сравните шансы до и после улучшения.",
          "Если вам нужна обычная награда, не улучшайте реликвию автоматически. Если ищете редкую деталь, сохраните следы для тех попыток, которые действительно могут её принести. Сбор группы с одинаковой реликвией и нужным качеством (групповой запуск сияющих реликвий (radshare)) даёт больше возможностей выбрать искомую награду."
        ],
        "table": {
          "headers": [
            "Задача",
            "Тактика"
          ],
          "rows": [
            [
              "Нужна обычная деталь",
              "Открывать без лишних затрат следов"
            ],
            [
              "Нужен редкий чертёж",
              "Проверить улучшение и согласовать одинаковые реликвии с группой"
            ],
            [
              "Нужны разные детали или Форма",
              "Открывать доступные реликвии и выбирать полезную награду"
            ],
            [
              "Нет нужной реликвии",
              "Проверить список наград и источники или обмен с игроками"
            ]
          ]
        }
      },
      {
        "title": "Что делать, если разлом не открывается или не набирается реагент",
        "list": [
          "Нет задания в списке: проверьте доступ к узлу Звёздной карты и дождитесь подходящего разлома.",
          "Реликвия не видна при выборе: вероятно, не совпадает её тип с выбранным разломом.",
          "Счётчик реагента остановился: не торопитесь завершать задание; следите за появлением осквернённых разломом врагов и подбирайте выпавшие предметы.",
          "Вместо нужной детали выпала другая: поиск награды случайный, даже у улучшенной реликвии. Проверьте список наград и продолжайте с нужной реликвией."
        ]
      },
      {
        "title": "Куда девать полученные Прайм-детали",
        "paragraphs": [
          "Чертежи и компоненты используйте в Кузнице для создания Прайм-оружия и варфреймов. Сначала проверьте полный список деталей искомого предмета. Не обменивайте единственный нужный компонент до завершения набора.",
          "Лишние подходящие Прайм-детали и чертежи можно обменять на дукаты в киосках на реле или продать другим игрокам через разрешённую игровую торговлю, если предмет поддерживает обмен. Не обещайте себе фиксированный доход: цены и спрос меняются.",
          "Если только начали, выбирайте доступные разломы и открывайте реликвии параллельно с продвижением по Звёздной карте. Сначала освоить механику полезнее, чем повторять сложный маршрут фарма до открытия необходимых миссий."
        ]
      }
    ],
    "sources": [
      {
        "name": "Digital Extremes — Relic Hunting 101",
        "url": "https://www.warframe.com/en/news/relic-hunting-101"
      },
      {
        "name": "Digital Extremes — Prime Legends: путь через реликвии",
        "url": "https://www.warframe.com/en/shop/prime/legends"
      }
    ]
  },
  {
    "id": "poe2-loot-filter",
    "title": "Как установить лут-фильтр в Path of Exile 2 на ПК и консолях",
    "sub": "Настраиваем фильтр добычи через аккаунт, выбираем подходящую строгость и решаем проблемы со списком фильтров.",
    "time": 4,
    "intro": "Фильтр добычи помогает видеть важные предметы и не тратить время на мусор. Подпишитесь на подходящий фильтр на официальном сайте Path of Exile 2 и выберите его в игре: устанавливать стороннюю программу не нужно.",
    "sections": [
      {
        "title": "Установка через официальный сайт",
        "steps": [
          "Войдите на сайт Path of Exile 2 под аккаунтом, которым пользуетесь в игре. Если играете на консоли, проверьте, что подключён нужный игровой аккаунт.",
          "Откройте каталог Фильтры предметов (ссылка приведена в источниках). Если каталог предлагает выбрать игру, оставьте Path of Exile 2, а не первую часть.",
          "Найдите фильтр от известного автора, например NeverSink, откройте его страницу и подпишитесь через Подписаться.",
          "Зайдите в игру на персонажа. В настройках на вкладке Game («Игра») найдите выпадающий список Фильтр предметов («Фильтр предметов»). Выберите подписанный фильтр и сохраните изменения.",
          "Проверьте отображение добычи на обычной локации. Если фильтр не появился, обновите список или перезапустите игру."
        ]
      },
      {
        "title": "Какую строгость выбрать",
        "paragraphs": [
          "Фильтр не улучшает выпадающие предметы и не меняет вероятность добычи. Он помогает заметить полезное и не тратить время на ненужные предметы. Строгость определяет, сколько предметов останется видимыми."
        ],
        "list": [
          "Мягкий (Soft) — мягкий вариант, если вы только знакомитесь с предметами и не хотите случайно пропустить экипировку.",
          "Обычный (Regular) или Умеренно строгий (Semi-Strict) — удобная отправная точка для прокачки и первых этапов освоения игры; автор NeverSink рекомендует Умеренно строгий (Semi-Strict) новичкам.",
          "Строгий (Strict) и более строгие — после того как вы понимаете, какие базы и ресурсы нужны вашему персонажу. Не выбирайте максимальную строгость только потому, что она популярна."
        ]
      },
      {
        "title": "Что делать, если вы не видите нужные предметы",
        "paragraphs": [
          "Временно переключитесь на более мягкий фильтр или вариант без фильтра. Если нужная вещь появляется, причина именно в правилах отображения. Для оружия, которое требуется конкретному билду, проверяйте правила базовых предметов и их уровней отдельно. Например, фильтр, удобный для опытного персонажа, может скрывать вещи, которые ещё полезны при прокачке.",
          "Для индивидуальных настроек NeverSink предлагает FilterBlade: там можно изучать и настраивать правила под свою сборку. Если вы скачиваете локальный файл, отслеживайте обновления после патчей. Подписка удобнее, когда автор регулярно обновляет фильтр."
        ]
      },
      {
        "title": "Фильтр не работает: короткая проверка",
        "list": [
          "Совпадает ли аккаунт на сайте и в игре?",
          "Выбран ли фильтр именно для PoE 2?",
          "Применены ли настройки после выбора фильтра?",
          "Совместима ли версия фильтра с установленным обновлением игры?",
          "Правильной ли строгости вы придерживаетесь?"
        ],
        "paragraphs": [
          "Не вводите пароль на случайных сайтах, рекламирующих «улучшенный дроп». Начните с официального каталога и репозитория автора. Фильтр не является средством автоматической торговли или повышения шанса выпадения предметов."
        ]
      }
    ],
    "sources": [
      {
        "name": "Grinding Gear Games — каталог фильтров Path of Exile 2",
        "url": "https://pathofexile2.com/item-filter/ladder"
      },
      {
        "name": "NeverSink — документация фильтра PoE 2",
        "url": "https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2/blob/main/README.md"
      },
      {
        "name": "FilterBlade — настройка фильтра",
        "url": "https://www.filterblade.xyz/"
      },
      {
        "name": "All Things How — инструкция по подключению фильтра",
        "url": "https://allthings.how/path-of-exile-2-loot-filter/"
      }
    ],
    "cat": "guides",
    "date": "2026-12-23"
  },
  {
    "id": "minecraft-play-with-friends",
    "title": "Как играть в Minecraft с другом: Java, Bedrock и подключение к миру",
    "sub": "Выбираем способ игры по интернету или локальной сети, разбираем Realms, серверы и частые ошибки подключения.",
    "time": 5,
    "intro": "Сначала выясните, какая редакция Minecraft установлена у вас и у друга. Java Edition и Bedrock Edition — разные версии, и обычный мультиплеер между ними не поддерживается. Если редакции совпадают, выберите один из подходящих способов: локальная сеть, мир друга, сервер или Realms.",
    "sections": [
      {
        "title": "Как понять, какая версия у вас",
        "paragraphs": [
          "Откройте Minecraft Launcher на компьютере и посмотрите выбранное издание. На современных мобильных устройствах и консолях обычно используется Bedrock Edition. На ПК могут быть обе редакции. Совпадения слова Minecraft недостаточно: проверьте и редакцию, и версию игры."
        ],
        "list": [
          "Java + Java: локальная сеть, Java-сервер или Java Realms.",
          "Bedrock + Bedrock: мир друга через интернет, сервер или Bedrock Realms.",
          "Java + Bedrock: штатно не соединяются напрямую; для простой игры вдвоём лучше использовать одинаковую редакцию."
        ]
      },
      {
        "title": "Bedrock Edition: как подключиться к миру друга",
        "steps": [
          "Оба игрока должны войти в свои учётные записи Microsoft и добавить друг друга в друзья по игровому имени (Игровой тег (Gamertag)).",
          "Хозяин запускает существующий или новый мир с разрешённой сетевой игрой.",
          "Второй игрок открывает экран «Играть», переходит к друзьям и выбирает доступный мир хозяина.",
          "Если мир не появился, проверьте разрешения мультиплеера, сетевое подключение, актуальность версии и статус хозяина."
        ],
        "paragraphs": [
          "На консолях для сетевой игры могут потребоваться подписка платформы и соответствующие настройки. Если пользователь играет с детской учётной записи, разрешения меняет родитель или организатор семейной группы. Не обходите семейные ограничения."
        ]
      },
      {
        "title": "Java Edition: игра через одну сеть Wi-Fi",
        "steps": [
          "Подключите оба компьютера к общей локальной сети.",
          "На компьютере хозяина откройте одиночный мир и через меню паузы выберите «Открыть для сети» (Открыть для сети).",
          "Проверьте доступность режима игры, затем запустите LAN-мир.",
          "Друг открывает «Сетевая игра» (Сетевая игра) и ищет локальную игру в списке."
        ],
        "paragraphs": [
          "Этот вариант удобен, когда вы находитесь в одной квартире. Если друзья живут в разных местах, выбирайте сервер или Realms. Не отключайте брандмауэр полностью ради подключения к игре."
        ]
      },
      {
        "title": "Сервер или Realms: когда это удобнее",
        "paragraphs": [
          "Обычный сервер позволяет заходить по его адресу. В Java Edition адрес добавляется в меню сетевой игры. Официальный сервис Realms предоставляет отдельный мир по подписке: хозяин приглашает участников, а мир не зависит от запущенной игры хозяина. Перед оплатой проверьте совместимую редакцию и условия сервиса для вашей платформы и региона."
        ]
      },
      {
        "title": "Почему не получается зайти к другу",
        "list": [
          "Не совпадает редакция или версия клиента.",
          "Хозяин мира вышел из игры или запретил присоединение.",
          "Не выполнен вход в нужный аккаунт либо ограничена сетевая игра.",
          "Для сервера указан неправильный адрес или сервер недоступен.",
          "Для Realms не принято приглашение."
        ],
        "paragraphs": [
          "Начните проверку с простого нового мира без модов и дополнений. Если соединение работает там, ищите причину в настройках конкретного мира, совместимости контента или версии."
        ]
      }
    ],
    "sources": [
      {
        "name": "Minecraft Help — требования к сетевой игре",
        "url": "https://help.minecraft.net/hc/en-us/articles/35930809028749-Minecraft-Requirements-to-Play-Minecraft-Multiplayer-Games"
      },
      {
        "name": "Minecraft Help — игра в мире друга в Bedrock",
        "url": "https://help.minecraft.net/hc/en-us/articles/24122512131213"
      },
      {
        "name": "Minecraft — руководство по серверам и LAN",
        "url": "https://www.minecraft.net/en-us/article/how-play-minecraft-server"
      },
      {
        "name": "Minecraft — способы игры с друзьями",
        "url": "https://www.minecraft.net/en-us/play-with-friends"
      }
    ],
    "cat": "guides",
    "date": "2026-12-23"
  },
  {
    "id": "warframe-beginner-progression",
    "title": "Warframe: что делать новичку после обучения — план развития",
    "sub": "Как двигаться по Звёздной карте, улучшать оружие модами и не тратить ресурсы на ненужные предметы.",
    "time": 4,
    "intro": "В Warframe не нужно сразу осваивать все активности. На старте лучше пройти вступительные задания, выбрать ближайшую цель на Звёздной карте и постепенно усилить имеющееся снаряжение. Такой подход открывает новые системы естественно, не заставляя разбираться во всём одновременно.",
    "sections": [
      {
        "title": "Первые задания и Орбитер",
        "paragraphs": [
          "После вступления выполните Приз Вора («Приз Вора»). Задание знакомит с функциями корабля: навигацией, арсеналом, кузницей и другими системами. Отмеченные цели ведут по нужным этапам; список сюжетных заданий проверяйте в Кодексе. Если действие недоступно, обратите внимание на требования к заданию."
        ],
        "list": [
          "Арсенал — меняет оружие, варфрейм и установленные улучшения.",
          "Кузница — создаёт предметы из чертежей и ресурсов.",
          "Звёздная карта — показывает доступные миссии и требования к дальнейшему продвижению."
        ]
      },
      {
        "title": "Звёздная карта — основной маршрут",
        "paragraphs": [
          "Выберите ближайший незакрытый узел и выполняйте условия переходов между планетами (Узлы сопряжения). Это даёт доступ к ресурсам, новым заданиям и видам миссий. Если после нескольких попыток вы не справляетесь с одним узлом, сначала улучшите снаряжение, а не пытайтесь решить проблему покупкой нового варфрейма."
        ],
        "steps": [
          "Закройте доступные сюжетные задания.",
          "Откройте путь к ближайшему переходу и выполните его условия.",
          "Получайте ресурсы по пути и создавайте интересующее оружие из доступных чертежей.",
          "Возвращайтесь к непройденным миссиям после усиления."
        ]
      },
      {
        "title": "Почему моды важнее простого повышения уровня",
        "paragraphs": [
          "Уровень оружия сам по себе не заменяет правильно установленные моды. Зайдите в арсенал и откройте улучшения: у предметов есть ограниченная вместимость, а моды расходуют её. Повышение ранга мода усиливает его эффект, но может повысить стоимость вместимости.",
          "Не пытайтесь улучшить сразу всё. Для начала выберите основное оружие и один варфрейм. Распределяйте ресурсы так, чтобы оружие наносило достаточный урон, а персонаж переживал обычные столкновения. Когда понимаете, почему конкретный мод помогает, переносите идею на другие сборки."
        ]
      },
      {
        "title": "Ранг мастерства, ресурсы и кузница",
        "paragraphs": [
          "Ранг мастерства связан с развитием разного снаряжения и испытаниями. Новый ранг открывает часть оружия и игровых возможностей. Поэтому полезно освоить разные предметы, но не нужно менять основную рабочую сборку прямо перед сложной миссией.",
          "Чертежи можно получать в игре и на рынке. Перед созданием найдите требуемые ресурсы и проверьте, есть ли место для нового предмета. Не расходуйте редкие ресурсы на каждую временную пушку."
        ]
      },
      {
        "title": "Что делать в ближайшие несколько игровых вечеров",
        "list": [
          "Вечер 1: завершить вступление, разобраться с картой и арсеналом.",
          "Вечер 2: пройти ближайшие узлы и установить полезные моды.",
          "Вечер 3: создать предмет по чертежу и открыть следующий переход.",
          "Дальше: чередовать сюжетные задания, открытие карты и улучшение снаряжения."
        ],
        "paragraphs": [
          "Любите исследовать открытые зоны? Отвлекайтесь на них между заданиями, затем возвращайтесь к развитию Звёздной карты."
        ]
      }
    ],
    "sources": [
      {
        "name": "Digital Extremes — руководство для новых игроков Warframe",
        "url": "https://www.warframe.com/en/news/new-player-guide"
      },
      {
        "name": "Digital Extremes — задание Vor’s Prize",
        "url": "https://www.warframe.com/en/guides/quest-guide/vors-prize"
      },
      {
        "name": "Digital Extremes — руководство по модам",
        "url": "https://www.warframe.com/en/news/mods-guide"
      }
    ],
    "cat": "guides",
    "date": "2026-12-23"
  },
  {
    "id": "stardew-valley-first-spring",
    "title": "Stardew Valley: что делать первой весной и какие культуры посадить",
    "sub": "Простой план на первый сезон: стартовые семена, шахты, энергия и расчёт времени до урожая.",
    "time": 5,
    "intro": "Первая весна в Stardew Valley длится 28 игровых дней. Её не нужно превращать в гонку за максимальной прибылью: достаточно наладить небольшой огород, познакомиться с деревней и собрать ресурсы для следующих сезонов. В этом гайде — спокойный план для новичка.",
    "sections": [
      {
        "title": "День 1: начните с маленького хозяйства",
        "paragraphs": [
          "На большинстве карт фермы вы получите 15 семян пастернака; на карте Луговая ферма старт отличается — там есть курятник, куры и сено. Выберите небольшой участок возле дома, освободите нужные клетки, обработайте почву, посадите семена и полейте их. Не расчищайте всю ферму в первый день: это расходует энергию, которая пригодится для исследования долины."
        ],
        "steps": [
          "Посадите стартовые культуры или займитесь уходом за животными на Луговая ферма.",
          "Оставьте удобные дорожки к дому, сундукам и посевам.",
          "Посмотрите задания и объявления, познакомьтесь с ближайшими локациями.",
          "Вовремя возвращайтесь домой."
        ]
      },
      {
        "title": "Какие культуры посадить",
        "paragraphs": [
          "Пастернак, картофель и цветная капуста созревают с разной скоростью. Не стоит вкладывать все деньги в одну культуру, пока вы не понимаете собственный график полива."
        ],
        "table": {
          "headers": [
            "Культура",
            "Рост без ускорителей",
            "Для чего"
          ],
          "rows": [
            [
              "Пастернак",
              "4 дня",
              "Быстрый первый урожай"
            ],
            [
              "Картофель",
              "6 дней",
              "Средний срок ожидания"
            ],
            [
              "Цветная капуста",
              "12 дней",
              "Долгий цикл, посадить заранее"
            ]
          ]
        }
      },
      {
        "title": "Почему важен календарь",
        "paragraphs": [
          "Большинство весенних культур перестанет расти при переходе к лету. Считайте оставшиеся дни до конца 28-го числа с учётом фактического полива. Например, при посадке пастернака 24-го числа и своевременном ежедневном поливе урожай будет готов 28-го; пропущенный день может лишить вас урожая. Для поздних посевов выбирайте культуры с коротким сроком роста.",
          "Если хотите выращивать более 15 растений одновременно, не забывайте о воронах и защите посевов пугалом, когда оно станет доступно. Удобнее расширить огород чуть позже, чем тратить всю утреннюю энергию на полив."
        ]
      },
      {
        "title": "С 5-го дня: знакомство с шахтами",
        "paragraphs": [
          "Шахты открываются на пятый день первой весны. Возьмите еду и освободите место в инвентаре. Исследуйте несколько этажей, добывайте руду и камень, а при истощении запаса энергии возвращайтесь. В дальнейшем материалы помогут улучшать инструменты и строить полезные предметы."
        ]
      },
      {
        "title": "Как распределить сезон",
        "list": [
          "Первая неделя: небольшой огород, знакомство с жителями, подготовка к шахтам.",
          "Вторая неделя: постепенно расширяйте посевы и выбирайте между рыбалкой и шахтами.",
          "Третья неделя: собирайте материалы и готовьте хозяйство к лету.",
          "Последние дни: собирайте урожай, не сажайте весенние культуры, которые не успеют созреть."
        ],
        "paragraphs": [
          "Не бойтесь потерять немного игрового времени. В Stardew Valley можно продолжать игру после первого года, а неидеальная первая весна не означает проигрыш."
        ]
      }
    ],
    "sources": [
      {
        "name": "Stardew Valley Wiki — начало игры",
        "url": "https://stardewvalleywiki.com/Getting_Started"
      },
      {
        "name": "Stardew Valley Wiki — культуры",
        "url": "https://stardewvalleywiki.com/Crops"
      },
      {
        "name": "Stardew Valley Wiki — сезоны",
        "url": "https://stardewvalleywiki.com/Seasons"
      },
      {
        "name": "Stardew Valley Wiki — шахты",
        "url": "https://stardewvalleywiki.com/The_Mines"
      }
    ],
    "cat": "guides",
    "date": "2026-12-23"
  },
  {
    "id": "terraria-first-boss-guide",
    "title": "Terraria: с чего начать и как подготовиться к Eye of Cthulhu",
    "sub": "Первые дни в новом мире, подходящее жилище, ресурсы, арена и подготовка к первому боссу.",
    "time": 5,
    "intro": "В Terraria хорошая подготовка к боссу начинается не с поиска редкого оружия, а с простой базы, исследования пещер и удобной арены. Eye of Cthulhu — один из ранних боссов игры, подходящий для знакомства с боями такого типа. Он не обязан быть первым: порядок зависит от вашего мира и действий.",
    "sections": [
      {
        "title": "Первый день: материалы и безопасная база",
        "steps": [
          "Срубите несколько деревьев топором, соберите древесину и сделайте верстак.",
          "Создайте простое укрытие: стены, фон, вход и источник света. Подготовьте безопасное место для хранения и изготовления снаряжения.",
          "Чтобы проверить, подходит ли помещение для NPC, воспользуйтесь режимом проверки жилья. Для обычной комнаты понадобятся подходящие стены, вход, свет, предмет типа стола и предмет типа стула.",
          "Поговорите с Guide. В его меню изготовления можно узнать рецепты для материалов, которые вы нашли."
        ]
      },
      {
        "title": "Что искать под землёй",
        "paragraphs": [
          "Собирайте руду, сундуки, полезные аксессуары и кристаллы жизни. Факелы, платформы и верёвки упрощают исследование. Не копайте слишком глубоко без удобного выхода и не тратьте всё время на одну шахту: разные пещеры дают разные возможности.",
          "Вернувшись домой, проверьте, что можно изготовить из добытых материалов. Ваша задача — улучшить защиту, найти удобное оружие и сделать передвижение более свободным."
        ]
      },
      {
        "title": "Арена для Eye of Cthulhu",
        "paragraphs": [
          "Подготовьте открытую площадку, где можно двигаться горизонтально и менять высоту. Несколько рядов деревянных платформ помогают менять траекторию и дистанцию; следите, чтобы между ними хватало места для прыжка. Уберите мешающие блоки и осветите участок.",
          "Проверьте управление до начала боя: пробегитесь по площадке, попробуйте сменить направление и пройти между уровнями. Чем меньше внимания уходит на стены и провалы, тем проще следить за боссом."
        ]
      },
      {
        "title": "Вызов босса и бой",
        "paragraphs": [
          "Eye of Cthulhu можно призвать с помощью Подозрительно выглядящего глаза (Подозрительно выглядящий глаз) только ночью. Босс также способен появиться сам при выполнении определённых условий. Начинайте подготовленный бой в начале ночи, чтобы осталось достаточно времени.",
          "На ранних стадиях удобно использовать оружие, с которым вы можете продолжать движение и наносить урон с безопасной дистанции. Не пытайтесь постоянно стоять на одном месте. Во второй фазе уделяйте особое внимание рывкам босса и выбирайте траекторию заранее."
        ]
      },
      {
        "title": "Если победить не получилось",
        "list": [
          "Не успеваете уклоняться — добавьте пространства и удобных платформ.",
          "Не хватает здоровья — исследуйте пещеры, улучшайте экипировку и подготовьте восстановление.",
          "Урон слишком мал — попробуйте оружие, подходящее под вашу дистанцию боя.",
          "Враг исчезает к утру — начинайте раньше и оцените темп боя."
        ],
        "paragraphs": [
          "На более высоких сложностях поведение босса меняется. Не воспринимайте советы для классического режима как гарантированный способ победить на Эксперт или Мастер."
        ]
      }
    ],
    "sources": [
      {
        "name": "Official Terraria Wiki — начало игры",
        "url": "https://terraria.wiki.gg/wiki/Beginners"
      },
      {
        "name": "Official Terraria Wiki — требования к жилью",
        "url": "https://terraria.wiki.gg/wiki/Comfort_item"
      },
      {
        "name": "Official Terraria Wiki — Eye of Cthulhu",
        "url": "https://terraria.wiki.gg/wiki/Eye_of_Cthulhu"
      },
      {
        "name": "Official Terraria Wiki — стратегии боя",
        "url": "https://terraria.wiki.gg/wiki/Guide%3AEye_of_Cthulhu_strategies"
      }
    ],
    "cat": "guides",
    "date": "2026-12-23"
  },
  {
    "id": "baldurs-gate-3-crossplay-guide",
    "title": "Как играть в Baldur’s Gate 3 с другом на ПК и консолях: кроссплей",
    "sub": "Подключаем аккаунты Larian, создаём совместную игру, открываем существующее сохранение и проверяем моды.",
    "time": 4,
    "intro": "В Baldur’s Gate 3 кроссплей появился в восьмом обновлении. Чтобы начать совместное приключение на разных поддерживаемых платформах, нужно включить кроссплей и использовать аккаунты Larian. Сначала убедитесь, что у всех участников установлена актуальная совместимая версия игры.",
    "sections": [
      {
        "title": "Подготовка аккаунтов и настроек",
        "steps": [
          "Войдите в аккаунт Larian, используя соответствующую кнопку в главном меню. Проверьте, что ваш платформенный аккаунт привязан к нему.",
          "Попросите остальных игроков сделать то же самое, используя собственные аккаунты.",
          "В настройках игрового процесса включите опцию Разрешить кроссплей («Разрешить кроссплей»).",
          "Через управление аккаунтом откройте список друзей Larian и добавьте нужных пользователей по их именам. Дождитесь принятия приглашения."
        ],
        "paragraphs": [
          "Если играете на консоли, проверьте и требования самой платформы к сетевой игре. Не передавайте пароль от аккаунта другу: достаточно игрового имени и приглашения."
        ]
      },
      {
        "title": "Новая совместная кампания",
        "steps": [
          "Откройте раздел Сетевая игра в главном меню.",
          "Выберите вкладку Кроссплей и создайте лобби.",
          "Проверьте параметры доступа и пригласите друзей.",
          "Запустите игру, когда все готовы."
        ]
      },
      {
        "title": "Как пригласить друга в уже начатую игру",
        "paragraphs": [
          "Необязательно начинать кампанию заново. В меню загрузки выберите нужное сохранение и проверьте наличие разрешения кроссплея для этого сохранения. После включения загрузите игру и откройте меню мультиплеера, чтобы пригласить друга.",
          "Перед изменением модов или настройками совместной игры лучше сохранить отдельную копию важного прохождения. Если друг не видит лобби, убедитесь, что вы открыли его именно в режиме Кроссплей."
        ]
      },
      {
        "title": "Ошибка совместимости модов",
        "paragraphs": [
          "При подключении система проверяет модификации участников. Если моды не совпадают, окно проверки подскажет, какие нужно установить, обновить или отключить. Для игры между ПК, Mac и консолями особенно важно, чтобы все применяемые моды были доступны на целевых платформах. Larian отдельно предупреждает о лимите 100 модов для таких многоплатформенных сохранений.",
          "Чтобы отделить ошибку соединения от проблемы модов, попробуйте создать отдельную тестовую кампанию без модификаций. Не удаляйте моды из основного прохождения наугад: это может повлиять на сохранение."
        ]
      },
      {
        "title": "Короткая проверка перед игрой",
        "list": [
          "У всех актуальная версия игры и привязанный аккаунт Larian.",
          "Кроссплей включён в настройках и в нужном сохранении.",
          "Приглашения в друзья приняты.",
          "Наборы модификаций совместимы.",
          "Игроки проверили сетевые требования своих платформ."
        ]
      }
    ],
    "sources": [
      {
        "name": "Larian Studios — Patch 8 и кроссплей",
        "url": "https://baldursgate3.game/news/the-final-patch-new-subclasses-photo-mode-and-cross-play_138"
      },
      {
        "name": "Larian Studios — подробная инструкция по кроссплею",
        "url": "https://baldursgate3.game/news/community-update-34-connecting-with-cross-play-hotfix-32_141"
      }
    ],
    "cat": "guides",
    "date": "2026-12-23"
  },
  {
    "id": "steam-game-wont-launch",
    "title": "Игра в Steam не запускается: что делать и как проверить файлы",
    "sub": "Пошаговая проверка для ПК с Windows: сохранения, обновления, игровые файлы и конфликтующие настройки.",
    "time": 4,
    "intro": "Если после запуска игры появляется ошибка, чёрный экран или окно закрывается, не начинайте с полной переустановки. Сначала выполните несколько обратимых проверок. В этом гайде используются стандартные функции Steam и Windows, без сторонних программ-«оптимизаторов».",
    "sections": [
      {
        "title": "1. Уточните, какая именно проблема",
        "paragraphs": [
          "Запишите текст ошибки и момент, в который она появляется. Если не запускается одна игра, проверяйте её файлы и настройки; если проблемы появились у многих игр, обратите внимание на системные обновления и драйверы. Проверьте системные требования и доступное место на диске.",
          "Если у игры важные локальные сохранения или моды, сначала сделайте копию по инструкции разработчика. Наличие облачной синхронизации не гарантирует сохранение каждой локальной конфигурации."
        ]
      },
      {
        "title": "2. Проверьте целостность игровых файлов через Steam",
        "steps": [
          "Закройте игру и перезапустите Steam.",
          "В библиотеке выберите нужную игру и откройте её свойства (через контекстное меню или значок шестерёнки).",
          "Перейдите к установленным файлам и выберите проверку их целостности.",
          "Дождитесь завершения процесса. Попробуйте запустить игру снова."
        ],
        "paragraphs": [
          "Steam сравнит файлы установки и при необходимости исправит повреждённые или недостающие данные. Некоторые локальные настройки могут не пройти проверку — справка Steam указывает, что это не всегда ошибка. Если используете моды, проверка способна заменить изменённые игровые файлы."
        ]
      },
      {
        "title": "3. Проверьте обновления и параметры запуска",
        "paragraphs": [
          "Убедитесь, что игра завершила загрузку обновления. Если добавляли параметры запуска в свойствах игры, запишите их и временно уберите. Проверьте официальные инструкции разработчика по системным компонентам, поддерживаемым версиям Windows и видеодрайверов.",
          "Поставьте актуальный совместимый драйвер с официального сайта производителя видеокарты. Если сбой начался именно после его обновления, проверьте рекомендации разработчика игры и производителя. Не устанавливайте неизвестные пакеты драйверов."
        ]
      },
      {
        "title": "4. Исключите конфликт с модами или графикой",
        "paragraphs": [
          "Если раньше игра работала, а проблема появилась после установки модификации, отключите мод согласно инструкции автора и попробуйте чистый запуск. Для некоторых игр можно безопасно сбросить параметры графики через предусмотренную разработчиком функцию. Не удаляйте папки конфигурации и сохранения, если не знаете, что в них находится.",
          "Не отключайте антивирус и системную защиту целиком. Если защита сообщила об угрозе, проверьте файл через официальные источники."
        ]
      },
      {
        "title": "5. Когда обращаться в поддержку",
        "list": [
          "Ошибка повторяется после проверки и обновления игры.",
          "Проблема воспроизводится без модов.",
          "Есть конкретный код ошибки или журнал сбоя.",
          "Другие игры работают нормально."
        ],
        "paragraphs": [
          "Подготовьте название игры, версию, характеристики ПК, текст ошибки и список уже опробованных действий. Это полезнее, чем переустанавливать Steam несколько раз или скачивать случайные DLL."
        ]
      }
    ],
    "sources": [
      {
        "name": "Steam Support — проверка целостности файлов",
        "url": "https://help.steampowered.com/en/faqs/view/0C48-FCBD-DA71-93EB"
      },
      {
        "name": "Steam Support — ошибки обновления и установки",
        "url": "https://help.steampowered.com/en/faqs/view/21f5-8d5d-0141-7a5e"
      }
    ],
    "cat": "guides",
    "date": "2026-12-23"
  },
  {
    "id": "msf-dark-dimension-9-requirements",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Marvel Strike Force: Тёмное измерение IX — требования к героям и порядок прокачки",
    "sub": "Какие группы персонажей нужны для Annihilus, как проверить допуск к миссиям и не тратить экипировку 21-го тира впустую.",
    "time": 5,
    "intro": "Чтобы пройти Тёмное измерение IX и получить Annihilus, подготовьте команды персонажей с экипировкой 21-го тира. Ниже — требования миссий и рекомендуемый порядок вложений.",
    "sections": [
      {
        "title": "Какие герои допускаются к миссиям",
        "paragraphs": [
          "Для каждого этапа необходимо не менее пяти подходящих персонажей с экипировкой 21-го тира. Сверяйте требования по таблице миссий."
        ],
        "table": {
          "headers": [
            "Миссии",
            "Требования"
          ],
          "rows": [
            [
              "1–2",
              "Любые персонажи GT21"
            ],
            [
              "3–5",
              "Городские, кроме мифических, эпических и легендарных"
            ],
            [
              "6–8",
              "Космические, кроме мифических, эпических и легендарных"
            ],
            [
              "9–11",
              "Глобальные, кроме мифических, эпических и легендарных"
            ],
            [
              "12–13",
              "Легендарные или злодеи с признаком Эпические"
            ],
            [
              "14–15",
              "Мифические или эпические герои"
            ],
            [
              "16",
              "Любые персонажи GT21"
            ]
          ]
        }
      },
      {
        "title": "Сначала закрывайте ближайший обязательный этап",
        "steps": [
          "Откройте следующий недоступный узел и выпишите его ограничения.",
          "Посчитайте только героев с 21-м тиром, которые уже подходят по всем признакам.",
          "Отдельно отметьте тех, кто почти готов к повышению и входит в работающую команду.",
          "Планируйте недостающие позиции с учётом лечения или восстановления, контроля противников, защиты и урона. Не повышайте героя только ради общей силы отряда."
        ]
      },
      {
        "title": "Как избежать лишних расходов",
        "paragraphs": [
          "Разработчик ориентирует игроков примерно на 25 персонажей с GT21. Для первых и последних миссий без специальных ограничений можно использовать уже подходящих бойцов из основных групп. Не обязательно собирать новую пятёрку лишь для этих узлов.",
          "Проверяйте признаки каждого героя, а не только название команды: сильный легендарный боец, например, не подходит в обычные городские, космические и глобальные этапы. При выборе между кандидатами полезнее оценить взаимодействие с уже прокачанными героями, чем копировать чужой состав без учёта своего ростера."
        ]
      },
      {
        "title": "Когда тратить накопленную экипировку",
        "paragraphs": [
          "В анонсе Scopely от 18 декабря было заявлено событие Annihilus Heist на период с 27 декабря по 14 января; за повышение до GT21 предполагается начисление большего количества очков, чем за другие уровни экипировки. Если вы пока не торопитесь открывать следующий узел, проверьте актуальные условия события и награды после его старта. Условия могут измениться.",
          "Цель первого прохода — довести до допуска очередную подходящую пятёрку и получить доступ к следующей группе миссий. Состав выбирайте по собственным ресурсам, а не по условному общему рейтингу."
        ]
      }
    ],
    "sources": [
      {
        "name": "Scopely — The Annihilus Saga’s Epic Conclusion",
        "url": "https://marvelstrikeforce.com/ja/updates/the-annihilus-sagas-epic-conclusion"
      },
      {
        "name": "Scopely — Doom Strike: Climb Into the New Year (18.12.2026)",
        "url": "https://marvelstrikeforce.com/it/updates/blog-update-12-18-26"
      }
    ]
  },
  {
    "id": "poe2-after-campaign-atlas",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Path of Exile 2: что делать после прохождения актов — первые карты Атласа в версии 1.0",
    "sub": "Порядок действий после кампании, подготовка персонажа к картам и новая логика получения очков Атласа.",
    "time": 4,
    "intro": "После финала кампании в Path of Exile 2 задача меняется: вместо продвижения по актам вы осваиваете карты и развиваете Атлас. В обновлении 1.0 кампания стала шестиглавной, а дерево Атласа было переработано. Если вы читали руководство для раннего доступа, сверяйте его с текущей версией игры. Этот маршрут опирается на официальные примечания к релизу и рассчитан на спокойное освоение поздней игры, а не на рекордную скорость.",
    "sections": [
      {
        "title": "Перед первой картой",
        "steps": [
          "Завершите актуальное задание кампании и проверьте, что получен доступ к Атласу. Старый персонаж, перешедший из раннего доступа, может уже иметь такой доступ.",
          "Откройте характеристики персонажа. Сначала оцените сопротивления стихиям, запас жизни или энергетического щита и защитные механики своего билда.",
          "Проверьте уровень и связки основных умений, настройки оружия и доступность нужных камней поддержки.",
          "Настройте фильтр добычи и освободите место в инвентаре. Сохраните несколько путевых камней подходящего уровня в запасе."
        ]
      },
      {
        "title": "Как двигаться по Атласу в 1.0",
        "paragraphs": [
          "Выбирайте доступный узел Атласа и подходящий путевой камень. Для начала полезнее пройти несколько карт с посильными модификаторами, чем тратить весь запас камней на слишком сложные области.",
          "В версии 1.0 очки основного дерева Атласа выдаются за соответствующие отмеченные карты в крепостях и за цели заданий. Для полной прокачки нового основного дерева требуется 75 очков, согласно примечаниям к релизу. Поэтому ориентируйтесь на значки и задания, а не на устаревшие советы о механике прежнего дерева."
        ],
        "list": [
          "Начинайте с задач Атласа, которые доступны вашему персонажу.",
          "Сравнивайте модификаторы камней с уязвимостями своего билда.",
          "Повышайте сложность постепенно, когда обычные противники и боссы перестают быть проблемой."
        ]
      },
      {
        "title": "Что менять, если на картах слишком сложно",
        "table": {
          "headers": [
            "Проблема",
            "Что проверить"
          ],
          "rows": [
            [
              "Герой погибает от обычных противников",
              "Защиту, сопротивления, восстановление и опасные модификаторы карты"
            ],
            [
              "Монстры умирают слишком медленно",
              "Основной источник урона, взаимодействие поддержки и свойства оружия или заклинаний"
            ],
            [
              "Не хватает ресурсов для умений",
              "Стоимость ключевых умений, восстановление и доступность альтернативной связки"
            ],
            [
              "Быстро заканчиваются камни",
              "Темп повышения сложности и запас посильных камней"
            ]
          ]
        }
      },
      {
        "title": "Не спешите менять весь билд",
        "paragraphs": [
          "Сначала исправьте конкретное слабое место: защиту, урон по одиночной цели, управление или восстановление ресурсов. Меняйте по одному элементу, чтобы понимать результат.",
          "Релиз 1.0 добавил новые классы и изменил баланс. Проверяйте дату любого билда и соответствие текущему патчу. Если выбранный билд рассчитан на дорогие предметы, сравните его с доступной вам версией до покупки экипировки."
        ]
      }
    ],
    "sources": [
      {
        "name": "Grinding Gear Games — Content Update 1.0.0: Full Release",
        "url": "https://pathofexile2.com/community/post/683/comment/1453"
      },
      {
        "name": "Grinding Gear Games — Full Release FAQ",
        "url": "https://pathofexile2.com/en/news/93"
      }
    ]
  }
],
 ...MANAGED_GUIDES.map(g=>resolveManagedGuide(g,editorial.guideUpdates)),
 ...[
  {
    "id": "dota-2-first-matches",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Dota 2: с чего начать новичку и как подготовиться к первым матчам",
    "sub": "Выбор роли, несколько героев для освоения, тренировка добиваний и командные цели в первых играх Доты 2.",
    "time": 3,
    "intro": "Dota 2 — командная игра пять на пять, где победа достигается уничтожением вражеского Древнего. Новичку полезнее освоить одну роль и несколько основных действий, чем сразу запоминать всех героев и предметы. Это вводный маршрут, а не рейтинг героев текущего патча.",
    "sections": [
      {
        "title": "Что выбрать до первого матча",
        "paragraphs": [
          "Начните с обучения и режима с ботами. Выберите героя, чьи способности понятны по описанию, и изучите, на какой позиции его обычно играют. Например, Снайпер позволит попрактиковаться в дистанционных атаках, а Crystal Maiden (Хрустальная дева) — в поддержке и позиционировании. Это примеры для знакомства, не универсальные мета-пики."
        ]
      },
      {
        "title": "Три навыка, которые стоит тренировать",
        "steps": [
          "Если играете на кор-позиции, потренируйте добивание крипов и покупку предметов по заранее выбранной сборке. Если выбрали поддержку, научитесь помогать своему кору и ставить обзор безопасно.",
          "Периодически проверяйте мини-карту, местонахождение союзников и доступные телепорты. Не уходите за противником, если путь не виден.",
          "После выигранной драки оцените, можно ли безопасно забрать башню или другую цель вместо погони за оставшимися врагами."
        ]
      },
      {
        "title": "Как пользоваться гайдами",
        "paragraphs": [
          "Выберите руководство для нужной позиции и актуальной версии игры. Сборку предметов корректируйте по матчу. Разберите одну собственную ошибку после игры: лишняя смерть, пропущенная волна или участие в драке без ресурсов. В этом разделе MGGA будут разбираться роли, сборки, обновления и киберспорт."
        ]
      }
    ],
    "sources": [
      {
        "name": "Valve — Dota 2, описание игры",
        "url": "https://store.steampowered.com/app/570/Dota_2/"
      },
      {
        "name": "Valve — Dota 2 и герои",
        "url": "https://www.dota2.com/international/format"
      }
    ]
  },
  {
    "id": "cs2-first-training",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Counter-Strike 2 (CS2): как настроиться на первые матчи",
    "sub": "Базовая настройка чувствительности и прицела, тренировка движения, знакомство с картами и режимами CS2.",
    "time": 3,
    "intro": "В Counter-Strike 2 важны не только точность и реакция, но и знание игровых карт, экономика раундов и взаимодействие с командой. Для начала выберите стабильные настройки, потренируйтесь в игровом режиме разминки и не пытайтесь сразу копировать конфигурацию профессионального игрока.",
    "sections": [
      {
        "title": "Настройки, с которых стоит начать",
        "steps": [
          "Выберите удобную чувствительность мыши и простой контрастный прицел. Проверяйте их в самой игре, не меняя одновременно несколько параметров.",
          "Подберите графические настройки под стабильную частоту кадров и читаемость изображения. Не устанавливайте сторонние оптимизаторы или подозрительные файлы конфигурации.",
          "Проверьте удобство голосовой связи и привычные клавиши игрового интерфейса."
        ]
      },
      {
        "title": "Практика перед соревновательной игрой",
        "paragraphs": [
          "Проведите несколько коротких тренировочных сессий. Сначала освойте прицеливание и остановку движения персонажа в игре. Затем изучите одну карту, точки появления и привычные игровые обозначения. Смотрите собственную статистику и меняйте только один параметр за тренировку."
        ]
      },
      {
        "title": "Чем отличается Премьер",
        "paragraphs": [
          "Премьер использует выбор и исключение карт, а игровой рейтинг CS показывает результат игрока в рейтинге этого режима. Перед переходом в него убедитесь, что понимаете базовые правила, игровой интерфейс и экономику. На MGGA будем публиковать настройки, игровые руководства, обновления и новости турниров."
        ]
      }
    ],
    "sources": [
      {
        "name": "Valve — Counter-Strike 2 в Steam",
        "url": "https://store.steampowered.com/app/730/CounterStrike2/"
      },
      {
        "name": "Valve — особенности CS2 и Premier",
        "url": "https://www.counter-strike.net/cs2"
      }
    ]
  },
  {
    "id": "swgoh-first-squad",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Star Wars: Galaxy of Heroes — как собрать первую команду",
    "sub": "Основы SWGOH: выбор цели, совместимые персонажи, способности и разумное распределение ресурсов.",
    "time": 3,
    "intro": "Star Wars: Galaxy of Heroes (SWGOH) — ролевая стратегия со сбором и развитием команд из разных эпох «Звёздных войн». На старте важнее синергия персонажей и понятная цель развития, чем максимальное количество открытых героев.",
    "sections": [
      {
        "title": "Выберите цель и проверьте требования",
        "paragraphs": [
          "Откройте доступный игровой режим или желаемое событие и посмотрите, каких персонажей и какие уровни развития оно требует. Сначала соберите основу одной совместимой команды. Не вкладывайте ресурсы во всех персонажей, которых удалось открыть."
        ]
      },
      {
        "title": "Как оценивать состав",
        "steps": [
          "Изучите лидерскую способность и признаки героев. Если командный бонус требует определённой фракции, случайный сильный персонаж может приносить меньше пользы.",
          "Определите, кто должен обеспечивать защиту, наносить основной урон и поддерживать союзников.",
          "Проверяйте требуемые уровни, звёзды и экипировку в конкретном событии. Планируйте улучшения с учётом ближайшей цели."
        ]
      },
      {
        "title": "Что развивать дальше",
        "paragraphs": [
          "После первых боёв сравните результат с затраченными ресурсами. Изучайте моды, скорость и способности по мере открытия систем, а когда появляется новая цель — заранее проверьте весь список требований. Раздел MGGA будет посвящён командам, контрсоставам, модам, флотам и событиям."
        ]
      }
    ],
    "sources": [
      {
        "name": "Electronic Arts — STAR WARS: Galaxy of Heroes",
        "url": "https://www.ea.com/games/starwars/galaxy-of-heroes"
      },
      {
        "name": "StarWars.com — описание игры",
        "url": "https://www.starwars.com/games-apps/star-wars-galaxy-of-heroes"
      }
    ]
  },
  {
    "id": "deadlock-how-to-start",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Deadlock: как начать играть и на что обратить внимание новичку",
    "sub": "Что известно об игре Valve, как проверить легальный доступ к тестированию и подготовиться к первым матчам.",
    "time": 3,
    "intro": "Deadlock сочетает стрельбу от третьего лица и командные задачи MOBA. Начните с освоения героя и линии, затем переходите к командным боям, покупке предметов и работе с картой.",
    "sections": [
      {
        "title": "Как проверить доступ",
        "steps": [
          "Откройте официальную карточку Deadlock в Steam и проверьте текущий статус.",
          "Если доступ по приглашениям сохраняется, уточните возможность приглашения у знакомого участника теста. Не приобретайте аккаунты и не вводите данные Steam на сайтах, обещающих ключи.",
          "Поскольку условия могут измениться, ориентируйтесь на актуальные сообщения Valve, а не на старые инструкции."
        ]
      },
      {
        "title": "С чего начинать освоение",
        "paragraphs": [
          "Если получили доступ, проверьте доступные режимы обучения. Выберите одного героя, изучите его умения, управление и текущие игровые цели. Тренируйте отдельно стрельбу, перемещение и общую работу на карте. Не покупайте предметы только потому, что они были рекомендованы в старом патче."
        ]
      },
      {
        "title": "Почему билды нужно проверять",
        "paragraphs": [
          "В игре на стадии разработки баланс и интерфейс могут меняться. Сверяйте дату руководства с последними официальными обновлениями. В разделе MGGA будем отслеживать информацию о доступе, изменения героев, сборки и особенности матчей."
        ]
      }
    ],
    "sources": [
      {
        "name": "Valve — Deadlock в Steam (статус разработки и доступ)",
        "url": "https://store.steampowered.com/app/1422450/Deadlock/"
      }
    ]
  },
  {
    "id": "magic-chess-first-board",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Magic Chess: Go Go — гайд новичку по командирам и синергиям",
    "sub": "Как освоить MCGG, выбирать командира, вести игровую экономику и собирать отряд с учётом текущего сезона.",
    "time": 3,
    "intro": "Magic Chess: Go Go (MCGG) — отдельная соревновательная автошахматная стратегия, в которой восемь участников собирают отряды и проходят серию раундов. Для старта важнее понимать связи между героями и экономику, чем пытаться собрать одну дорогую комбинацию в каждой игре.",
    "sections": [
      {
        "title": "Выбор командира и синергий",
        "paragraphs": [
          "Перед партией прочитайте умение выбранного командира и определите, какие действия оно поощряет. По ходу партии проверяйте признаки доступных героев и пороги синергии, описанные в интерфейсе. Не путайте список прошлосезонных комбинаций с действующими правилами."
        ]
      },
      {
        "title": "Как распределять ресурсы",
        "steps": [
          "В начале собирайте сильный доступный набор героев, а не ждите редкую карту или идеальный отряд.",
          "Сравнивайте полезность повышения уровня, обновления магазина и улучшения уже собранных фигур. Не тратьте все накопления на поиск одной фигуры без необходимости.",
          "Следите за составами соперников и меняйте расположение своего отряда, когда это помогает пережить следующий раунд."
        ]
      },
      {
        "title": "Что проверять после обновлений",
        "paragraphs": [
          "MOONTON регулярно меняет сезонный набор героев и синергии. Перед использованием билда проверяйте, доступны ли в вашем сезоне командир, фигуры и нужные эффекты. В разделе MGGA будем собирать комбинации, разборы командиров, игровые советы и обновления."
        ]
      }
    ],
    "sources": [
      {
        "name": "MOONTON Games — Magic Chess: Go Go, официальный анонс",
        "url": "https://en.moonton.com/news/195.html"
      },
      {
        "name": "MOONTON Games — пример сезонного обновления MCGG",
        "url": "https://en.moonton.com/news/364.html"
      }
    ]
  },
  {
    "id": "mlbb-first-role",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "Mobile Legends: Bang Bang — какую роль выбрать новичку",
    "sub": "Как разобраться с линиями MLBB, выбрать первых героев и понимать основные задачи команды.",
    "time": 3,
    "intro": "Mobile Legends: Bang Bang (MLBB) — мобильная командная MOBA. Характер героя важен, но выбор позиции и выполнение командных задач не менее значимы. Начните с одной линии и небольшого набора героев, чтобы освоить игру без перегрузки.",
    "sections": [
      {
        "title": "Пять привычных позиций",
        "table": {
          "headers": [
            "Позиция",
            "На чём сосредоточиться"
          ],
          "rows": [
            [
              "Линия опыта",
              "Выживаемость, развитие и участие в нужных командных боях"
            ],
            [
              "Линия золота",
              "Накопление золота и безопасное нанесение урона"
            ],
            [
              "Центр",
              "Контроль центральной линии и помощь соседним позициям"
            ],
            [
              "Лес",
              "Маршрут леса и работа с общими целями"
            ],
            [
              "Роум",
              "Помощь союзникам, обзор карты и инициатива в подходящий момент"
            ]
          ]
        }
      },
      {
        "title": "Выберите удобный стиль",
        "paragraphs": [
          "Попробуйте героев нескольких ролей в доступных тренировочных режимах. Перечитайте описание способностей, рекомендованные предметы и эмблемы. Если лучше получается помогать союзникам, не обязательно сразу выбирать героя, от которого ждут наибольшего урона."
        ]
      },
      {
        "title": "Как относиться к тир-листам",
        "paragraphs": [
          "Обновления меняют баланс, награды за линии и работу героев. Например, официальный патч от 16 декабря 2026 года изменил ряд параметров линии опыта и леса. Поэтому сверяйте версию любого гайда и оценивайте рекомендации на подходящей вам позиции. В MGGA будут разборы героев, сборок и обновлений."
        ]
      }
    ],
    "sources": [
      {
        "name": "MOONTON Games — Mobile Legends: Bang Bang",
        "url": "https://en.moonton.com/about/index.html"
      },
      {
        "name": "Mobile Legends — патч 2.2.38 от 16.12.2026",
        "url": "https://www.mobilelegends.com/news/articleldetail?newsid=3774759"
      }
    ]
  },
  {
    "id": "lol-first-position",
    "cat": "guides",
    "date": "2026-12-23",
    "title": "League of Legends (LoL) — как выбрать первую позицию и чемпиона",
    "sub": "Вводный гайд по Лиге легенд: пять позиций, особенности чемпионов и план первых тренировок.",
    "time": 3,
    "intro": "League of Legends — игра пять на пять, в которой команды стремятся уничтожить вражеский Нексус. Для первых матчей разбейте освоение игры на несколько задач: роль, умения одного-двух чемпионов, чтение мини-карты и понимание командных целей.",
    "sections": [
      {
        "title": "Как различаются позиции",
        "table": {
          "headers": [
            "Позиция",
            "Главная задача"
          ],
          "rows": [
            [
              "Верхняя линия",
              "Держать верхнюю линию и участвовать в нужных командных действиях"
            ],
            [
              "Лес",
              "Развиваться в лесу, помогать линиям и следить за нейтральными целями"
            ],
            [
              "Центр",
              "Работать на центральной линии и поддерживать другие участки карты"
            ],
            [
              "Нижняя линия",
              "Собирать ресурсы и наносить стабильный урон в подходящий момент"
            ],
            [
              "Поддержка",
              "Защищать союзников, организовывать обзор и помогать команде"
            ]
          ]
        }
      },
      {
        "title": "Чему учиться сначала",
        "steps": [
          "Попробуйте обучение и доступные игры с ботами. Выберите одного понятного чемпиона для понравившейся позиции.",
          "На линиях, где это необходимо, тренируйте добивания миньонов. На поддержке изучайте игровые способы помощи и контроля карты.",
          "После матча разберите одну конкретную ошибку и выберите навык для следующей игры."
        ]
      },
      {
        "title": "Не копируйте старую мету",
        "paragraphs": [
          "Сборки предметов и руны зависят от версии игры и соперника. Начните с понятной рекомендованной сборки, затем выясняйте, почему конкретные предметы помогают в определённых ситуациях. В разделе MGGA будем разбирать чемпионов, руны, предметы и изменения патчей."
        ]
      }
    ],
    "sources": [
      {
        "name": "Riot Games — League of Legends",
        "url": "https://www.leagueoflegends.com/en-us/"
      },
      {
        "name": "Riot Games — как играть",
        "url": "https://www.leagueoflegends.com/es-es/how-to-play/"
      },
      {
        "name": "Riot Games — чемпионы",
        "url": "https://www.leagueoflegends.com/en-us/champions/"
      }
    ]
  }
]
 ];
 // Structured authored guides: all text is escaped even though it is checked in.
 function guideFreshness(item){
  const f=item.freshness;if(!f)return "";
  const status=f.status==="needs_review"?"Требуется обновление после патча":f.status==="updated"?"Материал обновлён":f.status==="checked"?"Патч проверен":"Версия гайда";
  return '<aside class="source-box guide-freshness" aria-label="Актуальность гайда"><strong>'+safe(status)+'</strong><p>Версия материала: '+safe(f.contentPatch)+' · Проверка: '+safe(dateText(f.checkedAt))+'</p>'+(f.status==="needs_review"?'<p>Новый патч или сезон: '+safe(f.observedPatch)+'. Старая сборка сохранена как справочная; не считайте её актуальной.</p>':"")+(f.note?'<p>'+safe(f.note)+'</p>':"")+(f.source?'<p><a href="'+safeLink(f.source.url)+'" target="_blank" rel="noopener noreferrer">'+safe(f.source.name)+'</a></p>':"")+'</aside>';
 }
 function guideBody(item){
  const para=xs=>(xs||[]).map(p=>'<p>'+safe(p)+'</p>').join("");
  const list=(xs,tag)=>(xs?.length?'<'+tag+'>'+xs.map(x=>'<li>'+safe(x)+'</li>').join("")+'</'+tag+'>':"");
  const table=t=>t?'<div class="guide-table-wrap"><table class="guide-table"><thead><tr>'+t.headers.map(x=>'<th scope="col">'+safe(x)+'</th>').join("")+'</tr></thead><tbody>'+t.rows.map(r=>'<tr>'+r.map(c=>'<td>'+safe(c)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>':"";
  const m=item.maintenance;
  const temporary=m?.kind==="temporary"?'<aside class="source-box guide-freshness" aria-label="Срок события"><strong>Временное событие</strong><p>Указанный срок: '+safe(fmtTime.format(new Date(m.expiresAt)))+' мск. Проверка: '+safe(dateText(m.checkedAt))+'</p>'+(m.status==="needs_review"?'<p>Актуальность требует повторной проверки.</p>':"")+(m.note?'<p>'+safe(m.note)+'</p>':"")+(m.source?'<p><a href="'+safeLink(m.source.url)+'" target="_blank" rel="noopener noreferrer">'+safe(m.source.name)+'</a></p>':"")+'</aside>':"";
  return temporary+guideFreshness(item)+'<p>'+safe(item.intro)+'</p><nav class="guide-toc" aria-label="Содержание гайда"><strong>Содержание</strong><ul>'+item.sections.map((s,i)=>'<li><a href="#guide-'+(i+1)+'">'+safe(s.title)+'</a></li>').join("")+'</ul></nav>'+item.sections.map((s,i)=>'<section class="guide-section"><h2 id="guide-'+(i+1)+'">'+safe(s.title)+'</h2>'+para(s.paragraphs)+list(s.steps,"ol")+list(s.list,"ul")+table(s.table)+'</section>').join("");
 }
 for(const item of searchGuides){
  articles.push({...item,img:undefined,body:guideBody(item)});
 }
 const launchGuides = [
  {
    "id": "pc-fps-guide",
    "cat": "guides",
    "title": "Как повысить FPS без покупки новой видеокарты",
    "sub": "Проверяем настройки по одной и ищем причину просадок вместо установки сомнительных ускорителей.",
    "time": 4,
    "paragraphs": [
      "Начните с измерения. Выберите один и тот же участок игры с повторяемой нагрузкой, запишите среднюю частоту кадров и обратите внимание на заметные подёргивания. Если игра запускается через Steam, воспользуйтесь монитором производительности его оверлея. Сравнивайте одинаковые сцены, а не меню и открытый мир.",
      "Настройки графики. Сначала попробуйте снизить качество теней, отражений или объёмных эффектов, если они доступны. Меняйте один пункт за раз и повторяйте измерение. Если узким местом оказывается видеокарта, уменьшение внутреннего разрешения рендера или поддерживаемый игрой апскейлинг может помочь. Если проблема связана с процессором, эффект может быть слабее.",
      "Ровность важнее рекорда. Если кадры скачут между высокими и низкими значениями, попробуйте ограничить FPS до устойчивого уровня, который подходит вашему монитору. Оцените плавность управления, а не только максимальную цифру.",
      "Проверьте фоновые задачи и свободное место на диске. Не отключайте защиту Windows и не устанавливайте неизвестные «FPS-бустеры»: вместо этого используйте официальные обновления игры и драйверы производителя.",
      "Итог: сохраните понравившиеся настройки и вернитесь к исходным, если картинка стала хуже без заметного улучшения плавности. Результат зависит от конкретной игры и оборудования."
    ],
    "sources": [
      {
        "name": "Steam Support — монитор производительности",
        "url": "https://help.steampowered.com/en/faqs/view/3462-CD4C-36BD-5767"
      }
    ],
    "date": "2026-12-23"
  },
  {
    "id": "steam-buy-checklist",
    "cat": "guides",
    "title": "Как не ошибиться при покупке игры в Steam",
    "sub": "Что проверить до оплаты, чтобы выбрать игру под свой компьютер и свободное время.",
    "time": 4,
    "paragraphs": [
      "Начните со страницы игры. Сравните минимальные и рекомендуемые системные требования с вашим процессором, видеокартой и объёмом памяти. Это не гарантия определённого FPS: требования могут не учитывать нужное вам разрешение и качество картинки.",
      "Проверьте языки отдельно для интерфейса, субтитров и озвучки. Убедитесь, что заявлена поддержка вашего устройства ввода и нужного режима: одиночной игры, локального или сетевого кооператива. Если покупаете игру для двоих, уточните, нужны ли две копии.",
      "Посмотрите реальные игровые эпизоды и почитайте недавние отзывы, особенно о технических проблемах. Не принимайте отдельный негативный отзыв за доказательство общей проблемы; ищите повторяющиеся жалобы и отзывы игроков с похожим оборудованием.",
      "Если существует демоверсия, попробуйте её прежде покупки. Обратите внимание, нравится ли вам основной игровой процесс, комфортны ли шрифт и темп, как часто можно сохраняться.",
      "Перед оплатой сравните комплектации и актуальную цену в своём регионе. У Steam есть правила возврата; для типичной покупки игры действуют условия по сроку обращения и времени игры, существуют исключения. Уточните их на официальной странице, особенно при покупке дополнений или наборов. Не воспринимайте возврат как замену демоверсии."
    ],
    "sources": [
      {
        "name": "Steam — правила возврата",
        "url": "https://store.steampowered.com/steam_refunds/"
      }
    ],
    "date": "2026-12-23"
  },
  {
    "id": "deckbuilder-first-run",
    "cat": "guides",
    "title": "Пять решений для первого забега в сборщике колод",
    "sub": "Как перестать собирать случайные сильные карты и построить колоду, которая работает вместе.",
    "time": 5,
    "paragraphs": [
      "1. Выбирайте ответ на текущую угрозу. Если вас регулярно побеждают несколько слабых врагов, ищите способы убрать сразу несколько целей. Если не хватает выживаемости, не гонитесь исключительно за уроном.",
      "2. Не добавляйте карту автоматически. В играх, где можно пропустить награду, подумайте, хотите ли видеть эту карту в руке вместо уже имеющейся. Узкая, согласованная колода часто делает план более предсказуемым, но не является универсальным правилом.",
      "3. Считайте не только урон, но и ресурсы. Добор, защита, стоимость действия и порядок розыгрыша определяют, сможете ли вы реализовать задуманное. Сильная комбинация мало помогает, если её части почти никогда не оказываются вместе.",
      "4. Планируйте маршрут с учётом состояния героя. Рискованная битва может дать лучший приз, однако польза зависит от здоровья, состава колоды и возможности восстановиться. Иногда разумнее подойти к следующему этапу с меньшим количеством наград, но рабочим запасом ресурсов.",
      "5. После поражения найдите одно решение, которое можно было изменить. Не пытайтесь объяснить всё неудачным добором. Посмотрите, какой угрозы ваша колода не покрывала. Эти принципы полезны, например, в Slay the Spire, но конкретные правила отличаются от игры к игре."
    ],
    "sources": [
      {
        "name": "Slay the Spire — официальная страница Steam",
        "url": "https://store.steampowered.com/app/646570/Slay_the_Spire/"
      }
    ],
    "date": "2026-12-23"
  },
  {
    "id": "godot-first-2d",
    "cat": "gamedev",
    "title": "Первая 2D-игра в Godot: маршрут для новичка",
    "sub": "Простой авторский проект: доставляем светящиеся кристаллы к маяку, изучая управление и столкновения.",
    "time": 5,
    "paragraphs": [
      "Выберите маленькую задачу. Для тренировочного проекта MGGA предлагаем игру про сбор кристаллов: герой перемещается по экрану, подбирает предметы и доставляет их к маяку. Одна арена, три кристалла, условие победы. Пока не рисуйте полноценный мир.",
      "Создайте проект Godot 4 и сцену игрового поля. Используйте простой цветной прямоугольник или временный собственный спрайт для героя. Для управления заведите действия в Карта ввода (Input Map); CharacterBody2D подойдёт для персонажа с перемещением и столкновениями.",
      "Сделайте отдельную сцену кристалла с Area2D и CollisionShape2D. Сигнал пересечения можно использовать для подбора; храните количество собранных, обновляйте подпись на экране. Маяк тоже может быть зоной: проверяйте условие, собраны ли все предметы.",
      "Добавьте начало и завершение. Покажите короткую подсказку управления, состояние счётчика и возможность начать заново. Несколько простых препятствий добавляйте только после того, как весь цикл работает.",
      "Запустите игру несколько раз с нуля: можно ли случайно взять один предмет дважды? Понятна ли цель? Сбрасываются ли данные при новой попытке? Когда проверки пройдены, изучите официальный учебник Godot по первой 2D-игре — там подробно разобраны сцены, узлы, сигналы и управление. Используйте его как справочник по движку, а не как обязательный шаблон дизайна."
    ],
    "sources": [
      {
        "name": "Godot Engine — первая 2D-игра",
        "url": "https://docs.godotengine.org/en/stable/getting_started/first_2d_game/index.html"
      }
    ],
    "date": "2026-12-23"
  },
  {
    "id": "game-save-design",
    "cat": "gamedev",
    "title": "Как спроектировать сохранения игры: три сценария",
    "sub": "Настройки, долгосрочный прогресс и текущая сессия — почему их лучше различать.",
    "time": 5,
    "paragraphs": [
      "Настройки. Громкость, язык, выбор управления и доступность должны сохраняться отдельно от прохождения. Игрок ожидает, что изменение настроек не сбросит героя и что новая игра не вернёт неудобный шрифт.",
      "Долгосрочный прогресс. Открытые персонажи, достижения внутри игры и завершённые этапы могут переживать отдельные сессии. Определите явный формат с версией схемы и проверяйте типы значений при чтении. Старые сохранения должны либо корректно переходить на новую версию, либо понятно сообщать об ошибке.",
      "Текущая сессия. Подумайте, что необходимо для возобновления: номер этапа, здоровье, инвентарь, состояние задач. Для случайных систем это может включать состояние генератора или конкретные уже созданные объекты. Не сохраняйте всё дерево сцены без понимания нужных данных.",
      "В Godot для записываемых локальных данных используют путь user://; FileAccess позволяет работать с файлами, а JSON удобен для простых структур. Не храните в открытом сохранении API-ключи и другие секреты. В сетевых играх клиентский файл не должен считаться доверенным источником важных серверных данных.",
      "Проверьте три ситуации: выход в момент записи, повреждённый файл и загрузку старой версии. Продумайте запись во временный файл, проверку и безопасную замену с резервной копией. Это проще сделать в начале проекта, чем восстанавливать потерянные прохождения после релиза."
    ],
    "sources": [
      {
        "name": "Godot Engine — сохранение игр",
        "url": "https://docs.godotengine.org/en/stable/tutorials/io/saving_games.html"
      },
      {
        "name": "Godot Engine — пути к файлам",
        "url": "https://docs.godotengine.org/en/stable/tutorials/io/data_paths.html"
      }
    ],
    "date": "2026-12-23"
  },
  {
    "id": "first-playtest",
    "cat": "gamedev",
    "title": "Первый плейтест: как превратить отзывы в задачи",
    "sub": "Пошаговая схема проверки оригинальной игры на понятность, интерес и техническую устойчивость.",
    "time": 5,
    "paragraphs": [
      "Сформулируйте вопрос теста заранее: например, сможет ли новый игрок понять цель и закончить первую арену без подсказок разработчика. Подготовьте стабильную сборку, запишите её номер, устройство и известные ограничения.",
      "Попросите нескольких людей, не участвовавших в разработке, выполнить одну и ту же задачу. Наблюдайте, но не объясняйте управление сразу. Зафиксируйте, где человек потерялся, сколько раз пробовал действие, что посчитал правильным и когда перестал понимать происходящее.",
      "После прохождения задайте открытые вопросы: что понравилось, что раздражало, где хотелось остановиться, какую цель игрок преследовал. Избегайте подсказывающих формулировок вроде «согласен, что бой слишком сложный?». Отделяйте субъективные предпочтения от повторяющихся затруднений.",
      "Оформляйте каждый отчёт как воспроизводимую задачу: версия, устройство, действие, ожидаемый и фактический результат. Сначала устраняйте потерю прогресса, вылеты и непроходимые состояния, затем проблемы с обучением и управлением. Для Godot можно использовать встроенные инструменты отладки и профилирования, чтобы локализовать технические проблемы.",
      "После исправления повторите тот же сценарий с новой сборкой. Не считайте один удачный тест доказательством готовности к релизу, а один отрицательный отзыв — причиной менять весь жанр. Плейтест помогает принимать решения по наблюдениям, а не по ощущениям автора."
    ],
    "sources": [
      {
        "name": "Godot Engine — инструменты отладки и профилирования",
        "url": "https://docs.godotengine.org/en/stable/tutorials/scripting/debug/overview_of_debugging_tools.html"
      }
    ],
    "date": "2026-12-23"
  }
];
 for(const item of launchGuides){
  articles.push({...item,img:undefined,body:item.paragraphs.map(p=>'<p>'+safe(p)+'</p>').join("")});
 }
 for(const item of editorial.articles||[]){
  if(articles.some(a=>a.id===item.id)){
   if(item.cat==="guides")throw Error("New guide ID collides with existing article "+item.id);
   continue;
  }
  // Editorial fields are untrusted text; reuse the escaping structured guide renderer.
  if(item.cat==="guides"){
   const m=item.maintenance;
   const freshness=m.kind==="patch"?{status:m.status,contentPatch:m.contentPatch,observedPatch:m.observedPatch,checkedAt:m.checkedAt,note:m.note,source:m.source}:null;
   const a={...item,img:undefined,modifiedAt:m.modifiedAt,freshness};
   articles.push({...a,body:guideBody(a)});
  }else articles.push({...item,img:undefined,body:item.paragraphs.map(p=>'<p>'+safe(p)+'</p>').join("")});
 }
 // Catalog is derived from already published material and refreshed with every editorial revision.
 const groupedGames=GAME_TOPICS.map(g=>({...g,items:[]})),gameMap=new Map(groupedGames.map(g=>[g.id,g]));
 for(const a of articles)for(const g of titleGames(a.title))gameMap.get(g.id).items.push(a);
 const activeGames=groupedGames.filter(g=>g.items.length);
 const countText=n=>n+" "+(n%100>=11&&n%100<=14?"материалов":n%10===1?"материал":n%10>=2&&n%10<=4?"материала":"материалов");
 function gameCard(g,heading='h3'){const types=Object.entries(cats).filter(([id])=>g.items.some(a=>a.cat===id)).map(([,name])=>name);return '<a class="game-card" href="/game/'+g.id+'"><div><'+heading+'>'+safe(g.name)+'</'+heading+'><p>'+safe(types.join(" · "))+'</p></div><span class="game-count">'+safe(countText(g.items.length))+'</span></a>'}
 function gameHomeSection(){return activeGames.length?'<section class="section" aria-labelledby="games-heading"><div class="section-head"><h2 id="games-heading">По играм</h2><span class="line"></span><a class="more" href="/games">Все игры</a></div><div class="game-grid">'+activeGames.slice(0,6).map(g=>gameCard(g)).join("")+'</div></section>':""}
 function gamesPage(){return '<div class="container"><div class="breadcrumb"><a href="/">Главная</a> / Игры</div><h1 class="collection-title">Игры</h1><p class="collection-desc">Выберите игру: все новости, обзоры и гайды MGGA по ней на одной странице.</p><nav class="topic-nav" aria-label="Личные разделы"><a class="chip" href="/my-games">Моя лента</a><a class="chip" href="/calendar">Календарь</a></nav><div class="game-grid">'+[...activeGames].sort((a,b)=>Number(Boolean(b.requested))-Number(Boolean(a.requested))).map(g=>gameCard(g,"h2")).join("")+'</div></div>'}

 function gameGroups(g){
  const order=["guides","news","reviews","lists","gameplay","indie","gamedev"];
  return order.map(cat=>({cat,name:cats[cat],items:g.items.filter(a=>a.cat===cat).sort((a,b)=>Number(Boolean(guideAttention(a)))-Number(Boolean(guideAttention(b)))||recentFirst(a,b))})).filter(x=>x.items.length);
 }
 function gameAgenda(g){
  const entries=calendarEntries().filter(e=>e.games.includes(g.id)).slice(0,4);
  if(!entries.length)return "";
  return '<section class="section game-materials"><div class="section-head"><h2 id="game-dates">Ближайшие даты</h2><span class="line"></span><a class="more" href="/calendar">Календарь</a></div><div class="release-list">'+entries.map(e=>eventRow(e,true)).join("")+'</div></section>';
 }
 function gameGuideRow(a){
  const note=guideAttention(a);
  const row=listRow(a);
  return note?row.replace('<div class="meta">','<p class="status-note">'+safe(note)+'</p><div class="meta">'):row;
 }
 function gamePage(g){
  const groups=gameGroups(g),agenda=gameAgenda(g);
  const chips=groups.map(({cat,name,items})=>'<a class="chip" href="#game-'+cat+'">'+safe(name)+' ('+items.length+')</a>');
  if(agenda)chips.splice(groups[0]?.cat==="guides"?1:0,0,'<a class="chip" href="#game-dates">Ближайшие даты</a>');
  const nav='<nav class="topic-nav" aria-label="Материалы по игре">'+chips.join("")+'</nav>';
  const sections=groups.map(({cat,name,items})=>{
   let rows;
   if(cat==="guides"){
    const active=items.filter(a=>!guideAttention(a)),review=items.filter(a=>guideAttention(a));
    const builds=active.filter(a=>/(тир[ -]?лист|билд|сборк|лучшие колоды)/iu.test(a.title));
    const other=active.filter(a=>!builds.includes(a));
    const list=xs=>'<div class="article-list">'+xs.map(gameGuideRow).join("")+'</div>';
    rows=(builds.length&&other.length?'<h3>Руководства</h3>'+list(other)+'<h3>Билды и тир-листы</h3>'+list(builds):active.length?list(active):"")+(review.length?'<h3>Требуют проверки</h3>'+list(review):"");
   }else rows='<div class="article-list">'+items.map(listRow).join("")+'</div>';
   return '<section class="section game-materials"><div class="section-head"><h2 id="game-'+cat+'">'+safe(name)+'</h2><span class="line"></span></div>'+rows+'</section>';
  });
  // Keep guides first; insert confirmed game-specific dates immediately after them.
  const content=groups[0]?.cat==="guides"?sections[0]+agenda+sections.slice(1).join(""):agenda+sections.join("");
  return '<div class="container"><div class="breadcrumb"><a href="/">Главная</a> / <a href="/games">Игры</a> / '+safe(g.name)+'</div><h1 class="collection-title">'+safe(g.name)+'</h1><p class="collection-desc">'+safe(g.description||countText(g.items.length)+' в журнале MGGA')+'</p>'+nav+content+'<div class="topic-nav"><a class="chip" href="/games">Все игры</a></div></div>';
 }

 const categoryDescriptions={
 news:"Свежие новости видеоигр: релизы, обновления, анонсы и события игровой индустрии со ссылками на первоисточники.",
 reviews:"Редакционные обзоры и знакомство с играми: механики, особенности, жанры и кому подойдёт каждый проект.",
 lists:"Подборки игр на ПК и консолях: редакционные рекомендации, необычные проекты и идеи для следующего игрового вечера.",
 indie:"Инди-игры, независимые разработчики и необычные игровые идеи.",
 gameplay:"Игровые миры, механики, дизайн и культура видеоигр.",
 gamedev:"Геймдев: создание игр, прототипирование и разбор игровых механик.",
 guides:"Пошаговые игровые гайды: билды, прохождение, настройка кооператива, решение технических проблем и советы новичкам."
 };
 const categoryTitles={news:"Новости игр",reviews:"Обзоры игр",lists:"Подборки игр",indie:"Инди-игры",gameplay:"Игры и игровые механики",gamedev:"Геймдев и разработка игр",guides:"Игровые гайды"};
 function infoPage(title,desc,body){return '<div class="container"><div class="breadcrumb"><a href="/">Главная</a> / '+safe(title)+'</div><article class="article-page"><header class="article-head"><h1>'+safe(title)+'</h1><p class="lede">'+safe(desc)+'</p></header><div class="prose">'+body+'</div></article></div>'}
 function contact(){return infoPage("Контакты редакции","Напишите нам, если нашли ошибку, хотите предложить тему или сообщить о проблеме.",'<section class="feedback-box" data-feedback-enabled="off"><form id="feedback-form" class="comment-form" method="post"><label for="feedback-topic">Тема сообщения</label><select id="feedback-topic" name="topic" required><option value="correction">Ошибка в материале</option><option value="idea">Идея для журнала</option><option value="technical">Проблема с сайтом</option><option value="rights">Права на материалы или конфиденциальность</option><option value="other">Другое</option></select><label for="feedback-body">Сообщение</label><textarea id="feedback-body" name="body" minlength="5" maxlength="2000" rows="6" required placeholder="Опишите вопрос. Если он связан со статьёй, укажите её название."></textarea><p class="comment-hint">Сообщение видит редакция, оно не публикуется. Не пишите ФИО, адрес, телефон, почту, пароли и другие личные данные. Персональный ответ через эту форму не предусмотрен.</p><label class="feedback-ack"><input id="feedback-ack" type="checkbox" required><span>Я прочитал <a href="/privacy">информацию о конфиденциальности</a> и понимаю, как работает форма.</span></label><button id="feedback-send" class="button accent" type="submit" disabled>Отправить сообщение</button><p id="feedback-status" class="community-status" role="status" aria-live="polite"></p></form><noscript><p>Для отправки сообщения нужен JavaScript.</p></noscript></section>')}
 function rules(){return infoPage("Правила комментариев","Обсуждаем игры и уважительно относимся друг к другу.",'<h2>Что можно</h2><ul><li>Обсуждать статьи и игры, задавать вопросы и делиться опытом.</li><li>Критиковать мнение, механику или решение разработчика, приводя аргументы.</li><li>Указывать на фактические ошибки; предупреждать о спойлерах.</li></ul><h2>Что нельзя</h2><ul><li>Оскорбления, угрозы, травля, разжигание ненависти.</li><li>Спам, навязчивая реклама, мошеннические и вредоносные ссылки.</li><li>Чужие или собственные личные и контактные данные, переписка без разрешения.</li><li>Материалы, нарушающие чужие права или применимое законодательство.</li></ul><h2>Как работает модерация</h2><p>Все комментарии проверяет редакция до публикации. Нарушающие правила сообщения не публикуются или удаляются. Сам факт отправки не гарантирует публикацию. Свои комментарии можно удалить из того же браузера, пока сохранён локальный идентификатор. Реакцию можно отменить повторным выбором. Если вы заметили нарушение или хотите оспорить решение, <a href="/contact">напишите редакции</a> без указания личных данных.</p><p>Подробнее о работе идентификаторов и статистики — в разделе <a href="/privacy">Конфиденциальность</a>.</p>')}
 function privacy(){return infoPage("Конфиденциальность","Как MGGA работает с данными посетителей.",'<div class="privacy-draft"><strong>Проект политики · 23 декабря 2026 г.</strong><p>Сайт пока работает в закрытом режиме. Оператор — физическое лицо. Сведения об операторе, правовые основания обработки, место хранения и порядок обращений будут уточнены до публичного запуска. Это описание текущих функций, а не утверждённая политика.</p></div><h2>Избранное и комментарии</h2><p>Избранное сохраняется в браузере. Для комментариев и реакций используется случайный ключ браузера, в базе сохраняется его хеш. При отправке комментария хранятся никнейм, текст, статья, состояние модерации и время отправки; опубликованные комментарии доступны читателям. Реакции хранятся как выбор под статьёй или комментарием. Не публикуйте личные данные. Свой комментарий можно удалить из того же браузера, пока сохранён ключ; реакцию — отменить. Редакция может удалить комментарии при модерации.</p><h2>Обратная связь</h2><p>Форма не запрашивает ФИО, почту или телефон. В закрытой базе сохраняются выбранная тема, сообщение, случайный номер, хеш ключа браузера, время и статус обработки. Сообщения доступны только владельцу и не появляются в журнале. Записи старше 90 дней удаляются при следующем обращении к форме или открытии ящика; владелец может удалить их раньше. Форма предназначена для замечаний без личных данных и не обеспечивает персональный ответ. Приём для гостей пока отключён.</p><h2>Статистика посещений</h2><p>Учитываем просмотры только после отдельного разрешения посетителя, когда сайт открыт для индексации: путь страницы, тип источника перехода, дату и хеш отдельного случайного ключа браузера. В базу статистики не записываются полный адрес источника, поисковые запросы или IP-адрес. Записи старше 90 дней очищаются при последующем сборе или открытии панели статистики. Разрешение можно отозвать через «Настройки статистики» внизу страницы; это останавливает новые записи и удаляет ключ статистики из браузера.</p><h2>Хостинг и технические данные</h2><p>Хостинг и инфраструктура доставки сайта могут обрабатывать сетевые и технические сведения для работы сервиса и защиты. География хранения и условия обработки ещё проверяются. Сторонние рекламные счётчики, оплаты и регистрация читателей в журнале сейчас не подключены.</p><h2>Вопросы редакции</h2><p>Для общих замечаний доступна <a href="/contact">форма обратной связи</a>. Не отправляйте через неё личные документы. Контакт для формальных запросов субъектов данных будет установлен до открытия сайта.</p>')}
 function page(r,metaOnly=false){
  const {route,val,path}=r;
  let title="MGGA — новости игр, гайды, обзоры и релизы",description="MGGA — независимый игровой журнал на русском языке. Новости видеоигр, практические гайды, обзоры, подборки, календарь релизов и бесплатные игры.",active="home",html="",indexable=true,status=200,item=null;
  if(route==="home"){if(!metaOnly)html=home();}
  else if(route==="calendar"){active="calendar";title="Игровой календарь: события, релизы и патчи — MGGA";description="Подтверждённые сроки игровых событий, патчей, сезонов, релизов и раздач.";if(!metaOnly)html=calendarPage();}
  else if(route==="my-games"){active="";indexable=false;title="Моя лента — MGGA";description="Персональная лента любимых игр.";if(!metaOnly)html=personalPage();}
  else if(route==="releases"){active="releases";title="Календарь релизов игр — MGGA";description="Даты выхода ближайших игр на ПК и консолях. Календарь релизов с фильтрами по месяцу и платформе, проверенные источники.";if(!metaOnly)html=releasesPage();}
  else if(route==="free"){active="free";title="Бесплатные игры и раздачи — MGGA";description="Действующие бесплатные раздачи игр, free-to-play и демоверсии. Сроки акций, платформы и официальные ссылки.";if(!metaOnly)html=freePage();}
  else if(route==="article"&&(item=articles.find(a=>a.id===val))){active=item.cat;title=item.title+" — MGGA";description=item.sub;if(!metaOnly)html=article(val);}
  else if(route==="category"&&Object.hasOwn(cats,val)){active=val;title=categoryTitles[val]+" — MGGA";description=categoryDescriptions[val];if(!metaOnly)html=collection(categoryTitles[val],description,latest(val),val);}
  else if(route==="all"){active="";title="Все статьи игрового журнала — MGGA";description="Все публикации MGGA в одном месте: игровые новости, пошаговые гайды, обзоры, игровые подборки, инди и разработка игр.";if(!metaOnly)html=collection("Все статьи","Читайте материалы журнала по интересующим вас темам.",[...articles].sort((a,b)=>(b.date||"").localeCompare(a.date||"")),"all");}
  else if(route==="saved"){active="";indexable=false;title="Избранное — MGGA";description="Ваши сохранённые статьи.";if(!metaOnly)html=collection("Избранное","Сохранённые материалы на этом устройстве.",articles.filter(a=>saved.has(a.id)),"",false);}
  else if(route==="search"){active="";indexable=false;title="Поиск по журналу — MGGA";description="Поиск материалов MGGA.";const q=String(val).trim().slice(0,160);const exactGames=new Set(GAME_TOPICS.filter(g=>g.aliases.some(alias=>normalizeGameTitle(alias)===normalizeGameTitle(q))).map(g=>g.id));const results=q?articles.filter(a=>{const hay=(a.title+" "+a.sub+" "+cats[a.cat]+" "+a.body.replace(/<[^>]+>/g," ")).toLowerCase();return titleGames(a.title).some(g=>exactGames.has(g.id))||q.toLowerCase().split(/\s+/).every(word=>hay.includes(word))}):articles;if(!metaOnly)html=collection(q?"Поиск: "+q:"Поиск","Найдено материалов: "+results.length,results,"",false);}
  else if(route==="games"){active="games";title="Каталог игр: гайды, новости и обзоры — MGGA";description="Выберите интересующую игру: Path of Exile 2, Minecraft, Marvel Strike Force и другие. Все связанные новости, руководства и обзоры MGGA на одной странице.";if(!metaOnly)html=gamesPage();}
  else if(route==="game"&&gameMap.get(val)?.items.length){const g=gameMap.get(val);active="games";const names=Object.entries(cats).filter(([id])=>g.items.some(a=>a.cat===id)).map(([,name])=>name.toLowerCase()).join(", ");title=g.name+" — "+names+" | MGGA";description=g.description||g.name+": "+names+" на русском языке. "+countText(g.items.length)+" в журнале MGGA; "+g.items.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")).slice(0,1).map(a=>a.title).join("")+".";indexable=g.items.length>=2;if(!metaOnly)html=gamePage(g);}
  else if(route==="contact"){active="";title="Контакты редакции — MGGA";description="Форма обратной связи редакции игрового журнала.";if(!metaOnly)html=contact();}
  else if(route==="rules"){active="";title="Правила комментариев — MGGA";description="Правила общения и модерации на MGGA.";if(!metaOnly)html=rules();}
  else if(route==="privacy"){active="";indexable=false;title="Конфиденциальность — MGGA";description="Проект политики и описание обработки данных.";if(!metaOnly)html=privacy();}
  else if(route==="about"){active="";title="О проекте MGGA — независимый игровой журнал";description="Make Game Great Again — игровой журнал о видеоиграх, механиках, инди-проектах и разработке игр.";if(!metaOnly)html=about();}
  else {active="";indexable=false;status=404;title="Страница не найдена — MGGA";description="Запрошенный материал не найден.";html='<div class="container"><div class="breadcrumb"><a href="/">Главная</a> / 404</div><h1 class="collection-title">Страница не найдена</h1><p class="collection-desc">Возможно, адрес изменился или статья больше недоступна.</p><div class="topic-nav"><a class="button accent" href="/articles">Все статьи</a></div></div>';}
  return {html,title,description,active,indexable,status,item,path};
 }
 function urls(){return [{path:"/"},{path:"/articles"},{path:"/calendar"},{path:"/releases"},{path:"/free"},{path:"/about"},{path:"/games"},...activeGames.filter(g=>g.items.length>=2).map(g=>({path:"/game/"+g.id,date:g.items.map(a=>a.date||"2026-12-23").sort().at(-1)})),{path:"/contact"},{path:"/rules"},...Object.keys(cats).map(c=>({path:"/category/"+c})),...articles.map(a=>({path:"/article/"+a.id,date:a.date||"2026-12-23",modifiedAt:a.modifiedAt||null}))]}
 function catalog(){return [{path:"/",title:"Главная",category:"home"},{path:"/articles",title:"Все статьи",category:"all"},{path:"/calendar",title:"Игровой календарь",category:"releases"},{path:"/releases",title:"Календарь релизов",category:"releases"},{path:"/free",title:"Бесплатные игры",category:"free"},{path:"/about",title:"О проекте",category:"about"},{path:"/games",title:"Игры",category:"games"},...activeGames.filter(g=>g.items.length>=2).map(g=>({path:"/game/"+g.id,title:g.name,category:"games"})),{path:"/contact",title:"Контакты",category:"contact"},{path:"/rules",title:"Правила комментариев",category:"rules"},...Object.entries(cats).map(([id,title])=>({path:"/category/"+id,title,category:id})),...articles.map(a=>({path:"/article/"+a.id,title:a.title,category:a.cat}))]}
 return {page,urls,cats,catalog,personalData,calendarEntries,thinGamePaths:()=>activeGames.filter(g=>g.items.length<2).map(g=>"/game/"+g.id),feed:(newsOnly=false)=>[...articles].filter(a=>!newsOnly||a.cat==="news").sort((a,b)=>(b.date||"2026-12-23").localeCompare(a.date||"2026-12-23")).slice(0,newsOnly?50:100).map(a=>({id:a.id,cat:a.cat,title:a.title,sub:a.sub,date:a.date||"2026-12-23"}))};
}

// Indexing remains deliberately off while Sites access is owner-only.
// The declared canonical origin can be changed once a custom domain is attached.
const DEFAULT_ORIGIN="https://mgga-games.ckrckr08.chatgpt.site";
function canonicalOrigin(env){try{const u=new URL(env.MGGA_CANONICAL_ORIGIN||DEFAULT_ORIGIN);if(u.protocol==="https:"&&!u.username&&!u.password&&u.pathname==="/"&&!u.search&&!u.hash)return u.origin;}catch{}return DEFAULT_ORIGIN}
function indexingEnabled(env){return env.MGGA_INDEXING_ENABLED==="true"}
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const jsonScript=o=>JSON.stringify(o).replace(/</g,"\\u003c").replace(/>/g,"\\u003e").replace(/&/g,"\\u0026");
const template=()=>"<!doctype html>\n<html lang=\"ru\">\n<head>\n<meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<!--MGGA_META-->\n<meta name=\"theme-color\" content=\"#121413\">\n<link rel=\"icon\" href=\"/assets/favicon.svg\" type=\"image/svg+xml\">\n<link rel=\"stylesheet\" href=\"/style.css\"><script src=\"/magazine.js\" defer></script><script src=\"/app.js\" defer></script><script src=\"/community.js\" defer></script><script src=\"/analytics-reader.js\" defer></script><script src=\"/feedback-reader.js\" defer></script>\n</head>\n<body data-analytics=\"off\">\n<header class=\"header\">\n  <div class=\"header-inner\">\n    <a class=\"brand\" href=\"/\" aria-label=\"MGGA, главная\"><span class=\"logo\">MGGA<span>.</span></span><span class=\"brand-sub\">MAKE GAME<br>GREAT AGAIN</span></a>\n    <nav class=\"navigation\" aria-label=\"Основная навигация\">\n      <a href=\"/\" data-nav=\"home\">Главная</a><a href=\"/games\" data-nav=\"games\">Игры</a><a href=\"/category/news\" data-nav=\"news\">Новости</a><a href=\"/category/reviews\" data-nav=\"reviews\">Обзоры</a><a href=\"/category/lists\" data-nav=\"lists\">Подборки</a><a href=\"/calendar\" data-nav=\"calendar\">Календарь</a><a href=\"/free\" data-nav=\"free\">Бесплатно</a><a href=\"/category/gamedev\" data-nav=\"gamedev\">Геймдев</a>\n    </nav>\n    <div class=\"header-actions\">\n      <button class=\"icon-btn\" id=\"search-toggle\" aria-label=\"Поиск статей\" title=\"Поиск\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><circle cx=\"10.8\" cy=\"10.8\" r=\"6.7\"/><path d=\"m16 16 5 5\"/></svg></button>\n      <a class=\"icon-btn bookmark-nav\" href=\"/saved\" aria-label=\"Избранные статьи\" title=\"Избранное\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M6 4h12v17l-6-4-6 4z\"/></svg><span id=\"saved-count\" class=\"count\" hidden></span></a>\n      <button class=\"icon-btn menu-toggle\" id=\"menu-toggle\" aria-label=\"Открыть меню\" aria-expanded=\"false\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M4 6h16M4 12h16M4 18h16\"/></svg></button>\n    </div>\n  </div>\n  <div id=\"search-box\" class=\"search-box\" hidden><form id=\"search-form\" role=\"search\" action=\"/search\" method=\"get\"><label for=\"query\" class=\"sr-only\">Поиск по журналу</label><input id=\"query\" name=\"q\" maxlength=\"160\" type=\"search\" placeholder=\"Найти статью, игру, механику…\" autocomplete=\"off\"><button class=\"button accent\" type=\"submit\">Найти</button><button id=\"close-search\" class=\"icon-btn\" aria-label=\"Закрыть поиск\" type=\"button\">✕</button></form></div>\n</header>\n<main id=\"main\" tabindex=\"-1\"><!--MGGA_CONTENT--></main>\n<!--MGGA_DATA-->\n<footer class=\"footer\"><div class=\"footer-inner\"><div><a href=\"/\" class=\"brand\"><span class=\"logo\">MGGA<span>.</span></span></a><p>Make Game Great Again.<br>Игровой журнал для тех, кто любит игры.</p></div><div class=\"footer-links\"><a href=\"/\">Журнал</a><a href=\"/category/news\">Новости</a><a href=\"/games\">Игры</a><a href=\"/calendar\">Календарь</a><a href=\"/my-games\">Моя лента</a><a href=\"/free\">Бесплатно</a><a href=\"/about\">О проекте</a><a href=\"/contact\">Контакты</a><a href=\"/rules\">Правила комментариев</a><a href=\"/privacy\">Конфиденциальность</a><a href=\"/rss.xml\" type=\"application/rss+xml\">RSS</a><button id=\"analytics-settings\" class=\"footer-setting\" type=\"button\" hidden>Настройки статистики</button><a href=\"/saved\">Избранное</a></div><span class=\"footer-copy\">© MGGA 2026</span></div></footer>\n<aside id=\"analytics-choice\" class=\"analytics-choice\" aria-label=\"Настройки статистики\" hidden><div><strong>Статистика MGGA</strong><p>Разрешите учёт посещений, чтобы мы могли улучшать журнал? Без внешних счётчиков. Выбор можно изменить внизу страницы.</p></div><div class=\"analytics-choice-actions\"><button class=\"button\" id=\"analytics-decline\" type=\"button\">Не разрешать</button><button class=\"button accent\" id=\"analytics-allow\" type=\"button\">Разрешить</button></div></aside><div id=\"toast\" role=\"status\" aria-live=\"polite\"></div>\n</body>\n</html>\n";
const sitemapXml=(mag,origin)=>'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+mag.urls().map(x=>'<url><loc>'+escapeHtml(origin+x.path)+'</loc>'+(x.modifiedAt?'<lastmod>'+escapeHtml(x.modifiedAt)+'</lastmod>':'')+'</url>').join("\n")+'\n</urlset>\n';
// RSS 2.0 exposes published summaries only, without credentials or embedded HTML.
const xmlText=v=>escapeHtml(String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDFFF]/gu,""));
function rssXml(mag,origin,newsOnly=false){
 const title=newsOnly?"MGGA — новости игр":"MGGA — игровой журнал";
 const feed=origin+(newsOnly?"/rss-news.xml":"/rss.xml");
 const items=mag.feed(newsOnly).map(a=>{const link=origin+"/article/"+a.id;
  return '<item><title>'+xmlText(a.title)+'</title><link>'+xmlText(link)+'</link><guid isPermaLink="true">'+xmlText(link)+'</guid><description>'+xmlText(a.sub)+'</description><category>'+xmlText(mag.cats[a.cat])+'</category><pubDate>'+new Date(a.date+"T00:00:00+03:00").toUTCString()+'</pubDate></item>';
 }).join("\n");
 return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>'+xmlText(title)+'</title><link>'+xmlText(origin+'/')+'</link><description>Новости, обзоры, подборки и материалы о разработке игр.</description><language>ru</language><atom:link href="'+xmlText(feed)+'" rel="self" type="application/rss+xml"/>'+items+'</channel></rss>';
}
function verificationTags(env){
 // Verification tokens are public ownership markers; no raw HTML or scripts.
 return [['google-site-verification',env.MGGA_GOOGLE_VERIFICATION],['yandex-verification',env.MGGA_YANDEX_VERIFICATION]].filter(([,v])=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,256}$/.test(v)).map(([name,value])=>'<meta name="'+name+'" content="'+escapeHtml(value)+'">').join("");
}
function schema(page,mag,origin){
 const org={"@type":"Organization","@id":origin+"/#publisher",name:"Редакция MGGA",alternateName:"Make Game Great Again",url:origin+"/about",logo:{"@type":"ImageObject",url:origin+"/assets/favicon.svg",width:192,height:192}};
 if(page.item){
  const a=page.item;
  const article={"@context":"https://schema.org","@type":a.cat==="news"?"NewsArticle":"Article",headline:a.title,description:a.sub,inLanguage:"ru",mainEntityOfPage:{"@type":"WebPage","@id":origin+page.path},url:origin+page.path,datePublished:a.date||"2026-12-23",author:org,publisher:org,articleSection:mag.cats[a.cat]};
  if(a.modifiedAt)article.dateModified=a.modifiedAt;
  if(a.img)article.image=[origin+"/assets/"+a.img+".webp"];
  const crumbs={"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:[{"@type":"ListItem",position:1,name:"Главная",item:origin+"/"},{"@type":"ListItem",position:2,name:mag.cats[a.cat],item:origin+"/category/"+a.cat},{"@type":"ListItem",position:3,name:a.title,item:origin+page.path}]};
  return [article,crumbs];
 }
 if(page.path==="/")return [{"@context":"https://schema.org","@type":"WebSite",name:"MGGA",alternateName:"Make Game Great Again",url:origin+"/",description:page.description,inLanguage:"ru",publisher:org}];
 if(page.indexable){
  const collection=page.path.startsWith("/category/")||page.path.startsWith("/game/")||page.path==="/games"||page.path==="/articles";
  const result=[{"@context":"https://schema.org","@type":collection?"CollectionPage":"WebPage",name:page.title,description:page.description,url:origin+page.path,inLanguage:"ru",isPartOf:{"@type":"WebSite",name:"MGGA",url:origin+"/"}}];
  if(collection){const entry=mag.catalog().find(x=>x.path===page.path);if(entry){const nodes=[{name:"Главная",item:origin+"/"}];if(page.path.startsWith("/game/"))nodes.push({name:"Игры",item:origin+"/games"});nodes.push({name:entry.title,item:origin+page.path});result.push({"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:nodes.map((x,i)=>({"@type":"ListItem",position:i+1,...x}))});}}
  return result;
 }
 return [];
}
function buildPage(mag,route,snapshot,origin,allowIndex){
 const view=mag.page(route),permalink=origin+view.path,shouldIndex=allowIndex&&view.indexable&&view.status===200;
 const metaTag=(name,content,prop=false)=>'<meta '+(prop?'property':'name')+'="'+name+'" content="'+escapeHtml(content)+'">';
 const thumb=origin+"/assets/"+(view.item?.img||"hero")+".webp";
 let meta='<title>'+escapeHtml(view.title)+'</title>\n'+metaTag("description",view.description)+'\n'+metaTag("robots",shouldIndex?"index, follow, max-image-preview:large":"noindex, nofollow")+'\n';
 if(view.status===200&&view.indexable)meta+='<link rel="canonical" href="'+escapeHtml(permalink)+'">\n';
 meta+=metaTag("og:title",view.title,true)+metaTag("og:description",view.description,true)+metaTag("og:type",view.item?"article":"website",true)+metaTag("og:url",permalink,true)+metaTag("og:site_name","MGGA",true)+metaTag("og:locale","ru_RU",true)+metaTag("twitter:card",thumb?"summary_large_image":"summary");
 if(thumb)meta+=metaTag("og:image",thumb,true)+metaTag("og:image:alt","Авторская иллюстрация MGGA",true)+metaTag("twitter:image",thumb)+metaTag("twitter:image:alt","Авторская иллюстрация MGGA");
 meta+='<link rel="alternate" type="application/rss+xml" title="MGGA — все материалы" href="'+escapeHtml(origin+'/rss.xml')+'">\n<link rel="alternate" type="application/rss+xml" title="MGGA — новости игр" href="'+escapeHtml(origin+'/rss-news.xml')+'">';
 if(view.path==="/"||view.item?.img)meta+='<link rel="preload" as="image" href="'+escapeHtml(view.item?.img?"/assets/"+view.item.img+".webp":"/assets/hero.webp")+'">';
 if(view.item){meta+=metaTag("article:published_time",view.item.date||"2026-12-23",true);if(view.item.modifiedAt)meta+=metaTag("article:modified_time",view.item.modifiedAt,true)}
 for(const obj of schema(view,mag,origin))meta+='<script type="application/ld+json">'+jsonScript(obj)+'</script>';
 let filterData="";
 if(route.route==="home"||route.route==="my-games"||route.route==="calendar"){
   const data=route.route==="calendar"?{events:mag.calendarEntries()}:mag.personalData();
   filterData='<script id="magazine-filter-data" type="application/json">'+jsonScript(data)+'</script>';
 }else if(route.route==="releases"||route.route==="free"){
   const limited={checkedAt:snapshot.checkedAt,articles:[],releases:route.route==="releases"?snapshot.releases:[],offers:route.route==="free"?snapshot.offers:[]};
   filterData='<script id="magazine-filter-data" type="application/json">'+jsonScript(limited)+'</script>';
 }
 let body=template().replace("<!--MGGA_META-->",()=>meta).replace("<!--MGGA_CONTENT-->",()=>view.html).replace("<!--MGGA_DATA-->",()=>filterData);
 if(view.active)body=body.replace('data-nav="'+view.active+'"','data-nav="'+view.active+'" class="active" aria-current="page"');
 return {body,status:view.status,shouldIndex};
}


const exactFields=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const text=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
const dt=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const ts=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(v)&&!Number.isNaN(Date.parse(v));
const url=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&v.length<=700}catch{return false}};
const id=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,99}$/.test(v);
function valid(s){
 if(!exactFields(s,['checkedAt','articles','releases','offers'])||!ts(s.checkedAt)||!Array.isArray(s.articles)||s.articles.length>500||!Array.isArray(s.releases)||s.releases.length>150||!Array.isArray(s.offers)||s.offers.length>150)return false;
 const uniq=xs=>new Set(xs.map(x=>x?.id)).size===xs.length;
 if(![s.articles,s.releases,s.offers].every(uniq))return false;
 const source=x=>exactFields(x,['name','url'])&&text(x.name,120)&&url(x.url);
 return s.articles.every(a=>a?.cat==="guides"?editorialGuideValid(a):exactFields(a,['id','cat','date','title','sub','time','paragraphs','sources'])&&id(a.id)&&['news','reviews','lists'].includes(a.cat)&&dt(a.date)&&text(a.title,180)&&text(a.sub,400)&&Number.isInteger(a.time)&&a.time>=1&&a.time<=30&&Array.isArray(a.paragraphs)&&a.paragraphs.length>=1&&a.paragraphs.length<=14&&a.paragraphs.every(p=>text(p,1800))&&Array.isArray(a.sources)&&a.sources.length>=1&&a.sources.length<=6&&a.sources.every(source))&&
 s.releases.every(r=>exactFields(r,['id','title','date','platforms','genre','sourceName','url'])&&id(r.id)&&text(r.title,140)&&dt(r.date)&&Array.isArray(r.platforms)&&r.platforms.length>=1&&r.platforms.length<=6&&r.platforms.every(p=>['PC','PS5','Xbox','Switch','Mobile','PS4'].includes(p))&&text(r.genre,100)&&text(r.sourceName,120)&&url(r.url))&&
 s.offers.every(o=>exactFields(o,['id','title','type','platform','description','end','sourceName','url'])&&id(o.id)&&text(o.title,140)&&['giveaway','demo','f2p'].includes(o.type)&&text(o.platform,120)&&text(o.description,500)&& (o.type==='giveaway'?ts(o.end):o.end===null)&&text(o.sourceName,120)&&url(o.url));
}
// Only explicitly listed patch-dependent guides are writable, never owner columns.
const managedById=new Map(MANAGED_GUIDES.map(a=>[a.id,a]));
const managedGames=[...new Set(Object.values(MANAGED_GUIDE_META).map(x=>x.game))];
const guideSourceValid=s=>exactFields(s,['name','url'])&&text(s.name,120)&&url(s.url);
function guideSectionValid(s){
 if(!s||typeof s!=='object'||Array.isArray(s)||!text(s.title,160)||Object.keys(s).some(k=>!['title','paragraphs','steps','list','table'].includes(k)))return false;
 const lists=['paragraphs','steps','list'];
 if(!lists.every(k=>!Object.hasOwn(s,k)||(Array.isArray(s[k])&&s[k].length>=1&&s[k].length<=16&&s[k].every(v=>text(v,1800)))))return false;
 if(Object.hasOwn(s,'table')){
  const t=s.table;
  if(!exactFields(t,['headers','rows'])||!Array.isArray(t.headers)||t.headers.length<2||t.headers.length>6||!t.headers.every(v=>text(v,100))||!Array.isArray(t.rows)||t.rows.length<1||t.rows.length>44||!t.rows.every(r=>Array.isArray(r)&&r.length===t.headers.length&&r.every(v=>text(v,500))))return false;
 }
 return lists.some(k=>s[k]?.length)||Object.hasOwn(s,'table');
}
function guideArticleValid(a,meta){
 return exactFields(a,['title','sub','time','intro','sections','sources'])&&text(a.title,180)&&titleGames(a.title).some(g=>g.id===meta.game)&&text(a.sub,400)&&Number.isInteger(a.time)&&a.time>=1&&a.time<=30&&text(a.intro,2000)&&Array.isArray(a.sections)&&a.sections.length>=3&&a.sections.length<=12&&a.sections.every(guideSectionValid)&&a.sections.some(s=>s.table)&&Array.isArray(a.sources)&&a.sources.length>=1&&a.sources.length<=8&&a.sources.every(guideSourceValid);
}

const fail=m=>{throw Error(m)};
// Dynamic guides are stored in snapshot.articles, not the 14 fixed legacy guides.
 // This keeps the feed and release envelope compatible with existing hosting sync.
function editorialGuideValid(a){
 if(!exactFields(a,['id','cat','date','title','sub','time','intro','sections','sources','maintenance'])||
  a.cat!=="guides"||!id(a.id)||!dt(a.date)||!text(a.title,180)||!text(a.sub,400)||
  !Number.isInteger(a.time)||a.time<1||a.time>30||!text(a.intro,2000)||
  !Array.isArray(a.sections)||a.sections.length<3||a.sections.length>12||
  !a.sections.every(guideSectionValid)||!a.sections.some(s=>s.steps||s.list||s.table)||
  !Array.isArray(a.sources)||a.sources.length<1||a.sources.length>8||!a.sources.every(guideSourceValid))return false;
 const m=a.maintenance;
 if(!exactFields(m,['kind','game','contentPatch','observedPatch','status','checkedAt','modifiedAt','expiresAt','note','source'])||
  !['evergreen','patch','temporary'].includes(m.kind)||
  !(m.game===null||gameTopicIds.has(m.game)&&titleGames(a.title).some(g=>g.id===m.game))||
  !['checked','updated','needs_review'].includes(m.status)||!ts(m.checkedAt)||
  !(m.modifiedAt===null||ts(m.modifiedAt)&&Date.parse(m.modifiedAt)<=Date.parse(m.checkedAt))||
  !(m.note===null||text(m.note,900))||!(m.source===null||guideSourceValid(m.source))||
  (m.status==="updated"&&m.modifiedAt===null)||(m.status==="needs_review"&&(!m.note||!m.source)))return false;
 if(m.kind==="evergreen")return m.contentPatch===null&&m.observedPatch===null&&m.expiresAt===null;
 if(m.game===null||!text(m.contentPatch,120)||!text(m.observedPatch,120))return false;
 if(m.kind==="patch")return m.expiresAt===null&&(m.status==="needs_review"?m.observedPatch!==m.contentPatch:m.observedPatch===m.contentPatch);
 return ts(m.expiresAt);
}

function validateFeed(p){
 if(!exactFields(p,["schema","version","guideVersion","snapshot","guides"])||p.schema!==1||!ts(p.version)||!(p.guideVersion===null||ts(p.guideVersion))||!valid(p.snapshot)||!Array.isArray(p.guides)||p.guides.length!==MANAGED_GUIDES.length)fail("Invalid editorial feed");
 const unique=new Set();
 for(const g of p.guides){
  const fields=["id","game","kind","article","contentPatch","observedPatch","status","checkedAt","modifiedAt","note","source","version"];
  const meta=MANAGED_GUIDE_META[g?.id];
  if(!meta||unique.has(g.id)||!exactFields(g,fields)||g.game!==meta.game||g.kind!==meta.kind||!["snapshot","checked","updated","needs_review"].includes(g.status)||!text(g.contentPatch,120)||!text(g.observedPatch,120)||!(dt(g.checkedAt)||ts(g.checkedAt))||!(g.modifiedAt===null||ts(g.modifiedAt))||!(g.version===null||ts(g.version))||!(g.note===null||text(g.note,900))||!(g.source===null||guideSourceValid(g.source))||!guideArticleValid(g.article,meta))fail("Invalid guide "+g?.id);
  if(g.status==="snapshot"&&g.version!==null)fail("Unexpected guide version");
  unique.add(g.id);
 }
 if((p.guides.map(g=>g.version).filter(Boolean).sort().at(-1)||null)!==p.guideVersion)fail("Guide version mismatch");
}
const raw=fs.readFileSync(process.argv[2]||"editorial.json");
if(raw.length>3_000_000)fail("Feed too large");
const feed=JSON.parse(raw);
validateFeed(feed);
const snapshot={...feed.snapshot,guideUpdates:feed.guides};
const calendarRaw=fs.readFileSync(fileURLToPath(new URL("./calendar.json",import.meta.url)));
if(calendarRaw.length>300_000)fail("Calendar too large");
const calendar=JSON.parse(calendarRaw);
const eventTypes=["event","season","patch","sale"];
const validZone=z=>z==="local"||["UTC","Europe/Moscow","Asia/Shanghai","America/New_York","America/Los_Angeles","Europe/Berlin","Asia/Tokyo"].includes(z);
if(!exactFields(calendar,["schema","events"])||calendar.schema!==1||!Array.isArray(calendar.events)||calendar.events.length>200||new Set(calendar.events.map(e=>e?.id)).size!==calendar.events.length||!calendar.events.every(e=>exactFields(e,["id","type","game","title","start","end","deadline","zone","description","sourceName","url"])&&id(e.id)&&eventTypes.includes(e.type)&&(e.game===null||gameTopicIds.has(e.game))&&text(e.title,180)&&(e.start===null||dt(e.start)&&e.start<=e.end)&&dt(e.end)&&typeof e.deadline==="string"&&e.deadline.length<=180&&validZone(e.zone)&&text(e.description,400)&&text(e.sourceName,120)&&url(e.url)))fail("Invalid calendar data");
const mag=createMagazine(snapshot,{calendarEvents:calendar.events}),origin="https://mgga-game.ru";
const pages=new Set([...mag.urls().map(({path})=>path),...mag.thinGamePaths(),"/my-games","/saved","/search","/privacy"]);
const files={};
const banner='<div class="container status-note" role="status">Тестовая копия MGGA на Рег.ру. Проверяем комментарии и реакции; индексация отключена.</div>';
for(const p of pages){
 if(p!=="/"&&!/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(p))fail("Invalid path");
 const v=buildPage(mag,magazineRoute(p),snapshot,origin,false);
 if(v.status!==200||!v.body.includes('noindex, nofollow'))fail("Page validation failed "+p);
 if(Object.hasOwn(files,p==="/"?"index.html":"_pages"+p+".html"))fail("Duplicate path");
 files[p==="/"?"index.html":"_pages"+p+".html"]=v.body.replace('<main id="main"',banner+'<main id="main"');
}
files["404.html"]=buildPage(mag,magazineRoute("/not-found"),snapshot,origin,false).body;
files["sitemap.xml"]=sitemapXml(mag,origin);
files["rss.xml"]=rssXml(mag,origin);
files["rss-news.xml"]=rssXml(mag,origin,true);
files["_data/editorial.json"]=JSON.stringify({snapshot,version:feed.version,guideVersion:feed.guideVersion,persisted:true});
const body=Buffer.from(JSON.stringify({files,articleIds:mag.urls().filter(x=>x.path.startsWith("/article/")).map(x=>x.path.slice(9)),sourceHash:createHash("sha256").update(raw).digest("hex"),version:feed.version,guideVersion:feed.guideVersion}));
if(body.length>40_000_000)fail("Rendered content too large");
const compressed=gzipSync(body,{level:9});
const release={schema:1,sha256:createHash("sha256").update(compressed).digest("hex"),bundle:compressed.toString("base64")};
fs.writeFileSync(process.argv[3]||"release.json",JSON.stringify(release)+"\n");
console.log("MGGA: rendered",pages.size,"pages,",mag.urls().filter(x=>x.path.startsWith("/article/")).length,"articles, bytes",compressed.length);
