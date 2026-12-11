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
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  let body = req.body || {};
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return res.status(400).json({ ok: false, error: 'bad json' }); } }
  const kind = body.kind === 'reel' ? 'reel' : (body.kind === 'tech' ? 'tech' : 'youtube');
  const topic = String(body.topic || '').trim().slice(0, 2000);
  if (!topic) return res.status(400).json({ ok: false, error: 'موضوع خالی ہے۔' });
  const repo = process.env.GH_REPO || 'shakeel098kpk/Free-video';
  const token = process.env.GH_TOKEN;
  if (!token) return res.status(503).json({ ok: false, error: 'Vercel میں GH_TOKEN موجود نہیں۔' });
  const lang = body.lang === 'en' ? 'en' : 'ur';
  const mode = ['story','poetry'].includes(body.mode) ? body.mode : 'facts';
  let workflow = 'video.yml';
  let inputs = { topic, mode, lang, kind };
  if (kind === 'youtube') {
    workflow = 'studio-video.yml';
    inputs = { topic, mode, lang, duration: ['1','2','3','4','5'].includes(String(body.duration)) ? String(body.duration) : '2',
      format: body.format === 'portrait' ? 'portrait' : 'landscape',
      quality: body.quality === 'high' ? 'high' : 'standard',
      style: body.style === 'real_news' ? 'real_news' : 'cartoon3d',
      source_context: String(body.source_context || '').slice(0, 12000) };
  } else if (kind === 'reel') {
    inputs.content = CONTENTS.includes(body.content) ? body.content : 'story';
    inputs.duration = DURATIONS.includes(String(body.duration)) ? String(body.duration) : '30';
    inputs.animals = onlyAllowed(body.animals, ANIMALS);
    inputs.humans = onlyAllowed(body.humans, HUMANS);
    inputs.channel = String(body.channel || '').slice(0, 60);
  }
  try {
    const r = await fetch('https://api.github.com/repos/' + repo + '/actions/workflows/' + workflow + '/dispatches', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json', 'User-Agent': 'free-video-ai-studio' },
      body: JSON.stringify({ ref: 'main', inputs })
    });
    if (r.status === 204) return res.status(200).json({ ok: true, workflow, kind, inputs: { topic, mode, lang } });
    return res.status(502).json({ ok: false, status: r.status, detail: (await r.text()).slice(0, 1000) });
  } catch (e) { return res.status(502).json({ ok: false, error: String(e.message || e).slice(0, 500) }); }
}