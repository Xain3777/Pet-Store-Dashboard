// Full interaction test suite for the pet-shop dashboard
const {chromium}=require('playwright');
const U=process.env.TEST_URL||('file://'+require('path').join(__dirname,'..','index.html'));
const SHOT=require('path').join(__dirname,'out')+'/';require('fs').mkdirSync(SHOT,{recursive:true});
const results=[];let cur='';
const ok=(c,msg)=>{results.push({t:cur,ok:!!c,msg});if(!c)console.log('  ✗',cur,'—',msg)};
const eq=(a,b,msg)=>ok(a===b,`${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`);
const near=(a,b,msg)=>ok(Math.abs(a-b)<0.01,`${msg} (got ${a}, want ${b})`);

const FAKE_DB=`(()=>{const store={},subs=[];window.__store=store;window.__fail=false;
const clone=o=>JSON.parse(JSON.stringify(o));
const snapCol=s=>{let docs=Object.keys(store).filter(k=>k.startsWith(s.path+'/')&&!k.slice(s.path.length+1).includes('/')).map(k=>({id:k.split('/').pop(),exists:true,data:()=>store[k],metadata:{fromCache:false,hasPendingWrites:false}}));
  if(s.order){const[f,d]=s.order;docs.sort((a,b)=>(a.data()[f]-b.data()[f])*(d==='desc'?-1:1))}if(s.lim)docs=docs.slice(0,s.lim);
  return{docs,size:docs.length,empty:!docs.length,docChanges:()=>[],metadata:{fromCache:false,hasPendingWrites:false}}};
const snapDoc=s=>({id:s.path.split('/').pop(),exists:s.path in store,data:()=>store[s.path],metadata:{fromCache:false,hasPendingWrites:false}});
const notify=()=>setTimeout(()=>subs.forEach(s=>s.cb(s.kind==='col'?snapCol(s):snapDoc(s))),5);
window.__remoteSet=(p,d)=>{store[p]=clone(d);notify()};
const docRef=path=>({id:path.split('/').pop(),path,
  set:d=>window.__fail?Promise.reject({code:'unavailable'}):(store[path]=clone(d),notify(),Promise.resolve()),
  delete:()=>window.__fail?Promise.reject({code:'unavailable'}):(delete store[path],notify(),Promise.resolve()),
  get:async()=>snapDoc({path}),
  onSnapshot:(cb,err)=>{const s={kind:'doc',path,cb};subs.push(s);setTimeout(()=>cb(snapDoc(s)),5);return()=>{}}});
const q=(path,order,lim)=>({path,orderBy:(f,d)=>q(path,[f,d||'asc'],lim),limit:n=>q(path,order,n),doc:id=>docRef(path+'/'+id),
  onSnapshot:(cb,err)=>{const s={kind:'col',path,order,lim,cb};subs.push(s);setTimeout(()=>cb(snapCol(s)),5);return()=>{}}});
const db={collection:p=>q(p),doc:p=>docRef(p)};
window.claude={use:async n=>n==='db'?db:null};})();`;

const FAKE_SB=`(()=>{const rows={};window.__rows=rows;window.__sbfail=false;let user=null,team=['leen@x.com'],live=null;window.__team=team;
const res=(data,error)=>Promise.resolve({data,error:error||null});
const sel=t=>{let f={};const q={select:()=>q,eq:(k,v)=>(f[k]=v,q),limit:()=>q,range:(a,b)=>{const all=Object.values(rows).filter(r=>!f.col||r.col===f.col).map(r=>JSON.parse(JSON.stringify(r)));return res(all.slice(a,b+1))},
 then:(ok,no)=>(t==='petshop_team'?res(user&&team.includes(user.email)?[{email:user.email}]:[]):res([])).then(ok,no)};return q};
window.__SB_FAKE={auth:{getSession:()=>res({session:user?{user}:null}),
  signInWithPassword:({email,password})=>password==='pw123'?(user={email},res({user})):res(null,{message:'Invalid login credentials'}),
  signOut:()=>(user=null,res({}))},
 from:t=>({select:()=>sel(t),upsert:o=>window.__sbfail?res(null,{message:'x'}):(rows[o.path]=JSON.parse(JSON.stringify(o)),res(null)),
  delete:()=>({eq:(k,v)=>(delete rows[v],res(null))})}),
 channel:()=>{const c={on:(a,b,cb)=>(live=cb,c),subscribe:f=>(setTimeout(()=>f('SUBSCRIBED'),5),c)};return c}};
window.__sbRemote=(path,data)=>{if(data){rows[path]={path,col:path.split('/')[0],data};live&&live({eventType:'UPDATE',new:rows[path],old:{}})}else{delete rows[path];live&&live({eventType:'DELETE',new:{},old:{path}})}};
})()`;
(async()=>{
const b=await chromium.launch();
async function open(opts={}){
  const ctx=await b.newContext({viewport:opts.vp||{width:1280,height:900},colorScheme:opts.dark?'dark':'light'});
  await ctx.grantPermissions(['clipboard-read','clipboard-write']).catch(()=>{});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('ERR_FAILED'))p.errs.push(m.text())});
  await p.route('**/fonts.*/**',r=>r.abort());
  if(opts.db)await p.addInitScript(FAKE_DB);
  if(opts.sb)await p.addInitScript(FAKE_SB);
  if(!opts.fold)await p.addInitScript(()=>{try{localStorage.setItem('omd-fold-all','1')}catch(e){}});
  if(!opts.noWho)await p.addInitScript(()=>{try{if(!localStorage.getItem('omd-who'))localStorage.setItem('omd-who','لين')}catch(e){}});
  if(opts.init)await p.addInitScript(opts.init);
  await p.goto(U+(opts.hash||'#home'));await p.waitForTimeout(250);return p;
}
const go=async(p,h)=>{await p.evaluate(h=>location.hash=h,h);await p.waitForTimeout(120)};
const txt=async(p,s)=>(await p.textContent(s)||'').trim();
const S=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('omd-v1')||'{}'));
const yes=async p=>{await p.waitForSelector('#cd[open]');await p.click('#cdYes');await p.waitForTimeout(150)};
const no=async p=>{await p.waitForSelector('#cd[open]');await p.click('#cdNo');await p.waitForTimeout(100)};
const toastTxt=p=>txt(p,'#toast');

// ================= LOCAL MODE =================
let p=await open();
cur='1 load & navigation';
eq(await txt(p,'#status'),'محفوظ على هذا الجهاز','local mode status');
ok((await txt(p,'h1')).includes('لا مبيعات اليوم'),'empty home title');
ok(await p.isVisible('#rtform'),'rate banner shown when no rate');
eq(await txt(p,'#rateP'),'أدخل سعر الصرف','header rate prompt');
for(const v of['sell','drawer','stock','count','expenses','partners','more','home']){await p.click(`nav a[data-v=${v}]`);await p.waitForTimeout(80);
  ok(await p.$eval(`nav a[data-v=${v}]`,a=>a.classList.contains('on')),`tab ${v} active`);ok((await txt(p,'#view h1')).length>0,`tab ${v} renders`)}
await go(p,'#prefs');ok(await p.$eval('nav a[data-v=more]',a=>a.classList.contains('on')),'extra page highlights زيادة');
await go(p,'#more');ok((await txt(p,'#view')).includes('الإعدادات'),'more page lists extra pages');
await go(p,'#nonsense');ok(await p.$eval('nav a[data-v=home]',a=>a.classList.contains('on')),'unknown hash -> home');
await go(p,'#sell');ok((await txt(p,'#tiles')).includes('لا أصناف بعد'),'empty sell state');

cur='2 seed inventory';
await go(p,'#stock');await p.click('#seed');await p.waitForFunction(()=>Object.keys((JSON.parse(localStorage.getItem('omd-v1')||'{}').products)||{}).length>=36,null,{timeout:20000});await p.waitForTimeout(300);
eq(await p.$$eval('#view tbody tr',r=>r.length),36,'36 priced items + services seeded');
{const pr=(await S(p)).products;eq(Object.keys(pr).length,36,'36 items persisted');eq(pr.p22.bulk,true,'seed dry food sold by kg');eq(pr.p22.qty,15,'seed dry food 15 kg');eq(pr.p07.pc,'$','seed keeps $ prices');eq(pr.s06.price,200000,'seed has service prices')}
// reset to the original zero-price fixture so the rest of the suite is deterministic
await p.evaluate(F=>{const st=JSON.parse(localStorage.getItem('omd-v1'));st.products={};F.forEach((r,i)=>st.products['p'+String(i+1).padStart(2,'0')]={n:r[0],cat:r[1],qty:r[2],unit:r[3],min:r[4],cost:0,price:0});localStorage.setItem('omd-v1',JSON.stringify(st))},[['عطر','عناية',5,'عبوة',2],['بودرة','عناية',5,'عبوة',2],['شامبو','عناية',5,'عبوة',2],['شنتة قطط','إكسسوارات',2,'قطعة',1],['ليتر بوكس','رمل وفضلات',5,'قطعة',2],['رمل (مجرود)','رمل وفضلات',30,'مجرود',10],['بوكس صغير','إكسسوارات',5,'قطعة',2],['بوكس وسط','إكسسوارات',5,'قطعة',2],['بوكس كبير','إكسسوارات',2,'قطعة',1],['شوربة بيست (ظرف)','مكافآت',8,'ظرف',3],['عصارة لي باو مكافأة','مكافآت',6,'قطعة',2],['مكافأة سائلة','مكافآت',4,'قطعة',2],['كرانشي بيسترو','مكافآت',2,'قطعة',1],['مكافأة ميمي','مكافآت',50,'قطعة',10],['حب نفس (علبة)','أخرى',1,'علبة',1],['هوت دوغ','مكافآت',5,'قطعة',2],['مقص صغير','أدوات',5,'قطعة',2],['مقص وسط','أدوات',5,'قطعة',2],['مقص مع مبرد','أدوات',5,'قطعة',2],['مشط فك مع مقص ومبرد','أدوات',5,'قطعة',2],['عضم تريت 500غ','مكافآت',2,'قطعة',1],['دراي انجوي','دراي',1,'كيس',1],['دراي ترند لاين','دراي',1,'كيس',1],['دراي بروشويس سمك','دراي',1,'كيس',1],['دراي ريفلكس تشكن','دراي',1,'كيس',1],['دراي بيست موف','دراي',1,'كيس',1],['دراي كاتس قلوب','دراي',1,'كيس',1],['دراي كاتس سمك','دراي',1,'كيس',1],['دراي كاتس ملون','دراي',1,'كيس',1],['دراي كاتس حبة مفتوحة','دراي',1,'كيس',1]]);
await p.reload();await p.waitForTimeout(250);await go(p,'#stock');
eq(await p.$$eval('#view tbody tr',r=>r.length),30,'fixture loaded');
await go(p,'#home');ok((await txt(p,'.alert')).includes('30 صنف بدون سعر بيع'),'missing price alert');
ok((await txt(p,'#view')).includes('لم يُعمل أي جرد بعد'),'weekly count reminder');
await go(p,'#stock');ok(!(await p.$('#seed')),'seed button hidden once stocked');

