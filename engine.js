const CourtPractice = (() => {
  const dimensions = [
    ['法律知识储备',25,'是否明确指出本轮适用的法律概念或条文。'],['事实依据运用',20,'是否结合案卷编号或本轮可核对的具体事实。'],['反驳有效性',25,'是否回应本轮争点，并说明对方观点的限度。'],['论证结构',15,'是否能辨认主张、理由及由理由得出的结论。'],['表达效率',15,'发言是否围绕本轮问题，且有足够篇幅说明理由。']
  ];
  const newRun = () => ({ declaration:'', submitted:false, started:false, finished:false, round:0, logs:[[],[],[],[],[]], drafts:['','','','',''], endedAt:'' });
  function deriveTopics(course) {
    return course.rounds.map(round => {
      const keys = round.keys.join('|');
      const words = round.short.split(/[·、，,]/).map(part => part.trim()).filter(Boolean).join('|');
      const match = new RegExp(`${keys}|${words}`, 'i');
      return { match, rule: match, detail: new RegExp(keys, 'i'), fork: new RegExp(words, 'i') };
    });
  }
  function create(course) {
    const rounds = course.rounds.length;
    const newRun = () => ({ declaration:'', submitted:false, started:false, finished:false, round:0, logs:course.rounds.map(()=>[]), drafts:course.rounds.map(()=>''), endedAt:'' });
    const custom = course.practice && Array.isArray(course.practice.topics);
    const topics = custom && course.practice.topics.length === rounds ? course.practice.topics : deriveTopics(course);
    function peerReply(side, index, text, count) {
      const round = course.rounds[index]; const topic = topics[index];
      const lead = side === 'p' ? '被告代理人' : '原告代理人';
      const snippet = Array.from(text.trim().replace(/\s+/g, ' ')).slice(0, 29).join('');
      const quote = `你提到“${snippet.replace(/[，。！？；、,;.!?\s]+$/u, '')}${Array.from(text).length > 29 ? '…' : ''}”。`;
      if (!topic.match.test(text) && !topic.detail.test(text)) return `${quote}我方还没看到它与本轮争点的联系。请结合${round.keys.join(' 或 ')}说明：${round.title}`;
      const branch = topic.fork.test(text) ? 1 : 0;
      const follow = round[side].follow[(branch + (count > 1 ? 1 : 0)) % 2];
      if (count > 2) return `${quote}作为${lead}，我想进一步厘清：如果合议庭采信你引用的事实，但不接受你的结论，哪一环仍需补证？请就 ${round.keys.join('、')} 给出具体回应。`;
      return `${quote}${follow}`;
    }
    function assess(run) {
      const earned = [0,0,0,0,0];
      const covered = [];
      run.logs.forEach((entries, index) => {
        if (!entries.length) return;
        const text = entries.map(entry => entry.user).join(' '); const topic = topics[index];
        const onTopic = topic.match.test(text) || topic.detail.test(text);
        if (onTopic) covered.push(index);
        const concession = /但是|但|并非|不能|即使|不等于|然而|不代表|反驳|对方|区分|仅能|尽管|也不/.test(text);
        const reasoning = /依据|根据|因为|首先|证据|理由|表明|说明|可见/.test(text);
        const conclusion = /所以|因此|故|我方|主张|请求|应当|不足以|结论/.test(text);
        const relevant = onTopic ? 1 : 0;
        const signals = [Number(topic.rule.test(text))*relevant, Number(topic.detail.test(text)), relevant*(concession ? 1 : .4), relevant*((Number(reasoning)+Number(conclusion))/2), relevant*(entries.some(entry => entry.user.length >= 16 && entry.user.length <= 400) ? 1 : .5)];
        signals.forEach((signal, dim) => { earned[dim] += signal*dimensions[dim][1]/rounds; });
      });
      const scores = earned.map(Math.round);
      return { scores, total: scores.reduce((sum, score) => sum + score, 0), covered, opening: topics.map((topic, index) => topic.match.test(run.declaration) ? index : -1).filter(index => index >= 0), completed: run.logs.filter(entries => entries.length).length };
    }
    return { newRun, peerReply, assess, dimensions };
  }
  return { create, dimensions };
})();
