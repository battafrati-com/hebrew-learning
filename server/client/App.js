import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View, AccessibilityInfo } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { LinearGradient } from 'expo-linear-gradient';
import * as Speech from 'expo-speech';

const API = process.env.EXPO_PUBLIC_API_URL || '';
const C = { ink: '#2E2257', lilac: '#8E72D6', pale: '#EFE9FF', teal: '#17B8B0', sky: '#7CC6F2', gold: '#D4A93C', white: '#FFFFFF' };
const TENSES = { past: 'прошедшее', present: 'настоящее', future: 'будущее' };
const pick = a => a[Math.floor(Math.random() * a.length)];
const get = path => fetch(API + path).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });

const Btn = ({ title, onPress, style, color = C.ink }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.btn, style, pressed && { transform: [{ scale: 0.97 }] }]}>
    <Text style={[s.btnText, { color }]}>{title}</Text>
  </Pressable>);

// Золотые искры после верного ответа
function Sparks({ run }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (run) { a.setValue(0); Animated.timing(a, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start(); } }, [run]);
  if (!run) return null;
  return <View pointerEvents="none" style={s.sparks}>{Array.from({ length: 10 }, (_, i) => (
    <Animated.Text key={i} style={{ position: 'absolute', color: C.gold, fontSize: i % 2 ? 18 : 28,
      opacity: a.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
      transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(i * Math.PI / 5) * 150] }) },
        { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(i * Math.PI / 5) * 110] }) }] }}>✦</Animated.Text>))}</View>;
}

