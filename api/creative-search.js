export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  let body = req.body || {};
  if (typeof body === 'string') {
    try { body = JSON.parse(body); }
    catch { return res.status(400).json({ error: 'درست JSON بھیجیں۔' }); }
  }
  const q = String(body.q || '').replace(/[\r\n]+/g, ' ').replace(/^(?:مجھے|میرے لیے|ذرا|براہ کرم|please|can you|could you)\s*/iu, '').replace(/^(?:ایک|کوئی|اچھی|اچھا|بہترین|خوبصورت|زبردست|سبق آموز|اردو|انگریزی)\s+/u, '').replace(/\s*(?:تلاش کر کے دو|تلاش کرو|تلاش کریں|ڈھونڈ کر دو|ڈھونڈو|ڈھونڈیں|search for|find me|look up|please)\s*$/iu, '').trim().slice(0, 180);
  const kind = ['story', 'poetry', 'ghazal'].includes(body.kind) ? body.kind : 'story';
  const lang = body.lang === 'en' ? 'en' : 'ur';
  if (!q) return res.status(400).json({ error: 'تلاش کا موضوع لکھیں۔' });

  const hosts = lang === 'ur'
    ? ['ur.wikisource.org', 'ur.wikipedia.org']
    : ['en.wikisource.org', 'en.wikipedia.org'];
  const results = [];
  const seen = new Set();
  const add = (item) => {
    const key = String(item.title || '').toLowerCase() + '|' + String(item.source || '');
    if (!item.title || !item.url || seen.has(key)) return;
    seen.add(key);
    results.push({
      title: String(item.title).slice(0, 240),
      source: String(item.source || 'Web source').slice(0, 80),
      url: String(item.url).slice(0, 1000),
      content: String(item.content || '').slice(0, 5000),
      license: String(item.license || 'اصل ماخذ پر حقوق اور اجازت کی تصدیق کریں۔'),
      kind: item.kind || kind
    });
  };
  const headers = { 'User-Agent': 'AI-Creative-Studio/1.0 (source discovery)' };

  const wikiTasks = hosts.map(async host => {
    const url = new URL('https://' + host + '/w/api.php');
    url.searchParams.set('action', 'query');
    url.searchParams.set('list', 'search');
    url.searchParams.set('srsearch', q);
    url.searchParams.set('srlimit', '6');
    url.searchParams.set('format', 'json');
    url.searchParams.set('origin', '*');
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error(host + ' search ' + r.status);
    const data = await r.json();
    for (const item of (data.query?.search || []).slice(0, 5)) {
      const page = new URL('https://' + host + '/w/api.php');
      page.searchParams.set('action', 'query');
      page.searchParams.set('pageids', String(item.pageid));
      page.searchParams.set('prop', 'extracts');
      page.searchParams.set('explaintext', '1');
      page.searchParams.set('exchars', kind === 'story' ? '4500' : '3200');
      page.searchParams.set('format', 'json');
      const pr = await fetch(page, { headers, signal: AbortSignal.timeout(12000) });
      if (!pr.ok) continue;
      const pd = await pr.json();
      const record = Object.values(pd.query?.pages || {})[0];
      const content = String(record?.extract || '').trim();
      if (content.length < 100) continue;
      const source = host.includes('wikisource') ? 'Wikisource' : 'Wikipedia';
      const license = host.includes('wikisource')
        ? 'Wikisource: ہر صفحے پر درج لائسنس/پبلک ڈومین کی تصدیق کریں۔'
        : 'Wikipedia: CC BY-SA؛ نسبت اور لائسنس کی شرائط پوری کریں۔';
      add({
        title: record.title,
        source,
        url: 'https://' + host + '/wiki/' + encodeURIComponent(String(record.title).replace(/ /g, '_')),
        content,
        license,
        kind: host.includes('wikisource') ? kind : 'reference'
      });
    }
  });

  const googleBooksTask = (async () => {
    const url = new URL('https://www.googleapis.com/books/v1/volumes');
    const searchTerm = q + (kind === 'ghazal' ? ' ghazal poetry' : kind === 'poetry' ? ' poetry' : ' story');
    url.searchParams.set('q', searchTerm);
    url.searchParams.set('maxResults', '5');
    url.searchParams.set('printType', 'books');
    if (lang === 'en') url.searchParams.set('langRestrict', 'en');
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error('Google Books ' + r.status);
    const data = await r.json();
    for (const book of (data.items || []).slice(0, 4)) {
      const info = book.volumeInfo || {};
      const description = String(info.description || '').replace(/<[^>]*>/g, ' ').slice(0, 1600);
      if (!description) continue;
      add({
        title: info.title || 'Google Books result',
        source: 'Google Books',
        url: info.previewLink || info.infoLink || ('https://books.google.com/books?id=' + book.id),
        content: 'کتاب کا تعارف/خلاصہ؛ مکمل متن نہیں۔\n' + description,
        license: book.accessInfo?.viewability === 'ALL_PAGES'
          ? 'Google Books full view؛ اشاعت سے پہلے حقوق کی تصدیق کریں۔'
          : 'صرف تعارف یا محدود پیش نظارہ؛ مکمل متن کاپی رائٹ کے تابع ہو سکتا ہے۔',
        kind: 'reference'
      });
    }
  })();

  const tasks = [...wikiTasks, googleBooksTask];
  if (lang === 'en' && kind === 'story') {
    tasks.push((async () => {
      const url = new URL('https://gutendex.com/books/');
      url.searchParams.set('search', q);
      url.searchParams.set('languages', 'en');
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error('Project Gutenberg ' + r.status);
      const data = await r.json();
      for (const book of (data.results || []).slice(0, 3)) {
        const formats = book.formats || {};
        const textUrl = formats['text/plain; charset=utf-8'] || formats['text/plain'];
        if (!textUrl) continue;
        const tr = await fetch(textUrl, { headers, signal: AbortSignal.timeout(15000) });
        if (!tr.ok) continue;
        let content = await tr.text();
        content = content.replace(/^\uFEFF/, '');
        const marker = content.search(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\n/i);
        if (marker >= 0) {
          const nextLine = content.indexOf('\n', marker);
          if (nextLine >= 0) content = content.slice(nextLine + 1);
        }
        content = content.slice(0, 5000);
        add({
          title: book.title,
          source: 'Project Gutenberg',
          url: 'https://www.gutenberg.org/ebooks/' + book.id,
          content,
          license: 'Public domain collection؛ مقامی حقوق کی تصدیق کریں۔',
          kind: 'story'
        });
      }
    })());
  }

  await Promise.allSettled(tasks);
  return res.status(200).json({
    query: q,
    kind,
    results: results.slice(0, 10),
    note: 'یہ تلاش کے نتائج ہیں، خودکار طور پر حقوق یا تاریخی صحت کی تصدیق نہیں۔ اصل ماخذ پڑھیں؛ جدید شاعری/غزل کو اجازت کے بغیر نقل یا شائع نہ کریں۔'
  });
}