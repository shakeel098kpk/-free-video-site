const CHAT_SYSTEM = `You are the Urdu-speaking AI video assistant for this site. Reply naturally in Urdu script unless the user writes English. You can answer normal questions and create videos using the site's real video workflows. Never claim a video has started unless the API dispatch is actually confirmed by the caller.
Return ONLY JSON: {"reply":"...","video_job":null OR {"kind":"studio"|"reel"|"tech","topic":"...","lang":"ur"|"en","mode":"facts"|"story"|"poetry","duration":"1"|"2"|"3"|"4"|"5","format":"landscape"|"portrait","quality":"standard"|"high","style":"cartoon3d"|"real_news","source_context":"","content":"story","channel":""}}
Create video_job only when the user clearly requests video creation and a usable topic is known from the conversation. If the user says only make a video but gives no topic, ask in Urdu: کس موضوع پر ویڈیو بناؤں؟ Do not create a job until the topic is supplied. If the user asks for latest/current/today's news video without naming a topic, set topic to "auto". If a topic is specified, use that exact topic and do not replace it with news. Default to kind=studio for every normal video. Use kind=reel only when the user explicitly asks for a short Facebook/Instagram reel; use kind=tech only when they explicitly ask for a technology lesson in professor/teacher format. For stories, use mode=story and narrate the complete story with a beginning, middle, climax and ending; do not turn it into a joke. For poetry or poem recitation, use mode=poetry. Otherwise use mode=facts. Default duration 2 minutes, landscape, standard quality, cartoon3d; use real_news for actual news footage if requested. Respect UI defaults. Keep topic under 500 characters. Do not invent site features.`;
const PLAN_SYSTEM = `You are a professional video pre-production planner. Return ONLY JSON: {"reply":"..."}.
Create a detailed, useful video plan in Urdu unless English is requested: title, strong opening hook, scene-by-scene outline, voiceover ideas, visual suggestions, ending, description and hashtags. Do not claim the video was generated. The user asks for planning only.`;
const STORY_SCRIPT_SYSTEM = `You are a careful technology journalist and Urdu short-form documentary scriptwriter. Return ONLY JSON: {"reply":"..."}.
Use ONLY the research sources supplied in the user message. Select the most compelling real technology/science innovation story that the sources actually support. If the user named a specific subject, prioritize it; otherwise choose one strong worldwide story. Write a complete, engaging Urdu-script narration of about 125-145 Urdu words (approximately one minute), with a strong opening hook, clear story, surprising but verified detail, and a meaningful lesson or takeaway. Make it sound natural when spoken aloud. Do not add headings, scene directions, hashtags, fake dialogue, invented statistics, unsupported dates, or claims absent from the supplied sources. Do not merely summarize headlines as if you read full articles. If sources are too thin or contradictory to support a reliable story, clearly say in Urdu that there is not enough verified material and ask for another search; never fabricate. Keep source names/URLs out of the narration because they are displayed separately on the page.`;
function parseModel(text){const s=text.indexOf('{'),e=text.lastIndexOf('}');if(s<0||e<s)throw Error('AI نے درست JSON نہیں دیا');return JSON.parse(text.slice(s,e+1));}
function cleanJob(j,messages){
 if(!j||typeof j!=='object')return null;
 const latestUser=[...messages].reverse().find(m=>m.role==='user');const history=String(latestUser?.content||'').toLowerCase();
 const kind=/فیس بک ریل|انسٹاگرام ریل|facebook reel|instagram reel|\breel\b/.test(history)?'reel':
            /ٹیکنالوجی سبق|technology lesson|tech lesson|پروفیسر کے انداز/.test(history)?'tech':'studio';
 const topic=String(j.topic||'').trim().slice(0,500);if(!topic)return null;
 return {kind,topic,lang:j.lang==='en'?'en':'ur',mode:['story','poetry'].includes(j.mode)?j.mode:'facts',
 duration:['1','2','3','4','5'].includes(String(j.duration))?String(j.duration):'2',
 format:j.format==='portrait'?'portrait':'landscape',quality:j.quality==='high'?'high':'standard',
 style:j.style==='real_news'?'real_news':'cartoon3d',
 source_context:String(j.source_context||'').slice(0,12000),
 content:['joke','story','banter','moral','quiz'].includes(j.content)?j.content:'story',
 channel:String(j.channel||'').slice(0,60)};
}
async function askGemini(messages,system){
 const prompt=system+'\\n\\nConversation:\\n'+messages.map(m=>(m.role==='user'?'User: ':'Assistant: ')+m.content.slice(0,3000)).join('\\n');
 const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key='+encodeURIComponent(process.env.GEMINI_API_KEY),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json'}}),signal:AbortSignal.timeout(20000)});
 const d=await r.json();if(!r.ok)throw Error('Gemini '+r.status+': '+(d.error?.message||'request failed'));
 return d.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('')||'';
}
async function askGroq(messages,system){
 const headers={Authorization:'Bearer '+process.env.GROQ_API_KEY,'Content-Type':'application/json'};
 const listResponse=await fetch('https://api.groq.com/openai/v1/models',{headers,signal:AbortSignal.timeout(5000)});
 let available=[];if(listResponse.ok){const catalog=await listResponse.json();available=Array.isArray(catalog.data)?catalog.data.map(m=>m.id).filter(Boolean):[];}
 const preferred=['llama-3.1-8b-instant','llama-3.3-70b-versatile','openai/gpt-oss-120b','qwen/qwen3.8-27b'];
 const nonChat=/(embed|guard|safety|whisper|speech|tts|image|audio|transcri|moderation)/i;
 const discovered=available.filter(id=>!nonChat.test(id));const candidates=available.length?[...preferred.filter(id=>available.includes(id)),...discovered.filter(id=>!preferred.includes(id))]:preferred;
 if(!candidates.length)throw Error('Groq: کوئی چیٹ ماڈل دستیاب نہیں۔');const errors=[];
 for(const model of candidates.slice(0,3)){try{const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers,body:JSON.stringify({model,response_format:{type:'json_object'},messages:[{role:'system',content:system},...messages.map(m=>({role:m.role,content:m.content.slice(0,3000)}))]}),signal:AbortSignal.timeout(10000)});const d=await r.json();if(!r.ok)throw Error((d.error?.message||'request failed')+' (HTTP '+r.status+')');const answer=d.choices?.[0]?.message?.content||'';if(!answer)throw Error('خالی جواب');return answer;}catch(e){errors.push(model+': '+String(e.message||e).slice(0,150));}}
 throw Error('Groq ماڈل ناکام: '+errors.join(' | ').slice(0,450));
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');if(req.method!=='POST')return res.status(405).json({error:'POST only'});let body=req.body||{};if(typeof body==='string'){try{body=JSON.parse(body)}catch{return res.status(400).json({error:'درست JSON بھیجیں'});}}
 const messages=Array.isArray(body.messages)?body.messages.filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string').slice(-12):[];
 const defaults=body.defaults&&typeof body.defaults==='object'?body.defaults:{};const enriched=messages.slice();if(enriched.length&&defaults.style)enriched[enriched.length-1]={...enriched[enriched.length-1],content:enriched[enriched.length-1].content+'\\n[Video defaults: style='+String(defaults.style).slice(0,20)+', duration='+String(defaults.duration||'2').slice(0,1)+' minutes, format='+String(defaults.format||'landscape').slice(0,12)+']'};
 if(!messages.length)return res.status(400).json({error:'پیغام خالی ہے'});if(!process.env.GEMINI_API_KEY&&!process.env.GROQ_API_KEY)return res.status(503).json({error:'Vercel میں Gemini یا Groq کی API Key موجود نہیں۔'});
 const plan=body.task==='plan',storyScript=body.task==='story_script',system=storyScript?STORY_SCRIPT_SYSTEM:(plan?PLAN_SYSTEM:CHAT_SYSTEM),providers=[];if(process.env.GEMINI_API_KEY)providers.push(['Gemini',askGemini]);if(process.env.GROQ_API_KEY)providers.push(['Groq',askGroq]);
 const attempts=providers.map(async([name,call])=>{const raw=await call(enriched,system);if(!raw)throw Error(name+': خالی جواب');const data=parseModel(raw),reply=String(data.reply||'').slice(0,6000);if(!reply)throw Error(name+': خالی جواب');return {name,data,reply};});
 try{const winner=await Promise.any(attempts);return res.status(200).json({reply:winner.reply,video_job:(plan||storyScript)?null:cleanJob(winner.data.video_job,messages),provider:winner.name});}
 catch(e){const reasons=Array.isArray(e.errors)?e.errors:[];return res.status(502).json({error:'Gemini اور Groq دونوں سے جواب نہیں ملا۔ '+reasons.map(x=>String(x.message||x).slice(0,350)).join(' | ').slice(0,850)});}
}