(function(){
const host=document.getElementById('lighting-energy');
let room='A101',model;
const key=()=> 'campus-lighting-v1:'+room;
function load(){let saved={};try{saved=JSON.parse(localStorage.getItem(key())||'{}');}catch{}model=new LightingEnergy(saved);}
function save(){try{localStorage.setItem(key(),JSON.stringify(model.snapshot()));}catch{}}
function status(){
  document.getElementById('lighting-kwh').textContent=model.kwh.toFixed(3)+' kWh';
  document.getElementById('lighting-status').textContent=model.state==='on'?'Lights on · estimating':model.state==='off'?'Lights off · estimate paused':'Light status uncertain';
  document.getElementById('lighting-reason').textContent=model.reason;
  document.getElementById('lighting-brightness').textContent=model.brightness===null?'Unavailable':model.brightness.toFixed(1)+'% brightness';
  document.getElementById('lighting-runtime').textContent=(model.config.fixtures*model.config.watts).toFixed(1)+' W rated lighting load · '+Math.floor(model.onMs/1000)+' seconds confidently on';
}
function render(){
const c=model.config.calibration;
host.innerHTML='<div class="top"><div><h2>Lighting energy</h2><p>Classroom '+room+' · estimate from rated fixture power and confidently inferred on-time.</p></div><span class="pill">Estimated</span></div><div class="readings"><div class="reading"><span class="small">Lighting energy estimate</span><strong id="lighting-kwh"></strong></div><div class="reading"><span class="small">Ambient-light sensor</span><strong id="lighting-brightness"></strong></div></div><h3 id="lighting-status" role="status"></h3><p id="lighting-reason"></p><p>Independent of occupancy detection and automatic switching. Uncertain, off and offline periods add no energy. Sensor readings use relative brightness, with a ±5 percentage-point calibration tolerance.</p><form id="lighting-config"><div class="lighting-fields"><label>Number of fixtures<input name="fixtures" type="number" min="1" max="500" step="1" required value="'+model.config.fixtures+'"></label><label>Watts per fixture<input name="watts" type="number" min="0.1" max="2000" step="0.1" required value="'+model.config.watts+'"></label></div><details><summary>Calibrate lights on and off</summary><p>Capture a stable reading for each condition. Include representative daylight and dim conditions. If daylight makes the ranges overlap, estimation pauses until the sensor can confidently distinguish on from off.</p><div class="lighting-fields">'+[['dayOff','Daylight · lights off'],['dayOn','Daylight · lights on'],['dimOff','Dim conditions · lights off'],['dimOn','Dim conditions · lights on']].map(([name,label])=>'<label>'+label+'<input type="number" min="0" max="100" step="0.1" name="'+name+'" value="'+(c[name]??'')+'" placeholder="Brightness %"><button type="button" class="plain" data-capture="'+name+'">Capture current reading</button></label>').join('')+'</div></details><button class="plain" style="margin-top:12px">Save fixture settings and calibration</button></form><p id="lighting-feedback" role="status"></p><details style="margin-top:16px"><summary>Sensor connection and test input</summary><p>No live sensor bridge is connected to this page. A bridge can dispatch campus-nexus:brightness with roomId, value, online and receivedAt. Configuration and totals are saved in this browser per classroom; fresh readings are required after reopening.</p><form id="lighting-test"><label>Manual test brightness (%)<input name="brightness" type="number" min="0" max="100" step="0.1" value="70" required></label><button class="plain" style="margin-top:8px">Send one test reading</button><button type="button" class="plain" id="lighting-offline">Mark sensor offline</button></form><p>One test reading becomes stale after five seconds. It does not enable a synthetic live feed.</p></details>';
const runtime=document.createElement('p');runtime.id='lighting-runtime';document.getElementById('lighting-status').after(runtime);status();
}
load();render();
host.addEventListener('click',e=>{
 const b=e.target.closest('[data-capture]');
 if(b){model.tick(Date.now());if(model.brightness===null||model.sampleAt===null||Date.now()-model.sampleAt>=model.freshMs){document.getElementById('lighting-feedback').textContent='A fresh sensor reading is required to capture calibration.';return;}host.querySelector('[name="'+b.dataset.capture+'"]').value=model.brightness;}
 if(e.target.id==='lighting-offline'){model.sample(null,Date.now(),false);status();save();}
});
host.addEventListener('submit',e=>{
 e.preventDefault();const f=new FormData(e.target);
 if(e.target.id==='lighting-test'){model.sample(Number(f.get('brightness')),Date.now());status();save();return;}
 if(e.target.id==='lighting-config'){
  const cal={};for(const k of ['dayOff','dayOn','dimOff','dimOn'])if(String(f.get(k)).trim()!=='')cal[k]=Number(f.get(k));
  try{model.tick(Date.now());model.configure(Number(f.get('fixtures')),Number(f.get('watts')),cal);save();status();document.getElementById('lighting-feedback').textContent='Saved. Waiting for a fresh brightness reading.';}catch(error){document.getElementById('lighting-feedback').textContent=error.message;}
 }
});
window.addEventListener('campus-nexus:brightness',event=>{
 const d=event.detail;if(!d||d.roomId!==room)return;const now=Date.now();
 // Only readings received within the freshness window can resume estimation.
 if(!Number.isFinite(d.receivedAt)||d.receivedAt>now||now-d.receivedAt>=model.freshMs){model.sample(null,now,false);}else{model.sample(d.value,now,d.online!==false);if(model.sampleAt!==null)model.sampleAt=d.receivedAt;model.tick(now);}
 status();save();
});
window.addEventListener('campus-nexus:class',event=>{if(event.detail===room||!/^A10[1-6]$/.test(event.detail))return;model.tick(Date.now());save();room=event.detail;load();render();});
document.addEventListener('visibilitychange',()=>{model.sample(null,Date.now(),false);status();save();});
setInterval(()=>{model.tick(Date.now());status();save();},1000);
})();