export default function App() {
  const [roots, setRoots] = useState([]), [data, setData] = useState(null), [card, setCard] = useState(null);
  const [shown, setShown] = useState(false), [answer, setAnswer] = useState(null);
  const [tab, setTab] = useState('verbs'), [p, setP] = useState(0), [error, setError] = useState(''), [note, setNote] = useState('');
  const [playing, setPlaying] = useState(false), [calm, setCalm] = useState(false);
  const [open, setOpen] = useState({});
  const [ex, setEx] = useState(null);
  const asked = useRef(null);
  const player = useRef(null), turn = useRef(0);
  const pulse = useRef(new Animated.Value(1)).current, fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setCalm);
    if (Platform.OS !== 'web') setAudioModeAsync({ playsInSilentMode: true });
    get('/roots').then(setRoots).catch(() => setError('Сервер не отвечает. Откройте приложение ещё раз через минуту.'));
    return () => stop();
  }, []);
  useEffect(() => {
    if (!playing || calm) return pulse.setValue(1);
    const loop = Animated.loop(Animated.sequence([1.06, 1].map(toValue => Animated.timing(pulse, { toValue, duration: 450, useNativeDriver: Platform.OS !== 'web' }))));
    loop.start(); return () => loop.stop();
  }, [playing, calm]);

  function stop() {
    turn.current++; Speech.stop(); setPlaying(false);
    const old = player.current; player.current = null;
    if (!old) return;
    if (Platform.OS === 'web') old.pause(); else old.remove();
  }
  // Три повтора: сначала звук с сервера, при ошибке — голос самого устройства
  function play(text, times) {
    stop(); setNote(''); setPlaying(true);
    const my = turn.current, url = `${API}/tts?t=${encodeURIComponent(text)}`;
    let left = times, failed = false;
    const done = () => { if (my === turn.current) { setPlaying(false); setShown(true); } };
    const fallback = () => {
      if (failed || my !== turn.current) return;
      failed = true;
      setNote('Играет голос устройства. Если тихо, откройте текст кнопкой ниже.');
      Array.from({ length: times }, (_, i) => Speech.speak(text, { language: 'he-IL', rate: 0.8,
        onDone: i === times - 1 ? done : undefined, onError: () => { setPlaying(false); setNote('Звук не получился. Откройте текст и проверьте громкость.'); } }));
    };
    if (Platform.OS === 'web') {
      const a = new window.Audio(url); player.current = a;
      a.onended = () => { if (--left > 0) { a.currentTime = 0; a.play().catch(fallback); } else done(); };
      a.onerror = fallback; a.play().catch(fallback);
    } else {
      const a = createAudioPlayer(url); player.current = a;
      let started = false;
      a.addListener('playbackStatusUpdate', st => {
        if (st.playing) started = true;
        if (st.didJustFinish && my === turn.current) { if (--left > 0) a.seekTo(0).then(() => a.play()); else done(); }
      });
      a.play();
      setTimeout(() => { if (!started && my === turn.current) fallback(); }, 6000);
    }
  }

  function next(d) {
    stop(); setNote(''); setEx(null); asked.current = null;
    const all = d.table.flatMap((x, p) => x.rows.flatMap((r, b) => r.unused ? [] :
      Object.keys(TENSES).map(t => ({ query: `root=${encodeURIComponent(d.id)}&p=${p}&b=${b}&t=${t}`, he: `${x.pronoun} ${r[t].he.split(' / ')[0]}`, ru: `${x.ru}: ${r[t].ru}` }))));
    const c = pick(all), options = new Set([c.ru]);
    while (options.size < 4) options.add(pick(all).ru);
    setCard({ ...c, options: [...options].sort(() => Math.random() - 0.5) });
    setShown(false); setAnswer(null);
    if (!calm) { fade.setValue(0); Animated.timing(fade, { toValue: 1, duration: 350, useNativeDriver: Platform.OS !== 'web' }).start(); }
  }
  // После ответа подбираем предложение с этой формой
  function reply(option) {
    if (answer) return;
    setAnswer(option); loadExample();
  }
  function loadExample() {
    const query = card.query;
    asked.current = query; setEx({ loading: true });
    const set = value => { if (asked.current === query) setEx(value); };
    get(`/example?${query}`).then(set).catch(() => set({ failed: true }));
  }
  const choose = id => { setError(''); get(`/verbs?root=${encodeURIComponent(id)}`).then(d => { setData(d); setP(0); next(d); setTab('card'); })
    .catch(() => setError('Не удалось загрузить корень. Нажмите на глагол ещё раз.')); };

  return (
    <LinearGradient colors={['#D9CCFF', '#C4E6FF', '#BDF0EA']} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.page}>
          <Text style={s.title}>Глаголы иврита</Text>
          <View style={s.goldLine} />
          <View style={s.row}>
            {[['verbs', 'Глаголы'], ['card', 'Карточки'], ['table', 'Таблица']].map(([k, l]) => (
              <Btn key={k} title={l} style={[{ flex: 1 }, tab === k && s.active]} onPress={() => (data || k === 'verbs') ? (stop(), setTab(k)) : setError('Сначала выберите глагол из списка.')} />))}
          </View>
          {!!error && <Text style={s.note}>{error}</Text>}

          {tab === 'verbs' && <View>
            <Text style={s.hint}>{roots.length ? 'Выберите корень, с которым будете работать' : 'Загружаю…'}</Text>
            {roots.map(r => <View key={r.id} style={[s.panel, data?.id === r.id && s.chosen]}>
              <Pressable accessibilityRole="button" onPress={() => choose(r.id)}>
                <Text style={s.root}>{r.root}</Text>
                {r.verbs.filter(v => open[r.id] || v.main).map(v => <View key={v.binyan} style={s.verbRow}>
                  <Text style={s.verbRu}>{v.he ? v.ru + '\n' : ''}<Text style={s.small}>{v.binyan}</Text></Text>
                  {v.he ? <Text style={s.verbHe}>{v.he}</Text> : <Text style={s.small}>{v.note}</Text>}
                </View>)}
              </Pressable>
              <Btn title={open[r.id] ? 'Свернуть ▲' : 'Все биньяны ▼'} style={s.chip} onPress={() => setOpen(o => ({ ...o, [r.id]: !o[r.id] }))} />
            </View>)}
          </View>}

          {tab === 'card' && card && <Animated.View style={{ opacity: fade }}>
            <LinearGradient colors={[C.gold, C.sky, C.lilac, C.gold]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.frame}>
              <View style={s.card}>
                <Text style={s.small}>корень {data.root}</Text>
                <Text style={s.big}>{shown ? card.he : '✦'}</Text>
                <Animated.View style={{ transform: [{ scale: pulse }], alignSelf: 'stretch' }}>
                  <Btn title={playing ? 'Звучит…' : '🔊 Послушать'} color={C.white} style={{ backgroundColor: '#6B4FC4' }} onPress={() => play(card.he, 3)} />
                </Animated.View>
              </View>
            </LinearGradient>
            {!!note && <Text style={s.note}>{note}</Text>}
            {!shown && <Btn title="Показать текст" onPress={() => setShown(true)} />}
            {shown && card.options.map(o => <Btn key={o} title={o} onPress={() => reply(o)}
              style={answer && (o === card.ru ? s.right : answer === o && s.wrong)} />)}
            {answer && <Btn title={answer === card.ru ? 'Верно! Дальше' : 'Правильный ответ отмечен. Дальше'} style={s.active} onPress={() => next(data)} />}
            {answer && ex && <View style={[s.panel, s.chosen]}>
              <Text style={s.binyan}>Пример</Text>
              {ex.loading && <Text style={s.hint}>Ищу предложение…</Text>}
              {ex.failed && <Btn title="Не удалось загрузить. Попробовать ещё раз" onPress={loadExample} />}
              {ex.none && <Text style={s.hint}>В Tatoeba нет предложения с этой формой.</Text>}
              {ex.he && <View>
                <Text style={s.sentence}>{ex.he}</Text>
                <Text style={s.hint}>{ex.ru}</Text>
                <Btn title="🔊 Послушать предложение" onPress={() => play(ex.he, 1)} />
                {!ex.withPronoun && <Text style={s.small}>Местоимения в предложении может не быть: лицо видно по форме глагола.</Text>}
                {ex.machine && <Text style={s.small}>Перевод машинный.</Text>}
                <Text style={[s.small, { textDecorationLine: 'underline' }]} accessibilityRole="link" onPress={() => Linking.openURL(ex.url)}>{ex.source}, CC BY 2.0 FR</Text>
              </View>}
            </View>}
            <Sparks run={answer === card.ru} />
          </Animated.View>}

          {tab === 'table' && data && <View>
            <Text style={s.root}>{data.root}</Text>
            <View style={[s.row, { flexWrap: 'wrap', direction: 'rtl' }]}>
              {data.table.map((x, i) => <Btn key={i} title={x.pronoun} style={[s.chip, i === p && s.active]} onPress={() => setP(i)} />)}
            </View>
            <Text style={s.hint}>{data.table[p].ru}</Text>
            {data.table[p].rows.map(r => <View key={r.binyan} style={s.panel}>
              <Text style={s.binyan}>{r.binyan}</Text>
              {r.unused ? <Text style={s.small}>{r.unused}</Text> : Object.entries(TENSES).map(([t, l]) =>
                <View key={t} style={s.verbRow}>
                  <Text style={s.verbRu}>{r[t].ru}{'\n'}<Text style={s.small}>{l}</Text></Text>
                  <Text style={s.verbHe}>{r[t].he}</Text>
                </View>)}
            </View>)}
          </View>}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>);
}

