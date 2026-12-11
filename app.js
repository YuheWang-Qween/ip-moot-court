(() => {
  'use strict';
  const registry = typeof COURT_CASES !== 'undefined' && Array.isArray(COURT_CASES) && COURT_CASES.length ? COURT_CASES : [COURT_CASE];
  const main = document.querySelector('#main'), modal = document.querySelector('#modal');
  const legacyKey = 'ip-moot-court:classroom:v2', sessionKey = `${legacyKey}:session`;
  const safeParse = text => { try { return JSON.parse(text); } catch { return null; } };
  const fresh = () => ({page:'home', theme:'light', mode:'student', members:[], active:'', side:'p', sheet:0, back:'', teacher:false});
  let state = fresh(), legacy = null, persistent = true, toastTimer, busy = null;
  let course = null, practice = null, key = '';
  let session = { caseId:'', theme:'light', mode:'student' };
  function saveSession(){ try { localStorage.setItem(sessionKey, JSON.stringify(session)); } catch { persistent = false; } }
  function enterCase(id){
    const next = registry.find(item => item.id === id);
    if(!next) return false;
    let loaded = null;
    try { loaded = JSON.parse(localStorage.getItem(`${legacyKey}:${next.id}`)); } catch { loaded = null; }
    if(loaded && Array.isArray(loaded.members)){
      state = {...fresh(), ...loaded};
    } else if(next.id === COURT_CASE.id && legacy && Array.isArray(legacy.members)){
      state = fresh();
      state.members = legacy.members.map(({id,name,no,college}) => ({id,name,no,college,runs:{}}));
    } else {
      state = fresh();
    }
    state.theme = session.theme; state.mode = session.mode;
    course = next; key = `${legacyKey}:${next.id}`; practice = CourtPractice.create(course);
    session.caseId = next.id; saveSession();
    return true;
  }
  function exitToHall(){
    session.caseId = ''; saveSession();
    course = null; practice = null; key = '';
    state = fresh(); state.theme = session.theme; state.mode = session.mode;
    render(); window.scrollTo(0, 0); main.focus({preventScroll:true});
  }
  try {
    legacy = safeParse(localStorage.getItem(legacyKey));
    const stored = safeParse(localStorage.getItem(sessionKey));
    if(stored && typeof stored === 'object') session = {...session, ...stored};
    else {
      const saved = safeParse(localStorage.getItem(`${legacyKey}:${COURT_CASE.id}`));
      if(saved && ['light','dark'].includes(saved.theme)) session.theme = saved.theme;
      else if(legacy && ['light','dark'].includes(legacy.theme)) session.theme = legacy.theme;
      if(saved && saved.mode === 'teacher') session.mode = 'teacher';
    }
    if(session.caseId && !enterCase(session.caseId)) session.caseId = '';
  } catch { persistent = false; }
  const escape = value => String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const member = () => state.members.find(person=>person.id===state.active);
  const run = () => member()?.runs?.[state.side];
  const role = side => side==='p'?'原告代理人':'被告代理人';
  const other = () => state.side==='p'?'d':'p';
  const numerals = ['一','二','三','四','五','六','七','八','九','十','十一','十二'];
  const sections = ['案情与当事人','公开材料目录','双方如何质证','一审适用的法律'];
  const bridgeFor = item => document.querySelector('meta[name="court-bridge"]')?.content === item?.id && /^https?:$/.test(location.protocol);
  const icons = {
    sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z', moon:'M20 15a8.5 8.5 0 0 1-11-11 9 9 0 1 0 11 11Z',
    scales:'M12 2v19m-4 0h8M3 6l3-1 6 2 6-2 3 1M6 5v5c0 3-4 3-4 0V7m16-2v5c0 3-4 3-4 0V7', book:'M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2zM12 6v15',
    lawyer:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9v-2c0-3 3-5 6-5l2 2 2-2c3 0 6 2 6 5v2zM12 16l-1 4 1 1 1-1z', shield:'M12 2 3 6v6c0 5 5 8 9 10 4-2 9-5 9-10V6zM8 12l3 3 5-6',
    prev:'m15 4-8 8 8 8', next:'m9 4 8 8-8 8', send:'M3 11 21 3l-6 18-4-7-8-3zm8 3L21 3', download:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4', back:'M4 12h16m-9-7-7 7 7 7', user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9c0-4 3-6 8-6s8 2 8 6'
  };
  const icon = name => `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
  const btn = (act,text,cls='btn',extra='') => `<button type="button" class="${cls}" data-act="${act}" ${extra}>${text}</button>`;
  const materialButton = () => btn('materials',`${icon('book')} 查看案件材料`,'btn subtle');
  function save(){if(!course)return;try{localStorage.setItem(key,JSON.stringify(state));}catch{persistent=false;}}
  function toast(text){const item=document.querySelector('#notice'); item.textContent=text;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{item.textContent='';},3100);}
  function go(page){state.page=page;save();render();window.scrollTo(0,0);main.focus({preventScroll:true});}
  function popup(title,body){const heading=document.querySelector('#modal-title');heading.textContent=title;document.querySelector('#modal-content').innerHTML=body;if(!modal.open)modal.showModal();modal.scrollTop=0;heading.focus({preventScroll:true});}
  function header(){
    const root=document.documentElement;
    if(root.dataset.theme!==state.theme){root.dataset.theme=state.theme;document.querySelector('meta[name="theme-color"]').content=getComputedStyle(root).getPropertyValue('--bg').trim();}
    const inside=!!course&&!['home','access'].includes(state.page);
    document.querySelector('#identity').innerHTML=inside?`${icon('user')} <span>${state.teacher?'教师端':escape(member()?.name??'学生端')}</span>`:'';
    document.querySelector('#switch-user').hidden=!inside;const target=document.querySelector('#theme'); target.innerHTML=icon(state.theme==='dark'?'sun':'moon');target.title=state.theme==='dark'?'切换到浅色主题':'切换到深色主题';target.setAttribute('aria-label',target.title);
  }
  function homeView(){
    const cards = registry.map(item => {
      const saved = safeParse(localStorage.getItem(`${legacyKey}:${item.id}`));
      const started = !!(saved && Array.isArray(saved.members) && saved.members.length);
      return `<button class="case-card" data-act="pick-case" data-id="${item.id}"><span class="case-tag">${escape(item.tag || '案例')}</span><strong>${escape(item.title)}</strong>${item.brief ? `<em>${escape(item.brief)}</em>` : ''}<small>${escape(item.court)} · ${escape(item.number)}</small><span class="case-go">${started ? '继续本案例' : '进入本案例'}</span></button>`;
    }).join('');
    return `<section class="landing"><img class="court-photo" src="courtroom.jpeg" alt="模拟法庭内景"><div class="film-wash"></div><div class="film-vignette"></div><div class="landing-caption">SIMULATED COURTROOM</div><div class="landing-middle"><div class="landing-intro"><div class="discipline"><h1>知识产权法</h1></div><h2>模拟法庭 · 案例选台</h2><p class="landing-summary">选择一个案例进入代理席：阅读公开案卷，就核心争点完成多轮攻防。</p><div class="case-row">${cards}</div></div></div><div class="landing-foot"><div><i></i>商标 · 证据 · 公正<i></i></div><p>各案例选自公开裁判文书与报道，原图和出处列在各自案卷中；课堂发言与评分不是真实庭审记录。</p></div></section>`;
  }
  function accessView(){const student=state.mode!=='teacher';const quotes=(course.quotes&&course.quotes.length)?course.quotes:[{text:'围绕公开案卷，就核心争点完成多轮攻防。',cite:'—— 课堂练习'}];return `<section class="access-stage"><div class="access-panel"><aside class="quote-panel">${icon('scales')}${quotes.map(quote=>`<blockquote>${escape(quote.text)}<cite>${escape(quote.cite)}</cite></blockquote>`).join('<hr>')}</aside><div class="login-panel"><h1>欢迎登录</h1><p>选择身份，开始您的模拟法庭之旅</p><div class="login-tabs">${btn('student-tab','学生端',student?'chosen':'',`aria-pressed="${student}"`)}${btn('teacher-tab','教师端',!student?'chosen':'',`aria-pressed="${!student}"`)}</div>${student?`<form id="login-form"><label>姓名 <b>*</b><input required maxlength="28" name="studentName" autocomplete="off" placeholder="请输入姓名或课堂代号"></label><label>学号 <b>*</b><input required maxlength="36" name="studentNo" autocomplete="off" placeholder="请输入学号或练习编号"></label><label>学院 <b>*</b><input required maxlength="60" name="college" autocomplete="off" placeholder="请输入学院或班组"></label><button type="submit" class="btn primary full" disabled>进入平台</button><p class="micro">本机练习档案，不连接原站账号。可使用代号，勿填写密码。</p></form>`:`<div class="local-desk"><h3>本机教学台</h3><p>查看此浏览器保存的学员、练习进度与庭审笔录。此入口不是远程管理后台，不需要原站密码。</p>${btn('teacher','进入教学台','btn primary full')}</div>`}</div></div></section>`;}
  const external=(url,label)=>`<a target="_blank" rel="noopener noreferrer" href="${escape(url)}">${escape(label)} ↗</a>`;
  const sourceLinks=ids=>ids.map(sourceId=>{const source=course.sources[sourceId];return external(source.url,source.name+(source.date?` · ${source.date}`:''));}).join('； ');
  const support=ids=>ids.filter(id=>course.exhibits.some(entry=>entry.id===id)).map(id=>btn('exhibit',id,'evidence-tag',`data-id="${id}" aria-label="查看材料 ${id}"`)).join(' ');
  function imageFigure(item){const image=item.image;if(!image)return '';return `<figure class="source-figure"><img src="${image.src}" alt="${escape(image.alt)}"><figcaption>${escape(image.credit)} ${external(image.original,'核对刊发原图')}</figcaption></figure>`;}
  function compareImages(){
    const cards=course.exhibits.slice(0,2).map(item=>`<section><h3>${item.id} · ${item.type}</h3>${imageFigure(item)}</section>`).join('');
    const origin=course.sources.nanfang?`出处：${sourceLinks(['nanfang'])}`:'';
    popup(course.materials?.intro?.compare||'并排比对','<p>左图（手机上方）是一审文书局部，另一张是媒体杯身照片。先看轮廓与留白，再看品牌文字的位置。</p><div class="exhibit-pair">${cards}</div><p class="micro">两张刊图均可离线看。杯身照片不是公证封存物；对照阅读不代表已证明混淆。${origin}</p>');
  }
  function materialBody(index){
    const m=course.materials||{};
    if(index===0){const intro=m.intro||{};const figure=intro.figure?course.exhibits.find(entry=>entry.id===intro.figure):null;return `<div class="brief-grid"><div>${figure?imageFigure(figure):''}</div><div>${intro.heading?`<h3>${escape(intro.heading)}</h3>`:''}${intro.lead?`<p>${escape(intro.lead)}</p>`:''}${intro.supports&&intro.supports.length?`<p>${support(intro.supports)} ${intro.compare?btn('compare',escape(intro.compare),'evidence-tag'):''}</p>`:''}<ul><li><b>原告：</b>${course.claimant}</li><li><b>被告：</b>${course.defendants}</li><li><b>一审：</b>${course.court}，${course.decisionDate}</li></ul>${intro.sources&&intro.sources.length?`<p class="micro">案号及程序出处：${sourceLinks(intro.sources)}</p>`:''}</div></div><div class="callout"><strong>案卷范围</strong><p>${course.scope||'仅复盘公开报道所载内容。'} 法庭背景是界面图片，不是案发现场。</p></div>`;}
    if(index===1)return `<p>${m.catalog?.lead||'点编号看材料、出处和证明限度。编号是本课堂的阅读索引，不是法院的证据编号。'}</p><div class="table-scroll"><table><thead><tr><th>编号</th><th>材料</th><th>来源性质</th><th>阅读线索</th></tr></thead><tbody>${course.exhibits.map(item=>`<tr><td>${support([item.id])}</td><td>${item.title}</td><td>${item.type}</td><td>${item.summary}</td></tr>`).join('')}</tbody></table></div>`;
    if(index===2){const list=m.questions;return `<p>${list?.lead||'下面的问题是课堂练习，不是当事人或法官的原话。'}</p><ol class="legal-list">${(list?.items||[]).map(item=>`<li><strong>${escape(item.q)}</strong>${item.hint?` ${escape(item.hint)}`:''} ${item.support&&item.support.length?support(item.support):''}</li>`).join('')}</ol>`;}
    return `<p>${m.laws?.note||'按案发当时有效的法律文本讨论，不用之后修订的条文倒推案情。'}</p><div class="legal-grid">${course.laws.map(item=>`<section><h4>${item.name} <small>（${item.article}）</small></h4><p>${item.text}</p><small>${sourceLinks(item.sources)}</small></section>`).join('')}</div>${m.laws?.foot&&course.sources.amendment?`<p class="micro">${escape(m.laws.foot)}：${sourceLinks(['amendment'])}。本页为教学释义，不是法律条文逐字转录。</p>`:''}`;
  }
  function materialsView(){const index=state.sheet;return `<section class="court-card materials"><div class="page-title"><h1>案件材料</h1><p>${course.title} · ${course.number}</p></div><article class="material-paper" data-sheet="${index}"><div class="paper-head"><span>第 ${index+1} 页 / 共 4 页</span><span class="dots">${sections.map((part,step)=>`<i class="${step===index?'on':''}"></i>`).join('')}</span></div><h2>${sections[index]}</h2>${materialBody(index)}</article><div class="paging">${btn('prev-sheet',icon('prev'),'nav-arrow',`aria-label="上一页" ${index===0?'disabled':''}`)}<div aria-live="polite">${state.back?btn('return','返回'+({roles:'角色选择',declaration:'开篇声明',topics:'辩论议题',debate:'辩论',bench:'合议庭',review:'评价'}[state.back]||'庭审'),'btn primary'):index===3?btn('roles','我已阅读，选择角色','btn primary'):'翻页阅读全部材料'}</div>${btn('next-sheet',icon('next'),'nav-arrow',`aria-label="下一页" ${index===3?'disabled':''}`)}</div></section>`;}
  function exhibit(id){
    const item=course.exhibits.find(entry=>entry.id===id);if(!item)return;
    popup(`${item.id} · ${item.title}`,`<p class="micro">${item.type} ｜ ${item.date}</p>${item.image?imageFigure(item):''}${item.blocks.map(([title,body])=>`<h3>${title}</h3><p>${body}</p>`).join('')}<div class="callout"><strong>这份材料不能证明什么</strong><p>${item.limit}</p></div><h3>到出处核对</h3><ul class="source-list">${item.sources.map(sourceId=>`<li>${sourceLinks([sourceId])}</li>`).join('')}</ul>`);
  }
  function rolesView(){return `<section class="court-card narrow role-page"><div class="corners"><span></span>${materialButton()}</div><div class="center-stage"><div class="page-title"><h1>选择你的角色</h1><p>选择一方代理人，围绕同一份案卷进行五轮辩论对抗</p></div><div class="seat-row">${['p','d'].map(side=>`<button class="seat" data-act="choose" data-id="${side}"><span>${icon(side==='p'?'scales':'shield')}</span><strong>${role(side)}</strong><small>${escape(course.roles?.[side]||'围绕本案争点完成攻防')}</small>${member().runs[side]?'<em>已有本席记录</em>':''}</button>`).join('')}</div><div class="muted">请选择你的角色</div></div></section>`;}
  function declarationView(){const session=run();return `<section class="court-card narrow"><div class="corners">${btn('roles','返回选择角色','btn subtle')}${materialButton()}</div><div class="center-stage statement"><div class="page-title"><h1>核心论点声明</h1><p>你扮演的是：<strong>${role(state.side)}</strong></p></div><div class="inner-card"><h2>请陈述你的核心论点</h2><p>你请求合议庭支持什么？请用案卷事实说明理由，也为对方最强的反驳留出回应。</p><form id="declaration"><label class="sr" for="opening">核心论点声明</label><textarea id="opening" maxlength="200" required placeholder="请从立场、论据、逻辑三方面阐述你的核心论点声明…">${escape(session.declaration)}</textarea><div class="form-row"><span id="opening-count">${session.declaration.length}/200 字</span><button type="submit" class="btn primary" ${!session.declaration.trim()?'disabled':''}>确认声明，开始辩论</button></div></form></div></div></section>`;}
  function topicsView(){return `<section class="court-card narrow"><div class="corners">${btn('edit-opening','修改开篇声明','btn subtle')}${materialButton()}</div><div class="center-stage topics"><div class="page-title"><h1>${course.rounds.length}轮辩论议题</h1><p>以下是${course.rounds.length}轮辩论的主题，请围绕每轮议题展开对抗</p></div><ol>${course.rounds.map((item,index)=>`<li><span>${index+1}</span><div><strong>${item.short}</strong><p>${item.title}</p></div></li>`).join('')}</ol>${btn('begin','开始第一轮辩论','btn primary')}</div></section>`;}
  const promptFor=(side,index)=>`${course.rounds[index][side].question} ${course.rounds[index].focus}`;
  function bubble(who,text,mine=false,source=''){return `<div class="message ${mine?'mine':'theirs'}"><span class="avatar">${icon(mine?'lawyer':'scales')}</span><div><small>${escape(who)}${source?' · '+escape(source):''}</small><p>${escape(text)}</p></div></div>`;}
  function flipSheet(direction){
    state.sheet=Math.min(3,Math.max(0,state.sheet+direction));save();render();
    const sheet=main.querySelector('.material-paper');
    if(sheet.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      sheet.animate([{opacity:.45,transform:`perspective(950px) rotateY(${direction*4}deg) translateX(${direction*8}px)`},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
    }
    const preferred=main.querySelector(`[data-act="${direction>0?'next-sheet':'prev-sheet'}"]:not(:disabled)`)||main.querySelector('.paging .nav-arrow:not(:disabled)');
    preferred?.focus({preventScroll:true});window.scrollTo(0,0);
  }
  function debateView(){const session=run(), index=session.round, round=course.rounds[index], entries=session.logs[index], waiting=busy?.session===session;return `<section class="court-card narrow chamber"><div class="chamber-top"><span class="seat-label">${icon('lawyer')} ${role(state.side)}</span><div><strong>第${numerals[index]}轮辩论</strong><small>${round.short}</small></div><span class="seat-label opponent">${role(other())} ${icon('scales')}</span></div><div class="chamber-tools"><span>${bridgeFor(course)?'本地模型对练 · 不发送身份字段':'离线对练 · 按发言中的争点匹配质询'}</span>${materialButton()}</div><div class="chat-log" id="chat-log" role="log" aria-live="polite" aria-label="本轮课堂辩论记录"><div class="round-divider"><i></i>第${numerals[index]}轮 · ${round.title}<i></i></div><details class="opening-chip"><summary>你的核心论点</summary><p>${escape(session.declaration)}</p></details>${bubble(role(other()),promptFor(state.side,index),false,'开场质询')}${entries.map(entry=>bubble(role(state.side),entry.user,true)+bubble(role(other()),entry.peer,false,entry.source)).join('')}${waiting?'<p class="micro">对方正在思考…</p>':''}</div><form id="chat-form" class="composer"><label for="message" class="sr">你的庭审发言</label><textarea id="message" maxlength="1000" rows="2" placeholder="输入你的发言，引用证据并回应对方质询…">${escape(session.drafts[index])}</textarea><button type="submit" class="btn primary" ${waiting||!session.drafts[index].trim()?'disabled':''}>${icon('send')} 发送</button></form><div class="round-controls"><span>${entries.length?`本轮已发言 ${entries.length} 次，可继续回应或进入下一步。`:'提交一次发言后，可进入下一轮。'}</span><div>${btn('end','开始评价','btn subtle',session.logs.some(log=>log.length)&&!waiting?'':'disabled')}${btn('advance',index===course.rounds.length-1?'结束辩论，进入合议庭':'进入下一轮','btn primary',entries.length&&!waiting?'':'disabled')}</div></div></section>`;}
  function benchView(){
    const result=practice.assess(run());return `<section class="court-card narrow"><div class="corners"><span></span>${materialButton()}</div><div class="page-title"><div class="bench-symbol">${icon('scales')}</div><h1>合议庭</h1><p>${course.title} · 一审对照</p></div><article class="inner-card bench-body"><div class="seal">一审复盘</div><h2>${escape(course.bench?.headline || '一审复盘')}</h2><p>${escape(course.bench?.lead || course.scope)}</p>${course.exhibits.some(entry=>entry.id==='E06')?`<p>判决结果与金额分项见 ${support(['E06'])}；权利图样及被告抗辩见 ${support(['E01','E05'])}。</p>`:''}${course.scope?`<p>${course.scope}</p>`:''}<div class="callout"><strong>本席课堂记录</strong><p>你以${role(state.side)}身份在 ${result.completed} 轮发言，讨论到 ${result.covered.length} 个本轮争点。评分衡量论证过程，不要求站在一审胜诉方。</p></div><details class="details"><summary>查看各轮复盘</summary>${course.rounds.map((item,index)=>`<h3>第${numerals[index]}轮 · ${item.short}</h3><p>${item.bench} ${support(item.keys)}</p>`).join('')}</details></article><div class="center-actions">${btn('review','查看评价与改进建议','btn primary')}</div></section>`;
  }
  function transcript(session,side){return `<details class="details"><summary>逐轮庭审笔录</summary><h3>开篇声明</h3><p class="verbatim">${escape(session.declaration)}</p>${course.rounds.map((item,index)=>`<h3>第${numerals[index]}轮 · ${item.short}</h3><p class="micro">开场质询：${escape(promptFor(side,index))}</p>${session.logs[index].length?session.logs[index].map(entry=>`<p class="verbatim"><b>${role(side)}：</b>${escape(entry.user)}</p><p class="verbatim"><b>对方（${escape(entry.source)}）：</b>${escape(entry.peer)}</p>`).join(''):'<p class="micro">本轮未发言。</p>'}`).join('')}</details>`;}
  function reviewView(){const session=run(), result=practice.assess(session), missed=course.rounds.filter((item,index)=>!result.opening.includes(index));const tips=course.tips||{};return `<section class="court-card narrow review"><div class="corners"><span></span>${materialButton()}</div><div class="page-title"><h1>辩论评价与改进建议</h1><p>你扮演的是：${role(state.side)}</p></div><div class="inner-card result-score"><h2>最终得分</h2><div>${result.total}<small> / 100</small></div><p>本机规则练习分 · 已参与 ${result.completed} / ${course.rounds.length} 轮</p></div><div class="inner-card"><h2>五维度能力评级</h2><div class="ratings">${practice.dimensions.map(([title,max,tip],index)=>`<div><div><strong>${title}</strong><span>${result.scores[index]} / ${max} 分</span></div><progress value="${result.scores[index]}" max="${max}"></progress><small>${tip}</small></div>`).join('')}</div><details class="details"><summary>评分依据与局限</summary><p>各轮各占相同份额。规则查找法条或法律概念、对应证据和事实、对反方的回应、理由与结论，以及发言是否切题。未参与的轮次不计分。关键词不能验证观点正确性，不替代教师评价，亦不是胜诉概率。</p></details></div><div class="inner-card"><h2>开篇声明诊断</h2><p>已提及：${result.opening.map(index=>course.rounds[index].short).join('、')||'未识别到本案争点'}。</p><p>可补充：${missed.map(item=>item.short).join('、')||escape(tips.fallback||'各争点的不利事实与备位意见')}。</p><h3>改进建议</h3><p>${result.scores[1]<14?escape(tips.evidence||'下一次发言，可以点名一份案卷证据，说明它能支撑你的哪项主张。'):escape(tips.evidenceDone||'证据援引已有基础。再进一步，解释同一证据为何不能完全支持对方的结论。')}${result.completed<course.rounds.length?'本次提前结束，未参与轮次不会获得分数。':''}</p>${transcript(session,state.side)}</div><div class="center-actions">${btn('export',`${icon('download')} 导出笔录`,'btn')}${btn('roles','更换角色','btn')}${btn('retry','重新模拟','btn primary')}</div></section>`;}
  function legacyRecords(){
    if(!Array.isArray(legacy?.members))return '';
    const rows=legacy.members.flatMap(person=>['p','d'].flatMap(side=>{const session=person.runs?.[side];if(!session)return [];return [`<details class="details"><summary>${escape(person.name)} · ${role(side)}</summary><p class="verbatim">开篇声明：${escape(session.declaration||'未填写')}</p>${(session.logs||[]).map((entries,index)=>`<h3>第${numerals[index]}轮</h3>${entries.length?entries.map(entry=>`<p class="verbatim">我方：${escape(entry.user)}</p><p class="verbatim">对方：${escape(entry.peer)}</p>`).join(''):'<p>未发言</p>'}`).join('')}</details>`];}));
    return rows.length?`<details class="details"><summary>旧案笔录（只读）</summary><p>以下属于旧版虚构摄影案，不是本案材料，不参与本案评分。原存档未修改。</p>${rows.join('')}</details>`:'';
  }
  function deskView(){const rows=state.members.flatMap(person=>['p','d'].filter(side=>person.runs[side]).map(side=>({person,side,session:person.runs[side]})));return `<section class="court-card narrow"><div class="page-title"><h1>教师教学台</h1><p>${course.title} · 本机练习记录</p></div><div class="inner-card"><h2>学生实训记录</h2><p>本浏览器共有 ${state.members.length} 份学习档案、${rows.length} 份代理席记录。点击“查看笔录”可核对学员自己的陈述与回应。</p>${rows.length?`<div class="table-scroll"><table><thead><tr><th>姓名 / 编号</th><th>学院</th><th>角色</th><th>参与轮次</th><th>练习分</th><th>记录</th></tr></thead><tbody>${rows.map(({person,side,session})=>{const result=practice.assess(session);return `<tr><td>${escape(person.name)} / ${escape(person.no)}</td><td>${escape(person.college)}</td><td>${role(side)}</td><td>${result.completed}/${course.rounds.length}</td><td>${session.finished?result.total:'进行中'}</td><td>${btn('inspect','查看笔录','evidence-tag',`data-id="${person.id}" data-side="${side}"`)}</td></tr>`;}).join('')}</tbody></table></div>`:'<div class="empty"><strong>尚无庭审笔录</strong><p>用学生端进入一场模拟后，此处会出现练习记录。</p></div>'}</div><div class="center-actions">${btn('access','返回身份选择','btn')}</div>${legacyRecords()}</section>`;}
  function render(){
    if(!course&&state.page!=='home')state.page='home';
    if(!['home','access','teacher'].includes(state.page)&&!member())state.page='access';
    if(['declaration','topics','debate','bench','review'].includes(state.page)&&!run())state.page='roles';
    state.sheet=Math.min(3,Math.max(0,Number(state.sheet)||0));
    const views={home:homeView,access:accessView,materials:materialsView,roles:rolesView,declaration:declarationView,topics:topicsView,debate:debateView,bench:benchView,review:reviewView,teacher:deskView};
    header();main.innerHTML=(views[state.page]||homeView)();document.body.dataset.page=state.page;
    document.title=course?`${course.title} · ${main.querySelector('h1')?.textContent||'模拟庭辩'}`:'知识产权法模拟法庭 · 案例选台';
    if(state.page==='debate'){
      const log=document.querySelector('#chat-log');
      if(busy?.session===run()){
        const replies=log.querySelectorAll('.message.theirs');
        replies[replies.length-1]?.remove();
      }
      log.scrollTop=log.scrollHeight;
    }
  }
  function finish(){const session=run();session.finished=true;session.endedAt=new Date().toISOString();go('bench');}
  function output(session,side){const result=practice.assess(session);const lines=[`知识产权法模拟法庭 · ${course.title}`,`${course.court} ${course.number}（一审）`,'以下发言为课堂模拟，并非真实庭审笔录。',`席位：${role(side)}`,`开篇声明：${session.declaration}`,''];course.rounds.forEach((round,index)=>{lines.push(`第${numerals[index]}轮：${round.title}`,`对方开场：${promptFor(side,index)}`);session.logs[index].forEach(entry=>lines.push(`我的发言：${entry.user}`,`对方（${entry.source}）：${entry.peer}`));if(!session.logs[index].length)lines.push('本轮未发言。');lines.push('');});lines.push(`本机规则练习分：${result.total}/100（非教师评分）`);practice.dimensions.forEach(([title,max],index)=>lines.push(`${title}：${result.scores[index]}/${max}`));lines.push('',course.scope,'本次学习使用的公开材料：');course.exhibits.forEach(item=>lines.push(`${item.id} ${item.title}（${item.type}）`,...item.sources.map(sourceId=>course.sources[sourceId].url)));lines.push(`一审时法律文本：${course.sources.statute?course.sources.statute.url:'见案卷来源列表'}`);const url=URL.createObjectURL(new Blob(['\uFEFF',lines.join('\r\n')],{type:'text/plain;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=`${course.title.replace(/\s+/g,'')}-${role(side)}-课堂庭审笔录.txt`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  async function submitTurn(text){const session=run(),index=session.round,side=state.side,entries=session.logs[index];if(busy?.session===session)return;
    const entry={user:text,peer:practice.peerReply(side,index,text,entries.length+1),source:'离线质询'};entries.push(entry);session.drafts[index]='';save();
    if(bridgeFor(course)){const ticket={session};busy=ticket;render();try{const response=await fetch('/court-services/reply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({caseId:course.id,side,index,text,opening:session.declaration,previous:entries.slice(-3,-1).map(item=>[item.user,item.peer])}),signal:AbortSignal.timeout(35000)});if(!response.ok)throw Error();const body=await response.json();if(typeof body.reply!=='string'||!body.reply.trim())throw Error();entry.peer=body.reply;entry.source='本地模型';save();}catch{entry.source='离线质询（模型未连接）';save();}finally{if(busy===ticket)busy=null;}}
    if(state.page==='debate'&&run()===session){render();document.querySelector('#message')?.focus({preventScroll:true});}
  }
  document.addEventListener('click',event=>{const target=event.target.closest?.('button[data-act]');if(!target||target.disabled)return;const id=target.dataset.id;switch(target.dataset.act){
    case 'home':exitToHall();break;
    case 'pick-case':{if(!enterCase(id))break;const resume=state.active&&!['home','access'].includes(state.page)&&member();go(resume?state.page:'access');break;}
    case 'theme':state.theme=state.theme==='dark'?'light':'dark';session.theme=state.theme;saveSession();save();header();break;
    case 'access':state.teacher=false;state.mode='student';session.mode='student';saveSession();go('access');break;
    case 'student-tab':case 'teacher-tab':state.mode=target.dataset.act==='student-tab'?'student':'teacher';session.mode=state.mode;saveSession();save();render();break;
    case 'teacher':state.teacher=true;go('teacher');break;
    case 'materials':state.back=state.page;state.sheet=0;go('materials');break;
    case 'prev-sheet':case 'next-sheet':flipSheet(target.dataset.act==='next-sheet'?1:-1);break;
    case 'return':{const back=state.back||'roles';state.back='';go(back);break;}
    case 'roles':state.back='';go('roles');break;
    case 'choose':if(!['p','d'].includes(id))return;state.side=id;if(!member().runs[id])member().runs[id]=practice.newRun();go(run().finished?'review':run().started?'debate':run().submitted?'topics':'declaration');break;
    case 'edit-opening':go('declaration');break;
    case 'begin':run().started=true;go('debate');break;
    case 'compare':compareImages();break;
    case 'exhibit':exhibit(id);break;
    case 'close':modal.close();break;
    case 'advance':if(!run().logs[run().round].length||busy?.session===run())return;if(run().round===course.rounds.length-1){finish();}else{run().round++;go('debate');}break;
    case 'end':popup('现在结束辩论？',`<p>按目前已参与的轮次生成评价，未发言的轮次不计分。你也可以返回继续辩论。</p><div class="center-actions">${btn('close','继续辩论','btn')}${btn('finish','确认进入合议庭','btn primary')}</div>`);break;
    case 'finish':modal.close();finish();break;
    case 'review':go('review');break;
    case 'export':output(run(),state.side);break;
    case 'retry':popup('重新模拟本席？',`<p>本席旧笔录将被新的练习替换，另一席不受影响。建议先导出需要保留的笔录。</p><div class="center-actions">${btn('close','保留记录','btn')}${btn('reset','重新开始本席','btn primary')}</div>`);break;
    case 'reset':modal.close();member().runs[state.side]=practice.newRun();state.sheet=0;state.back='';go('materials');break;
    case 'inspect':{if(!state.teacher)return;const person=state.members.find(item=>item.id===id),side=target.dataset.side;if(person?.runs[side])popup(`${person.name} · ${role(side)}`,transcript(person.runs[side],side).replace('<details class="details">','<details class="details" open>'));break;}
  }});
  modal.addEventListener('click',event=>{if(event.target===modal){const box=modal.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)modal.close();}});
  main.addEventListener('input',event=>{const field=event.target;if(field.closest('#login-form')){const form=field.form;form.querySelector('[type="submit"]').disabled=!['studentName','studentNo','college'].every(name=>form.elements[name].value.trim());}else if(field.id==='opening'){run().declaration=field.value;document.querySelector('#opening-count').textContent=`${field.value.length}/200 字`;field.form.querySelector('[type="submit"]').disabled=!field.value.trim();save();}else if(field.id==='message'){run().drafts[run().round]=field.value;field.form.querySelector('[type="submit"]').disabled=!field.value.trim()||busy?.session===run();save();}});
  main.addEventListener('submit',event=>{event.preventDefault();const form=event.target;
    if(form.id==='login-form'){const name=form.elements.studentName.value.trim(),no=form.elements.studentNo.value.trim(),college=form.elements.college.value.trim();if(!name||!no||!college)return;let person=state.members.find(item=>item.name===name&&item.no===no&&item.college===college);if(!person){person={id:globalThis.crypto?.randomUUID?.()||`u${Date.now()}-${Math.floor(Math.random()*10000)}`,name,no,college,runs:{}};state.members.push(person);}state.active=person.id;state.teacher=false;state.sheet=0;state.back='';go('materials');if(!persistent)toast('此浏览器未允许保存；笔录请及时导出。');}
    else if(form.id==='declaration'){const text=document.querySelector('#opening').value.trim();if(!text)return;run().declaration=text;run().submitted=true;go('topics');}
    else if(form.id==='chat-form'){const text=document.querySelector('#message').value.trim();if(text)submitTurn(text);}
  });
  main.addEventListener('keydown',event=>{if(event.target.id==='message'&&(event.ctrlKey||event.metaKey)&&event.key==='Enter'&&!event.isComposing){event.preventDefault();event.target.form.requestSubmit();}});
  render();
  if(course&&location.hash==='#evidence')compareImages();
  addEventListener('hashchange',()=>{if(course&&location.hash==='#evidence')compareImages();});
})();
