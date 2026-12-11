(() => {
 if(document.getElementById('fv-ai-launcher'))return;
 const css='#fv-ai-launcher{position:fixed;right:16px;bottom:18px;z-index:2147483000;border:0;border-radius:999px;background:#7544c8;color:#fff;padding:14px 18px;font:600 15px system-ui;box-shadow:0 6px 24px #0008;cursor:pointer}'+
 '#fv-ai-panel{position:fixed;right:12px;bottom:78px;z-index:2147483000;width:min(390px,calc(100vw - 24px));max-height:min(76vh,680px);display:none;flex-direction:column;background:#101c2a;color:#fff;border:1px solid #486078;border-radius:16px;box-shadow:0 12px 40px #000b;overflow:hidden;font:14px/1.7 system-ui}'+
 '#fv-ai-panel.open{display:flex}#fv-ai-panel *{box-sizing:border-box}#fv-ai-head{display:flex;justify-content:space-between;padding:10px 13px;background:#263b54;font-weight:700}'+
 '#fv-ai-head button,#fv-ai-controls button{border:0;border-radius:8px;padding:8px;color:#fff;background:#315b83;font:inherit}#fv-ai-messages{padding:10px;overflow:auto;min-height:150px;max-height:38vh;display:flex;flex-direction:column;gap:8px}'+
 '.fv-ai-msg{white-space:pre-wrap;overflow-wrap:anywhere;padding:9px 11px;border-radius:12px;max-width:94%}.fv-ai-user{align-self:flex-start;background:#254d70}.fv-ai-bot{align-self:flex-end;background:#293b32}'+
 '#fv-ai-compose{padding:10px;border-top:1px solid #33485e}#fv-ai-input{width:100%;min-height:68px;resize:vertical;border:1px solid #52677d;border-radius:9px;padding:9px;background:#0c1520;color:#fff;font:inherit}'+
 '#fv-ai-controls{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}#fv-ai-controls button{flex:1;min-width:88px}#fv-ai-controls .go{background:#15965b}#fv-ai-status{padding:0 10px 8px;color:#ffd166;min-height:24px;white-space:pre-wrap}'+
 '#fv-ai-options{display:flex;gap:7px;padding:0 10px 8px}#fv-ai-options label{flex:1;color:#b8c7d6;font-size:12px}#fv-ai-options select{width:100%;background:#0c1520;color:#fff;border:1px solid #52677d;border-radius:7px;padding:6px}@media(max-width:480px){#fv-ai-panel{right:8px;bottom:72px;width:calc(100vw - 16px)}}';
 const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
 /* Add a separate voice-typing control beneath every ordinary text field.
    Fields that already have a dedicated microphone are intentionally skipped. */
 const voiceCss=document.createElement('style');
 voiceCss.textContent='.fv-field-voice{display:flex;gap:7px;align-items:center;margin:6px 0 10px;width:100%;flex-wrap:wrap}.fv-field-voice button{width:100%;border:1px solid #7655b5;border-radius:9px;background:#39275b;color:#fff;padding:9px 12px;font:600 14px system-ui;cursor:pointer}.fv-field-voice button.listening{background:#a32646}.fv-field-voice small{display:block;color:#aebed0;font:12px/1.5 system-ui}';
 document.head.appendChild(voiceCss);
 const existingMicFields=new Set(['yt-topic','rl-topic','ai-chat-input','fv-ai-input']);
 function voiceLanguage(field){
  const candidates=field.id==='yt-topic'?'yt-lang':field.id==='rl-topic'?'rl-lang':
   field.id==='tc-topic'?'tc-lang':field.id==='director-topic'?'director-lang':
   field.id==='topic'||field.id==='sourceQuery'?'lang':'';
  const selector=candidates&&document.getElementById(candidates);
  return selector&&selector.value==='en'?'en-US':'ur-PK';
 }
 function addVoiceTyping(field){
  if(!field||existingMicFields.has(field.id)||field.dataset.voiceTyping==='ready')return;
  if(field.disabled||field.readOnly||field.type==='password'||field.type==='email'||field.type==='url'||field.type==='number')return;
  field.dataset.voiceTyping='ready';
  const wrap=document.createElement('div');wrap.className='fv-field-voice';
  const button=document.createElement('button');button.type='button';button.textContent='🎙️ بول کر لکھیں';
  const status=document.createElement('small');status.setAttribute('aria-live','polite');
  wrap.append(button,status);
  const holder=field.closest('label')||field;
  holder.parentNode.insertBefore(wrap,holder.nextSibling);
  let rec=null;
  button.addEventListener('click',()=>{
   const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
   if(!SR){status.textContent='اس براؤزر میں وائس ٹائپنگ دستیاب نہیں۔ Chrome میں آزمائیں۔';return}
   if(rec){try{rec.stop()}catch(e){}return}
   const r=new SR();rec=r;r.lang=voiceLanguage(field);r.continuous=false;r.interimResults=true;
   const start=field.selectionStart??field.value.length,end=field.selectionEnd??field.value.length;
   const before=field.value.slice(0,start),after=field.value.slice(end);
   button.classList.add('listening');button.textContent='⏹ بولنا مکمل کریں';status.textContent='بولیں، آپ کی آواز اسی خانے میں لکھی جائے گی...';
   r.onresult=e=>{
    let finalText='', interim='';
    for(let i=e.resultIndex;i<e.results.length;i++){
     if(e.results[i].isFinal)finalText+=e.results[i][0].transcript;
     else interim+=e.results[i][0].transcript;
    }
    field.value=before+(finalText||interim)+after;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    if(finalText){const pos=before.length+finalText.length;try{field.setSelectionRange(pos,pos)}catch(err){}}
   };
   r.onerror=e=>{status.textContent=e.error==='not-allowed'?'مائیک کی اجازت دیں۔':'وائس ٹائپنگ میں مسئلہ: '+e.error};
   r.onend=()=>{if(rec===r)rec=null;button.classList.remove('listening');button.textContent='🎙️ بول کر لکھیں';if(!status.textContent||status.textContent.includes('بولیں،'))status.textContent=field.value.trim()?'آواز لکھ دی گئی ہے۔ ضرورت ہو تو متن درست کرلیں۔':'آواز موصول نہیں ہوئی، دوبارہ کوشش کریں۔'};
   try{r.start()}catch(e){rec=null;button.classList.remove('listening');button.textContent='🎙️ بول کر لکھیں';status.textContent='مائیک شروع نہیں ہو سکا۔'}
  });
 }
 function scanVoiceFields(root=document){
  root.querySelectorAll('textarea,input:not([type]),input[type=text],input[type=search]').forEach(addVoiceTyping);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>scanVoiceFields());else scanVoiceFields();
 new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType===1){if(node.matches?.('textarea,input:not([type]),input[type=text],input[type=search]'))addVoiceTyping(node);scanVoiceFields(node)}}))).observe(document.documentElement,{childList:true,subtree:true});

 const panel=document.createElement('section');panel.id='fv-ai-panel';panel.setAttribute('aria-label','ہر صفحے کا اردو AI اسسٹنٹ');
 panel.innerHTML='<div id="fv-ai-head"><span>🎙️ اردو AI اسسٹنٹ</span><button id="fv-ai-close" type="button">بند کریں</button></div>'+
 '<div id="fv-ai-messages"><div class="fv-ai-msg fv-ai-bot">السلام علیکم! مجھے اپنا موضوع بتائیں۔ آپ کہیں گے تو میں تازہ خبریں تلاش کرکے یا آپ کے دیے ہوئے موضوع پر ویڈیو بنانے کی درخواست خود شروع کر دوں گا۔</div></div>'+
 '<div id="fv-ai-options"><label>ویڈیو انداز<select id="fv-ai-style"><option value="cartoon3d">بہتر 3D کارٹون</option><option value="real_news">حقیقی نیوز فوٹیج</option></select></label>'+
 '<label>دورانیہ<select id="fv-ai-duration"><option value="1">1 منٹ</option><option value="2" selected>2 منٹ</option><option value="3">3 منٹ</option><option value="4">4 منٹ</option><option value="5">5 منٹ</option></select></label>'+
 '<label>فارمیٹ<select id="fv-ai-format"><option value="landscape">16:9</option><option value="portrait">9:16</option></select></label></div>'+
 '<div id="fv-ai-compose"><textarea id="fv-ai-input" placeholder="مثلاً: پاکستان کی تازہ خبر تلاش کرو اور اس پر ویڈیو بنا دو۔"></textarea>'+
 '<div id="fv-ai-controls"><button id="fv-ai-mic" type="button">🎤 بولیں</button><button id="fv-ai-send" class="go" type="button">بھیجیں</button><button id="fv-ai-stop" type="button">آواز بند</button><button id="fv-ai-search" type="button">🔎 خبر/کہانی تلاش</button></div></div><div id="fv-ai-status" role="status"></div>';
 document.body.appendChild(panel);
 const launch=document.createElement('button');launch.id='fv-ai-launcher';launch.type='button';launch.textContent='🎙️ AI اسسٹنٹ';launch.setAttribute('aria-expanded','false');document.body.appendChild(launch);
 const $=id=>document.getElementById(id),history=[];let busy=false,recognition=null,voiceReply=false;
 function status(t){$('fv-ai-status').textContent=t}
 function add(role,text){const el=document.createElement('div');el.className='fv-ai-msg '+(role==='user'?'fv-ai-user':'fv-ai-bot');el.textContent=text;$('fv-ai-messages').appendChild(el);$('fv-ai-messages').scrollTop=$('fv-ai-messages').scrollHeight}
 function stopMic(){if(recognition){const r=recognition;recognition=null;try{r.stop()}catch(e){}}}
 function speak(t){if(!('speechSynthesis'in window))return;stopMic();speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='ur-PK';const v=speechSynthesis.getVoices().find(x=>/^ur(-|$)/i.test(x.lang));if(v)u.voice=v;speechSynthesis.speak(u)}
 async function startJob(j){
  const studio=['studio','youtube','story'].includes(j.kind),endpoint=studio?'/api/studio-start':'/api/start';
  const payload=studio?{topic:j.topic,mode:['story','poetry'].includes(j.mode)?j.mode:'facts',lang:j.lang==='en'?'en':'ur',duration:j.duration||$('fv-ai-duration').value,format:j.format||$('fv-ai-format').value,quality:j.quality||'standard',style:j.style||$('fv-ai-style').value,source_context:j.source_context||''}:j;
  status('ویڈیو بنانے کی درخواست GitHub Actions کو بھیجی جا رہی ہے...');
  const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),d=await r.json();
  if(!r.ok||!d.ok)throw Error(d.error||d.detail||('HTTP '+r.status));
  status('درخواست کامیابی سے شروع ہوگئی۔ ویڈیو مکمل ہونے پر GitHub Releases میں ملے گی۔');
  add('assistant','🎬 ویڈیو بنانے کی درخواست بھیج دی گئی ہے۔ تیار ہونے پر یہاں دیکھیں: https://github.com/shakeel098kpk/Free-video/releases');
 }
 async function sendText(value){
  if(!value||busy)return;add('user',value);history.push({role:'user',content:value});busy=true;$('fv-ai-send').disabled=true;status('AI آپ کی بات سمجھ رہا ہے...');stopMic();
  try{
   const r=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:history.slice(-12),defaults:{style:$('fv-ai-style').value,duration:$('fv-ai-duration').value,format:$('fv-ai-format').value}})}),d=await r.json();
   if(!r.ok)throw Error(d.error||('HTTP '+r.status));const answer=d.reply||'جواب موصول نہیں ہوا۔';add('assistant',answer);history.push({role:'assistant',content:answer});status('AI سروس: '+(d.provider||'تیار'));
   if(d.video_job)await startJob(d.video_job);if(voiceReply)speak(answer);
  }catch(e){status('مسئلہ: '+e.message);add('assistant','معذرت، کام مکمل نہیں ہو سکا: '+e.message)}
  finally{busy=false;$('fv-ai-send').disabled=false}
 }
 launch.onclick=()=>{panel.classList.toggle('open');launch.setAttribute('aria-expanded',panel.classList.contains('open')?'true':'false');if(panel.classList.contains('open'))$('fv-ai-input').focus()};
 $('fv-ai-close').onclick=()=>panel.classList.remove('open');
 $('fv-ai-send').onclick=()=>{const v=$('fv-ai-input').value.trim();$('fv-ai-input').value='';voiceReply=false;sendText(v)};
 $('fv-ai-input').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('fv-ai-send').click()}});
 $('fv-ai-mic').onclick=()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){status('اس براؤزر میں وائس ٹائپنگ دستیاب نہیں۔ Chrome میں آزمائیں۔');return}if(recognition){stopMic();status('مائیک بند ہوگیا۔');return}
  const r=new SR();recognition=r;r.lang='ur-PK';r.continuous=false;r.interimResults=true;
  r.onresult=e=>{let t='';for(let i=e.resultIndex;i<e.results.length;i++)t+=e.results[i][0].transcript;$('fv-ai-input').value=t;if(e.results[e.results.length-1].isFinal){const v=$('fv-ai-input').value.trim();$('fv-ai-input').value='';voiceReply=true;sendText(v)}};
  r.onerror=e=>{status('مائیک کی خرابی: '+e.error);recognition=null};r.onend=()=>{if(recognition===r)recognition=null};try{r.start();status('بولیں، میں سن رہا ہوں...')}catch(e){recognition=null;status('مائیک شروع نہیں ہو سکا۔')}
 };
 $('fv-ai-stop').onclick=()=>{stopMic();voiceReply=false;if('speechSynthesis'in window)speechSynthesis.cancel();status('آواز بند ہوگئی۔')};
 $('fv-ai-search').onclick=()=>{window.location.href='/ai-video-studio.html#story-library'};
})();