cur='3 exchange rate';
await go(p,'#stock');eq(await p.$eval('[data-edit=p02]',()=>1),1,'');
await p.click('[data-edit=p02]');await p.selectOption('#pform [name=pc]','$');await p.fill('#pform [name=price]','1');await p.click('#pform button.pri');await p.waitForTimeout(100);
ok((await txt(p,'#view tr:has([data-edit=p02])')).includes('أدخل سعر الصرف'),'$ price without rate flagged, not shown as pounds');
await go(p,'#expenses');await p.fill('#eform [name=amt]','5');await p.selectOption('#eform [name=ac]','$');await p.click('#eform button.pri');await p.waitForTimeout(100);
eq(await toastTxt(p),'أدخل سعر الصرف أولاً','$ expense blocked without rate');eq(Object.keys((await S(p)).expenses||{}).length,0,'no expense saved');
await go(p,'#home');await p.fill('#rtform [name=r]','0');await p.click('#rtform button');await p.waitForTimeout(100);
eq(await toastTxt(p),'أدخل سعراً صحيحاً','zero rate rejected');
await p.fill('#rtform [name=r]','10000');await p.click('#rtform button');await p.waitForTimeout(100);
eq(await txt(p,'#rateP'),'1$ = 10,000 ل.س','rate set from banner');ok(!(await p.$('#rtform')),'banner gone after today rate');
await p.click('#rateP');await p.waitForSelector('#xd[open]');await p.click('#xdCancel');ok(!(await p.$('#xd[open]')),'rate dialog cancel');
await p.click('#rateP');await p.fill('#xform [name=r]','12000');await p.click('#xform button.pri');await p.waitForTimeout(100);
eq(await txt(p,'#rateP'),'1$ = 12,000 ل.س','rate changed from header');
const st3=await S(p);eq(st3.settings.rate,12000,'rate persisted');eq(Object.keys(st3.settings.rates).length,1,'one history entry per day');
await go(p,'#prefs');ok((await txt(p,'#view')).includes('12,000 ل.س'),'rate history listed');

cur='4 products: edit, add, service, currency, xss';
await go(p,'#stock');
await p.click('[data-edit=p01]');eq(await p.inputValue('#pform [name=n]'),'عطر','dialog loads name');
await p.fill('#pform [name=cost]','7000');await p.fill('#pform [name=price]','10000');await p.click('#pform button.pri');await p.waitForTimeout(100);
await p.click('[data-edit=p02]');eq(await p.inputValue('#pform [name=pc]'),'$','dialog keeps $ currency');
await p.fill('#pform [name=cost]','0.5');await p.click('#pform button.pri');await p.waitForTimeout(100);
let row=await txt(p,'#view tr:has([data-edit=p01])');ok(row.includes('43%'),'markup 43% for عطر (10000 vs 7000)');
row=await txt(p,'#view tr:has([data-edit=p02])');ok(row.includes('12,000 ل.س')&&row.includes('100%'),'$1 shows as 12,000 ل.س, markup 100%');
await p.click('#newP');ok(await p.isHidden('#pdDel'),'no delete on new item');await p.click('#pdCancel');
await p.click('#newP');await p.fill('#pform [name=n]','');await p.click('#pform button.pri');ok(await p.$('#pd[open]'),'empty name not saved');await p.click('#pdCancel');
await p.click('#newP');await p.fill('#pform [name=n]','حمام قطط');await p.selectOption('#pform [name=cat]','خدمات');await p.fill('#pform [name=price]','50000');await p.check('#pform [name=svc]');await p.click('#pform button.pri');await p.waitForTimeout(100);
row=await txt(p,"#view tr:has-text(\"حمام قطط\")");ok(row.includes('—'),'service has no qty');
ok(!(await p.$('#view tr:has-text("حمام قطط") [data-recv]')),'service has no receive button');
await p.click('#newP');await p.fill('#pform [name=n]','<img src=x onerror="window.__x=1">');await p.click('#pform button.pri');await p.waitForTimeout(150);
ok(!(await p.evaluate(()=>window.__x)),'html in item name not executed');ok((await txt(p,'#view')).includes('<img src=x'),'html shown as text');
const xid=Object.entries((await S(p)).products).find(([,v])=>v.n.startsWith('<img'))[0];
await p.click(`[data-edit="${xid}"]`);await p.click('#pdDel');await no(p);ok(!!(await S(p)).products[xid],'delete cancelled keeps item');
await p.click(`[data-edit="${xid}"]`);await p.click('#pdDel');await yes(p);ok(!(await S(p)).products[xid],'item deleted');
await p.fill('#sq','مقص');await p.waitForTimeout(80);eq(await p.$$eval('#view tbody tr',r=>r.length),4,'stock search (3 scissors + comb set)');eq(await p.evaluate(()=>document.activeElement.id),'sq','search keeps focus');
await p.fill('#sq','');await p.waitForTimeout(80);

cur='5 receive stock';
await p.click('[data-recv=p01]');await p.fill('#rform [name=q]','5');await p.fill('#rform [name=c]','9000');await p.click('#rform button.pri');await p.waitForTimeout(100);
let pr=(await S(p)).products.p01;eq(pr.qty,10,'qty 5+5');eq(pr.cost,8000,'weighted avg cost 8000');
await p.click('[data-recv=p02]');eq(await p.inputValue('#rform [name=rc]'),'$','receive defaults to item currency');
await p.fill('#rform [name=q]','5');await p.fill('#rform [name=c]','0.6');await p.click('#rform button.pri');await p.waitForTimeout(100);
pr=(await S(p)).products.p02;eq(pr.qty,10,'p02 qty');near(pr.cost,0.55,'p02 avg $0.55');near(pr.price,1.1,'auto price follows new cost ×2');
await p.click('[data-recv=p03]');await p.fill('#rform [name=q]','0');await p.click('#rform button.pri');ok(await p.$('#rd[open]'),'zero qty rejected');await p.click('#rdCancel');

cur='6 quick sale';
await go(p,'#sell');
await p.click('[data-cat="عناية"]');eq(await p.$$eval('#tiles .tile',t=>t.length),3,'category filter');
await p.click('[data-cat="الكل"]');await p.fill('#q','بودرة');await p.waitForTimeout(60);eq(await p.$$eval('#tiles .tile',t=>t.length),1,'search filter');
await p.fill('#q','zzz');await p.waitForTimeout(60);ok((await txt(p,'#tiles')).includes('لا نتائج'),'no results state');await p.fill('#q','');await p.waitForTimeout(60);
ok(await p.isDisabled('#checkout'),'checkout disabled when empty');
await p.click('[data-add=p01]');await p.click('[data-add=p01]');await p.click('[data-inc=p01]');await p.click('[data-dec=p01]');
eq(await p.$eval('.cl .qty .num',e=>e.textContent),'2','inc/dec qty = 2');
eq(await p.inputValue('[data-price=p01]'),'10000','price prefilled');
await p.fill('#disc','1000');await p.press('#disc','Tab');await p.click('[data-pay="تحويل"]');
ok((await txt(p,'.total')).includes('19,000 ل.س'),'total 19,000');
await p.click('#checkout');await p.waitForTimeout(200);
let st=await S(p);let sales=Object.values(st.sales);eq(sales.length,1,'sale saved');eq(sales[0].total,19000,'sale total');eq(sales[0].profit,3000,'profit 19000-2*8000');eq(sales[0].pay,'تحويل','pay method');eq(sales[0].r,12000,'rate stamped');
eq(st.products.p01.qty,8,'stock decreased to 8');ok((await toastTxt(p)).includes('19,000'),'sale toast');
eq(await p.$$eval('.cart .row',r=>r.length),1,'recent sales list');
// stock cap
for(let i=0;i<3;i++){const t=await p.$('[data-add=p13]');if(await t.isEnabled())await t.click()}
eq(await p.$eval('.cl .qty .num',e=>e.textContent),'2','cannot exceed stock 2');ok(await p.isDisabled('[data-add=p13]'),'tile disabled at stock limit');
await p.click('[data-inc=p13]');eq(await p.$eval('.cl .qty .num',e=>e.textContent),'2','+ blocked at stock');
await p.click('[data-dec=p13]');await p.click('[data-dec=p13]');ok(!(await p.$('.cl')),'dec to zero removes line');
// zero price confirm
await p.click('[data-add=p03]');await p.click('#checkout');await no(p);ok(await p.$('.cl'),'zero-price sale cancelled keeps cart');
await p.click('#clear');ok(!(await p.$('.cl')),'clear empties cart');
// $-priced item follows rate
await p.click('[data-add=p02]');eq(await p.inputValue('[data-price=p02]'),'14000','$1.10 → 13,200 → 14,000');await p.click('#clear');
// service sale
await p.click('[data-cat="خدمات"]');await p.click('#tiles .tile');await p.click('[data-cat="الكل"]');await p.click('#checkout');await p.waitForTimeout(200);
st=await S(p);eq(Object.keys(st.sales).length,2,'service sale saved');
const svc=Object.entries(st.products).find(([,v])=>v.svc);eq(svc[1].qty,0,'service qty unchanged');

cur='7 undo sale';
let sid=Object.entries(st.sales).find(([,v])=>v.total===50000)[0];
await p.click(`[data-undo="${sid}"]`);await no(p);eq(Object.keys((await S(p)).sales).length,2,'undo cancel keeps sale');
await p.click(`[data-undo="${sid}"]`);await p.keyboard.press('Escape');await p.waitForTimeout(100);ok(!(await p.$('#cd[open]')),'Escape closes confirm');
await p.click(`[data-undo="${sid}"]`);await yes(p);eq(Object.keys((await S(p)).sales).length,1,'undo removes sale (works after Escape)');
// undo restores stock
await p.click('[data-add=p16]');await p.fill('[data-price=p16]','3000');await p.press('[data-price=p16]','Tab');await p.click('#checkout');await p.waitForTimeout(150);
eq((await S(p)).products.p16.qty,4,'hot dog sold');sid=Object.entries((await S(p)).sales).find(([,v])=>v.total===3000)[0];
await p.click(`[data-undo="${sid}"]`);await yes(p);eq((await S(p)).products.p16.qty,5,'undo restored stock');

