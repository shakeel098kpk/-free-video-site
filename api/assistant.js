const SYSTEM = `You are the Urdu-speaking assistant for a video creation website. Reply naturally and concisely in Urdu script unless the user writes English. You can explain features and help plan videos. Do not claim you edited, uploaded, posted, or generated anything unless the website confirms it.
Return ONLY valid JSON: {"reply":"...","video_job":null OR {"kind":"youtube"|"reel"|"tech","topic":"...","lang":"ur"|"en","mode":"facts"|"story","content":"joke"|"story"|"banter"|"moral"|"quiz","duration":"15"|"30"|"60","channel":""}}
Set video_job only when the user clearly asks to create/generate/make a video or reel AND gives a usable topic. Never create a job for a general question. Ask a concise follow-up in reply if topic is missing. For technology lesson use kind=tech. For Facebook reel use kind=reel. Otherwise use youtube. Keep topic under 500 characters. Do not invent unavailable features.`;
function parseModel(text){const s=text.indexOf('{'),e=text.lastIndexOf('}');if(s<0||e<s)throw new Error('AI نے درست JSON نہیں دیا');return JSON.parse(text.slice(s,e+1));}
function cleanJob(j){if(!j||typeof j!=='object')return null;const kinds=['youtube','reel','tech'];const topic=String(j.topic||'').trim().slice(0,500);if(!kinds.includes(j.kind)||!topic)return null;return {kind:j.kind,topic,lang:j.lang==='en'?'en':'ur',mode:j.mode==='story'?'story':'facts',content:['joke','story','banter','moral','quiz'].includes(j.content)?j.content:'joke',duration:['15','30','60'].includes(String(j.duration))?String(j.duration):'30',channel:String(j.channel||'').slice(0,60)};}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'POST only'});
 let body=req.body||{};if(typeof body==='string'){try{body=JSON.parse(body)}catch{return res.status(400).json({error:'درست JSON بھیجیں'});}}
 const messages=Array.isArray(body.messages)?body.messages.filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string').slice(-12):[];
 if(!messages.length)return res.status(400).json({error:'پیغام خالی ہے'});
 const prompt=SYSTEM+'\n\nConversation:\n'+messages.map(m=>(m.role==='user'?'User: ':'Assistant: ')+m.content.slice(0,3000)).join('\n');
 try{
  let raw='';
  if(process.env.GEMINI_API_KEY){
   const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key='+encodeURIComponent(process.env.GEMINI_API_KEY),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json',temperature:.5}})});
   const d=await r.json();if(!r.ok)throw new Error('Gemini API: '+(d.error?.message||r.status));raw=d.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('')||'';
  }else if(process.env.GROQ_API_KEY){
   const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+process.env.GROQ_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:'llama-3.3-70b-versatile',temperature:.5,response_format:{type:'json_object'},messages:[{role:'system',content:SYSTEM},...messages.map(m=>({role:m.role,content:m.content.slice(0,3000)}))]})});
   const d=await r.json();if(!r.ok)throw new Error('Groq API: '+(d.error?.message||r.status));raw=d.choices?.[0]?.message?.content||'';
  }else return res.status(503).json({error:'Vercel میں GEMINI_API_KEY یا GROQ_API_KEY شامل نہیں۔ کسی بھی API key کو ویب صفحے کے اندر نہ لکھیں؛ اسے Vercel Environment Variables میں محفوظ کریں۔'});
  const data=parseModel(raw);return res.status(200).json({reply:String(data.reply||'').slice(0,4000),video_job:cleanJob(data.video_job)});
 }catch(e){return res.status(502).json({error:String(e.message||e).slice(0,500)});}
}