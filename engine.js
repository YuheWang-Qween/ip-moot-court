const CourtPractice = (() => {
  const topics = [
    {match:/公有|四瓣|四叶|四葉|花形|花卉|显著|显著性|商标图样|注册号/,rule:/第(?:九|五十六|9|56)条|显著性|专用权|核定范围/,detail:/E0[15]|61812517A|68717216A|外框|交叉|弧度/i,fork:/注册|线条|外框|留白/},
    {match:/包装|杯身|店招|头像|商标性使用|识别来源|装饰|小程序|公证/,rule:/第(?:四十八|48)条|商标性使用|来源识别|识别.{0,4}来源/,detail:/E0[23]|东吴天街|保温袋|环贸|杯身|小程序/i,fork:/文字|装饰|公证/},
    {match:/混淆|近似|误认|联名|整体|隔离|调查/,rule:/第(?:五十七|57|十|10)条|混淆可能|隔离观察|相关公众|整体比对/,detail:/E0[125]|外框|杯身|拦访|旋转|MOLLY TEA/i,fork:/调查|误认|联名/},
    {match:/餐饮|咖啡|类似服务|跨类|驰名|核定|餐厅/,rule:/第(?:十三|十四|五十六|五十七|13|14|56|57)条|类似服务|核定服务|按需认定|跨类保护/,detail:/E0[14]|成都|太古里|会馆|the hall|第\s*(?:43|四十三)\s*类/i,fork:/驰名|核定|跨类/},
    {match:/赔偿|开支|获利|加盟|连带|损失|消除影响|停止侵权/,rule:/第(?:六十三|六十四|63|64)条|合理开支|连带责任|侵权获利|法定赔偿|停止侵害/,detail:/E0[36]|[15][,，]?000\s*万|[13]0\s*万|加盟费/i,fork:/金额|开支|连带|利润/}
  ];
  const dimensions = [
    ['法律知识储备',25,'是否明确指出本轮适用的法律概念或条文。'],['事实依据运用',20,'是否结合案卷编号或本轮可核对的具体事实。'],['反驳有效性',25,'是否回应本轮争点，并说明对方观点的限度。'],['论证结构',15,'是否能辨认主张、理由及由理由得出的结论。'],['表达效率',15,'发言是否围绕本轮问题，且有足够篇幅说明理由。']
  ];
  const newRun = () => ({ declaration:'', submitted:false, started:false, finished:false, round:0, logs:[[],[],[],[],[]], drafts:['','','','',''], endedAt:'' });
  function peerReply(side, index, text, count) {
    const round = COURT_CASE.rounds[index]; const topic = topics[index];
    const lead = side === 'p' ? '被告代理人' : '原告代理人';
    const snippet = Array.from(text.trim().replace(/\s+/g,' ')).slice(0,29).join('');
    const quote = `你提到“${snippet.replace(/[，。！？；、,;.!?\s]+$/u,'')}${Array.from(text).length>29?'…':''}”。`;
    if (!topic.match.test(text) && !topic.detail.test(text)) return `${quote}我方还没看到它与本轮争点的联系。请结合${round.keys.join(' 或 ')}说明：${round.title}`;
    const branch = topic.fork.test(text) ? 1 : 0;
    const follow = round[side].follow[(branch + (count > 1 ? 1 : 0)) % 2];
    if (count > 2) return `${quote}作为${lead}，我想进一步厘清：如果合议庭采信你引用的事实，但不接受你的结论，哪一环仍需补证？请就 ${round.keys.join('、')} 给出具体回应。`;
    return `${quote}${follow}`;
  }
  function assess(run) {
    const earned = [0,0,0,0,0];
    const covered = [];
    run.logs.forEach((entries,index) => {
      if (!entries.length) return;
      const text = entries.map(entry => entry.user).join(' '); const topic = topics[index];
      const onTopic = topic.match.test(text) || topic.detail.test(text);
      if (onTopic) covered.push(index);
      const concession = /但是|但|并非|不能|即使|不等于|然而|不代表|反驳|对方|区分|仅能|尽管|也不/.test(text);
      const reasoning = /依据|根据|因为|首先|证据|理由|表明|说明|可见/.test(text);
      const conclusion = /所以|因此|故|我方|主张|请求|应当|不足以|结论/.test(text);
      const relevant = onTopic ? 1 : 0;
      const signals = [Number(topic.rule.test(text))*relevant,Number(topic.detail.test(text)),relevant*(concession ? 1 : .4),relevant*((Number(reasoning)+Number(conclusion))/2),relevant*(entries.some(entry => entry.user.length>=16 && entry.user.length<=400) ? 1 : .5)];
      signals.forEach((signal,dim) => {earned[dim]+=signal*dimensions[dim][1]/5;});
    });
    const scores = earned.map(Math.round);
    return {scores,total:scores.reduce((sum,score)=>sum+score,0), covered, opening:topics.map((topic,index)=>topic.match.test(run.declaration)?index:-1).filter(index=>index>=0),completed:run.logs.filter(entries=>entries.length).length};
  }
  return {newRun,peerReply,assess,dimensions};
})();
