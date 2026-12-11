export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  let body = req.body || {};
  if (typeof body === 'string') {
    try { body = JSON.parse(body); }
    catch { return res.status(400).json({ error: 'درست JSON بھیجیں۔' }); }
  }
  const topic = String(body.topic || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
  if (!topic) return res.status(400).json({ error: 'موضوع خالی ہے۔' });
  try {
    const url = new URL('https://api.gdeltproject.org/api/v2/doc/doc');
    url.searchParams.set('query', topic);
    url.searchParams.set('mode', 'ArtList');
    url.searchParams.set('format', 'json');
    url.searchParams.set('maxrecords', '12');
    url.searchParams.set('sort', 'DateDesc');
    url.searchParams.set('timespan', '7d');
    const response = await fetch(url, {
      headers: { 'User-Agent': 'FreeVideo-AI-Studio/1.0' },
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) return res.status(502).json({ error: 'خبر تلاش کرنے والی سروس نے HTTP ' + response.status + ' واپس کیا۔' });
    const data = await response.json();
    const seen = new Set();
    const articles = [];
    for (const item of (Array.isArray(data.articles) ? data.articles : [])) {
      let articleUrl;
      try { articleUrl = new URL(String(item.url || '')); } catch { continue; }
      if (!['https:', 'http:'].includes(articleUrl.protocol)) continue;
      const domain = String(item.domain || articleUrl.hostname).toLowerCase().replace(/^www\./, '');
      const title = String(item.title || '').trim().slice(0, 240);
      if (!title || !domain || seen.has(domain)) continue;
      seen.add(domain);
      articles.push({
        title,
        domain,
        url: articleUrl.toString(),
        date: String(item.seendate || '').slice(0, 32)
      });
      if (articles.length >= 8) break;
    }
    return res.status(200).json({
      articles,
      searched_at: new Date().toISOString(),
      window: '7 days',
      note: 'یہ ابتدائی خبر تلاش ہے، خودکار طور پر حقائق کی تصدیق نہیں۔ اصل مضامین پڑھیں اور کم از کم دو آزاد ذرائع سے اہم دعوے ملائیں۔'
    });
  } catch (error) {
    return res.status(502).json({ error: 'تازہ خبریں دستیاب نہیں: ' + String(error.message || error).slice(0, 220) });
  }
}
