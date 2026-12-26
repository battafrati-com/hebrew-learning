import { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, Text, Pressable, View } from 'react-native';
import * as Speech from 'expo-speech';
const API = process.env.EXPO_PUBLIC_API_URL || '';
const TENSES = { past: 'прошедшее', present: 'настоящее', future: 'будущее' };
const pick = a => a[Math.floor(Math.random() * a.length)];

export default function App() {
  const [data, setData] = useState(null), [card, setCard] = useState(null);
  const [shown, setShown] = useState(false), [answer, setAnswer] = useState(null);
  const [tab, setTab] = useState('card'), [p, setP] = useState(0), [error, setError] = useState('');

  const next = d => {
    const all = d.table.flatMap(x => x.rows.filter(r => !r.unused).flatMap(r =>
      Object.keys(TENSES).map(t => ({ he: `${x.pronoun} ${r[t].he.split(' / ')[0]}`, ru: `${x.ru}: ${r[t].ru}` }))));
    const c = pick(all), options = new Set([c.ru]);
    while (options.size < 4) options.add(pick(all).ru);
    setCard({ ...c, options: [...options].sort(() => Math.random() - 0.5) });
    setShown(false); setAnswer(null);
  };
  const play = () => {
    Speech.stop();
    [1, 2, 3].forEach(n => Speech.speak(card.he, { language: 'he-IL', rate: 0.8, onDone: n === 3 ? () => setShown(true) : undefined }));
  };
  useEffect(() => { fetch(`${API}/verbs`).then(r => r.json()).then(d => { setData(d); next(d); }).catch(() => setError('Сервер не отвечает. Откройте приложение ещё раз через минуту.')); }, []);

  const Btn = ({ title, onPress, color = '#eef' }) => (
    <Pressable onPress={onPress} style={{ backgroundColor: color, padding: 14, borderRadius: 12, marginVertical: 4 }}>
      <Text style={{ fontSize: 17, textAlign: 'center' }}>{title}</Text>
    </Pressable>);

  if (!card) return <SafeAreaView><Text style={{ padding: 24 }}>{error || 'Загружаю…'}</Text></SafeAreaView>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 50, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
        <Btn title={tab === 'card' ? `Таблица корня ${data.root}` : 'Назад к карточкам'} onPress={() => setTab(tab === 'card' ? 'table' : 'card')} />
        {tab === 'card' ? <View>
          <Btn title="🔊 Послушать" onPress={play} />
          <Text style={{ fontSize: 34, textAlign: 'center', marginVertical: 30 }}>{shown ? card.he : '…'}</Text>
          {!shown && <Btn title="Нет звука? Показать текст" onPress={() => setShown(true)} />}
          {shown && card.options.map(o => <Btn key={o} title={o} onPress={() => !answer && setAnswer(o)}
            color={answer && o === card.ru ? '#bfb' : answer === o ? '#fbb' : '#eef'} />)}
          {answer && <Btn title={answer === card.ru ? 'Верно! Дальше' : 'Не то. Правильный ответ зелёный. Дальше'} onPress={() => next(data)} />}
        </View> : <View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {data.table.map((x, i) => <Btn key={i} title={x.pronoun} color={i === p ? '#fd8' : '#eef'} onPress={() => setP(i)} />)}
          </View>
          <Text style={{ fontSize: 18 }}>{data.table[p].ru}</Text>
          {data.table[p].rows.map(r => <View key={r.binyan} style={{ borderTopWidth: 1, borderColor: '#ddd', paddingVertical: 8 }}>
            <Text style={{ fontWeight: 'bold' }}>{r.binyan}</Text>
            {r.unused ? <Text>{r.unused}</Text> : Object.entries(TENSES).map(([t, label]) =>
              <Text key={t} style={{ fontSize: 17 }}>{label}: {r[t].he} ({r[t].ru})</Text>)}
          </View>)}
        </View>}
      </ScrollView>
    </SafeAreaView>);
}
