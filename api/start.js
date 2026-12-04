const ANIMALS = ['bandar_bhola', 'billi_chalaak', 'sher_raja', 'gadha_chacha', 'murgha_pappu', 'haathi_moti', 'tota_mithu', 'kachwa_sust'];
const HUMANS = ['chaudhry_sahab', 'bobby_bacha', 'gul_bibi', 'dadi_amma', 'professor_sahab', 'munna_bhai', 'guriya_rani', 'dukaandar_chacha'];
const CONTENTS = ['joke', 'story', 'banter', 'moral', 'quiz'];
const DURATIONS = ['15', '30', '60'];

function onlyAllowed(value, allowed) {
  return String(value || '')
    .split(',')
    .map(s => s.trim())
    .filter(s => allowed.includes(s))
    .join(',');
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  let body = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  } catch (e) {
    return res.status(400).json({ error: 'bad json' });
  }

  const topic = String(body.topic || '').slice(0, 2000);
  if (!topic.trim()) return res.status(400).json({ error: 'topic khali hai' });

  const kind = body.kind === 'reel' ? 'reel' : (body.kind === 'tech' ? 'tech' : 'youtube');
  const lang = body.lang === 'en' ? 'en' : 'ur';
  const mode = body.mode === 'story' ? 'story' : 'facts';

  const inputs = { topic, mode, lang, kind };

  if (kind === 'reel') {
    inputs.content = CONTENTS.includes(body.content) ? body.content : 'joke';
    inputs.duration = DURATIONS.includes(String(body.duration)) ? String(body.duration) : '30';
    inputs.animals = onlyAllowed(body.animals, ANIMALS);
    inputs.humans = onlyAllowed(body.humans, HUMANS);
    inputs.channel = String(body.channel || '').slice(0, 60);
  }

  const repo = process.env.GH_REPO || 'shakeel098kpk/Free-video';
  const wf = process.env.GH_WORKFLOW || 'video.yml';

  const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/${wf}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.GH_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'free-video-site'
    },
    body: JSON.stringify({ ref: 'main', inputs })
  });

  if (r.status === 204) return res.status(200).json({ ok: true });
  const t = await r.text();
  return res.status(500).json({ ok: false, status: r.status, detail: t });
}
