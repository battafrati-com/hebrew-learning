const express = require('express'), mongoose = require('mongoose');
const bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
const verbs = require('./verbs');
const { example } = require('./example');
const { MONGODB_URI, JWT_SECRET, PORT = 3000 } = process.env;
const User = mongoose.model('User', new mongoose.Schema({
  name: { type: String, unique: true, required: true }, hash: String, avatar: String,
  streak: { type: Number, default: 0 }, lastDay: String,
  friends: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }] }));
const app = express(); app.use(express.json());
app.use(express.static(__dirname + '/public'));
const h = f => (q, r) => f(q, r).catch(e => { console.error(e); r.status(400).json({ error: 'Не получилось. Проверьте данные и попробуйте ещё раз.' }); });
const out = u => ({ token: jwt.sign({ id: u.id }, JWT_SECRET, { expiresIn: '30d' }), id: u.id, name: u.name, avatar: u.avatar, streak: u.streak });
const auth = (q, r, next) => { try { q.uid = jwt.verify((q.headers.authorization || '').slice(7), JWT_SECRET).id; next(); } catch { r.sendStatus(401); } };
const day = (ago = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(Date.now() - ago * 864e5);
app.get('/health', (q, r) => r.send('ok'));
app.get('/roots', (q, r) => r.json(verbs.roots));
app.get('/verbs', (q, r) => r.json(verbs.table(q.query.root)));
const examples = new Map();
app.get('/example', async (q, r) => {
  const p = Number(q.query.p), tense = String(q.query.t);
  const x = verbs.table(q.query.root).table[p], form = x?.rows[Number(q.query.b)]?.[tense]?.he;
  if (!form) return r.sendStatus(404);
  const key = `${q.query.root} ${p} ${q.query.b} ${tense}`;
  try {
    let found = examples.get(key);
    if (!found) {
      found = await example(x.pronoun, form.split(' / ')[0], p, tense);
      if (examples.size > 2000) examples.clear();
      examples.set(key, found);
    }
    if (found.he) phrases.add(found.he);
    r.json(found);
  } catch (e) { console.error(e.message); r.sendStatus(502); }
});
// Озвучка: принимаем только фразы из наших таблиц, чтобы сервер не стал открытым прокси.
const phrases = new Set(verbs.roots.flatMap(({ id }) => verbs.table(id).table.flatMap(x => x.rows.filter(v => !v.unused)
  .flatMap(v => ['past', 'present', 'future'].map(t => `${x.pronoun} ${v[t].he.split(' / ')[0]}`)))));
const cache = new Map();
app.get('/tts', async (q, r) => {
  const text = String(q.query.t);
  if (!phrases.has(text)) return r.sendStatus(404);
  try {
    let mp3 = cache.get(text);
    if (!mp3) {
      const res = await fetch('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=iw&q=' + encodeURIComponent(text), { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error('tts ' + res.status);
      mp3 = Buffer.from(await res.arrayBuffer());
      if (cache.size > 500) cache.clear();
      cache.set(text, mp3);
    }
    r.type('audio/mpeg').send(mp3);
  } catch (e) { console.error(e.message); r.sendStatus(502); }
});
app.post('/register', h(async (q, r) => {
  const { name, password, avatar } = q.body;
  if (typeof name !== 'string' || typeof password !== 'string' || password.length < 8) throw new Error('bad input');
  r.json(out(await User.create({ name, avatar, hash: await bcrypt.hash(password, 10) })));
}));
app.post('/login', h(async (q, r) => {
  const u = await User.findOne({ name: String(q.body.name) });
  if (!u || !(await bcrypt.compare(String(q.body.password), u.hash))) return r.sendStatus(401);
  r.json(out(u));
}));
app.post('/lesson/done', auth, h(async (q, r) => {
  const u = await User.findById(q.uid);
  if (u.lastDay !== day()) { u.streak = u.lastDay === day(1) ? u.streak + 1 : 1; u.lastDay = day(); await u.save(); }
  r.json({ streak: u.streak });
}));
app.post('/friends', auth, h(async (q, r) => {
  const f = await User.findById(q.body.friendId);
  if (!f || f.id === q.uid) throw new Error('bad friend');
  await User.updateOne({ _id: q.uid }, { $addToSet: { friends: f._id } });
  await User.updateOne({ _id: f._id }, { $addToSet: { friends: q.uid } });
  r.json({ name: f.name });
}));
mongoose.connect(MONGODB_URI).then(() => app.listen(PORT, '0.0.0.0'));
