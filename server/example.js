// Примеры употребления из открытого корпуса Tatoeba (CC BY 2.0 FR)
// В обычном тексте иврит пишут без огласовок и с дополнительными י и ו
function plain(word) {
  const c = word.match(/[א-ת][\u0591-\u05C7]*/g) || [];
  return c.map((x, i) => {
    const next = c[i + 1] || '';
    let extra = '';
    if (x[0] !== 'ו' && /[\u05B9\u05BB]/.test(x)) extra = 'ו';
    else if (x.includes('\u05B4') && next.includes('\u05BC') && !/^[וי]/.test(next)) extra = 'י';
    return x[0] + extra;
  }).join('');
}
const json = async url => {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
};
const search = async (q, russian) => {
  const params = new URLSearchParams({ lang: 'heb', q, sort: 'relevance', limit: '5', is_unapproved: 'no' });
  if (russian) params.set('trans:lang', 'rus');
  return (await json('https://api.tatoeba.org/v1/sentences?' + params)).data[0];
};
const translate = async text => (await json('https://translate.googleapis.com/translate_a/single?client=gtx&sl=iw&tl=ru&dt=t&q=' + encodeURIComponent(text)))[0].map(x => x[0]).join('');

// p — номер местоимения, tense — past / present / future
async function example(pronoun, verb, p, tense) {
  const form = plain(verb), pair = `"${plain(pronoun)} ${form}"~3`;
  // без местоимения ищем, только если лицо понятно из самой формы
  const clear = (tense === 'past' && [0, 5, 6, 7].includes(p)) || (tense === 'future' && [0, 5].includes(p));
  const queries = clear ? [pair, `"${form}"`] : [pair];
  for (const russian of [true, false]) for (const q of queries) {
    const s = await search(q, russian);
    if (!s) continue;
    const ru = (s.translations || []).flat().find(t => t.lang === 'rus');
    return { he: s.text, ru: ru ? ru.text : await translate(s.text), machine: !ru, withPronoun: q === pair,
      source: `Tatoeba №${s.id}${s.owner ? ', автор ' + s.owner : ''}`, url: `https://tatoeba.org/ru/sentences/show/${s.id}` };
  }
  return { none: true };
}
module.exports = { example, plain };