const s = StyleSheet.create({
  page: { padding: 18, paddingTop: 44, width: '100%', maxWidth: 600, alignSelf: 'center' },
  title: { fontSize: 30, fontWeight: '800', color: C.ink, textAlign: 'center' },
  goldLine: { width: 90, height: 3, backgroundColor: C.gold, alignSelf: 'center', marginVertical: 10, borderRadius: 2 },
  row: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  btn: { backgroundColor: 'rgba(255,255,255,0.85)', borderWidth: 1.5, borderColor: 'transparent', padding: 13, borderRadius: 16, marginVertical: 4 },
  btnText: { fontSize: 17, textAlign: 'center', fontWeight: '600' },
  active: { borderColor: C.gold, backgroundColor: '#B9F0EA' },
  chip: { paddingHorizontal: 14, paddingVertical: 8 },
  right: { backgroundColor: '#A8EBD9', borderColor: C.teal }, wrong: { backgroundColor: '#F3C9DE', borderColor: '#B4487F' },
  hint: { fontSize: 17, color: C.ink, marginVertical: 8, textAlign: 'center' },
  note: { fontSize: 15, color: C.ink, backgroundColor: C.pale, padding: 10, borderRadius: 10, marginVertical: 6 },
  panel: { backgroundColor: 'rgba(255,255,255,0.8)', borderRadius: 18, padding: 14, marginVertical: 5, borderWidth: 1.5, borderColor: 'transparent' },
  chosen: { borderColor: C.gold },
  root: { fontSize: 26, color: '#6B4FC4', fontWeight: '700', textAlign: 'center' },
  binyan: { fontSize: 18, color: '#0B6F6A', fontWeight: '700' },
  verbRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 5 },
  verbRu: { flex: 1, fontSize: 16, color: C.ink }, small: { fontSize: 13, color: '#5D5384' },
  verbHe: { fontSize: 27, lineHeight: 44, color: C.ink, writingDirection: 'rtl' },
  frame: { borderRadius: 28, padding: 3, marginVertical: 8 },
  card: { backgroundColor: '#FBF9FF', borderRadius: 25, padding: 20, alignItems: 'center' },
  big: { fontSize: 42, lineHeight: 72, color: C.ink, textAlign: 'center', marginVertical: 18, writingDirection: 'rtl' },
  sentence: { fontSize: 25, lineHeight: 40, color: C.ink, textAlign: 'center', writingDirection: 'rtl' },
  sparks: { position: 'absolute', top: 120, left: '50%' }
});
