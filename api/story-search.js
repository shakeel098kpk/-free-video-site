export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  let body=req.body||{}; if(typeof body==='string'){try{body=JSON.parse(body)}catch{return res.status(400).json({error:'درست JSON بھیجیں۔'});}}
  const q=String(body.q||'').trim().slice(0,160);
  const lang=body.lang==='ur'?'ur':'en';
  if(!q)return res.status(400).json({error:'کہانی کا موضوع لکھیں۔'});
  const results=[];
  const add=(x)=>{if(x&&x.title&&x.content)results.push({...x,title:String(x.title).slice(0,240),content:String(x.content).slice(0,10000)});};
  const wikiHost=lang==='ur'?'ur.wikipedia.org':'en.wikipedia.org';
  const headers={'User-Agent':'FreeVideoStorySearch/1.0 (educational story research)'};
  const tasks=[
    (async()=>{
      const u=new URL('https://'+wikiHost+'/w/api.php');u.searchParams.set('action','query');u.searchParams.set('list','search');u.searchParams.set('srsearch',q);u.searchParams.set('srlimit','5');u.searchParams.set('format','json');u.searchParams.set('origin','*');
      const r=await fetch(u,{headers,signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Wikipedia search '+r.status);const d=await r.json();
      for(const item of (d.query?.search||[]).slice(0,4)){
        try{const p=new URL('https://'+wikiHost+'/w/api.php');p.searchParams.set('action','query');p.searchParams.set('pageids',String(item.pageid));p.searchParams.set('prop','extracts');p.searchParams.set('explaintext','1');p.searchParams.set('exchars','6500');p.searchParams.set('format','json');
          const rr=await fetch(p,{headers,signal:AbortSignal.timeout(12000)});if(!rr.ok)continue;const z=await rr.json();const page=Object.values(z.query?.pages||{})[0];const extract=String(page?.extract||'').replace(/\n{3,}/g,'\n\n').trim();if(extract.length>300)add({title:page.title,source:'Wikipedia',url:'https://'+wikiHost+'/wiki/'+encodeURIComponent(page.title.replace(/ /g,'_')),content:extract,license:'CC BY-SA; verify attribution',kind:'true_story'});}
        catch{}
      }
    })(),
    (async()=>{
      const u=new URL('https://gutendex.com/books/');u.searchParams.set('search',q);if(lang==='en')u.searchParams.set('languages','en');
      const r=await fetch(u,{headers,signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Gutendex '+r.status);const d=await r.json();
      for(const book of (d.results||[]).slice(0,3)){
        const formats=book.formats||{};const txt=formats['text/plain; charset=utf-8']||formats['text/plain']||Object.entries(formats).find(([k,v])=>k.startsWith('text/plain')&&/^https:/.test(v||''))?.[1];
        if(!txt)continue;
        try{const rr=await fetch(txt,{headers,signal:AbortSignal.timeout(18000)});if(!rr.ok)continue;let raw=await rr.text();raw=raw.replace(/^\uFEFF/,'');const begin=Math.max(raw.search(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK/i),0);raw=raw.slice(begin).replace(/^\*\*\*[\s\S]*?\*\*\*/,'').replace(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[\s\S]*$/i,'').trim();add({title:book.title,source:'Project Gutenberg',url:'https://www.gutenberg.org/ebooks/'+book.id,content:raw.slice(0,9000),license:'Public domain; check local jurisdiction',kind:'public_domain_story'});}
        catch{}
      }
    })(),
    (async()=>{
      const u=new URL('https://www.googleapis.com/books/v1/volumes');u.searchParams.set('q',q);u.searchParams.set('maxResults','4');u.searchParams.set('printType','books');
      const r=await fetch(u,{headers,signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Google Books '+r.status);const d=await r.json();
      for(const b of (d.items||[]).slice(0,3)){const v=b.volumeInfo||{};const description=String(v.description||'').slice(0,2200);if(!description)continue;add({title:v.title||'Google Books result',source:'Google Books',url:v.previewLink||v.infoLink||('https://books.google.com/books?id='+b.id),content:'BOOK DESCRIPTION ONLY — not the complete book text. Do not invent plot events beyond this description.\n'+description,license:v.accessInfo?.viewability==='ALL_PAGES'?'Google Books full view':'Preview/description only',kind:'book_description'});}
    })()
  ];
  await Promise.allSettled(tasks);
  const seen=new Set();const clean=results.filter(x=>{const k=x.source+'|'+x.title.toLowerCase();if(seen.has(k))return false;seen.add(k);return true;}).slice(0,10);
  return res.status(200).json({query:q,results:clean,providers:['Wikipedia','Project Gutenberg','Google Books'],note:'Wikipedia and Gutenberg results include retrieved text excerpts; Google Books may provide only a description or preview. Check source and copyright before publishing.'});
}