// 모두의 랭킹: Firebase Firestore (나만의 갸루와 같은 프로젝트의 jbrank 모음)
// 웹 API 키는 공개돼도 되는 값이고, 실제 보호는 Firestore 보안 규칙이 맡는다 (firestore.rules)
window.Rank = (() => {
  const KEY = 'AIzaSyDcXDwG9q6znsmgR-zV4fIYqNVMzQDNEYI';
  const BASE = 'https://firestore.googleapis.com/v1/projects/gyaru-step/databases/(default)/documents';
  const idOf = (n) => n.replace(/[\/.#\[\]]/g, '_').trim().slice(0, 20);
  const val = (f) => (f ? (f.stringValue ?? (f.integerValue != null ? +f.integerValue : null)) : null);

  // 최고 DAY 순(같으면 실패 적은 순)으로 최대 100명
  async function list() {
    try {
      const r = await fetch(`${BASE}:runQuery?key=${KEY}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'jbrank' }], orderBy: [{ field: { fieldPath: 'day' }, direction: 'DESCENDING' }], limit: 100 } }),
      });
      if (!r.ok) return null;
      const j = await r.json();
      return j.filter((x) => x.document).map((x) => {
        const f = x.document.fields || {};
        return { n: String(val(f.n) || '').slice(0, 20), day: +val(f.day) || 0, rk: String(val(f.rk) || ''), f: +val(f.f) || 0, g: val(f.g) === 'm' ? 'm' : 'f', d: String(val(f.d) || '') };
      }).filter((x) => x.n && x.day > 0 && !x.n.startsWith('__')).sort((a, b) => b.day - a.day || a.f - b.f);
    } catch (e) { return null; }
  }

  // 내 기록 올리기 (이름별로 최고 DAY가 올라갈 때만)
  async function submit({ n, day, rk, f, g }) {
    const id = idOf(n);
    if (!id) return false;
    const url = `${BASE}/jbrank/${encodeURIComponent(id)}?key=${KEY}`;
    try {
      const old = await fetch(url);
      if (old.ok) { const j = await old.json(); if ((+val((j.fields || {}).day) || 0) >= day) return true; }
      const d = new Date();
      const body = { fields: {
        n: { stringValue: id }, day: { integerValue: String(day) }, rk: { stringValue: rk },
        f: { integerValue: String(Math.min(f, 100000)) }, g: { stringValue: g === 'm' ? 'm' : 'f' },
        d: { stringValue: `${d.getMonth() + 1}/${d.getDate()}` } } };
      const r = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return r.ok;
    } catch (e) { return false; }
  }
  return { list, submit, idOf };
})();
