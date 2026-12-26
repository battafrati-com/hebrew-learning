const express = require('express'), mongoose = require('mongoose');
const bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
const verbs = require('./verbs');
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
app.get('/verbs', (q, r) => r.json({ root: verbs.root, table: verbs.table() }));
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