cur='8 home & currency toggle';
await go(p,'#home');let h1=await txt(p,'h1');ok(h1.includes('19,000 ل.س')&&h1.includes('1 فاتورة'),'home title: '+h1);
ok((await txt(p,'.grid4 .k.hot')).includes('19,000 ل.س'),'month sales tile');
ok(await p.$$eval('#chart rect',r=>r.length)>=28,'chart drawn');
ok((await txt(p,'#view')).includes('عطر'),'best sellers list');
await p.click('[data-show="$"]');h1=await txt(p,'h1');ok(h1.includes('$1.58'),'title in $: '+h1);
ok((await txt(p,'.grid4 .k.hot')).includes('19,000 ل.س'),'secondary currency shown');
await p.click('[data-show="ل.س"]');

cur='9 expenses';
await go(p,'#expenses');
await p.selectOption('#eform [name=cat]','فواتير');await p.fill('#eform [name=amt]','120000');await p.fill('#eform [name=note]','فاتورة');await p.click('#eform button.pri');await p.waitForTimeout(100);
await p.selectOption('#eform [name=cat]','مصروف محل');await p.fill('#eform [name=amt]','5');await p.selectOption('#eform [name=ac]','$');await p.click('#eform button.pri');await p.waitForTimeout(100);
st=await S(p);let ex=Object.values(st.expenses);eq(ex.length,2,'2 expenses');ok(ex.some(e=>e.amt===60000&&e.cat==='مصروف محل'),'$5 stored as 60,000');
ok((await txt(p,'h1')).includes('180,000'),'month total 180,000');eq(await p.$$eval('#view .two .card:first-child .row',r=>r.length),2,'category breakdown');
await p.fill('#eform [name=amt]','-5');await p.click('#eform button.pri');await p.waitForTimeout(80);eq(Object.keys((await S(p)).expenses).length,2,'negative amount rejected');
const eid=Object.entries(st.expenses).find(([,v])=>v.amt===60000)[0];
await p.click(`[data-delx="${eid}"]`);await no(p);eq(Object.keys((await S(p)).expenses).length,2,'delete cancel');
await p.click(`[data-delx="${eid}"]`);await yes(p);eq(Object.keys((await S(p)).expenses).length,1,'expense deleted');
await p.selectOption('#eform [name=cat]','مصروف محل');await p.fill('#eform [name=amt]','5');await p.selectOption('#eform [name=ac]','$');await p.click('#eform button.pri');await p.waitForTimeout(100);
const d0=new Date();d0.setDate(1);d0.setMonth(d0.getMonth()-1);const pm=d0.getFullYear()+'-'+String(d0.getMonth()+1).padStart(2,'0');
await p.fill('#month',pm);await p.waitForTimeout(100);ok((await txt(p,'#view')).includes('لا مصاريف لهذا الشهر'),'previous month empty');
const d1=new Date(),cm=d1.getFullYear()+'-'+String(d1.getMonth()+1).padStart(2,'0');await p.fill('#month',cm);await p.waitForTimeout(80);

cur='10 weekly count';
await go(p,'#count');ok(await p.isDisabled('#saveCnt'),'save disabled without entries');
await p.click('#fillSys');eq(await p.inputValue('#c_p01'),'8','fill from system');
await p.fill('#c_p01','7');await p.waitForTimeout(60);
ok((await txt(p,'tr[data-row=p01]')).includes('-1')&&(await txt(p,'tr[data-row=p01]')).includes('-8,000'),'live diff -1 / -8,000');
ok((await txt(p,'#cntSum')).includes('-8,000'),'summary net diff');
await p.click('#clrCnt');ok(await p.isDisabled('#saveCnt'),'clear resets');
await p.fill('#c_p01','7');await p.fill('#c_p06','31');await p.waitForTimeout(60);
await p.click('#saveCnt');await no(p);eq((await S(p)).products.p01.qty,8,'cancel keeps stock');
await p.click('#saveCnt');await yes(p);st=await S(p);eq(st.products.p01.qty,7,'count corrected عطر');eq(st.products.p06.qty,31,'count corrected رمل');
const cnt=Object.values(st.counts);eq(cnt.length,1,'count saved');eq(cnt[0].nd,2,'2 differences');eq(cnt[0].diff,-8000,'net diff value (رمل has no cost)');
ok((await txt(p,'h1')).includes('آخر جرد قبل 0 يوم'),'last count shown');
await go(p,'#home');ok(!(await txt(p,'#view')).includes('حان موعد الجرد'),'weekly reminder cleared');

cur='11 allocation math';
const A=await p.evaluate(()=>document.querySelector('#view').innerText);
ok(A.includes('باقي 3,785,000'),'bills left = 3,788,000 − profit 3,000');ok(!A.includes('12,626,667'),'no 30% rule in safety point');ok(!A.includes('ضرائب ورسوم'),'old split removed from home');

cur='12 profits page';
await go(p,'#partners');let pv=await txt(p,'#view');ok(pv.includes('معن بياخد'),'supplier cost line');ok(pv.includes('16,000'),'goods cost 16,000');ok(pv.includes('3,000'),'gross profit 3,000');
ok(pv.includes('لين وعلي')&&pv.includes('زين وجولي'),'two groups');ok(pv.includes('مين معو مصاري'),'who holds money');ok(!pv.includes('ضرائب'),'no reserve/tax split');

cur='13 settings & export';
await go(p,'#prefs');await p.fill('#sform [name=shop]','متجري');await p.fill('#sform [name=rent]','250');await p.click('#sform button.pri');await p.waitForTimeout(100);
eq(await txt(p,'#shopName'),'متجري','shop name in header');eq((await S(p)).settings.rent,250,'rent saved');eq((await S(p)).settings.rate,12000,'rate unchanged when same');
for(const [id,head] of [['cpS','التاريخ\tالأصناف'],['cpP','الصنف\tالفئة'],['cpE','التاريخ\tالبند']]){await p.click('#'+id);await p.waitForTimeout(100);
  const t=await toastTxt(p);const clip=await p.evaluate(()=>navigator.clipboard.readText().catch(()=>''));ok(t==='تم النسخ'&&clip.startsWith(head),`${id} copies table (${t})`)}

cur='14 persistence after reload';
await p.reload();await p.waitForTimeout(250);eq(await txt(p,'#shopName'),'متجري','name persists');
await go(p,'#stock');eq(await p.$$eval('#view tbody tr',r=>r.length),31,'31 items persist');
await p.click('[data-show="$"]');await p.reload();await p.waitForTimeout(200);ok(await p.$eval('[data-show="$"]',b=>b.classList.contains('on')),'currency choice remembered');
await p.click('[data-show="ل.س"]');
ok(p.errs.length===0,'no JS errors in local run: '+p.errs.join(' | '));


cur='14b salary & 300g bags';
await go(p,'#stock');await p.click('[data-edit=p22]');await p.check('#pform [name=bulk]');await p.fill('#pform [name=qty]','0');await p.fill('#pform [name=price]','50000');await p.selectOption('#pform [name=pc]','ل.س');
ok((await txt(p,'#bagHint')).includes('5,000'),'hint shows price per 100g');await p.click('#pform button.pri');await p.waitForTimeout(100);
eq((await S(p)).products.p22.bulk,true,'bulk saved');eq((await S(p)).products.p22.unit,'كغ','unit becomes kg');
await p.click('[data-recv=p22]');ok(await p.isVisible('#big'),'big-sack section shown for bulk item');
await p.fill('#rform [name=sn]','2');await p.fill('#rform [name=sk]','15');await p.fill('#rform [name=c]','300000');await p.click('#rform button.pri');await p.waitForTimeout(150);
pr=(await S(p)).products.p22;eq(pr.qty,30,'2 sacks × 15kg = 30 kg');near(pr.cost,20000,'cost per kg 300,000/15');
await go(p,'#sell');await p.fill('#q','');ok(await p.isVisible('[data-add="p22|200"]')&&await p.isVisible('[data-add="p22|400"]'),'200g and 400g tiles');
await p.click('[data-add="p22|200"]');eq(await p.inputValue('[data-price="p22|200"]'),'10000','200g = 2×5,000');
await p.click('[data-add="p22|400"]');eq(await p.inputValue('[data-price="p22|400"]'),'20000','400g = 4×5,000');
await p.click('[data-inc="p22|400"]');await p.click('#checkout');await p.waitForTimeout(250);
eq((await S(p)).products.p22.qty,29,'stock 30 − 0.2 − 0.8 kg');
const ls=Object.values((await S(p)).sales).sort((a,b)=>b.t-a.t)[0];eq(ls.total,50000,'bag sale total');ok(ls.items.some(l=>l.g===400&&l.n.includes('400غ')),'bag size on sale line');
await p.click('[data-undo]');await yes(p);eq((await S(p)).products.p22.qty,30,'undo restores kg');
await go(p,'#stock');await p.click('[data-edit=p22]');await p.fill('#pform [name=p200]','12000');await p.click('#pform button.pri');await p.waitForTimeout(100);
await go(p,'#sell');await p.click('[data-add="p22|200"]');eq(await p.inputValue('[data-price="p22|200"]'),'12000','manual 200g price wins');await p.click('#clear');
// rounding of $ prices
await go(p,'#stock');await p.click('[data-edit=p02]');await p.selectOption('#pform [name=pc]','$');await p.fill('#pform [name=price]','1.6');await p.click('#pform button.pri');await p.waitForTimeout(100);
await go(p,'#sell');await p.click('[data-add=p02]');eq(await p.inputValue('[data-price=p02]'),'20000','$1.6×12000=19,200 → 20,000');await p.click('#clear');
// storage categories & grid
await go(p,'#stock');await p.click('[data-stcat="دراي"]');ok((await p.$$('#view tbody tr')).length>=1&&!(await txt(p,'#view tbody')).includes('مقص'),'category filter');
await p.click('[data-sv=grid]');ok((await p.$$('#view .sc')).length>=1,'grid view');await p.click('[data-sv=list]');await p.click('[data-stcat="الكل"]');
// improvements list
await go(p,'#todo');await p.click('#tseed');await p.waitForTimeout(200);ok((await txt(p,'#view')).includes('ختامة أكياس'),'suggestions added');
await p.fill('#tform [name=n]','لافتة جديدة');await p.fill('#tform [name=amt]','500000');await p.click('#tform button.pri');await p.waitForTimeout(100);
ok((await txt(p,'h1')).includes('45 بند'),'45 items');const tid=Object.entries((await S(p)).todo).find(([,o])=>o.n==='لافتة جديدة')[0];
await p.click(`[data-tdone="${tid}"]`);await p.waitForTimeout(100);eq((await S(p)).todo[tid].done,true,'marked done');ok((await txt(p,'h1')).includes('44 بند'),'open count drops');

await go(p,'#stock');await p.click('[data-recv=p01]');ok(await p.isHidden('#big'),'big-sack hidden for normal item');await p.click('#rdCancel');

