export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({ok:false,error:'POST only'});
 let body=req.body||{};if(typeof body==='string'){try{body=JSON.parse(body)}catch{return res.status(400).json({ok:false,error:'درست JSON بھیجیں'});}}
 const topic=String(body.topic||'auto').trim().slice(0,12000)||'auto';
 const duration=['1','2','3','4','5'].includes(String(body.duration))?String(body.duration):'2';
 const mode=['story','poetry'].includes(body.mode)?body.mode:'facts';
 const content_type=['story','poetry','ghazal','dialogue','facts'].includes(body.content_type)?body.content_type:(mode==='poetry'?'poetry':mode==='story'?'story':'facts');
 const inputs={topic,mode,content_type,lang:body.lang==='en'?'en':'ur',duration,quality:body.quality==='high'?'high':'standard',format:body.format==='portrait'?'portrait':'landscape',style:body.style==='real_news'?'real_news':'cartoon3d',source_context:String(body.source_context||'').slice(0,12000)};
 const repo=process.env.GH_REPO||'shakeel098kpk/Free-video',token=process.env.GH_TOKEN;
 if(!token)return res.status(503).json({ok:false,error:'Vercel میں GH_TOKEN موجود نہیں۔ پرانی ویڈیو API کی سیٹنگز چیک کریں۔'});
 try{
  const r=await fetch('https://api.github.com/repos/'+repo+'/actions/workflows/studio-video.yml/dispatches',{method:'POST',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json','User-Agent':'free-video-ai-studio'},body:JSON.stringify({ref:'main',inputs})});
  if(r.status===204)return res.status(200).json({ok:true,workflow:'studio-video.yml',inputs:{mode:inputs.mode,content_type:inputs.content_type,lang:inputs.lang,duration:inputs.duration,quality:inputs.quality,style:inputs.style}});
  const detail=await r.text();
  if(r.status===404)return res.status(503).json({ok:false,error:'GitHub سے AI Studio workflow نہیں ملا یا GH_TOKEN کو Actions workflow dispatch کی اجازت نہیں۔ GH_TOKEN کی workflow اور actions:write اجازت چیک کریں۔'});
  return res.status(502).json({ok:false,status:r.status,detail:detail.slice(0,1000)});
 }catch(e){return res.status(502).json({ok:false,error:String(e.message||e).slice(0,500)});}
}