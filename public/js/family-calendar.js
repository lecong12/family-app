/* Lịch âm dương dòng họ — dữ liệu ngày chi tiết từ repository Lich. */
(function () {
'use strict';
const $=id=>document.getElementById(id), LD=window.LICH_DATA;
if(!LD||!Array.isArray(LD.D)||!Array.isArray(LD.S)){console.error('Thiếu dữ liệu lịch gia tiên.');return;}
const S=LD.S,D=LD.D,cal=window.VietnameseLunarCalendar;
const [Y0,M0,N0]=LD.tu.split('-').map(Number),T0=Date.UTC(Y0,M0-1,N0),MS=86400000;
const wd=['T2','T3','T4','T5','T6','T7','CN'],wdLong=['Chủ Nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'];
const pad=n=>String(n).padStart(2,'0'), esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const idx=(y,m,d)=>Math.round((Date.UTC(y,m-1,d)-T0)/MS), inRange=i=>i>=0&&i<D.length;
const date=i=>new Date(T0+i*MS), ymd=i=>{const x=date(i);return [x.getUTCFullYear(),x.getUTCMonth()+1,x.getUTCDate()];};
const iso=i=>{const a=ymd(i);return a[0]+'-'+pad(a[1])+'-'+pad(a[2]);};
const dmy=i=>{const a=ymd(i);return pad(a[2])+'/'+pad(a[1])+'/'+a[0];};
const dow=i=>date(i).getUTCDay(), todayIndex=()=>{const a=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const v=t=>Number(a.find(x=>x.type===t).value);return idx(v('year'),v('month'),v('day'));};
let today=todayIndex(),selected=inRange(today)?today:0,viewY=ymd(selected)[0],viewM=ymd(selected)[1],view='day',members=[];
function notify(msg){let t=$('family-calendar-toast');if(!t){t=document.createElement('div');t.id='family-calendar-toast';t.className='family-cal-toast';document.body.appendChild(t);}t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600);}
function annOf(p){
 let day=Number(p.death_anniv_lunar_day||p.death_lunar_day),month=Number(p.death_anniv_lunar_month||p.death_lunar_month),year=Number(p.death_lunar_year)||null;
 let leap=p.death_anniv_lunar_day?!!p.death_anniv_lunar_is_leap:!!p.death_lunar_is_leap;
 if(!(day>=1&&day<=30&&month>=1&&month<=12)){const raw=String(p.death_date||'').replace(/^ÂL\s*/i,'').replace(/\s*(?:âm lịch|dương lịch)$/i,'').trim(),m=raw.match(/^(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{3,4}))?/);if(m){day=+m[1];month=+m[2];year=+m[3]||year;leap=false;}}
 return day>=1&&day<=30&&month>=1&&month<=12?{day,month,year,leap}:null;
}
function annYear(p,ly){
 const a=annOf(p);if(!a||a.year&&ly-a.year<=0)return null;
 let first=D.findIndex(r=>r[2]===ly&&r[1]===a.month&&!!r[3]===!!a.leap&&r[0]===1);
 // If a family records a leap-month anniversary but the target year has no
 // matching leap month, observe it in the regular month rather than dropping it.
 if(first<0&&a.leap)first=D.findIndex(r=>r[2]===ly&&r[1]===a.month&&!r[3]&&r[0]===1);
 if(first<0)return null;
 const day=Math.min(a.day,D[first][4]),at=first+day-1;if(!inRange(at))return null;
 const delta=a.year?ly-a.year:0,kind=delta===1?'Giỗ đầu (Tiểu tường)':delta===2?'Giỗ hết (Đại tường)':delta>2?'Giỗ năm thứ '+delta:'Ngày giỗ';
 return {index:at,kind,ann:a,member:p,adjusted:day!==a.day};
}
function annAt(i){if(!inRange(i))return[];return members.map(p=>annYear(p,D[i][2])).filter(x=>x&&x.index===i);}
function holidays(i){
 if(!inRange(i))return[];const r=D[i],out=(r[29]||[]).map(x=>({title:S[x],kind:'Lễ âm lịch'}));
 const a=ymd(i),solar={ '1-1':'Tết Dương lịch','3-2':'Thành lập Đảng CSVN','8-3':'Quốc tế Phụ nữ','30-4':'Giải phóng miền Nam','1-5':'Quốc tế Lao động','19-5':'Ngày sinh Chủ tịch Hồ Chí Minh','1-6':'Quốc tế Thiếu nhi','27-7':'Thương binh Liệt sĩ','2-9':'Quốc khánh','20-10':'Phụ nữ Việt Nam','20-11':'Nhà giáo Việt Nam','22-12':'Quân đội Nhân dân','24-12':'Đêm Giáng sinh'};
 const k=a[2]+'-'+a[1];if(solar[k])out.push({title:solar[k],kind:'Ngày lễ dương lịch'});return out;
}
function events(i){const e=annAt(i).map(x=>({title:'Giỗ '+x.member.full_name,kind:x.kind,detail:'Ngày âm '+x.ann.day+'/'+x.ann.month+(x.adjusted?' · tháng thiếu, lùi ngày':'' )}));annAt(i+1).forEach(x=>e.push({title:'Lễ Tiên thường giỗ '+x.member.full_name,kind:'Lễ Tiên thường'}));return e.concat(holidays(i));}
function setView(v){view=v;document.querySelectorAll('[data-family-cal-view]').forEach(b=>b.classList.toggle('active',b.dataset.familyCalView===v));['day','month','anniversaries','convert'].forEach(x=>{$('family-calendar-'+x).hidden=x!==v;});if(v==='day')renderDay();if(v==='month')renderMonth();if(v==='anniversaries')renderAnniversaries();if(v==='convert')renderConverter();}
function renderDay(){
 if(!inRange(selected)){$('family-calendar-day').innerHTML='<div class="family-cal-block">Ngày ngoài phạm vi dữ liệu chi tiết 2024–2035.</div>';return;}
 const r=D[selected],a=ymd(selected);
 if(!cal){$('family-calendar-day').innerHTML='<div class="family-cal-block">Chưa tải được bộ chuyển đổi lịch âm. Hãy tải lại trang.</div>';return;}
 const ccDay=cal.getCanChiDay(a[2],a[1],a[0]),ccMonth=cal.lunarMonthCanChi(r[1],r[2]),ev=events(selected);
 const monthName=['','Giêng','Hai','Ba','Tư','Năm','Sáu','Bảy','Tám','Chín','Mười','Mười một','Chạp'][r[1]]||String(r[1]);
 const holiday=ev.filter(x=>/lễ|Tết|Quốc khánh|Quốc tế/i.test(x.kind));
 const anniversaries=ev.filter(x=>/Giỗ|Tiên thường/i.test(x.kind)||/^Giỗ /.test(x.title));
 const good=(r[30]||[]).map(x=>S[x]).filter(Boolean),bad=(r[31]||[]).map(x=>S[x]).filter(Boolean);
 const hours=(r[23]||[]).map((h,i)=>'<div class="'+(h[2]?'hd':'')+'"><b>'+['Tý','Sửu','Dần','Mão','Thìn','Tỵ','Ngọ','Mùi','Thân','Dậu','Tuất','Hợi'][i]+'</b>'+['23–1','1–3','3–5','5–7','7–9','9–11','11–13','13–15','15–17','17–19','19–21','21–23'][i]+'h<br>'+esc(S[h[1]]||'')+'</div>').join('');
 const details=[['Can Chi ngày',ccDay],['Can Chi tháng',ccMonth],['Can Chi năm',S[r[7]]||'—'],['Tiết khí',r[25]?S[r[25][0]]:S[r[24]]],['Trực',S[r[13]]],['Nhị thập bát tú',S[r[15]]],['Nạp âm',S[r[8]]]];
 const eventHtml=[...holiday,...anniversaries].map(x=>'<span class="family-cal-tag '+(anniversaries.includes(x)?'anniversary':'')+'">'+esc(x.title)+'</span>').join('');
 $('family-calendar-day').innerHTML=
 '<article class="family-cal-tear-off'+(dow(selected)===0?' sunday':'')+'">'+
 '<div class="family-cal-tear-edge"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>'+
 '<header class="family-cal-tear-header"><div class="family-cal-month-name">THÁNG '+esc(monthName.toUpperCase())+'</div><div class="family-cal-year">'+a[0]+'</div></header>'+
 '<section class="family-cal-tear-main"><div class="family-cal-date-number">'+a[2]+'</div><div class="family-cal-weekday">'+wdLong[dow(selected)].toUpperCase()+'</div>'+
 (holiday.length?'<div class="family-cal-holiday">'+esc(holiday[0].title)+'</div>':'')+
 (anniversaries.length?'<div class="family-cal-anniversary">'+esc(anniversaries[0].title)+'</div>':'')+
 '<div class="family-cal-lunar-panel"><div class="family-cal-lunar-side"><small>THÁNG ÂM</small><b>'+esc(S[r[6]]||r[1])+'</b><span>'+esc(ccMonth)+'</span></div><div class="family-cal-lunar-core"><small>NGÀY ÂM LỊCH</small><strong>'+r[0]+'</strong><span>THÁNG '+esc(monthName.toUpperCase())+(r[3]?' · NHUẬN':'')+' · THÁNG '+(Number(r[4])===30?'ĐỦ':'THIẾU')+'</span></div><div class="family-cal-lunar-side"><small>NĂM ÂM</small><b>'+esc(r[2])+'</b><span>'+esc(S[r[7]]||'')+'</span></div></div>'+
 '<div class="family-cal-can-chi">'+details.slice(0,3).map(x=>'<span><small>'+esc(x[0])+'</small><b>'+esc(x[1]||'—')+'</b></span>').join('')+'</div>'+
 '<div class="family-cal-day-events">'+(eventHtml||'<span class="family-cal-no-event">Ngày thường</span>')+'</div></section>'+
 '<section class="family-cal-tear-info"><div class="family-cal-info-grid">'+details.slice(3).map(x=>'<div><small>'+esc(x[0])+'</small><b>'+esc(x[1]||'—')+'</b></div>').join('')+
 '<div><small>Hỷ thần</small><b>'+esc(S[r[22]&&r[22][0]]||'—')+'</b></div><div><small>Tài thần</small><b>'+esc(S[r[22]&&r[22][1]]||'—')+'</b></div></div>'+
 '<h3>GIỜ HOÀNG ĐẠO – HẮC ĐẠO</h3><div class="family-cal-hours-grid">'+hours+'</div>'+
 '<div class="family-cal-good-bad"><div><small>NÊN LÀM</small><b>'+esc(good.join(' · ')||'—')+'</b></div><div><small>NÊN TRÁNH</small><b>'+esc(bad.join(' · ')||'—')+'</b></div></div>'+
 '<p class="family-cal-tear-foot">LỊCH VẠN NIÊN · GIA PHẢ HỌ LÊ CÔNG</p></section></article>';
}
function monthCells(){
 const first=idx(viewY,viewM,1);if(!inRange(first))return '<div class="family-cal-muted">Ngoài phạm vi lịch chi tiết.</div>';
 const offset=(dow(first)+6)%7,days=new Date(Date.UTC(viewY,viewM,0)).getUTCDate(),count=Math.ceil((offset+days)/7)*7,out=[];
 for(let k=0;k<count;k++){const i=first-offset+k;if(!inRange(i)){out.push('<div></div>');continue;}const a=ymd(i),r=D[i],outside=a[1]!==viewM,ev=events(i);
 out.push('<button type="button" class="family-cal-cell '+(i===today?'today ':'')+(i===selected?'selected ':'')+(outside?'outside':'')+'" data-cal-index="'+i+'"><span class="solar">'+a[2]+'</span><span class="lunar">'+r[0]+'/'+r[1]+(r[3]?'N':'')+'</span>'+(ev.length?'<span class="event">'+esc(ev[0].title)+'</span>':'')+'</button>');}
 return out.join('');
}
function renderMonth(){
 $('family-calendar-month').innerHTML='<div class="family-cal-block"><div class="family-cal-month-title">Tháng '+viewM+'/'+viewY+'</div><div class="family-cal-grid">'+wd.map(x=>'<div class="weekday">'+x+'</div>').join('')+monthCells()+'</div><p class="family-calendar-note">Bấm một ngày để xem tờ lịch chi tiết.</p></div>';
 $('family-calendar-month').querySelectorAll('[data-cal-index]').forEach(b=>b.addEventListener('click',()=>{goTo(+b.dataset.calIndex);setView('day');}));
}
function annList(){
 // Chỉ liệt kê các ngày giỗ còn lại trong năm dương lịch hiện tại tại Việt Nam.
 const currentYear=ymd(today)[0],out=[];
 members.forEach(p=>{const x=annYear(p,currentYear);if(x&&x.index>=today)out.push(x);});
 return out.sort((a,b)=>a.index-b.index);
}
function renderAnniversaries(){
 const list=annList();$('family-calendar-anniversaries').innerHTML='<div class="family-cal-block"><div class="family-cal-anniv-head"><h3>Ngày giỗ sắp tới</h3><button type="button" class="btn-control" id="family-cal-export-ics">Xuất lịch điện thoại (.ics)</button></div>'+
 (list.length?'<div class="family-cal-person-list">'+list.slice(0,100).map(x=>'<button type="button" class="family-cal-person" data-cal-index="'+x.index+'"><span><b>'+esc(x.member.full_name)+'</b><small>'+esc(x.kind)+' · Ngày âm '+x.ann.day+'/'+x.ann.month+(x.adjusted?' · tháng thiếu, lùi ngày':'')+'</small></span><strong>'+dmy(x.index)+'</strong></button>').join('')+'</div>':'<p>Chưa có hồ sơ nào có ngày giỗ âm lịch hợp lệ.</p>')+'</div>';
 $('family-calendar-anniversaries').querySelectorAll('[data-cal-index]').forEach(b=>b.addEventListener('click',()=>{goTo(+b.dataset.calIndex);setView('day');}));$('family-cal-export-ics').addEventListener('click',exportIcs);
}
function renderConverter(){
 const r=D[selected];$('family-calendar-convert').innerHTML='<div class="family-cal-block"><h3>Âm lịch sang dương lịch</h3><div class="family-cal-form"><label>Ngày âm<input id="family-conv-day" type="number" min="1" max="30" value="'+r[0]+'"></label><label>Tháng âm<input id="family-conv-month" type="number" min="1" max="12" value="'+r[1]+'"></label><label>Năm âm<input id="family-conv-year" type="number" min="1200" max="2200" value="'+r[2]+'"></label></div><label class="family-cal-checkbox"><input type="checkbox" id="family-conv-leap" '+(r[3]?'checked':'')+'> Tháng nhuận</label><button type="button" class="btn-control" id="family-conv-run">Quy đổi</button><div id="family-conv-result" class="family-cal-result"></div><hr><h3>Dương lịch sang âm lịch</h3><label>Ngày dương<input type="date" id="family-conv-solar" value="'+iso(selected)+'"></label><div id="family-conv-solar-result" class="family-cal-result"></div></div>';
 const run=()=>{const x=cal.lunarToSolar(+$('family-conv-day').value,+$('family-conv-month').value,+$('family-conv-year').value,$('family-conv-leap').checked);$('family-conv-result').textContent=x?pad(x.day)+'/'+pad(x.month)+'/'+x.year+' dương lịch':'Ngày âm lịch không hợp lệ.';};
 const run2=()=>{const v=$('family-conv-solar').value;if(!v)return;const a=v.split('-').map(Number),x=cal.solarToLunar(a[2],a[1],a[0]);$('family-conv-solar-result').textContent=x?x.day+'/'+x.month+(x.isLeapMonth?' nhuận':'')+'/'+x.year+' âm lịch':'Ngày dương không hợp lệ.';};
 $('family-conv-run').addEventListener('click',run);$('family-conv-solar').addEventListener('change',run2);run();run2();
}
function goTo(i){if(!inRange(i)){notify('Lịch chi tiết từ '+LD.tu+' đến '+LD.den+'.');return;}selected=i;viewY=ymd(i)[0];viewM=ymd(i)[1];$('family-cal-date').value=iso(i);if(view==='day')renderDay();else if(view==='month')renderMonth();else if(view==='anniversaries')renderAnniversaries();else if(view==='convert')renderConverter();}
function exportIcs(){
 const list=[];members.forEach(p=>{const ly=D[selected][2];for(let y=ly;y<=Math.min(2035,ly+5);y++){const x=annYear(p,y);if(x&&x.index>=today)list.push(x);}});
 const escIcs=v=>String(v).replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/([,;])/g,'\\$1'),lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Family App Le Cong//VI','CALSCALE:GREGORIAN','X-WR-CALNAME:Ngày giỗ họ Lê Công'];
 list.forEach((x,k)=>{const d=iso(x.index).replace(/-/g,'');lines.push('BEGIN:VEVENT','UID:family-anniversary-'+k+'-'+x.member.id+'@family-app','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),'DTSTART;VALUE=DATE:'+d,'DTEND;VALUE=DATE:'+iso(x.index+1).replace(/-/g,''),'SUMMARY:'+escIcs('Giỗ '+x.member.full_name),'DESCRIPTION:'+escIcs(x.kind+' · Ngày âm '+x.ann.day+'/'+x.ann.month),'END:VEVENT');});lines.push('END:VCALENDAR');
 const url=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='lich-gio-ho-le-cong.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('Đã tạo lịch .ics gồm '+list.length+' ngày giỗ.');
}
async function loadMembers(){
 try{const port=location.port,base=(location.protocol==='file:'||(port&&port!=='3000'))?'http://localhost:3000':'';const r=await fetch(base+'/api/members',{headers:{Authorization:'Bearer '+(localStorage.getItem('token')||'')}});if(!r.ok)throw new Error('Không tải được hồ sơ thành viên.');members=await r.json();if(view==='day')renderDay();else if(view==='month')renderMonth();else if(view==='anniversaries')renderAnniversaries();else if(view==='convert')renderConverter();}catch(e){console.warn(e);notify(e.message);}
}
document.addEventListener('DOMContentLoaded',()=>{
 $('family-cal-date').value=iso(selected);
 document.querySelectorAll('[data-family-cal-view]').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.familyCalView)));
 const move=(direction)=>{
  if(view!=='month'){goTo(selected+direction);return;}
  const target=new Date(Date.UTC(viewY,viewM-1+direction,1));
  const year=target.getUTCFullYear(),month=target.getUTCMonth()+1;
  const lastDay=new Date(Date.UTC(year,month,0)).getUTCDate();
  const currentDay=ymd(selected)[2],day=Math.min(currentDay,lastDay);
  goTo(idx(year,month,day));
 };
 $('family-cal-prev').addEventListener('click',()=>move(-1));
 $('family-cal-next').addEventListener('click',()=>move(1));
 
 $('family-cal-date').addEventListener('change',e=>{if(e.target.value){const a=e.target.value.split('-').map(Number);goTo(idx(a[0],a[1],a[2]));}});
 document.querySelector('[data-target="#family-calendar-tab"]')?.addEventListener('click',()=>{loadMembers();setView(view);});
 renderDay();
});
window.FamilyCalendar={refresh:loadMembers,setMembers:list=>{members=Array.isArray(list)?list:[];renderDay();}};
})();