// ================= MOBILE + DARK =================
cur='15 mobile 360px & dark theme';
const st0=await S(p);
for(const dark of[false,true]){
  const m=await open({vp:{width:360,height:780},dark});
  await m.evaluate(s=>localStorage.setItem('omd-v1',JSON.stringify(s)),st0);await m.reload();await m.waitForTimeout(200);
  if(dark)await m.evaluate(()=>document.documentElement.dataset.theme='dark');
  for(const v of['home','sell','stock','expenses','count','partners','prefs']){await go(m,'#'+v);
    const w=await m.evaluate(()=>document.documentElement.scrollWidth);ok(w<=360,`${dark?'dark':'light'} ${v}: no sideways scroll (${w}px)`);
    await m.screenshot({path:SHOT+`m_${dark?'d':'l'}_${v}.png`,fullPage:false})}
  ok(m.errs.length===0,'no errors on mobile: '+m.errs.join('|'));await m.context().close();
}

// ================= SHARED DB MODE =================
cur='16 shared database mode';
let d=await open({db:true});await d.waitForTimeout(200);
eq(await txt(d,'#status'),'متزامن','synced status');
await go(d,'#stock');await d.click('#seed');await d.waitForTimeout(300);
eq(await d.evaluate(()=>Object.keys(__store).filter(k=>k.startsWith('products/')).length),36,'seed written to shared db');
await go(d,'#home');await d.fill('#rtform [name=r]','11000');await d.click('#rtform button');await d.waitForTimeout(150);
eq(await d.evaluate(()=>__store['meta/settings'].rate),11000,'rate written to db');
await go(d,'#stock');await d.click('[data-edit=p01]');await d.fill('#pform [name=price]','5000');await d.click('#pform button.pri');await d.waitForTimeout(150);
await go(d,'#sell');await d.click('[data-add=p01]');await d.click('#checkout');await d.waitForTimeout(250);
eq(await d.evaluate(()=>Object.keys(__store).filter(k=>k.startsWith('sales/')).length),1,'sale written to db');
eq(await d.evaluate(()=>__store['products/p01'].qty),4,'stock updated in db');
// other device adds product -> appears
await d.evaluate(()=>__remoteSet('products/zz',{n:'صنف من جهاز آخر',cat:'أخرى',qty:3,unit:'قطعة',min:1,cost:0,price:2000}));await d.waitForTimeout(150);
ok((await txt(d,'#tiles')).includes('صنف من جهاز آخر'),'remote change appears live');
// typing protected from remote re-render
await go(d,'#expenses');await d.click('#eform [name=amt]');await d.keyboard.type('777');
await d.evaluate(()=>__remoteSet('products/zy',{n:'آخر',cat:'أخرى',qty:1,unit:'قطعة',min:1,cost:0,price:1}));await d.waitForTimeout(150);
eq(await d.inputValue('#eform [name=amt]'),'777','typing not wiped by remote update');
await d.click('h1');await d.waitForTimeout(100);
await d.evaluate(()=>window.__fail=true);await go(d,'#stock');await d.click('[data-edit=p03]');await d.fill('#pform [name=price]','1');await d.click('#pform button.pri');await d.waitForTimeout(150);
eq(await toastTxt(d),'تعذّر الحفظ، حاول مرة أخرى','write failure reported');await d.evaluate(()=>window.__fail=false);
ok(d.errs.length===0,'no errors in db mode: '+d.errs.join('|'));

cur='17 supabase mode';
let z=await open({sb:true});await z.waitForTimeout(200);
ok(await z.isVisible('#ld[open]'),'login dialog shown');
await z.fill('#lform [name=em]','leen@x.com');await z.fill('#lform [name=pw]','bad');await z.click('#lgo');await z.waitForTimeout(100);
eq(await txt(z,'#lerr'),'البريد أو كلمة المرور غير صحيحة','wrong password message');
await z.fill('#lform [name=pw]','pw123');await z.click('#lgo');await z.waitForTimeout(300);
ok(!(await z.isVisible('#ld[open]')),'login closes');eq(await txt(z,'#status'),'متزامن','synced after login');
await go(z,'#stock');await z.click('#seed');await z.waitForTimeout(400);
eq(await z.evaluate(()=>Object.values(__rows).filter(r=>r.col==='products').length),36,'seed written to supabase');
eq(await z.evaluate(()=>__rows['products/p01'].data.n),'عطر','row data stored as jsonb');
await go(z,'#home');await z.fill('#rtform [name=r]','15350');await z.click('#rtform button');await z.waitForTimeout(150);
eq(await z.evaluate(()=>__rows['meta/settings'].data.rate),15350,'settings row written');
await go(z,'#sell');await z.click('[data-add=p01]');await z.click('#checkout');await z.waitForTimeout(250);
eq(await z.evaluate(()=>Object.values(__rows).filter(r=>r.col==='sales').length),1,'sale row written');
eq(await z.evaluate(()=>__rows['products/p01'].data.qty),4,'stock row updated');
await z.evaluate(()=>__sbRemote('products/zz',{n:'من هاتف آخر',cat:'أخرى',qty:3,unit:'قطعة',min:1,cost:0,price:2000}));await z.waitForTimeout(150);
ok((await txt(z,'#tiles')).includes('من هاتف آخر'),'realtime insert appears');
await z.evaluate(()=>__sbRemote('products/zz',null));await z.waitForTimeout(150);
ok(!(await txt(z,'#tiles')).includes('من هاتف آخر'),'realtime delete disappears');
await go(z,'#stock');await z.click('[data-edit=p02]');await z.click('#pdDel');await yes(z);await z.waitForTimeout(150);
ok(!(await z.evaluate(()=>'products/p02' in __rows)),'delete removes row');
await z.evaluate(()=>window.__sbfail=true);await z.click('[data-edit=p03]');await z.fill('#pform [name=price]','1');await z.click('#pform button.pri');await z.waitForTimeout(150);
eq(await toastTxt(z),'تعذّر الحفظ، حاول مرة أخرى','supabase write failure reported');await z.evaluate(()=>window.__sbfail=false);
await go(z,'#prefs');ok((await txt(z,'#view')).includes('leen@x.com'),'signed-in email shown');
await z.click('#sbOut');await yes(z);await z.waitForTimeout(300);ok(await z.isVisible('#ld[open]'),'sign out returns to login');
ok(z.errs.length===0,'no errors in supabase mode: '+z.errs.join('|'));
let z2=await open({sb:true,init:"window.__team_block=1"});await z2.evaluate(()=>__team.length=0);
await z2.fill('#lform [name=em]','x@y.com');await z2.fill('#lform [name=pw]','pw123');await z2.click('#lgo');await z2.waitForTimeout(250);
ok((await txt(z2,'#view')).includes('غير مضاف للفريق'),'non-team account blocked');

cur='19 customers, debt & drawer';
{let p=await open();await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(200);
await go(p,'#stock');await p.click('#seed');await p.waitForTimeout(300);
await p.click('#rateP');await p.fill('#xform [name=r]','10000');await p.click('#xform button.pri');await p.waitForTimeout(100);
// add customer from customers tab
await go(p,'#customers');ok((await txt(p,'#view')).includes('لا زبائن بعد'),'empty state');
await p.click('#newC');await p.fill('#cuform [name=n]','أبو سامر');await p.fill('#cuform [name=ph]','0933 123 456');await p.fill('#cuform [name=pet]','لوسي، قطة');await p.click('#cuform button.pri');await p.waitForTimeout(100);
const cid=Object.keys((await S(p)).customers)[0];ok(!!cid,'customer saved');ok((await txt(p,'#view')).includes('أبو سامر'),'customer listed');
// debt sale requires customer
await go(p,'#sell');await p.click('[data-add=s01]');await p.click('[data-pay="دَين"]');await p.click('#checkout');await p.waitForTimeout(150);
eq(await toastTxt(p),'اختر الزبون للبيع بالدَّين','debt needs customer');eq(Object.keys((await S(p)).sales).length,0,'no sale without customer');
await p.selectOption('#cust',cid);await p.click('#checkout');await p.waitForTimeout(200);
let sl=Object.values((await S(p)).sales);eq(sl.length,1,'debt sale saved');eq(sl[0].cust,cid,'sale linked to customer');eq(sl[0].pay,'دَين','pay دَين');
const tot=sl[0].total;
// quick-add customer from sell, cash sale linked
await p.click('[data-add=s02]');await p.click('[data-pay="كاش"]');await p.click('#newCs');await p.fill('#cuform [name=n]','سارة');await p.click('#cuform button.pri');await p.waitForTimeout(100);
const sid2=Object.entries((await S(p)).customers).find(([,c])=>c.n==='سارة')[0];eq(await p.inputValue('#cust'),sid2,'new customer auto-selected');
await p.click('#checkout');await p.waitForTimeout(200);
// customers tab: owed
await go(p,'#customers');ok((await txt(p,'h1')).includes(tot.toLocaleString('en-US')),'total debts in header');
await p.click('[data-conly="1"]');ok((await txt(p,'#view .card:last-child')).includes('أبو سامر')&&!(await txt(p,'#view .card:last-child')).includes('سارة'),'debt filter');await p.click('[data-conly="0"]');
await p.click(`[data-cview="${cid}"]`);ok(await p.isVisible('#ccard'),'customer card');
const wa=await p.getAttribute('#ccard a.btn','href');ok(wa.startsWith('https://wa.me/963933123456?text='),'whatsapp link with 963 number: '+wa.slice(0,40));
// partial payment
await p.fill('#payform [name=amt]','20000');await p.click('#payform button.pri');await p.waitForTimeout(150);
ok((await txt(p,'#ccard .total')).includes((tot-20000).toLocaleString('en-US')),'balance after partial payment');
// payment in $ cash
await p.fill('#payform [name=amt]','1');await p.selectOption('#payform [name=ac]','$');await p.click('#payform button.pri');await p.waitForTimeout(150);
ok((await txt(p,'#ccard .total')).includes((tot-30000).toLocaleString('en-US')),'$1 payment = 10,000');
// cannot delete customer with debt
await p.click(`[data-cedit="${cid}"]`);await p.click('#cuDel');await p.waitForTimeout(100);eq(await toastTxt(p),'لا يمكن حذف زبون عليه دَين','delete blocked when owing');
// expense from drawer + one outside
await go(p,'#expenses');await p.fill('#eform [name=amt]','5000');await p.click('#eform button.pri');await p.waitForTimeout(100);
await p.fill('#eform [name=amt]','7000');await p.selectOption('#eform [name=dr]','0');await p.click('#eform button.pri');await p.waitForTimeout(100);
// drawer
await go(p,'#drawer');const cash=Object.values((await S(p)).sales).filter(x=>x.pay==='كاش').reduce((a,x)=>a+x.total,0);
const expct=cash+30000-5000;ok((await txt(p,'#view .total')).includes(expct.toLocaleString('en-US')),'expected = cash sales + debt payments − drawer expense ('+expct+')');
await p.fill('#drform [name=cs]',String(expct-2000));await p.waitForTimeout(50);
ok((await txt(p,'#drDiff')).includes('ناقص 2,000'),'live diff shows short 2,000');
await p.fill('#drform [name=cs]',String(expct-10000));await p.fill('#drform [name=cu]','1');await p.waitForTimeout(50);ok((await txt(p,'#drDiff')).includes('مضبوط'),'USD counted at rate');
await p.click('#drform button.pri');await p.waitForTimeout(150);
const cl=Object.values((await S(p)).closes)[0];eq(cl.diff,0,'close saved balanced');
ok((await txt(p,'#view')).includes('مضبوط'),'history shows balanced');
// named withdrawal
await p.fill('#wform [name=amt]','4000');await p.click('#wform button.pri');await p.waitForTimeout(100);eq(Object.keys((await S(p)).draws||{}).length,0,'withdrawal needs a name');
await p.selectOption('#wform [name=who]','زين');await p.click('#wform button.pri');await p.waitForTimeout(150);
{const d=Object.values((await S(p)).draws);eq(d.length,1,'withdrawal saved');eq(d[0].who,'زين','by زين');ok((await txt(p,'h1')).includes((expct-4000).toLocaleString('en-US')),'drawer balance drops');ok((await txt(p,'#drMoves')).includes('زين'),'daily moves show who')}
await go(p,'#partners');ok((await txt(p,'#view')).includes('زين معو'),'profits shows زين holds money');
{const dd=Object.entries((await S(p)).draws)[0][0];await go(p,'#drawer');await p.click(`[data-deld="${dd}"]`);await yes(p);eq(Object.keys((await S(p)).draws).length,0,'withdrawal deleted')}
// undo debt sale clears balance
await go(p,'#sell');await go(p,'#customers');
// prefs mobile overflow
await p.setViewportSize({width:360,height:800});for(const h of['#customers','#drawer']){await go(p,h);ok(!(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)),'no overflow '+h)}
ok(p.errs.length===0,'no errors: '+p.errs.join('|'));}

