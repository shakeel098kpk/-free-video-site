export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  let body = req.body || {};
  if (typeof body === 'string') {
    try { body = JSON.parse(body); }
    catch { return res.status(400).json({ error: 'درست JSON بھیجیں۔' }); }
  }
  const topic = String(body.topic || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 220);
  const category = ['technology','science','islamic','story','poetry','ghazal','news','general'].includes(body.category) ? body.category : 'general';
  const lang = body.lang === 'en' ? 'en' : 'ur';
  if (!topic) return res.status(400).json({ error: 'تلاش کا موضوع لکھیں۔' });

  const articles = [];
  const seen = new Set();
  const providers = {};
  const headers = { 'User-Agent': 'FreeVideo-AI-Studio/2.0 (source-grounded script research)' };
  const add = (item) => {
    try {
      const url = new URL(String(item.url || ''));
      if (!['https:', 'http:'].includes(url.protocol)) return;
      const title = String(item.title || '').replace(/\s+/g, ' ').trim().slice(0, 240);
      const key = url.href.split('#')[0];
      if (!title || seen.has(key)) return;
      seen.add(key);
      articles.push({
        title, url: url.href, domain: String(item.domain || url.hostname).slice(0,100),
        provider: String(item.provider || 'Web source').slice(0,80),
        date: String(item.date || '').slice(0,40),
        summary: String(item.summary || '').replace(/<[^>]*>/g,' ').replace(/\\s+/g,' ').trim().slice(0,4200),
        source_type: String(item.source_type || 'reference').slice(0,40),
        license: String(item.license || 'اصل صفحے پر حقوق اور لائسنس کی تصدیق کریں۔').slice(0,300)
      });
    } catch {}
  };
  const safe = async (name, fn) => {
    try { const count = await fn(); providers[name] = count || 0; }
    catch (e) { providers[name] = 'unavailable'; }
  };

  const tasks = [];
  // Broad encyclopedic background in the language of the requested narration.
  tasks.push(safe('Wikipedia', async () => {
    const hosts = lang === 'ur' ? ['ur.wikipedia.org','en.wikipedia.org'] : ['en.wikipedia.org'];
    let count = 0;
    await Promise.all(hosts.map(async host => {
      const u = new URL('https://' + host + '/w/api.php');
      u.searchParams.set('action','query'); u.searchParams.set('list','search');
      u.searchParams.set('srsearch',topic); u.searchParams.set('srlimit','5'); u.searchParams.set('format','json');
      const r = await fetch(u,{headers,signal:AbortSignal.timeout(12000)}); if(!r.ok) return;
      const d = await r.json();
      for (const hit of (d.query?.search || []).slice(0,4)) {
        try {
          const p = new URL('https://' + host + '/w/api.php');
          p.searchParams.set('action','query'); p.searchParams.set('pageids',String(hit.pageid));
          p.searchParams.set('prop','extracts'); p.searchParams.set('explaintext','1');
          p.searchParams.set('exchars','4200'); p.searchParams.set('format','json');
          const pr = await fetch(p,{headers,signal:AbortSignal.timeout(12000)}); if(!pr.ok) continue;
          const pd = await pr.json(); const page = Object.values(pd.query?.pages || {})[0];
          const text = String(page?.extract || '').trim(); if(text.length < 180) continue;
          add({title:page.title,url:'https://'+host+'/wiki/'+encodeURIComponent(page.title.replace(/ /g,'_')),
            domain:host,provider:'Wikipedia',summary:text,source_type:'encyclopedia',
            license:'CC BY-SA؛ نسبت اور لائسنس کی شرائط لاگو ہیں۔'}); count++;
        } catch {}
      }
    }));
    return count;
  }));

  // Original/public-domain texts and named-poet searches. Only source text with an explicit public-domain indication is eligible for verbatim use.
  if (['poetry','ghazal','story'].includes(category)) tasks.push(safe('Wikisource', async () => {
    const hosts = lang === 'ur' ? ['ur.wikisource.org','en.wikisource.org'] : ['en.wikisource.org'];
    let count=0;
    await Promise.all(hosts.map(async host => {
      const u=new URL('https://'+host+'/w/api.php');
      u.searchParams.set('action','query');u.searchParams.set('list','search');u.searchParams.set('srsearch',topic);
      u.searchParams.set('srlimit','5');u.searchParams.set('format','json');
      const r=await fetch(u,{headers,signal:AbortSignal.timeout(12000)});if(!r.ok)return;
      const d=await r.json();
      for(const hit of (d.query?.search||[]).slice(0,4)){
        try{
          const p=new URL('https://'+host+'/w/api.php');p.searchParams.set('action','query');p.searchParams.set('pageids',String(hit.pageid));
          p.searchParams.set('prop','extracts|info');p.searchParams.set('inprop','url');p.searchParams.set('explaintext','1');p.searchParams.set('exchars','4200');p.searchParams.set('format','json');
          const pr=await fetch(p,{headers,signal:AbortSignal.timeout(12000)});if(!pr.ok)continue;
          const pd=await pr.json();const page=Object.values(pd.query?.pages||{})[0];const text=String(page?.extract||'').trim();if(text.length<100)continue;
          add({title:page.title,url:page.fullurl||('https://'+host+'/wiki/'+encodeURIComponent(String(page.title).replace(/ /g,'_'))),
            domain:host,provider:'Wikisource',summary:text,source_type:'literary_text',
            license:'متعلقہ صفحے پر Public Domain یا CC لائسنس لازماً چیک کریں؛ ہر متن آزاد نہیں۔'});count++;
        }catch{}
      }
    }));
    return count;
  }));

  // Current worldwide reporting; headlines/snippets are leads, not proof.
  if (['technology','science','news','general','islamic'].includes(category)) tasks.push(safe('GDELT', async () => {
    const u=new URL('https://api.gdeltproject.org/api/v2/doc/doc');
    u.searchParams.set('query',topic);u.searchParams.set('mode','ArtList');u.searchParams.set('format','json');
    u.searchParams.set('maxrecords','12');u.searchParams.set('sort','DateDesc');u.searchParams.set('timespan','30d');
    const r=await fetch(u,{headers,signal:AbortSignal.timeout(18000)});if(!r.ok)throw Error('GDELT '+r.status);
    const d=await r.json();let n=0;
    for(const x of (Array.isArray(d.articles)?d.articles:[])) {add({title:x.title,url:x.url,domain:x.domain,provider:'GDELT worldwide news',date:x.seendate,summary:x.snippet||x.description||'',source_type:'news_lead',license:'صرف خبر کا حوالہ/میٹا ڈیٹا؛ اصل خبر کھول کر تصدیق کریں۔'});n++;}
    return n;
  }));

  if (['technology','science','news','general','islamic'].includes(category)) tasks.push(safe('Google News RSS', async () => {
    const queries=[topic, topic+' research OR discovery'];
    let n=0;
    await Promise.all(queries.map(async q=>{
      const u=new URL('https://news.google.com/rss/search');u.searchParams.set('q',q);
      u.searchParams.set('hl',lang==='ur'?'ur':'en-US');u.searchParams.set('gl',lang==='ur'?'PK':'US');u.searchParams.set('ceid',lang==='ur'?'PK:ur':'US:en');
      const r=await fetch(u,{headers,signal:AbortSignal.timeout(15000)});if(!r.ok)return;
      const xml=await r.text();
      const decode=v=>v.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&apos;/g, "'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
      for(const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)){
        const block=m[1];
        const get=tag=>{const z=block.match(new RegExp('<'+tag+'(?:\\s+[^>]*)?>([\\s\\S]*?)</'+tag+'>','i'));return z?decode(z[1]).trim():'';};
        const link=get('link');let domain='';try{domain=new URL(link).hostname}catch{}
        add({title:get('title'),url:link,domain,provider:'Google News RSS',date:get('pubDate'),summary:get('description'),source_type:'news_lead',license:'خبر کا اصل صفحہ کھولیں؛ خلاصہ خودکار ہے۔'});n++;
      }
    }));
    return n;
  }));

  if (['technology','science'].includes(category)) {
    tasks.push(safe('Crossref scholarly works', async () => {
      const u=new URL('https://api.crossref.org/works');u.searchParams.set('query',topic);u.searchParams.set('rows','6');
      const r=await fetch(u,{headers,signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Crossref '+r.status);
      const d=await r.json();let n=0;
      for(const x of (d.message?.items||[])){
        const title=x.title?.[0]||'';const doi=x.DOI;if(!title||!doi)continue;
        add({title,url:'https://doi.org/'+doi,domain:'doi.org',provider:'Crossref scholarly metadata',date:x.published?.['date-parts']?.[0]?.join('-')||'',summary:(x.abstract||'').replace(/<[^>]*>/g,' ').slice(0,3000),source_type:'research',license:'صرف میٹا ڈیٹا/دستیاب abstract؛ اصل مقالے کا لائسنس دیکھیں۔'});n++;
      }return n;
    }));
    tasks.push(safe('OpenAlex research', async () => {
      const u=new URL('https://api.openalex.org/works');u.searchParams.set('search',topic);u.searchParams.set('per-page','6');
      const r=await fetch(u,{headers,signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('OpenAlex '+r.status);
      const d=await r.json();let n=0;
      for(const x of (d.results||[])){
        const title=x.title||'';const url=x.doi||x.primary_location?.landing_page_url||'';if(!title||!url)continue;
        add({title,url,domain:'openalex.org',provider:'OpenAlex scholarly index',date:x.publication_date||'',summary:'علمی تحقیق کا اندراج: '+(x.primary_location?.source?.display_name||'نامعلوم جریدہ')+'. مکمل مطالعے کے لیے اصل مقالہ کھولیں۔',source_type:'research',license:'OpenAlex metadata CC0؛ مقالے کا متن الگ حقوق رکھ سکتا ہے۔'});n++;
      }return n;
    }));
  }


    tasks.push(safe('arXiv research', async () => {
      const u=new URL('https://export.arxiv.org/api/query');u.searchParams.set('search_query','all:'+topic);u.searchParams.set('start','0');u.searchParams.set('max_results','5');
      const r=await fetch(u,{headers,signal:AbortSignal.timeout(18000)});if(!r.ok)throw Error('arXiv '+r.status);
      const xml=await r.text();let n=0;
      for(const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gi)){
        const block=m[1];const get=tag=>{const z=block.match(new RegExp('<'+tag+'[^>]*>([\\s\\S]*?)</'+tag+'>','i'));return z?z[1].replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim():'';};
        const title=get('title'),summary=get('summary'),id=get('id');if(!title||!id)continue;
        add({title,url:id,domain:'arxiv.org',provider:'arXiv open research',date:get('published'),summary,source_type:'research',license:'مقالے کا اصل صفحہ اور متعلقہ لائسنس دیکھیں۔'});n++;
      }return n;
    }));
    tasks.push(safe('PubMed research', async () => {
      const u=new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi');u.searchParams.set('db','pubmed');u.searchParams.set('term',topic);u.searchParams.set('retmode','json');u.searchParams.set('retmax','5');
      const r=await fetch(u,{headers,signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('PubMed search '+r.status);
      const d=await r.json();const ids=d.esearchresult?.idlist||[];if(!ids.length)return 0;
      const v=new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi');v.searchParams.set('db','pubmed');v.searchParams.set('id',ids.join(','));v.searchParams.set('rettype','abstract');v.searchParams.set('retmode','text');
      const fr=await fetch(v,{headers,signal:AbortSignal.timeout(18000)});if(!fr.ok)throw Error('PubMed abstracts '+fr.status);
      const txt=await fr.text();let n=0;
      for(const id of ids){const match=txt.match(new RegExp('PMID:\\s*'+id+'[\\s\\S]*?(?=\\n\\s*\\nPMID:|$)'));const abstract=match?match[0].slice(0,2800):'PubMed record; open the source for its abstract and methods.';
        add({title:'PubMed research record '+id,url:'https://pubmed.ncbi.nlm.nih.gov/'+id+'/',domain:'pubmed.ncbi.nlm.nih.gov',provider:'PubMed / NCBI',summary:abstract,source_type:'research',license:'صرف citation/abstract؛ مکمل مقالے کے حقوق ناشر کے ہو سکتے ہیں۔'});n++;}
      return n;
    }));
    tasks.push(safe('NASA open media archive', async () => {
      const u=new URL('https://images-api.nasa.gov/search');u.searchParams.set('q',topic);u.searchParams.set('media_type','image,video');
      const r=await fetch(u,{headers,signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('NASA '+r.status);
      const d=await r.json();let n=0;
      for(const x of (d.collection?.items||[]).slice(0,5)){
        const data=x.data?.[0]||{};const href=x.href||'';if(!data.title||!href)continue;
        add({title:data.title,url:href,domain:'nasa.gov',provider:'NASA Image and Video Library',date:data.date_created,summary:String(data.description||'').slice(0,2200),source_type:'official_media',license:'NASA media use guidance and any third-party credit restrictions apply.'});n++;
      }return n;
    }));

  if (category === 'islamic') tasks.push(safe('AlQuran Cloud', async () => {
    const u='https://api.alquran.cloud/v1/search/'+encodeURIComponent(topic)+'/all/en';
    const r=await fetch(u,{headers,signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Quran API '+r.status);
    const d=await r.json();let n=0;
    for(const x of (d.data?.matches||[]).slice(0,8)){
      add({title:'قرآنی حوالہ: '+(x.surah?.englishName||'سورۃ')+'، آیت '+x.numberInSurah,
        url:'https://quran.com/'+x.surah?.number+'/'+x.numberInSurah,domain:'quran.com',provider:'AlQuran Cloud / Quran.com',
        summary:String(x.text||''),source_type:'quran_reference',license:'قرآنی متن؛ ترجمے کی نسبت اور تفسیر کے ماخذ الگ سے دیکھیں۔'});n++;
    }return n;
  }));

  if (['story','poetry','ghazal','general'].includes(category)) tasks.push(safe('Google Books', async () => {
    const u=new URL('https://www.googleapis.com/books/v1/volumes');u.searchParams.set('q',topic);u.searchParams.set('maxResults','5');u.searchParams.set('printType','books');
    const r=await fetch(u,{headers,signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Google Books '+r.status);
    const d=await r.json();let n=0;
    for(const b of (d.items||[])){const v=b.volumeInfo||{};if(!v.title)continue;
      add({title:v.title,url:v.previewLink||v.infoLink||('https://books.google.com/books?id='+b.id),domain:'books.google.com',provider:'Google Books',summary:String(v.description||'کتاب کا تعارف دستیاب نہیں۔').slice(0,1800),source_type:'book_metadata',license:b.accessInfo?.viewability==='ALL_PAGES'?'Full view؛ اشاعت سے پہلے حقوق چیک کریں۔':'صرف کتاب کا تعارف/پیش منظر؛ مکمل متن کاپی رائٹ میں ہو سکتا ہے۔'});n++;
    }return n;
  }));

  if (category === 'story' && lang === 'en') tasks.push(safe('Project Gutenberg', async () => {
    const u=new URL('https://gutendex.com/books/');u.searchParams.set('search',topic);u.searchParams.set('languages','en');
    const r=await fetch(u,{headers,signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Gutenberg '+r.status);
    const d=await r.json();let n=0;
    for(const b of (d.results||[]).slice(0,3)){
      const fm=b.formats||{};const textUrl=fm['text/plain; charset=utf-8']||fm['text/plain'];if(!textUrl)continue;
      try{const tr=await fetch(textUrl,{headers,signal:AbortSignal.timeout(15000)});if(!tr.ok)continue;let text=await tr.text();text=text.replace(/^\uFEFF/,'').slice(0,3500);
        add({title:b.title,url:'https://www.gutenberg.org/ebooks/'+b.id,domain:'gutenberg.org',provider:'Project Gutenberg',summary:text,source_type:'public_domain_literature',license:'Project Gutenberg public-domain status؛ مقامی حقوق کی تصدیق کریں۔'});n++;
      }catch{}
    }return n;
  }));

  await Promise.allSettled(tasks);
  const sorted=articles.sort((a,b)=>{
    const score=x=>(x.source_type==='research'?3:x.source_type==='quran_reference'?5:x.source_type==='literary_text'?4:x.source_type==='encyclopedia'?3:x.source_type==='news_lead'?2:1);
    return score(b)-score(a);
  });
  return res.status(200).json({
    topic,category,lang,articles:sorted.slice(0,18),providers,
    searched_at:new Date().toISOString(),
    note:'نتائج مختلف عوامی ویب اور تحقیقی ذرائع سے ہیں۔ نیوز snippets حتمی ثبوت نہیں؛ اہم حقائق دو آزاد اصل ذرائع سے ملائیں۔ مذہبی مواد میں آیت/حوالہ اور مستند تفسیر الگ چیک کریں۔ جدید شاعری یا غزل مکمل نقل کرنے سے پہلے حقوق/اجازت دیکھیں۔'
  });
}
