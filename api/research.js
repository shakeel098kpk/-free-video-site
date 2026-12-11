export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  let body = req.body || {};
  if (typeof body === 'string') {
    try { body = JSON.parse(body); }
    catch { return res.status(400).json({ error: 'درست JSON بھیجیں۔' }); }
  }
  const topic = String(body.topic || 'Pakistan latest news').replace(/[\r\n]+/g, ' ').trim().slice(0, 180) || 'Pakistan latest news';
  const seen = new Set();
  const articles = [];
  const addArticle = (title, url, source, date, provider, summary='') => {
    let parsed;
    try { parsed = new URL(String(url || '')); } catch { return; }
    if (!['https:', 'http:'].includes(parsed.protocol)) return;
    const domain = String(source || parsed.hostname).toLowerCase().replace(/^www\./, '');
    const cleanTitle = String(title || '').trim().slice(0, 240);
    if (!cleanTitle || !domain || seen.has(domain)) return;
    seen.add(domain);
    articles.push({ title: cleanTitle, domain, url: parsed.toString(),
      date: String(date || '').slice(0, 32), provider, summary: String(summary || '').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim().slice(0,1600) });
  };
  const headers = { 'User-Agent': 'FreeVideo-AI-Studio/1.0' };
  let gdeltCount = 0, rssCount = 0;
  try {
    const url = new URL('https://api.gdeltproject.org/api/v2/doc/doc');
    url.searchParams.set('query', topic);
    url.searchParams.set('mode', 'ArtList');
    url.searchParams.set('format', 'json');
    url.searchParams.set('maxrecords', '12');
    url.searchParams.set('sort', 'DateDesc');
    url.searchParams.set('timespan', '7d');
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
    if (response.ok) {
      const data = await response.json();
      for (const item of (Array.isArray(data.articles) ? data.articles : [])) {
        addArticle(item.title, item.url, item.domain, item.seendate, 'GDELT', item.snippet || item.description || '');
      }
      gdeltCount = articles.length;
    }
  } catch (error) {
    // RSS may still supply results.
  }
  try {
    const rssUrl = new URL('https://news.google.com/rss/search');
    rssUrl.searchParams.set('q', topic);
    rssUrl.searchParams.set('hl', 'ur');
    rssUrl.searchParams.set('gl', 'PK');
    rssUrl.searchParams.set('ceid', 'PK:ur');
    const response = await fetch(rssUrl, { headers, signal: AbortSignal.timeout(15000) });
    if (response.ok) {
      const xml = await response.text();
      const decode = value => value
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
      for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
        const block = match[1];
        const get = tag => {
          const found = block.match(new RegExp('<' + tag + '(?:\\s+[^>]*)?>([\\s\\S]*?)<\\/' + tag + '>', 'i'));
          return found ? decode(found[1]).trim() : '';
        };
        const link = get('link');
        let host = '';
        try { host = new URL(link).hostname; } catch {}
        addArticle(get('title'), link, get('source') || host, get('pubDate'), 'Google News RSS', get('description'));
      }
    }
    rssCount = articles.length - gdeltCount;
  } catch (error) {
    // GDELT results remain valid if Google News RSS is unavailable.
  }
  return res.status(200).json({
    articles: articles.slice(0, 8),
    providers: { gdelt: gdeltCount, google_news_rss: rssCount },
    searched_at: new Date().toISOString(),
    window: '7 days (GDELT) plus Google News RSS',
    note: 'یہ ابتدائی خبر تلاش ہے، خودکار طور پر حقائق کی تصدیق نہیں۔ اصل مضامین پڑھیں اور اہم دعوے کم از کم دو آزاد ذرائع سے ملائیں۔'
  });
}