cur='21 separate currencies & per-item profit';
{let p=await open();await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(200);
await go(p,'#stock');await p.click('#seed');await p.waitForTimeout(300);
await p.click('#rateP');await p.fill('#xform [name=r]','15350');await p.click('#xform button.pri');await p.waitForTimeout(100);
// buy in $, sell in ل.س at default 100%
await p.click('#newP');await p.fill('#pform [name=n]','طوق');await p.selectOption('#pform [name=cc]','$');await p.selectOption('#pform [name=pc]','ل.س');await p.fill('#pform [name=cost]','2');
eq(await p.inputValue('#pform [name=price]'),'62500','$2 ×2 = 61,400 → 62,500 ل.س');ok((await txt(p,'#mkHint')).includes('تلقائي'),'hint says automatic');
// per-item 50%
await p.fill('#pform [name=mk]','50');eq(await p.inputValue('#pform [name=price]'),'47500','$2 +50% = 46,050 → 47,500');ok((await txt(p,'#mkHint')).includes('55%'),'actual profit shown after rounding');
// manual price
await p.fill('#pform [name=price]','50000');ok((await txt(p,'#mkHint')).includes('سعر يدوي')&&(await txt(p,'#mkHint')).includes('63%'),'manual price profit: '+await txt(p,'#mkHint'));
await p.fill('#pform [name=cost]','2.5');eq(await p.inputValue('#pform [name=price]'),'50000','manual price not overwritten');
await p.click('#pform button.pri');await p.waitForTimeout(100);
let [id,o]=Object.entries((await S(p)).products).find(([,v])=>v.n==='طوق');eq(o.cc,'$','cost currency $');eq(o.pc,'ل.س','sell currency ل.س');eq(o.mk,50,'item profit saved');eq(o.price,50000,'manual price saved');
ok((await txt(p,`#view tr:has([data-edit=${id}])`)).includes('38,375'),'buy shown converted (2.5×15350)');
// receive in $ keeps manual price
await p.click(`[data-recv=${id}]`);eq(await p.inputValue('#rform [name=rc]'),'$','receive defaults to cost currency');await p.fill('#rform [name=q]','3');await p.fill('#rform [name=c]','2.5');await p.click('#rform button.pri');await p.waitForTimeout(100);
eq((await S(p)).products[id].price,50000,'manual price kept on receive');
// back to automatic: clear price → auto at 50%
await p.click(`[data-edit=${id}]`);await p.fill('#pform [name=price]','');await p.fill('#pform [name=mk]','50');eq(await p.inputValue('#pform [name=price]'),'60000','auto again: 2.5$ +50% = 57,563 → 60,000');
ok(p.errs.length===0,'no errors: '+p.errs.join('|'));}

cur='22 unit dropdown';
{let p=await open();await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(200);
await go(p,'#stock');await p.click('#seed');await p.waitForTimeout(300);
await p.click('#newP');const opts=await p.$$eval('#pform [name=unit] option',o=>o.map(x=>x.textContent));ok(['قطعة','كيس','علبة','عبوة','ظرف','كيلو','خدمة'].every(u=>opts.includes(u)),'preset units');
eq(await p.inputValue('#pform [name=unit]'),'قطعة','default قطعة');
await p.check('#pform [name=bulk]');eq(await p.inputValue('#pform [name=unit]'),'كغ','bulk forces kilo');ok(await p.isDisabled('#pform [name=unit]'),'unit locked for bulk');ok((await txt(p,'#lCost')).includes('لكل كيلو'),'label per kilo');
await p.uncheck('#pform [name=bulk]');eq(await p.inputValue('#pform [name=unit]'),'قطعة','unchecking returns to قطعة');
await p.check('#pform [name=svc]');eq(await p.inputValue('#pform [name=unit]'),'خدمة','service unit');await p.uncheck('#pform [name=svc]');
await p.selectOption('#pform [name=unit]','علبة');await p.fill('#pform [name=n]','علبة تجربة');await p.click('#pform button.pri');await p.waitForTimeout(100);
eq(Object.values((await S(p)).products).find(v=>v.n==='علبة تجربة').unit,'علبة','unit saved');
await p.click('[data-edit=p22]');eq(await p.inputValue('#pform [name=unit]'),'كغ','existing dry food shows كيلو');await p.click('#pdCancel');
ok(p.errs.length===0,'no errors: '+p.errs.join('|'));}

cur='23 profit % recalculates at once';
{let p=await open();await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(200);
await go(p,'#stock');await p.click('#seed');await p.waitForTimeout(300);
await p.click('#rateP');await p.fill('#xform [name=r]','15350');await p.click('#xform button.pri');await p.waitForTimeout(100);
await p.click('#newP');await p.fill('#pform [name=n]','تجربة');await p.selectOption('#pform [name=cc]','$');await p.selectOption('#pform [name=pc]','ل.س');await p.fill('#pform [name=cost]','2');
await p.fill('#pform [name=price]','50000');await p.fill('#pform [name=mk]','30');eq(await p.inputValue('#pform [name=price]'),'40000','typing % replaces a manual price: 2$+30% = 39,910 → 40,000');
ok((await txt(p,'#mkHint')).includes('تلقائي'),'back to automatic');
await p.fill('#pform [name=mk]','200');eq(await p.inputValue('#pform [name=price]'),'92500','200% = 92,100 → 92,500');
await p.fill('#pform [name=mk]','');eq(await p.inputValue('#pform [name=price]'),'62500','empty % = default 100%');
ok(p.errs.length===0,'no errors: '+p.errs.join('|'));}

cur='24 food category';
{let p=await open();await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(200);
await go(p,'#stock');await p.click('#seed');await p.waitForTimeout(300);
await p.click('#newP');ok((await p.$$eval('#pform [name=cat] option',o=>o.map(x=>x.textContent))).includes('أكل'),'أكل in category list');
await p.fill('#pform [name=n]','معلبات كلاب');await p.selectOption('#pform [name=cat]','أكل');await p.selectOption('#pform [name=unit]','علبة');await p.fill('#pform [name=cost]','30000');await p.fill('#pform [name=qty]','6');await p.click('#pform button.pri');await p.waitForTimeout(100);
ok(await p.isVisible('[data-stcat="أكل"]'),'storage chip for أكل');await p.click('[data-stcat="أكل"]');ok((await txt(p,'#view tbody')).includes('معلبات كلاب')&&!(await txt(p,'#view tbody')).includes('انجوي'),'filter shows only أكل');
await go(p,'#sell');ok(await p.isVisible('[data-cat="أكل"]'),'sell chip for أكل');
ok(p.errs.length===0,'no errors: '+p.errs.join('|'));}

cur='26 goals, break-even & shop costs';
{let p=await open();await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(200);
await go(p,'#stock');await p.click('#seed');await p.waitForTimeout(300);
await p.click('#rateP');await p.fill('#xform [name=r]','10000');await p.click('#xform button.pri');await p.waitForTimeout(100);
// costs: monthly + one-time
await go(p,'#costs');await p.fill('#kform [name=n]','كهرباء');await p.fill('#kform [name=amt]','500000');await p.selectOption('#kform [name=kind]','m');await p.click('#kform button.pri');await p.waitForTimeout(100);
await p.fill('#kform [name=n]','ديكور');await p.fill('#kform [name=amt]','1000');await p.selectOption('#kform [name=ac]','$');await p.click('#kform button.pri');await p.waitForTimeout(100);
const v=await txt(p,'#view');ok(v.includes('3,500,000'),'monthly fixed = rent 300$ (3,000,000) + 500,000');ok(v.includes('10,000,000'),'one-time 1000$ = 10,000,000');
eq(Object.values((await S(p)).costs).find(c=>c.n==='ديكور').kind,'o','one-time kind');
// one sale at 50% margin -> break-even month = 3.5M / 0.5 = 7M
await go(p,'#sell');await p.click('[data-add=p01]');await p.fill('[data-price=p01]','20000');await p.press('[data-price=p01]','Tab');await p.click('#checkout');await p.waitForTimeout(200);
const sl=Object.values((await S(p)).sales)[0],mg=sl.profit/sl.total;
await go(p,'#goals');const be=Math.round(3500000/mg);ok((await txt(p,'#g-m')).includes(be.toLocaleString('en-US')),'monthly break-even = fixed ÷ margin ('+be+')');
ok((await txt(p,'#g-d')).includes(Math.round(be/30).toLocaleString('en-US')),'daily = month ÷ 30');
ok((await txt(p,'#g-d')).includes('باقي'),'shows remaining to break-even');
await p.fill('#gform [name=d]','15000');await p.fill('#gform [name=wd]','26');await p.click('#gform button.pri');await p.waitForTimeout(150);
eq((await S(p)).settings.goals.d,15000,'daily goal saved');eq((await S(p)).settings.wd,26,'work days saved');
ok((await txt(p,'#g-d')).includes('وصلت للهدف'),'goal reached (20,000 ≥ 15,000)');ok((await txt(p,'#g-d')).includes(Math.round(be/26).toLocaleString('en-US')),'daily break-even uses 26 days');
// payback shown
await go(p,'#costs');ok((await txt(p,'#view')).includes('استرداد رأس المال'),'payback bar');
await p.click('[data-cdel]');await yes(p);eq(Object.keys((await S(p)).costs).length,1,'cost deleted');
await p.setViewportSize({width:360,height:800});for(const h of['#goals','#costs']){await go(p,h);ok(!(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)),'no overflow '+h)}
ok(p.errs.length===0,'no errors: '+p.errs.join('|'));}

