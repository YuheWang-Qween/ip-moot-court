(() => {
  'use strict';
  const registry = COURT_CASES;
  const courtroomPhoto = 'courtroom.jpeg';
  const main = document.querySelector('#main'), modal = document.querySelector('#modal');
  const legacyKey = 'ip-moot-court:classroom:v2', identityKey = 'ip-moot-court:portal:identity';
  const studyPages = ['materials','roles','declaration','topics','debate','bench','review'];
  const safeParse = text => { try { return JSON.parse(text); } catch { return null; } };
  const fresh = () => ({page:'home', members:[], active:'', side:'p', sheet:0, back:''});
  const memory = new Map();
  let state = fresh(), identity = null, accessMode = 'student', persistent = true, toastTimer, busy = null;
  let course = null, practice = null, releaseFilm = null;
  function readLocal(key){
    if(!memory.has(key)){
      try { return safeParse(localStorage.getItem(key)); } catch { persistent = false; }
    }
    return memory.get(key) || null;
  }
  function writeLocal(key,value){
    try { localStorage.setItem(key,JSON.stringify(value)); memory.delete(key); }
    catch { persistent=false; memory.set(key,value); }
  }
  const legacy = readLocal(legacyKey);
  let theme = readLocal(`${legacyKey}:theme`) || readLocal(`${legacyKey}:session`)?.theme || readLocal(`${legacyKey}:${COURT_CASE.id}`)?.theme || legacy?.theme;
  const activeTheme = () => theme==='dark'?'dark':'light';
  try {
    const stored=safeParse(sessionStorage.getItem(identityKey));
    if(stored?.kind==='teacher' || (stored?.kind==='student' && ['name','no','college'].every(field=>typeof stored[field]==='string' && stored[field].trim()))) identity=stored;
  } catch { identity=null; }
  function identify(profile){
    identity=profile;
    try { if(profile)sessionStorage.setItem(identityKey,JSON.stringify(profile));else sessionStorage.removeItem(identityKey); } catch { persistent=false; }
  }
  const sameStudent = (person,profile) => person.name===profile?.name && person.no===profile?.no && person.college===profile?.college;
  const position = ({page,side,sheet,back}) => ({page,side,sheet,back});
  function roster(id){
    const saved=readLocal(`${legacyKey}:${id}`);
    if(Array.isArray(saved?.members)){
      const previous=saved.members.find(person=>person.id===saved.active);
      if(previous && !previous.cursor && !saved.teacher && studyPages.includes(saved.page)) previous.cursor=position(saved);
      return saved.members;
    }
    return id===COURT_CASE.id && Array.isArray(legacy?.members) ? legacy.members.map(({id,name,no,college})=>({id,name,no,college,runs:{}})) : [];
  }
  const seatPage = record => record.finished?'review':record.started?'debate':record.submitted?'topics':'declaration';
  function enterCase(next,overview){
    course=next; practice=CourtPractice.create(course); state.members=roster(course.id);
    if(identity.kind==='teacher'){go('teacher');return;}
    let person=state.members.find(item=>sameStudent(item,identity));
    if(!person){
      const {name,no,college}=identity;
      person={id:globalThis.crypto?.randomUUID?.()||`u${Date.now()}-${Math.random().toString(36).slice(2)}`,name,no,college,runs:{}};
      state.members.push(person);
    }
    state.active=person.id;
    if(studyPages.includes(person.cursor?.page)) Object.assign(state,position(person.cursor));
    else {
      const side=['p','d'].find(seat=>person.runs[seat]&&!person.runs[seat].finished)||['p','d'].find(seat=>person.runs[seat]);
      state.page=side?seatPage(person.runs[side]):'materials';state.side=side||'p';
    }
    if(overview){
      person.cursor=position(state);
      state.atEntry=true;state.sheet=0;state.back='';go('materials');
    }else go(state.page);
  }
  function leaveEntry(){
    if(!state.atEntry)return;
    state.atEntry=false;
    history.replaceState(history.state,'',`#case/${course.id}/study`);
  }
  function navigate(route,replace=false,entry=null){
    const hash=`#${route}`;
    if(location.hash!==hash) history[replace?'replaceState':'pushState'](entry,'',hash);
    routePage();
  }
  function routePage(){
    const route=location.hash.slice(1)||'home', wasLibrary=state.page==='library';
    if(modal.open)modal.close();
    busy=null;course=null;practice=null;state=fresh();
    if(route==='home'){go('home');return;}
    if(route==='login'){if(identity)navigate('cases',true);else go('access');return;}
    if(!identity){navigate('login',true);return;}
    const category=COURT_CATEGORIES.find(item=>route===`cases/${item.id}`);
    if(route==='cases'||category){
      state.category=category;
      if(wasLibrary){
        state.page='library';render();
        main.querySelector(category?'.case-types [aria-current]':'#library-results').focus({preventScroll:true});
      } else go('library');
      return;
    }
    const next=registry.find(item=>route===`case/${item.id}` || route===`case/${item.id}/study` || (route==='evidence' && item.id===COURT_CASE.id));
    if(!next){navigate('cases',true);return;}
    enterCase(next,route===`case/${next.id}`);
    if(route==='evidence' && identity.kind==='student'){
      history.replaceState(history.state,'',`#case/${next.id}/study`);
      if(state.page!=='materials')state.back=state.page;
      state.sheet=1;go('materials');compareImages();
    }
  }
  const escape = value => String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const member = () => state.members.find(person=>person.id===state.active);
  const run = () => member()?.runs?.[state.side];
  const role = side => side==='p'?'原告代理人':'被告代理人';
  const other = () => state.side==='p'?'d':'p';
  const numerals = ['一','二','三','四','五','六','七','八','九','十','十一','十二'];
  const sections = ['案件概述与基本事实','证据与材料','双方如何质证','裁判时适用的法律'];
  const bridgeFor = item => document.querySelector('meta[name="court-bridge"]')?.content === item?.id && /^https?:$/.test(location.protocol);
  const icons = {
    sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z', moon:'M20 15a8.5 8.5 0 0 1-11-11 9 9 0 1 0 11 11Z',
    scales:'M12 2v19m-4 0h8M3 6l3-1 6 2 6-2 3 1M6 5v5c0 3-4 3-4 0V7m16-2v5c0 3-4 3-4 0V7', book:'M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2zM12 6v15',
    lawyer:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9v-2c0-3 3-5 6-5l2 2 2-2c3 0 6 2 6 5v2zM12 16l-1 4 1 1 1-1z', shield:'M12 2 3 6v6c0 5 5 8 9 10 4-2 9-5 9-10V6zM8 12l3 3 5-6',
    prev:'m15 4-8 8 8 8', next:'m9 4 8 8-8 8', send:'M3 11 21 3l-6 18-4-7-8-3zm8 3L21 3', download:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4', back:'M4 12h16m-9-7-7 7 7 7', user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9c0-4 3-6 8-6s8 2 8 6'
  };
  const icon = name => `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
  const btn = (act,text,cls='btn',extra='') => `<button type="button" class="${cls}" data-act="${act}" ${extra}>${text}</button>`;
  function save(){
    const person=member();
    if(!course || identity?.kind!=='student' || !person || !studyPages.includes(state.page))return;
    if(!state.atEntry)person.cursor=position(state);
    const members=roster(course.id), index=members.findIndex(item=>sameStudent(item,person));
    if(index<0)members.push(person);else members[index]=person;
    writeLocal(`${legacyKey}:${course.id}`,{members});
  }
  function toast(text){const item=document.querySelector('#notice'); item.textContent=text;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{item.textContent='';},3100);}
  function go(page){state.page=page;save();render();window.scrollTo(0,0);main.focus({preventScroll:true});}
  function popup(title,body){const heading=document.querySelector('#modal-title');heading.textContent=title;document.querySelector('#modal-content').innerHTML=body;if(!modal.open)modal.showModal();modal.scrollTop=0;heading.focus({preventScroll:true});}
  function header(){
    const root=document.documentElement, selected=activeTheme();
    root.dataset.theme=selected;document.querySelector('meta[name="theme-color"]').content=getComputedStyle(document.body).getPropertyValue('--bg').trim();
    document.querySelector('#identity').innerHTML=identity?`${icon('user')} <span>${identity.kind==='teacher'?'教师端':escape(identity.name)}</span>`:'';
    document.querySelector('#switch-user').hidden=!identity;
    document.querySelectorAll('[data-act="theme"]').forEach(target=>{target.innerHTML=icon(selected==='dark'?'sun':'moon');target.title=selected==='dark'?'切换到浅色主题':'切换到深色主题';target.setAttribute('aria-label',target.title);});
  }
  function homeView(){
    return `<section class="landing"><img class="court-photo" src="${courtroomPhoto}" alt=""><div class="film-wash"></div><div class="film-vignette"></div><div class="landing-caption" lang="en">INTELLECTUAL PROPERTY LAW</div><div class="landing-middle"><div class="landing-intro"><div class="discipline"><h1>知识产权法</h1></div><h2>模拟法庭</h2><p class="landing-summary">从一份真实案卷开始，为你的法律主张辩护。</p>${identity?btn('library','返回案例库','start-btn'):btn('access','学生登录','start-btn')}<p class="landing-hint">${identity?'本次登录有效，可以继续上次的练习。':'登录后可自由选择案例，练习记录保存在本机。'}</p></div></div><div class="landing-foot"><div><i></i>阅卷 · 质证 · 庭辩<i></i></div></div></section>`;
  }
  function accessView(){
    const student=accessMode!=='teacher';
    return `<section class="access-stage"><div class="access-panel"><aside class="quote-panel">${icon('scales')}<h2>庭前报到</h2></aside><div class="login-panel"><h1>${student?'学生登录':'教师入口'}</h1><div class="login-tabs">${btn('student-tab','学生端',student?'chosen':'',`aria-pressed="${student}"`)}${btn('teacher-tab','教师端',!student?'chosen':'',`aria-pressed="${!student}"`)}</div>${student?`<form id="login-form"><label>姓名 <b>*</b><input required maxlength="28" name="studentName" autocomplete="off" placeholder="姓名或课堂代号"></label><label>学号 <b>*</b><input required maxlength="36" name="studentNo" autocomplete="off" placeholder="学号或练习编号"></label><label>学院 <b>*</b><input required maxlength="60" name="college" autocomplete="off" placeholder="学院或班组"></label><button type="submit" class="btn primary full" disabled>登录并进入案例库</button><p class="micro">在同一浏览器填写相同资料，可找回练习记录。</p></form>`:`<div class="local-desk"><p>按案例查看本机学生的练习记录。</p>${btn('teacher','选择教学案例','btn primary full')}</div>`}${btn('home','返回首页','text-link')}</div></div></section>`;
  }
  function caseCover({cover,exhibits}){
    const image=cover.exhibit?exhibits.find(entry=>entry.id===cover.exhibit).image:cover;
    return `<span class="dossier-plate"><span class="dossier-mat"><img class="dossier-image" src="${escape(image.src)}" alt="${escape(image.alt)}"></span><span class="plate-legend">${escape(cover.caption)}</span></span>`;
  }
  function libraryView(){
    const teacher=identity.kind==='teacher', selected=state.category;
    const filters=COURT_CATEGORIES.map(category=>`<a class="case-type" data-type="${category.id}" href="#cases/${category.id}" ${category===selected?'aria-current="page"':''}>${category.name}<span aria-hidden="true">${category.cases.length} 案</span></a>`).join('');
    const categories=selected?[selected]:COURT_CATEGORIES;
    const cards=categories.flatMap(category=>category.cases.map(item=>{
      const people=roster(item.id), person=teacher?null:people.find(entry=>sameStudent(entry,identity));
      const seats=Object.values(person?.runs||{}), finished=seats.some(seat=>seat.finished), started=!!person?.cursor||seats.length>0;
      const status=teacher?`${people.filter(entry=>entry.cursor||Object.keys(entry.runs||{}).length).length} 人已练习`:finished?'已完成练习':started?'练习中':'未开始';
      const action=teacher?'查看教学记录':'进入案例';
      const id=escape(item.id), number=String(registry.indexOf(item)+1).padStart(2,'0');
      return `<li data-type="${category.id}"><button type="button" class="dossier" data-act="pick-case" data-id="${id}" aria-labelledby="title-${id} action-${id}" aria-describedby="status-${id}">
        ${caseCover(item)}<span class="dossier-body"><span class="dossier-top"><span class="dossier-index">${category.name} · 案卷 ${number}</span><span class="dossier-status${started?' active':''}" id="status-${id}">${status}</span></span>
        <strong id="title-${id}">${escape(item.title)}</strong><span class="dossier-brief">${escape(item.brief)}</span>
        <span class="dossier-action"><span id="action-${id}">${action} ${icon('next')}</span><small>${item.exhibits.length} 张材料卡 · ${item.rounds.length} 轮庭辩</small></span></span></button></li>`;
    }));
    const archive=teacher&&!selected&&Array.isArray(legacy?.members)&&legacy.members.some(person=>person.runs?.p||person.runs?.d)?btn('legacy-records','历史笔录','text-link'):'';
    return `<section class="library"><div class="library-head"><div><p class="portal-kicker" lang="en">CASE LIBRARY</p><h1>${teacher?'教学案例库':'案例库'}</h1></div><div class="library-count"><b>${String(registry.length).padStart(2,'0')}</b><span>可选案例</span></div></div><nav class="case-types" aria-label="案例类型">${filters}</nav><div class="library-results"><h2 id="library-results" tabindex="-1">${selected?selected.name+'案例':'全部案例'}<small>${cards.length} 案</small></h2>${selected?'<a href="#cases" class="text-link">清除筛选</a>':''}</div><ul class="dossiers" aria-labelledby="library-results">${cards.join('')}</ul>${archive}</section>`;
  }
  const external=(url,label)=>`<a target="_blank" rel="noopener noreferrer" href="${escape(url)}">${escape(label)} ↗</a>`;
  const sourceLinks=ids=>ids.map(sourceId=>{const source=course.sources[sourceId];return external(source.url,source.name+(source.date?` · ${source.date}`:''));}).join('； ');
  function stageExhibits(){
    if(state.page==='materials'&&state.sheet===1)return course.exhibits;
    if(state.page!=='debate')return [];
    const {keys}=course.rounds[run().round];
    return course.exhibits.filter(item=>keys.includes(item.id));
  }
  const exhibitButton=(item,body,cls)=>btn('exhibit',body,cls,`data-id="${escape(item.id)}" aria-haspopup="dialog"`);
  function exhibitList(){return `<ul class="exhibit-index">${stageExhibits().map(item=>`<li>${exhibitButton(item,`<span>${escape(item.id)}</span><strong>${escape(item.title)}</strong>${icon('next')}`,'exhibit-row')}</li>`).join('')}</ul>`;}
  function materialCatalog(){
    const items=stageExhibits(), catalog=course.materials.catalog;
    const photos=items.filter(item=>item.image).map(item=>{
      const {image}=item;
      return exhibitButton(item,`<img src="${escape(image.thumbnail||image.src)}" alt=""><span>${escape(image.caption||item.label||item.title)}</span>`,'catalog-photo');
    }).join('');
    const rows=items.map(item=>`<tr><th scope="row">${exhibitButton(item,`<small>${escape(item.id)}</small><span>${escape(item.label||item.title)}</span>`,'catalog-item')}</th><td>${escape(item.summary)}</td></tr>`).join('');
    return `<section class="material-catalog" aria-labelledby="catalog-title"><h3 id="catalog-title">${escape(catalog?.heading||'本案主要材料')}</h3>
      ${photos?`<div class="catalog-gallery">${photos}</div>`:''}
      <table class="catalog-table"><caption class="sr">${escape(course.title)}材料一览</caption><thead><tr><th scope="col">证据项</th><th scope="col">材料说明</th></tr></thead><tbody>${rows}</tbody></table>
      ${catalog?.compare?`<div class="catalog-tools">${btn('compare',escape(catalog.compare),'btn subtle','aria-haspopup="dialog"')}</div>`:''}</section>`;
  }
  function imageFigure(item){const image=item.image;if(!image)return '';return `<figure class="source-figure"><img src="${image.src}" alt="${escape(image.alt)}"><figcaption>${escape(image.credit)} ${external(image.original,image.originalLabel||'原图')}</figcaption></figure>`;}
  function compareImages(){
    const title=course?.materials.catalog?.compare;
    if(!title||state.page!=='materials'||state.sheet!==1)return;
    const cards=course.exhibits.filter(item=>item.image).map(item=>`<section><h3>${item.id} · ${item.type}</h3>${imageFigure(item)}</section>`).join('');
    popup(title,`<div class="exhibit-pair">${cards}</div>`);
  }
  async function loadFilm(video,src){
    if(src.startsWith('data:')||location.protocol==='file:'){video.src=src;return;}
    const controller=new AbortController();let objectUrl;
    releaseFilm=()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
    try{
      const response=await fetch(src,{signal:controller.signal});
      if(!response.ok)throw Error();
      const file=await response.blob();
      if(!controller.signal.aborted){objectUrl=URL.createObjectURL(file);video.src=objectUrl;}
    }catch{if(!controller.signal.aborted)video.src=src;}
  }
  function stopFilm(){
    main.querySelector('.overview-film video')?.pause();
    if(releaseFilm){releaseFilm();releaseFilm=null;}
  }
  function showFilm(mode,fromButton=false){
    const figure=main.querySelector('.overview-film');
    if(!figure)return;
    const film=course.materials.film, original=COURT_ORIGINAL_FILMS[course.id];
    const mobile=navigator.userAgentData?.mobile||/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const report=mobile&&film.report?.desktopOnly?null:film.report;
    const preferred=original?.src?'original':report?'report':'guide';
    if(!mode)mode=preferred==='report'&&!navigator.onLine?'guide':preferred;
    if(mode==='playing'&&!navigator.onLine){toast('当前离线，可在这里观看课堂导读。');mode='guide';}
    stopFilm();
    let player,caption,switcher='';
    if(mode==='report'||mode==='playing'){
      const title=escape(report.title);
      caption=`${escape(report.kind)} · ${escape(report.creator)}`;
      player=mode==='playing'
        ?`<iframe src="${escape(report.embed)}" title="${title} · ${escape(report.creator)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen sandbox="allow-scripts allow-same-origin allow-presentation" referrerpolicy="strict-origin-when-cross-origin"></iframe>`
        :btn('play-report',`<img src="${escape(film.cover||course.cover.src||film.poster)}" alt=""><span class="film-play" aria-hidden="true"></span><strong>${title}</strong>`,'film-preview',`aria-label="播放${escape(report.kind)}：${title}"`);
    }else if(mode==='original'){
      caption=escape(original.title);
      player=`<video controls playsinline preload="metadata" src="${escape(original.src)}" aria-label="${caption}"></video>`;
    }else{
      caption='课堂导读 · 离线可看';
      const captions=`data:text/vtt;charset=utf-8,${encodeURIComponent(COURT_FILM_CAPTIONS[film.captions])}`;
      player=`<video controls playsinline preload="metadata" poster="${escape(film.poster)}" aria-label="${escape(course.title)}：课堂导读"><track kind="captions" srclang="zh-CN" label="中文" src="${captions}">请阅读下方的案件概述。</video>`;
    }
    if(mode!=='guide')switcher=btn('show-guide','看课堂导读','film-switch');
    else if(preferred!=='guide')switcher=btn(preferred==='original'?'show-original':'play-report',preferred==='original'?'看原片':`看${escape(report.kind)}`,'film-switch');
    figure.dataset.mode=mode;
    figure.innerHTML=`<div class="film-stage">${player}</div><figcaption><span>${caption}</span>${switcher}</figcaption>`;
    const video=figure.querySelector('video');
    if(video){
      const ready=mode==='guide'?loadFilm(video,film.src):Promise.resolve();
      if(fromButton)ready.then(()=>{if(video.isConnected)video.play().catch(()=>{});});
    }
    if(fromButton)figure.querySelector('.film-stage>*').focus({preventScroll:true});
  }
  function materialBody(index){
    const m=course.materials||{};
    if(index===0){
      const facts=[['裁判日期',course.decisionDate],['审理法院',`${course.court}（${course.stage}）`],['原告',course.claimant],['被告',course.defendants]];
      return `<figure class="overview-film" aria-label="案件背景视频"></figure>
        <div class="case-overview"><section><h3>案件概述</h3>${m.overview.map(part=>`<p>${escape(part.text)}</p>`).join('')}</section>
        <section><h3>基本事实</h3><dl>${facts.map(([label,value])=>`<div><dt>${label}：</dt><dd>${escape(value)}</dd></div>`).join('')}</dl></section></div>`;
    }
    if(index===1)return materialCatalog();
    if(index===2)return `<ol class="legal-list">${m.questions.items.map(item=>`<li><strong>${escape(item.q)}</strong><p>${escape(item.hint)}</p></li>`).join('')}</ol>`;
    return `<p>${escape(m.laws.note)}</p><div class="legal-grid">${course.laws.map(item=>`<section><h3>${escape(item.name)}</h3><small>${escape(item.article)}</small><p>${escape(item.text)}</p></section>`).join('')}</div><div class="law-originals">${external(course.sources.statute.url,'法律原文')}${course.sources.interpretation?external(course.sources.interpretation.url,'司法解释原文'):''}</div>`;
  }
  function readerAction(){
    const saved=member()?.cursor;
    if(state.atEntry&&saved&&(saved.page!=='materials'||saved.sheet>0||saved.back)){
      const label=saved.page==='materials'?`继续上次阅卷（第 ${(Number(saved.sheet)||0)+1} 页）`:saved.page==='review'?'查看上次评价':'继续上次练习';
      return btn('resume-case',label,'btn primary');
    }
    if(state.back)return btn('return','返回'+({roles:'角色选择',declaration:'开篇声明',topics:'辩论议题',debate:'辩论',bench:'合议庭',review:'评价'}[state.back]||'庭审'),'btn primary');
    return state.sheet===sections.length-1?btn('roles','我已阅读，选择角色','btn primary'):'翻页阅读全部材料';
  }
  function materialsView(){
    const index=state.sheet;
    return `<section class="court-card materials"><header class="reader-title">${btn('library',`${icon('back')}<span>返回案例库</span>`,'reader-back','aria-label="返回案例库"')}<h1>案件材料</h1><div class="reader-tools">${btn('theme','','reader-tool')}${btn('logout','退出登录','reader-tool')}</div><p>${escape(course.title)}</p></header>
      <article class="material-paper" data-sheet="${index}" aria-labelledby="sheet-title"><div class="paper-head"><h2 id="sheet-title" tabindex="-1"><span class="sheet-number">${index+1}/${sections.length}</span> ${sections[index]}</h2><span class="dots" aria-hidden="true">${sections.map((part,step)=>`<i class="${step===index?'on':''}"></i>`).join('')}</span></div>${materialBody(index)}</article>
      <nav class="paging" aria-label="材料翻页">${btn('prev-sheet',icon('prev'),'nav-arrow',`aria-label="上一页" ${index===0?'disabled':''}`)}<div>${readerAction()}</div>${btn('next-sheet',icon('next'),'nav-arrow',`aria-label="下一页" ${index===sections.length-1?'disabled':''}`)}</nav></section>`;
  }
  function roundMaterials(){
    if(state.page!=='debate')return;
    const round=course.rounds[run().round];
    popup(`本轮材料 · ${round.short}`,exhibitList());
  }
  function exhibit(id){
    const inDebate=state.page==='debate';
    const item=stageExhibits().find(entry=>entry.id===id);if(!item)return;
    popup(`${item.id} · ${item.title}`,`${inDebate?btn('round-materials',`${icon('back')} 本轮材料`,'text-link'):''}<p class="micro">${escape(item.type)} ｜ ${escape(item.date)}</p>${item.image?imageFigure(item):''}${item.blocks.map(([title,body])=>`<h3>${escape(title)}</h3><p>${escape(body)}</p>`).join('')}${item.limit?`<div class="callout"><strong>证明范围</strong><p>${escape(item.limit)}</p></div>`:''}<details class="details"><summary>查看原文</summary><ul class="source-list">${item.sources.map(sourceId=>`<li>${sourceLinks([sourceId])}</li>`).join('')}</ul></details>`);
  }
  function rolesView(){return `<section class="court-card narrow role-page"><div class="corners">${btn('materials',`${icon('back')} 返回阅卷`,'text-link')}</div><div class="center-stage"><div class="page-title"><h1>选择你的角色</h1></div><div class="seat-row">${['p','d'].map(side=>`<button class="seat" data-act="choose" data-id="${side}"><span>${icon(side==='p'?'scales':'shield')}</span><strong>${role(side)}</strong><small>${escape(course.roles[side])}</small>${member().runs[side]?'<em>已有本席记录</em>':''}</button>`).join('')}</div></div></section>`;}
  function declarationView(){const session=run();return `<section class="court-card narrow"><div class="corners">${btn('roles',`${icon('back')} 选择角色`,'text-link')}</div><div class="center-stage statement"><div class="page-title"><h1>开篇声明</h1><p>${role(state.side)}</p></div><form id="declaration" class="inner-card"><label for="opening">你请求法院支持什么？哪项案卷事实能支持这个请求？</label><textarea id="opening" maxlength="200" required>${escape(session.declaration)}</textarea><div class="form-row"><span id="opening-count">${session.declaration.length}/200 字</span><button type="submit" class="btn primary" ${!session.declaration.trim()?'disabled':''}>提交声明</button></div></form></div></section>`;}
  function topicsView(){return `<section class="court-card narrow"><div class="corners">${btn('edit-opening',`${icon('back')} 修改开篇声明`,'text-link')}</div><div class="center-stage topics"><div class="page-title"><h1>辩论议题</h1></div><ol>${course.rounds.map((item,index)=>`<li><span>${index+1}</span><div><strong>${escape(item.short)}</strong><p>${escape(item.title)}</p></div></li>`).join('')}</ol>${btn('begin','开始第一轮辩论','btn primary')}</div></section>`;}
  const promptFor=(side,index)=>`${course.rounds[index][side].question} ${course.rounds[index].focus}`;
  function bubble(who,text,mine=false){return `<div class="message ${mine?'mine':'theirs'}"><span class="avatar">${icon(mine?'lawyer':'scales')}</span><div><small>${escape(who)}</small><p>${escape(text)}</p></div></div>`;}
  function flipSheet(direction){
    if(state.atEntry){const saved=member().cursor;state.back=saved.page==='materials'?saved.back:saved.page;leaveEntry();}
    state.sheet=Math.min(sections.length-1,Math.max(0,state.sheet+direction));save();render();
    const sheet=main.querySelector('.material-paper');
    if(sheet.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      sheet.animate([{opacity:.45,transform:`perspective(950px) rotateY(${direction*4}deg) translateX(${direction*8}px)`},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
    }
    sheet.querySelector('h2').focus({preventScroll:true});window.scrollTo(0,0);
  }
  function debateView(){
    const session=run(),index=session.round,round=course.rounds[index],entries=session.logs[index],waiting=busy?.session===session;
    const last=index===course.rounds.length-1;
    const turns=entries.map((entry,position)=>bubble(role(state.side),entry.user,true)+(waiting&&position===entries.length-1?'<p class="micro">对方正在回应…</p>':bubble(role(other()),entry.peer))).join('');
    return `<section class="court-card narrow chamber"><div class="chamber-top"><span class="seat-label">${icon('lawyer')} ${role(state.side)}</span><div><h1>第${numerals[index]}轮庭辩</h1><small>${escape(round.short)}</small></div><span class="seat-label opponent">${role(other())} ${icon('scales')}</span></div>
      <div class="chamber-tools"><p>${escape(round.title)}</p>${btn('round-materials',`${icon('book')} 本轮材料`,'btn subtle')}</div>
      <div class="chat-log" id="chat-log" role="log" aria-live="polite" aria-label="本轮庭辩记录">${bubble(role(other()),promptFor(state.side,index))}${turns}</div>
      <form id="chat-form" class="composer"><label for="message" class="sr">你的庭审发言</label><textarea id="message" maxlength="1000" rows="2" placeholder="回应本轮质询…">${escape(session.drafts[index])}</textarea><button type="submit" class="btn primary" ${waiting||!session.drafts[index].trim()?'disabled':''}>${icon('send')} 发送</button></form>
      <div class="round-controls"><span>${entries.length?`本轮已发言 ${entries.length} 次`:'发言后可进入下一步'}</span><div>${(!last||!entries.length)&&session.logs.some(log=>log.length)?btn('end','提前结束','btn subtle',waiting?'disabled':''):''}${btn('advance',last?'进入合议庭':'下一轮','btn primary',entries.length&&!waiting?'':'disabled')}</div></div></section>`;
  }
  function benchView(){
    return `<section class="court-card narrow"><div class="page-title"><div class="bench-symbol">${icon('scales')}</div><h1>合议庭</h1><p>${escape(course.court)} · ${escape(course.stage)}</p></div><article class="inner-card bench-body"><h2>裁判结果</h2><p>${escape(course.bench.result)}</p><h2>裁判理由</h2><p>${escape(course.bench.reason)}</p></article><div class="center-actions">${btn('review','查看练习评价','btn primary')}</div></section>`;
  }
  const visitedRounds=session=>session.started?course.rounds.slice(0,session.round+1):[];
  function transcript(session,side){return `<h3>开篇声明</h3><p class="verbatim">${escape(session.declaration)||'未填写'}</p>${visitedRounds(session).map((item,index)=>`<h3>第${numerals[index]}轮 · ${escape(item.short)}</h3><p>开场质询：${escape(promptFor(side,index))}</p>${session.logs[index].length?session.logs[index].map(entry=>`<p class="verbatim"><b>${role(side)}：</b>${escape(entry.user)}</p><p class="verbatim"><b>对方：</b>${escape(entry.peer)}</p>`).join(''):'<p class="micro">本轮未发言。</p>'}`).join('')}`;}
  function reviewView(){
    const session=run(),result=practice.assess(session),missed=course.rounds.filter((item,index)=>!result.opening.includes(index)),tips=course.tips||{};
    const advice=result.scores[1]<14?(tips.evidence||'下次发言时，选一份案卷材料，说明其中哪项事实支持你的主张。'):(tips.evidenceDone||'你已经引用了证据。再说明它能证明什么、不能证明什么。');
    return `<section class="court-card narrow review"><div class="corners">${btn('bench',`${icon('back')} 裁判结果`,'text-link')}</div><div class="page-title"><h1>练习评价</h1><p>${role(state.side)}</p></div>
      <div class="inner-card result-score"><h2>本席得分</h2><div>${result.total}<small> / 100</small></div><p>已参与 ${result.completed} / ${course.rounds.length} 轮</p></div>
      <div class="inner-card"><h2>分项得分</h2><div class="ratings">${practice.dimensions.map(([title,max],index)=>`<div><div><strong>${title}</strong><span>${result.scores[index]} / ${max} 分</span></div><progress aria-label="${title}" value="${result.scores[index]}" max="${max}"></progress></div>`).join('')}</div><details class="details"><summary>评分规则</summary><p>各轮权重相同，未发言的轮次记零分。自动评分衡量论证过程，不要求结论与裁判一致。</p>${practice.dimensions.map(([title,max,tip])=>`<p><strong>${title}：</strong>${tip}</p>`).join('')}</details></div>
      <div class="inner-card"><h2>改进建议</h2><p>${result.opening.length?`开篇声明已提及：${escape(result.opening.map(index=>course.rounds[index].short).join('、'))}。`:'开篇声明尚未点明本案争点。'}</p><p>可补充：${escape(missed.map(item=>item.short).join('、')||tips.fallback||'对己方不利的事实')}。</p><p>${escape(advice)}</p></div>
      <div class="center-actions">${btn('transcript','查看笔录','btn')}${btn('export',`${icon('download')} 导出笔录`,'btn')}${btn('roles','更换角色','btn')}${btn('retry','重新模拟','btn primary')}</div></section>`;
  }
  function legacyRecords(){
    if(!Array.isArray(legacy?.members))return '';
    const rows=legacy.members.flatMap(person=>['p','d'].flatMap(side=>{const session=person.runs?.[side];if(!session)return [];return [`<details class="details"><summary>${escape(person.name)} · ${role(side)}</summary><p class="verbatim">开篇声明：${escape(session.declaration||'未填写')}</p>${(session.logs||[]).map((entries,index)=>`<h3>第${numerals[index]}轮</h3>${entries.length?entries.map(entry=>`<p class="verbatim">我方：${escape(entry.user)}</p><p class="verbatim">对方：${escape(entry.peer)}</p>`).join(''):'<p>未发言</p>'}`).join('')}</details>`];}));
    return rows.join('');
  }
  function deskView(){const rows=state.members.flatMap(person=>['p','d'].filter(side=>person.runs[side]).map(side=>({person,side,session:person.runs[side]})));return `<section class="court-card narrow"><div class="page-title"><h1>教师教学台</h1><p>本案学习记录</p></div><div class="inner-card"><h2>学生实训记录</h2><p>${state.members.length} 份学习档案 · ${rows.length} 份代理席记录</p>${rows.length?`<div class="table-scroll"><table><thead><tr><th>姓名 / 编号</th><th>学院</th><th>角色</th><th>参与轮次</th><th>练习分</th><th>记录</th></tr></thead><tbody>${rows.map(({person,side,session})=>{const result=practice.assess(session);return `<tr><td>${escape(person.name)} / ${escape(person.no)}</td><td>${escape(person.college)}</td><td>${role(side)}</td><td>${result.completed}/${course.rounds.length}</td><td>${session.finished?result.total:'进行中'}</td><td>${btn('inspect','查看笔录','evidence-tag',`data-id="${escape(person.id)}" data-side="${side}"`)}</td></tr>`;}).join('')}</tbody></table></div>`:'<div class="empty">尚无庭审笔录</div>'}</div></section>`;}
  function render(){
    stopFilm();
    if(['declaration','topics','debate','bench','review'].includes(state.page)&&!run())state.page='roles';
    state.sheet=Math.min(sections.length-1,Math.max(0,Number(state.sheet)||0));
    const views={home:homeView,access:accessView,library:libraryView,materials:materialsView,roles:rolesView,declaration:declarationView,topics:topicsView,debate:debateView,bench:benchView,review:reviewView,teacher:deskView};
    const trail=course&&state.page!=='materials'?`<nav class="case-trail" aria-label="案卷导航">${btn('library',`${icon('back')} 返回案例库`,'text-link')}<span aria-hidden="true">/</span><span>${escape(course.title)}</span></nav>`:'';
    main.innerHTML=trail+views[state.page]();document.body.dataset.page=state.page;header();
    showFilm();
    document.title=`${course?.title||'知识产权法模拟法庭'} · ${state.page==='home'?'首页':main.querySelector('h1')?.textContent||'庭辩练习'}`;
    if(state.page==='debate'){
      const log=document.querySelector('#chat-log');
      log.scrollTop=log.scrollHeight;
    }
  }
  function finish(){const session=run();session.finished=true;session.endedAt=new Date().toISOString();go('bench');}
  function output(session,side){
    const result=practice.assess(session), lines=[`模拟庭辩笔录 · ${course.title}`,`${course.court} ${course.number}（${course.stage}）`,`席位：${role(side)}`,`开篇声明：${session.declaration}`,''];
    visitedRounds(session).forEach((round,index)=>{lines.push(`第${numerals[index]}轮：${round.title}`,`对方开场：${promptFor(side,index)}`);session.logs[index].forEach(entry=>lines.push(`我的发言：${entry.user}`,`对方（${entry.source}）：${entry.peer}`));if(!session.logs[index].length)lines.push('本轮未发言。');lines.push('');});
    lines.push(`自动评分：${result.total}/100`);practice.dimensions.forEach(([title,max],index)=>lines.push(`${title}：${result.scores[index]}/${max}`));
    lines.push('',course.scope,'本次学习使用的公开材料：');course.exhibits.forEach(item=>lines.push(`${item.id} ${item.title}（${item.type}）`,...item.sources.map(sourceId=>course.sources[sourceId].url)));lines.push(`裁判时法律文本：${course.sources.statute.url}`);
    const url=URL.createObjectURL(new Blob(['\uFEFF',lines.join('\r\n')],{type:'text/plain;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=`${course.title.replace(/\s+/g,'')}-${role(side)}-课堂庭审笔录.txt`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function submitTurn(text){const session=run(),index=session.round,side=state.side,entries=session.logs[index];if(busy?.session===session)return;
    const entry={user:text,peer:practice.peerReply(side,index,text,entries.length+1),source:'离线质询'};entries.push(entry);session.drafts[index]='';save();
    if(bridgeFor(course)){const ticket={session};busy=ticket;render();try{const response=await fetch('/court-services/reply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({caseId:course.id,side,index,text,opening:session.declaration,previous:entries.slice(-3,-1).map(item=>[item.user,item.peer])}),signal:AbortSignal.timeout(35000)});if(!response.ok)throw Error();const body=await response.json();if(typeof body.reply!=='string'||!body.reply.trim())throw Error();if(busy===ticket){entry.peer=body.reply;entry.source='本地模型';save();}}catch{if(busy===ticket){entry.source='离线质询（模型未连接）';save();}}finally{if(busy===ticket)busy=null;}}
    if(state.page==='debate'&&run()===session){render();document.querySelector('#message')?.focus({preventScroll:true});}
  }
  document.addEventListener('click',event=>{const target=event.target.closest?.('button[data-act]');if(!target||target.disabled)return;const id=target.dataset.id;switch(target.dataset.act){
    case 'home':navigate('home');break;
    case 'library':{const category=course&&COURT_CATEGORIES.find(item=>item.id===history.state?.fromType);navigate(category?`cases/${category.id}`:'cases');break;}
    case 'pick-case':if(state.page==='library'&&identity)navigate(`case/${id}`,false,state.category?{fromType:state.category.id}:null);break;
    case 'theme':theme=activeTheme()==='dark'?'light':'dark';writeLocal(`${legacyKey}:theme`,theme);header();break;
    case 'access':accessMode='student';navigate('login');break;
    case 'logout':identify(null);accessMode='student';navigate('home',true);break;
    case 'student-tab':case 'teacher-tab':accessMode=target.dataset.act==='student-tab'?'student':'teacher';render();break;
    case 'teacher':if(state.page==='access'&&accessMode==='teacher'){identify({kind:'teacher'});navigate('cases',true);}break;
    case 'materials':state.back=state.page;go('materials');break;
    case 'play-report':showFilm('playing',true);break;
    case 'show-guide':showFilm('guide',true);break;
    case 'show-original':showFilm('original',true);break;
    case 'prev-sheet':case 'next-sheet':flipSheet(target.dataset.act==='next-sheet'?1:-1);break;
    case 'resume-case':if(state.atEntry){const saved=position(member().cursor);leaveEntry();Object.assign(state,saved);go(saved.page);}break;
    case 'return':{const back=state.back||'roles';state.back='';go(back);break;}
    case 'roles':state.back='';go('roles');break;
    case 'choose':if(!['p','d'].includes(id))return;state.side=id;if(!member().runs[id])member().runs[id]=practice.newRun();go(seatPage(run()));break;
    case 'edit-opening':go('declaration');break;
    case 'begin':run().started=true;go('debate');break;
    case 'compare':compareImages();break;
    case 'round-materials':roundMaterials();break;
    case 'exhibit':exhibit(id);break;
    case 'close':modal.close();break;
    case 'advance':if(!run().logs[run().round].length||busy?.session===run())return;if(run().round===course.rounds.length-1){finish();}else{run().round++;go('debate');}break;
    case 'end':popup('提前结束庭辩？',`<p>未发言的轮次记零分。</p><div class="center-actions">${btn('close','继续辩论','btn')}${btn('finish','确认结束','btn primary')}</div>`);break;
    case 'finish':modal.close();finish();break;
    case 'bench':go('bench');break;
    case 'review':go('review');break;
    case 'transcript':popup(`庭审笔录 · ${role(state.side)}`,transcript(run(),state.side));break;
    case 'export':output(run(),state.side);break;
    case 'retry':popup('重新模拟本席？',`<p>本席旧笔录将被新的练习替换，另一席不受影响。建议先导出需要保留的笔录。</p><div class="center-actions">${btn('close','保留记录','btn')}${btn('reset','重新开始本席','btn primary')}</div>`);break;
    case 'reset':modal.close();member().runs[state.side]=practice.newRun();state.sheet=0;state.back='';go('materials');break;
    case 'inspect':{if(identity?.kind!=='teacher')return;const person=state.members.find(item=>item.id===id),side=target.dataset.side;if(person?.runs[side])popup(`${person.name} · ${role(side)}`,transcript(person.runs[side],side));break;}
    case 'legacy-records':if(identity?.kind==='teacher'&&state.page==='library')popup('旧版摄影案笔录（只读）',legacyRecords());break;
  }});
  modal.addEventListener('close',()=>{if(!modal.open){document.querySelector('#modal-title').textContent='';document.querySelector('#modal-content').replaceChildren();}});
  modal.addEventListener('click',event=>{if(event.target===modal){const box=modal.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)modal.close();}});
  main.addEventListener('input',event=>{const field=event.target;if(field.closest('#login-form')){const form=field.form;form.querySelector('[type="submit"]').disabled=!['studentName','studentNo','college'].every(name=>form.elements[name].value.trim());}else if(field.id==='opening'){run().declaration=field.value;document.querySelector('#opening-count').textContent=`${field.value.length}/200 字`;field.form.querySelector('[type="submit"]').disabled=!field.value.trim();save();}else if(field.id==='message'){run().drafts[run().round]=field.value;field.form.querySelector('[type="submit"]').disabled=!field.value.trim()||busy?.session===run();save();}});
  main.addEventListener('submit',event=>{event.preventDefault();const form=event.target;
    if(form.id==='login-form'){const name=form.elements.studentName.value.trim(),no=form.elements.studentNo.value.trim(),college=form.elements.college.value.trim();if(!name||!no||!college)return;identify({kind:'student',name,no,college});navigate('cases',true);if(!persistent)toast('此浏览器未允许保存；笔录请及时导出。');}
    else if(form.id==='declaration'){const text=document.querySelector('#opening').value.trim();if(!text)return;run().declaration=text;run().submitted=true;go('topics');}
    else if(form.id==='chat-form'){const text=document.querySelector('#message').value.trim();if(text)submitTurn(text);}
  });
  main.addEventListener('keydown',event=>{if(event.target.id==='message'&&(event.ctrlKey||event.metaKey)&&event.key==='Enter'&&!event.isComposing){event.preventDefault();event.target.form.requestSubmit();}});
  addEventListener('offline',()=>{
    const figure=main.querySelector('.overview-film');
    if(figure&&['report','playing'].includes(figure.dataset.mode)){
      const focused=figure.contains(document.activeElement);
      showFilm('guide');
      if(focused)figure.querySelector('video').focus({preventScroll:true});
    }
  });
  addEventListener('hashchange',routePage);
  routePage();
})();