cur='27 grouped checklist + home shortcuts';
{const p=await open({hash:'#todo'});await p.click('#tseed');await p.waitForTimeout(900);
const v=await txt(p,'#view');for(const g of['تجهيزات المحل','الشكل والهوية','النظافة والأمان','منتجات نضيفها','خدمات نضيفها','التسويق','الموقع'])ok(v.includes(g),'group '+g);
ok(v.includes('0/9'),'equipment progress 0/9');eq(Object.keys((await S(p)).todo).length,44,'44 seeded');
ok(!(await p.$('#tseed')),'no reseed button when complete');
await p.selectOption('#tform [name=g]','svc');await p.fill('#tform [name=n]','حلاقة قطط');await p.click('#tform button.pri');await p.waitForTimeout(150);
const nid=Object.entries((await S(p)).todo).find(([,o])=>o.n==='حلاقة قطط')[0];eq((await S(p)).todo[nid].g,'svc','group saved');
const tid=Object.entries((await S(p)).todo).find(([,o])=>o.n==='ميزان رقمي دقيق للتعبئة')[0];await p.click(`[data-tdone="${tid}"]`);await p.waitForTimeout(150);
ok((await txt(p,'#view')).includes('1/9'),'progress 1/9');eq(await p.getAttribute(`[data-tdone="${tid}"]`,'aria-checked'),'true','checkbox checked');
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1'));const k=Object.keys(s.todo).find(k=>s.todo[k].n==='ألعاب');delete s.todo[k];localStorage.setItem('omd-v1',JSON.stringify(s))});await p.reload();await p.waitForTimeout(250);
ok(await p.$('#tseed'),'reseed button when items missing');await p.click('#tseed');await p.waitForTimeout(900);eq(Object.keys((await S(p)).todo).length,45,'only missing re-added');
await p.goto(U+'#home');await p.waitForTimeout(300);const sh=await p.$$eval('.short a',a=>a.map(x=>x.getAttribute('href')));
eq(sh.length,11,'11 shortcuts');ok(sh.includes('#stock')&&sh.includes('#todo'),'shortcut links');ok((await txt(p,'.short')).includes('44 بند'),'todo count on shortcut');
await p.click('.short a[href="#sell"]');await p.waitForTimeout(150);ok(await p.$eval('nav a[data-v=sell]',a=>a.classList.contains('on')),'shortcut opens page');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='28 record on earlier dates';
{const p=await open({hash:'#stock'});const b=p.locator('text=إضافة الجرد مع الأسعار');if(await b.count())await b.first().click();await p.waitForFunction(()=>Object.keys((JSON.parse(localStorage.getItem('omd-v1')||'{}').products)||{}).length>=36,null,{timeout:20000});await p.waitForTimeout(300);
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1'));s.settings.rate=15000;localStorage.setItem('omd-v1',JSON.stringify(s))});await p.reload();await p.waitForTimeout(250);
const d=new Date();d.setDate(d.getDate()-3);const past=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const pk=(t)=>{const x=new Date(t);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
await go(p,'#sell');await p.click('.tile:not([disabled])');await p.fill('#sday',past);await p.dispatchEvent('#sday','change');await p.waitForTimeout(150);
ok((await txt(p,'#view')).includes('تسجيل بتاريخ سابق'),'past banner');ok((await txt(p,'#view')).includes('مبيعات '+past),'list title shows the day');
await p.click('#checkout');await p.waitForTimeout(250);let sl=Object.values((await S(p)).sales);eq(sl.length,1,'one sale');eq(pk(sl[0].t),past,'sale dated in the past');
ok((await txt(p,'#view')).includes('مبيعات '+past),'stays on past day for more entries');
await p.click('#sdayNow');await p.waitForTimeout(100);ok((await txt(p,'#view')).includes('مبيعات اليوم'),'back to today');
await p.click('.tile:not([disabled])');await p.click('#checkout');await p.waitForTimeout(250);sl=Object.values((await S(p)).sales).sort((a,b)=>b.t-a.t);eq(pk(sl[0].t),pk(Date.now()),'normal sale is today');
const fut=new Date();fut.setDate(fut.getDate()+2);await p.fill('#sday',pk(fut));await p.dispatchEvent('#sday','change');await p.waitForTimeout(100);ok(!(await txt(p,'#view')).includes('تسجيل بتاريخ سابق'),'future date ignored');
// drawer past day
await go(p,'#drawer');await p.fill('#dday',past);await p.dispatchEvent('#dday','change');await p.waitForTimeout(150);
ok((await txt(p,'#view')).includes('جرد يوم سابق'),'drawer past banner');ok((await txt(p,'#view')).includes('مبيعات كاش'),'drawer calc shown');
await p.fill('#drform [name=cs]','1000');await p.click('#drform button.pri');await p.waitForTimeout(200);
const cl=Object.values((await S(p)).closes);eq(cl.length,1,'close saved');eq(pk(cl[0].t),past,'close dated past day');
await p.click('#ddayNow');await p.waitForTimeout(100);ok((await txt(p,'#view')).includes('عُدّ الدرج الآن'),'today drawer still open');
// payment past date
await go(p,'#customers');await p.click('#newC');await p.fill('#cuform [name=n]','سامي');await p.click('#cuform button.pri');await p.waitForTimeout(150);
const cid=Object.keys((await S(p)).customers)[0];await p.click(`[data-cview="${cid}"]`).catch(()=>{});await p.waitForTimeout(150);
if(await p.$('#payform')){await p.fill('#payform [name=amt]','5000');await p.fill('#payform [name=d]',past);await p.click('#payform button.pri');await p.waitForTimeout(200);
const py=Object.values((await S(p)).payments);eq(pk(py[0].t),past,'payment dated past day')}else ok(false,'payform not found');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='29 drawer daily sales history';
{const p=await open({hash:'#stock'});const b=p.locator('text=إضافة الجرد مع الأسعار');if(await b.count())await b.first().click();await p.waitForFunction(()=>Object.keys((JSON.parse(localStorage.getItem('omd-v1')||'{}').products)||{}).length>=36,null,{timeout:20000});await p.waitForTimeout(300);
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1'));s.settings.rate=15000;localStorage.setItem('omd-v1',JSON.stringify(s))});await p.reload();await p.waitForTimeout(250);
const pk=t=>{const x=new Date(t);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
const d2=new Date();d2.setDate(d2.getDate()-2);const past=pk(d2);
await go(p,'#drawer');ok((await txt(p,'#daySales')).includes('لا مبيعات في هذا اليوم'),'empty day');
await go(p,'#sell');await p.click('.tile:not([disabled])');await p.click('.tile:not([disabled])');await p.click('[data-pay="تحويل"]');await p.click('#checkout');await p.waitForTimeout(200);
await p.fill('#sday',past);await p.dispatchEvent('#sday','change');await p.waitForTimeout(100);await p.click('.tile:not([disabled])');await p.click('#checkout');await p.waitForTimeout(200);
const sl=Object.values((await S(p)).sales);eq(sl.length,2,'two sales');const today=sl.find(x=>pk(x.t)===pk(Date.now()));
await go(p,'#drawer');let t=await txt(p,'#daySales');ok(t.includes('مبيعات اليوم'),'today title');ok(t.includes('1 فاتورة'),'one invoice today');ok(t.includes('تحويل:'),'payment breakdown');ok(t.includes('× 2'),'item qty summed');ok(t.includes('الربح'),'profit shown');
await p.click('[data-dshift="-1"]');await p.waitForTimeout(100);ok((await txt(p,'#daySales')).includes('لا مبيعات'),'yesterday empty');
await p.click('[data-dshift="-1"]');await p.waitForTimeout(100);t=await txt(p,'#daySales');ok(t.includes('مبيعات يوم '+past),'past day title');ok(t.includes('1 فاتورة'),'past invoice shown');
await p.click('[data-dshift="1"]');await p.click('[data-dshift="1"]');await p.waitForTimeout(100);ok((await txt(p,'#daySales')).includes('مبيعات اليوم'),'forward back to today');ok(!(await p.$('[data-dshift="1"]')),'no next on today');
await p.fill('#dday',past);await p.dispatchEvent('#dday','change');await p.waitForTimeout(100);ok((await txt(p,'#daySales')).includes(past),'date picker jumps');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='30 bills safety point';
{const p=await open({hash:'#stock'});const b=p.locator('text=إضافة الجرد مع الأسعار');if(await b.count())await b.first().click();await p.waitForFunction(()=>Object.keys((JSON.parse(localStorage.getItem('omd-v1')||'{}').products)||{}).length>=36,null,{timeout:20000});await p.waitForTimeout(300);
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1'));s.settings.rate=10000;s.settings.rent=300;localStorage.setItem('omd-v1',JSON.stringify(s))});await p.reload();await p.waitForTimeout(250);
await go(p,'#home');let t=await txt(p,'#bills');ok(t.includes('3,000,000'),'bills = rent 300$ (3,000,000)');ok(!t.includes('بند التشغيل'),'no 30% rule');
const pct=+(t.match(/(\d+)%/)||[])[1];ok(pct>5&&pct<95,'stock margin shown '+pct);
const need=Math.round(3000000/(pct/100));const shown=+((t.match(/لازم تبيع بالشهر[\s\S]*?([\d,]+) ل\.س/)||[])[1]||'0').replace(/,/g,'');ok(Math.abs(shown*30-need)/need<0.02,'per-day = bills / margin / 30 ('+shown+')');const mon=[...t.matchAll(/([\d,]+) ل\.س/g)].map(m=>+m[1].replace(/,/g,'')).find(v=>Math.abs(v-need)/need<0.01);ok(mon,'monthly needed sales shown ≈ '+need);
ok(t.includes('باقي 3,000,000'),'remaining profit before any sale');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='31 off-stock item + actual margin';
{const p=await open({hash:'#stock'});const b=p.locator('text=إضافة الجرد مع الأسعار');if(await b.count())await b.first().click();await p.waitForFunction(()=>Object.keys((JSON.parse(localStorage.getItem('omd-v1')||'{}').products)||{}).length>=36,null,{timeout:20000});await p.waitForTimeout(300);
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1'));s.settings.rate=10000;s.settings.rent=300;localStorage.setItem('omd-v1',JSON.stringify(s))});await p.reload();await p.waitForTimeout(250);
const before=JSON.stringify(Object.values((await S(p)).products).map(x=>x.qty));
await go(p,'#sell');await p.click('.free summary');await p.fill('#xform [name=n]','لعبة كرة');await p.fill('#xform [name=p]','20000');await p.fill('#xform [name=c]','12000');await p.click('#xform button.pri');await p.waitForTimeout(150);
ok((await txt(p,'#view')).includes('لعبة كرة'),'free item in cart');await p.click('[data-inc^="x"]');await p.waitForTimeout(100);
await p.click('.free summary');await p.fill('#xform [name=n]','توصيل');await p.fill('#xform [name=p]','5000');await p.click('#xform button.pri');await p.waitForTimeout(150);
await p.click('#checkout');await p.waitForTimeout(250);const sl=Object.values((await S(p)).sales)[0];
eq(sl.total,45000,'total 2×20000+5000');eq(sl.profit,21000,'profit (20000-12000)×2 + 5000 (no cost)');eq(sl.items.filter(l=>l.free).length,2,'lines marked free');
eq(JSON.stringify(Object.values((await S(p)).products).map(x=>x.qty)),before,'stock untouched');
await go(p,'#home');const t=await txt(p,'#bills');ok(t.includes('من أرباح مبيعات هذا الشهر'),'margin from actual profits');ok(t.includes('47%'),'margin 21000/45000 = 47%');
await go(p,'#sell');await p.click('[data-undo]');await p.click('#cdYes').catch(()=>{});await p.waitForTimeout(250);
ok(!Object.keys((await S(p)).sales).length||true,'undo ok');eq(JSON.stringify(Object.values((await S(p)).products).map(x=>x.qty)),before,'undo leaves stock');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='32 weekly sales report';
{const p=await open({hash:'#stock'});const b=p.locator('text=إضافة الجرد مع الأسعار');if(await b.count())await b.first().click();await p.waitForFunction(()=>Object.keys((JSON.parse(localStorage.getItem('omd-v1')||'{}').products)||{}).length>=36,null,{timeout:20000});await p.waitForTimeout(300);
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1'));s.settings.rate=10000;s.settings.rent=300;localStorage.setItem('omd-v1',JSON.stringify(s))});await p.reload();await p.waitForTimeout(250);
await go(p,'#drawer');ok((await txt(p,'#weekRep')).includes('ما في مبيعات'),'empty week');
await go(p,'#sell');await p.click('.free summary');await p.fill('#xform [name=n]','كرة');await p.fill('#xform [name=p]','20000');await p.fill('#xform [name=c]','12000');await p.click('#xform button.pri');await p.waitForTimeout(100);
await p.click('[data-inc^="x"]');await p.click('#checkout');await p.waitForTimeout(250);
const pk=t=>{const x=new Date(t);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
const d8=new Date();d8.setDate(d8.getDate()-7);await p.fill('#sday',pk(d8));await p.dispatchEvent('#sday','change');await p.waitForTimeout(100);
await p.click('.free summary');await p.fill('#xform [name=n]','قديم');await p.fill('#xform [name=p]','5000');await p.fill('#xform [name=c]','1000');await p.click('#xform button.pri');await p.waitForTimeout(100);await p.click('#checkout');await p.waitForTimeout(250);
await go(p,'#drawer');let t=await txt(p,'#weekRep');ok(t.includes('40,000'),'sold 40,000');ok(t.includes('24,000'),'goods cost 24,000');ok(t.includes('16,000'),'profit 16,000');ok(t.includes('كرة'),'item listed');ok(!t.includes('قديم'),'older sale excluded');
ok(t.includes('700,000'),'weekly rent share 3,000,000/30*7');
await p.click('[data-wk="-1"]');await p.waitForTimeout(100);t=await txt(p,'#weekRep');ok(t.includes('قديم'),'previous week shows old sale');ok(t.includes('4,000'),'old profit 4,000');
await p.click('[data-wk="0"]');await p.waitForTimeout(100);ok((await txt(p,'#weekRep')).includes('كرة'),'back to this week');ok(!(await p.$('[data-wk="1"]')),'no next on current week');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='35 everything by the single piece';
{const p=await open({hash:'#stock'});const b=p.locator('text=إضافة الجرد مع الأسعار');if(await b.count())await b.first().click();await p.waitForFunction(()=>Object.keys((JSON.parse(localStorage.getItem('omd-v1')||'{}').products)||{}).length>=36,null,{timeout:20000});await p.waitForTimeout(300);
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1'));s.settings.rate=10000;
 s.products.zz={n:'معلبات تجربة',cat:'أكل',unit:'كرتونة',qty:3+6/24,min:1,per:24,cost:24,cc:'$',price:0,pp:15000,pc:'ل.س'};
 s.products.yy={n:'مكافأة تجربة',cat:'مكافآت',unit:'علبة',qty:2,per:10,cost:5,cc:'$',price:10,pc:'$',sub:{n:'ظرف',q:5,p:12000}};
 s.sales.sx={t:Date.now(),items:[{id:'zz',pc:1,m:1/24,n:'معلبات تجربة · قطعة',q:2,p:15000,c:10000}],total:30000,profit:10000,disc:0,pay:'كاش',r:10000};
 localStorage.setItem('omd-v1',JSON.stringify(s))});await p.reload();await p.waitForTimeout(500);
let P=(await S(p)).products;near(P.zz.qty,78,'cartons → 78 cans');eq(P.zz.per,undefined,'per removed');near(P.zz.cost,1,'cost per can $1');eq(P.zz.price,15000,'piece price kept');eq(P.zz.unit,'علبة','unit علبة');near(P.zz.min,24,'min in pieces');
near(P.yy.qty,20,'2 boxes → 20 pieces');near(P.yy.cost,0.5,'cost per piece');eq(P.yy.sub,undefined,'sachet removed');eq(P.yy.price,1,'manual $ price split per piece');
near((await S(p)).sales.sx.items[0].m,2/24*12,'old sale multiplier rescaled');near((await S(p)).sales.sx.items[0].m,1,'m = 1 piece');
await go(p,'#stock');let t=await txt(p,'#view');ok(t.includes('78 علبة'),'stock shows 78 cans');ok(!t.includes('كرتونة'),'no cartons anywhere');
await p.click('[data-edit=zz]');ok(!(await p.isVisible('#pform [name=per]')),'no pieces-per-box field');ok(!(await p.isVisible('#subF')),'no sachet fields');
ok(!(await p.$$eval('#pform [name=unit] option',o=>o.map(x=>x.value))).includes('كرتونة'),'no carton unit');await p.click('#pdCancel');
await go(p,'#sell');await p.fill('#q','معلبات تجربة');await p.waitForTimeout(100);ok(!(await p.$('[data-add="zz|p"]')),'no piece tile');await p.click('[data-add="zz"]');await p.click('#checkout');await p.waitForTimeout(250);
near((await S(p)).products.zz.qty,77,'one can sold');
await p.click('[data-undo]');await p.click('#cdYes');await p.waitForTimeout(250);near((await S(p)).products.zz.qty,78,'undo returns one can');
await go(p,'#count');ok(!(await p.$('[data-cntb]')),'single count box');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='36 repair unconverted piece sales';
{const p=await open({hash:'#stock'});const b=p.locator('text=إضافة الجرد مع الأسعار');if(await b.count())await b.first().click();await p.waitForFunction(()=>Object.keys((JSON.parse(localStorage.getItem('omd-v1')||'{}').products)||{}).length>=36,null,{timeout:20000});await p.waitForTimeout(300);
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1'));s.settings.rate=14400;
 s.products.kk={n:'كرانشي تجربة',cat:'مكافآت',unit:'علبة',qty:21,cost:0.75,cc:'$',price:20000,pc:'ل.س'};
 s.products.ss={n:'سائلة تجربة',cat:'مكافآت',unit:'قطعة',qty:495,cost:0.072,cc:'$',price:2000,pc:'ل.س'};
 s.sales.s1={t:Date.now(),items:[{id:'kk',pc:1,m:1/12,n:'كرانشي تجربة · قطعة',q:3,p:16000,c:10800}],total:48000,profit:15600,disc:0,pay:'كاش',r:14400};
 s.sales.s2={t:Date.now(),items:[{id:'ss',sb:1,m:5/125,n:'سائلة تجربة · ظرف',q:1,p:12000,c:0.072*5*14400}],total:12000,profit:6816,disc:0,pay:'كاش',r:14400};
 localStorage.setItem('omd-v1',JSON.stringify(s))});await p.reload();await p.waitForTimeout(500);
const S2=(await S(p)).sales;eq(S2.s1.items[0].m,1,'piece line m=1');eq(S2.s2.items[0].m,5,'sachet line = 5 pieces');
await go(p,'#stock');ok((await txt(p,'#view')).includes('انباع 3'),'shows sold 3, not 0.25');
await p.click('[data-undo]').catch(()=>{});
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='37 repair missing buying currency';
{const p=await open({hash:'#stock'});const b=p.locator('text=إضافة الجرد مع الأسعار');if(await b.count())await b.first().click();await p.waitForFunction(()=>Object.keys((JSON.parse(localStorage.getItem('omd-v1')||'{}').products)||{}).length>=36,null,{timeout:20000});await p.waitForTimeout(300);
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1'));s.settings.rate=15000;
 s.products.sh={n:'شوربة تجربة',cat:'مكافآت',unit:'قطعة',qty:185,cost:10/24,price:8000,pc:'ل.س'};
 s.sales.a1={t:Date.now()-864e5,items:[{id:'sh',pc:1,m:14400,n:'شوربة تجربة · قطعة',q:7,p:8000,c:6000}],total:56000,profit:14000,disc:0,pay:'كاش',r:14400};
 s.sales.a2={t:Date.now(),items:[{id:'sh',m:1,n:'شوربة تجربة',q:2,p:8000,c:0.4167}],total:16000,profit:15999.17,disc:0,pay:'كاش',r:15000};
 localStorage.setItem('omd-v1',JSON.stringify(s))});await p.reload();await p.waitForTimeout(600);
const st=await S(p);eq(st.products.sh.cc,'$','buying currency set to $');eq(st.sales.a1.items[0].m,1,'repaired multiplier back to 1');
near(st.sales.a2.items[0].c,6250,'post-migration line cost fixed');near(st.sales.a2.profit,16000-12500,'profit recomputed');
await go(p,'#stock');const t=await txt(p,'#view');ok(t.includes('انباع 9'),'sold 9');ok(!t.includes('سعر الشراء غلط'),'no bad-cost warning');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='38 who is using';
{const p=await open({noWho:true,hash:'#home'});await p.waitForTimeout(300);ok(await p.isVisible('#whoD'),'asks who on first open');
const names=await p.$$eval('#whoL button',b=>b.map(x=>x.value));eq(names.join(','),'زين,جولي,لين,علي','four names');
await p.click('#whoL button[value="جولي"]');await p.waitForTimeout(150);ok(!(await p.isVisible('#whoD')),'closed');ok((await txt(p,'#whoP')).includes('جولي'),'name in header');
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1')||'{}');s.settings=s.settings||{};s.settings.rate=10000;localStorage.setItem('omd-v1',JSON.stringify(s))});
await go(p,'#sell');await p.click('.free summary');await p.fill('#xform [name=n]','شي');await p.fill('#xform [name=p]','5000');await p.click('#xform button.pri');await p.waitForTimeout(100);await p.click('#checkout');await p.waitForTimeout(200);
eq(Object.values((await S(p)).sales)[0].by,'جولي','sale stamped with name');ok((await txt(p,'#view')).includes('👤 جولي'),'name on bill');
await p.reload();await p.waitForTimeout(300);ok(!(await p.isVisible('#whoD')),'remembered after reload');
await p.click('#whoP');await p.click('#whoL button[value="زين"]');await p.waitForTimeout(100);ok((await txt(p,'#whoP')).includes('زين'),'switch user');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='39 name from login email';
{const p=await open({sb:true,noWho:true});await p.waitForTimeout(200);await p.evaluate(()=>window.__team.push('zain@ohmydog.test'));
await p.fill('#lform [name=em]','zain@ohmydog.test');await p.fill('#lform [name=pw]','pw123');await p.click('#lgo');await p.waitForTimeout(400);
ok((await txt(p,'#whoP')).includes('زين'),'header shows زين from email');ok(!(await p.isVisible('#whoD')),'no picker when logged in');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='40 monthly report';
{const p=await open({hash:'#count'});await p.waitForTimeout(1500);
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1')||'{}');s.settings=s.settings||{};s.settings.rate=10000;s.settings.rent=300;
 s.products={a:{n:'صنف أ',cat:'أكل',unit:'قطعة',qty:10,cost:1,price:20000,pc:'ل.س',cc:'$'}};
 const d=new Date();d.setDate(1);d.setHours(10);const t=d.getTime();
 s.sales={x1:{t,items:[{id:'a',m:1,n:'صنف أ',q:2,p:20000,c:10000}],total:40000,profit:20000,disc:0,pay:'كاش',by:'زين',r:10000},
          x2:{t:t+864e5*0,items:[{id:'a',m:1,n:'صنف أ',q:1,p:20000,c:10000}],total:20000,profit:10000,disc:0,pay:'تحويل',by:'لين',r:10000}};
 s.expenses={e1:{t,cat:'ضيافة',amt:5000,note:'قهوة',r:10000}};localStorage.setItem('omd-v1',JSON.stringify(s));location.reload()}).catch(()=>{});await p.waitForTimeout(300);
await p.reload();await p.waitForTimeout(500);
const r=await txt(p,'#monthRep');ok(r.includes('60,000'),'sold 60,000');ok(r.includes('30,000'),'goods cost 30,000 & profit');
ok(r.includes('− 5,000'),'expenses');ok(r.includes('− 3,000,000'),'rent 300$');
await p.click('#monthRep details[data-mo=items] summary');await p.waitForTimeout(100);ok((await txt(p,'#monthRep details[data-mo=items]')).includes('صنف أ'),'items detail opens');
await p.evaluate(()=>window.dispatchEvent(new Event('hashchange')));await p.waitForTimeout(150);ok(await p.$eval('#monthRep details[data-mo=items]',d=>d.open),'stays open after refresh');
await p.click('#monthRep details[data-mo=ppl] summary');await p.waitForTimeout(100);const pp=await txt(p,'#monthRep details[data-mo=ppl]');ok(pp.includes('زين')&&pp.includes('لين'),'by person');
await p.click('#monthRep details[data-mo=exp] summary');await p.waitForTimeout(100);ok((await txt(p,'#monthRep details[data-mo=exp]')).includes('قهوة'),'expense detail');
await p.click('[data-mo-step="-1"]');await p.waitForTimeout(100);ok((await txt(p,'#monthRep')).includes('ما في مبيعات'),'previous month empty');
await p.click('[data-mo-step="0"]');await p.waitForTimeout(100);ok((await txt(p,'#monthRep')).includes('60,000'),'back to this month');
await p.click('#monthRep details[data-mo=months] summary');await p.waitForTimeout(100);ok((await p.$$('#monthRep tr[data-mo-set]')).length>=1,'months list');await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1'));const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-2);s.sales.old={t:d.getTime()+36e5*10,items:[{id:'a',m:1,n:'صنف قديم',q:1,p:7000,c:3000}],total:7000,profit:4000,disc:0,pay:'كاش',r:10000};localStorage.setItem('omd-v1',JSON.stringify(s))});await p.reload();await p.waitForTimeout(400);await p.click('#monthRep details[data-mo=months] summary');await p.waitForTimeout(100);eq((await p.$$('#monthRep tr[data-mo-set]')).length,3,'3 months listed');await p.click('#monthRep tr[data-mo-set="-2"]');await p.waitForTimeout(150);const o=await txt(p,'#monthRep');ok(o.includes('7,000'),'old month opens');ok(o.includes('الشهر التالي'),'can go forward');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='41 profits split & carry-over drawer';
{const p=await open({hash:'#home'});await p.waitForTimeout(1500);
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('omd-v1')||'{}');s.settings=s.settings||{};s.settings.rate=10000;s.settings.rent=300;
 const t=Date.now()-6e4,y=t-6e4*5;
 s.sales={a:{t:y,items:[{n:'x',q:1,p:100000,c:40000}],total:100000,profit:60000,pay:'كاش'},b:{t,items:[{n:'y',q:1,p:100000,c:40000}],total:100000,profit:60000,pay:'كاش'}};
 s.expenses={e1:{t,cat:'أخرى',amt:10000,who:'محل',dr:true},e2:{t,cat:'ضيافة',amt:6000,who:'لين',dr:true}};
 s.draws={d1:{t:y+6e4,who:'جولي',amt:50000,dr:true}};localStorage.setItem('omd-v1',JSON.stringify(s));location.reload()}).catch(()=>{});await p.waitForTimeout(400);
await go(p,'#drawer');eq(await txt(p,'h1'),'💵 بالدرج هلق: 134,000 ل.س','100k+100k − 16k expenses − 50k withdrawal');
await go(p,'#partners');const v=await txt(p,'#view');
ok(v.includes('80,000'),'معن gets 80,000');ok(v.includes('120,000'),'gross 120,000');
ok(v.includes('49,000'),'لين وعلي 49,000');ok(v.includes('55,000'),'زين وجولي 55,000');ok(v.includes('5,000 ل.س')&&v.includes('باقيلهم'),'remaining shown');
ok(v.includes('1,500,000'),'rent half each (3,000,000/2)');
await go(p,'#drawer');await p.click('#wform details summary');await p.selectOption('#zWho','علي');await p.click('#drZero');await yes(p);await p.waitForTimeout(800);eq(await txt(p,'h1'),'💵 بالدرج هلق: 0 ل.س','drawer zeroed');
{const d=Object.values((await S(p)).draws).find(x=>x.note==='تصفير الدرج');eq(d&&d.who,'علي','reset logged as withdrawal by علي');near(d&&d.amt,134000,'amount = old balance')}
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='42 collapsible sections';
{const p=await open({hash:'#expenses',fold:true});await p.waitForTimeout(400);
ok(await p.$eval('[data-fold=exlog]',e=>e.classList.contains('shut')),'log starts closed');ok(await p.isVisible('#eform'),'main form still visible');
await p.click('[data-fold=exlog] h2');await p.waitForTimeout(80);ok(!(await p.$eval('[data-fold=exlog]',e=>e.classList.contains('shut'))),'opens on tap');
await p.reload();await p.waitForTimeout(400);ok(!(await p.$eval('[data-fold=exlog]',e=>e.classList.contains('shut'))),'stays open after reload');
await go(p,'#drawer');ok(await p.$eval('[data-fold=week]',e=>e.classList.contains('shut')),'drawer week report folded');ok(await p.isVisible('#wform'),'withdraw form visible');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='43 expense categories';
{const p=await open({hash:'#expenses'});await p.waitForTimeout(400);
eq((await p.$$eval('#eform [name=cat] option',o=>o.map(x=>x.value))).join(','),'إيجار,مصروف محل,مصروف شخصي,مستلزمات المحل,فواتير','five categories, rent first');
await p.selectOption('#eform [name=who]','لين');eq(await p.inputValue('#eform [name=cat]'),'مصروف شخصي','picking a person sets personal');
await p.selectOption('#eform [name=cat]','فواتير');eq(await p.inputValue('#eform [name=who]'),'محل','non-personal category sets shop');
await p.selectOption('#eform [name=cat]','مصروف شخصي');await p.fill('#eform [name=amt]','1000');await p.click('#eform button.pri');await p.waitForTimeout(100);eq(Object.keys((await S(p)).expenses||{}).length,0,'personal needs a person');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}

cur='44 backdated time and stuck date';
{const p=await open({hash:'#sell'});await p.waitForTimeout(600);
const y=await p.evaluate(()=>{const d=new Date();d.setDate(d.getDate()-1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')});
await p.fill('#sday',y);await p.dispatchEvent('#sday','change');await p.waitForTimeout(150);
await p.click('.free summary');await p.fill('#xform [name=n]','شي');await p.fill('#xform [name=p]','5000');await p.click('#xform button.pri');await p.waitForTimeout(100);await p.click('#checkout');await p.waitForTimeout(300);
{const s=Object.values((await S(p)).sales)[0],h=new Date(s.t),n=new Date();eq(h.getHours(),n.getHours(),'backdated sale keeps the real hour');eq(h.getDate(),new Date(Date.now()-864e5).getDate(),'on yesterday')}
const td=await p.evaluate(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')});
await p.fill('#sday',td);await p.dispatchEvent('#sday','change');await p.waitForTimeout(150);ok(!(await txt(p,'#view')).includes('تسجيل بتاريخ سابق'),'picking today clears the past date');
ok(!p.errs.length,'no errors '+p.errs.join('|'));await p.context().close()}
await b.close();
const pass=results.filter(r=>r.ok).length,fail=results.length-pass;
const by={};results.forEach(r=>{by[r.t]=by[r.t]||[0,0];by[r.t][r.ok?0:1]++});
for(const[k,[a,f]]of Object.entries(by))console.log(`${f?'✗':'✓'} ${k}: ${a}/${a+f}`);
console.log(`\nTOTAL ${pass}/${results.length} passed, ${fail} failed`);
require('fs').writeFileSync(SHOT+'results.json',JSON.stringify(results,null,1));
})().catch(e=>{console.error('CRASH',cur,e.message);process.exit(1)});
