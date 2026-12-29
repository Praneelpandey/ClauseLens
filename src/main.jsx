import React,{useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import {sample} from "./sample";
import {Board} from "./board";
import {ExitSlider,exitCost,rupees} from "./exit";
import {Home} from "./home";
import {Balance,Listen,Message,Rehearse,parties} from "./talk";
import "@fontsource-variable/anek-latin/standard.css";
import "@fontsource-variable/anek-gujarati/wght.css";
import "@fontsource-variable/anek-devanagari/wght.css";
import "./style.css";

const actions={"Cost calculator":"calculate_hidden_costs","Redline document":"generate_redline_document","Negotiation email":"draft_negotiation_email","Deadline reminder":"create_deadline_alert"};
const levels=["High","Medium","Low"];
const money=n=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(n);
async function post(path,options){
 const response=await fetch(path,{method:"POST",...options});
 let data;
 try{data=await response.json()}catch{
   throw Error("The server returned an unreadable response (HTTP "+response.status+"). Please retry.");
 }
 if(!response.ok)throw Error(typeof data.detail==="string"?data.detail:"Please check the selected values and try again.");
 return data;
}
function download(text,name,type){
 const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function prepareFile(file) {
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return file;
  const photo = await createImageBitmap(file).catch(() => {
    throw Error("Could not read "+file.name+". Choose a JPEG, PNG, WebP or PDF.");
  });
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, 2000 / Math.max(photo.width, photo.height));
    canvas.width = Math.max(1, Math.round(photo.width * scale));
    canvas.height = Math.max(1, Math.round(photo.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
  } finally {
    photo.close();
  }
  const jpeg = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!jpeg) throw Error("Could not prepare "+file.name+". Try a smaller photo.");
  return new File([jpeg], file.name.replace(/\.[^.]+$/, "")+".jpg", {type:"image/jpeg"});
}

async function review(body, update) {
  const response = await fetch("/api/audit-stream", {method:"POST", body});
  if (!response.ok) throw Error("Upload failed (HTTP "+response.status+"). Check your files and retry.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  while (true) {
    const {value,done} = await reader.read();
    if (done) throw Error("Review interrupted. Please retry.");
    const lines = (pending + value).split("\n");
    pending = lines.pop();
    for (const line of lines) {
      const event = JSON.parse(line);
      if (event.detail) throw Error(event.detail);
      if (event.pages) return event;
      update(old => ({...old, ...event, started:performance.now()}));
    }
  }
}

function Stages({data}) {
  const [now, tick] = useState(performance.now());
  React.useEffect(() => {
    if (!data?.active) return;
    const timer = setInterval(() => tick(performance.now()), 250);
    return () => clearInterval(timer);
  }, [data]);
  return <div className="quiet">
    {data?.stages?.map(s=><div key={s.stage}>{s.stage} took {s.seconds}s with {s.model}</div>)}
    {data?.active && data.model && <div>{data.model} has been working for {Math.max(0,(now-data.started)/1000).toFixed(0)}s</div>}
  </div>;
}

const liveKey = "clauselens.lastLive.v1";
function lastLive(){
  try {
    const saved = JSON.parse(localStorage.getItem(liveKey));
    if (Array.isArray(saved?.pages) && Array.isArray(saved.clauses) &&
        typeof saved.lang === "string" && typeof saved.kind === "string" &&
        Number.isFinite(Date.parse(saved.produced_at))) return saved;
  } catch {}
  return null;
}

function App(){
 const [saved,setSaved]=useState(lastLive);
 function restore(){
   L(saved.lang);K(saved.kind);show({...saved,restored:true},false);
 }
 const [progress,setProgress]=useState(null);
 const [files,setFiles]=useState([]),[lang,L]=useState("English"),[kind,K]=useState("Rental"),[report,R]=useState(null),[demo,D]=useState(false),[busy,B]=useState(false),[err,E]=useState(""),[filter,F]=useState("All"),[pick,P]=useState(0),[asks,setAsks]=useState([]),[visit,setVisit]=useState(0),[tool,T]=useState(""),[out,O]=useState("");
 const [fields,S]=useState({});
 const [question,setQuestion]=useState(""),[date,setDate]=useState(""),[call,setCall]=useState(null);
 async function ask(e){
   e.preventDefault();E("");B(true);O("");T("");setCall(null);
   try{
     const result=await post("/api/ask",{headers:{"Content-Type":"application/json"},
       body:JSON.stringify({question:question.trim(),confirmed_date:date||null,clauses:report.clauses,pages:report.pages})});
     setCall(result);O(result.text);
   }catch(e){E(e.message)}finally{B(false)}
 }
 const resultName=call?.name??actions[tool];
 const calendar=resultName==="create_deadline_alert";
 function add(list){if(busy)return;const added=Array.from(list);setFiles(old=>[...old,...added]);E("")}
 function show(report,isDemo){setAsks([]);setVisit(n=>n+1);setQuestion("");setDate("");setCall(null);R(report);D(isDemo);F("All");P(report?Math.max(0,report.clauses.findIndex(c=>c.contradiction)):0);T("");O("");E("")}
 async function audit(){
   B(true);E("");
   try{
     const body=new FormData();
     setProgress({active:"Preparing files",started:performance.now()});
     for(const file of files) body.append("files",await prepareFile(file));
     body.append("language",lang);body.append("kind",kind);
     setProgress({active:"Uploading agreement",started:performance.now()});
     const result={...await review(body,setProgress),lang,kind};
     show(result,false);
     setSaved(result);
     try { localStorage.setItem(liveKey,JSON.stringify(result)); }
     catch {
       try { localStorage.setItem(liveKey,JSON.stringify({...result,page_images:null})); }
       catch { E("This browser couldn’t save the report. It’s available until you reload."); }
     }
   }catch(e){E(e.message)}finally{setProgress(null);B(false)}
 }
 function selectTool(name){setCall(null);T(name);E("");O("");S({base_amount:demo?12000:"",escalation_pct:demo?8:0,lock_in_months:demo?6:"",escalation_every_months:12,months_stayed:demo?4:"",security_deposit:demo?30000:"",deposit_forfeited:demo,remaining_rent_payable:false,recipient:"Agreement issuer",tone:"Polite",event_type:"Notice deadline",date:""});}
 async function act(e){e.preventDefault();E("");B(true);O("");try{
 const v={...fields};if(!v.date)delete v.date;for(const k of ["base_amount","escalation_pct","lock_in_months","months_stayed","security_deposit","escalation_every_months"]){
   if(v[k]==="")delete v[k];else v[k]=Number(v[k]);
 }
 const result=await post("/api/action",{headers:{"Content-Type":"application/json"},body:JSON.stringify({...v,clauses:report.clauses,sample:demo,action:actions[tool]})});O(result.text);
 }catch(e){E(e.message)}finally{B(false)}}
 const field=(label,key,type="text",min,max,required=true)=><label>{label}<input required={required} type={type} min={min} max={max} step={type==="number"?(["lock_in_months","months_stayed","escalation_every_months"].includes(key)?1:0.01):undefined} value={fields[key]??""} onChange={e=>{O("");S({...fields,[key]:e.target.value})}}/></label>;
 const check=(label,key)=><label style={{display:"block"}}><input type="checkbox" style={{width:"auto",marginRight:8}} checked={fields[key]} onChange={e=>{O("");S({...fields,[key]:e.target.checked})}}/>{label}</label>;
 const count=level=>report.clauses.filter(c=>c.risk_level===level).length;
 const conflicts=report?.clauses.filter(c=>c.contradiction).length;
 const c=report?.clauses[pick];
 const deal=demo||!report?.kind?"Rental":report.kind;
 const speak=demo?report?.lang:report?.lang??lang;
 function toggleAsk(i){
   const adding=!asks.includes(i);
   setAsks(adding?[...asks,i]:asks.filter(x=>x!==i));
   if(adding&&report.clauses[i].contradiction)document.querySelector(".board")?.scrollIntoView({behavior:"smooth",block:"center"});
 }
 const settled=asks.filter(i=>report?.clauses[i]?.contradiction).length;
 const order=report?report.clauses.map((c,i)=>[c,i]).filter(([c])=>filter==="All"||filter===c.risk_level).sort(([a],[b])=>b.contradiction-a.contradiction||levels.indexOf(a.risk_level)-levels.indexOf(b.risk_level)):[];
 const hero=React.useMemo(()=>sample("English"),[]);
 const header=<header><button className="brand" disabled={busy} onClick={()=>show(null,false)}>Clause<svg viewBox="0 0 34 14" aria-hidden="true"><path d="M3 5C12 15 22 15 31 5"/><circle cx="3" cy="5" r="3"/><circle cx="31" cy="5" r="3"/></svg>Lens</button>{report?<div className="buttons">{(app?.print||!app?.scan)&&<button onClick={()=>app?.print?app.print.postMessage("print"):window.print()}>Save as PDF</button>}<button onClick={()=>show(null,false)} disabled={busy}>{demo?"Check my own":"Check another"}</button></div>:!progress&&<nav className="top"><a href="#how">How it works</a><a href="#check">Check mine</a></nav>}</header>;
 // A new screen always starts at the top, however far down the last one was.
 React.useLayoutEffect(()=>{window.scrollTo({top:0,behavior:"instant"})},[visit,!!progress]);
 // The iPhone app colours the area behind the clock to match the top of the page.
 useEffect(()=>{document.querySelector("meta[name=theme-color]")?.setAttribute("content",progress?"#dfe6f1":"#ffd43b")},[progress]);
 const problem=err&&<div className="error" role="alert">{err}</div>;

 if(progress)return <>{header}<main className="working" aria-busy="true">
   <h1>{progress.active==="Agreement review"?"Comparing every clause with every other clause":progress.active==="Transcription"?"Reading your pages":progress.active}</h1>
   <p>{progress.active==="Agreement review"?"Each box is a clause Gemma found on your page.":"This usually takes one to two minutes. If Gemma’s servers are busy, ClauseLens keeps trying on its own. Keep this tab open."}</p>
   {progress.page_images&&<Board images={progress.page_images} pages={progress.page_images.map(()=>"")} regions={progress.page_regions} reading/>}
   <Stages data={progress}/></main></>;

 const openExample=()=>show({...sample(lang),lang},true);
 if(!report)return <>{header}<Home example={hero} openExample={openExample} files={files} setFiles={setFiles} add={add} kind={kind} setKind={K} lang={lang} setLang={L} audit={audit} problem={problem} saved={saved} restore={restore}/></>;

 const terms=(demo||report.kind==="Rental")&&report.money_terms?.lock_in_months?report.money_terms:null;
 const theirs=report.balance?.filter(r=>r.favours==="other").length;
 const jumps=[["#findings",conflicts?`${conflicts} ${conflicts===1?"contradiction":"contradictions"}`:`${report.clauses.length} findings`,"What to look at"],
   report.balance?.length&&["#favours",`${theirs} of ${report.balance.length} terms`,`Favour the ${parties[deal]}`],
   terms&&(t=>["#leaving",rupees(t.rent+(t.deposit??0)),`To leave after ${Math.min(4,terms.lock_in_months)} months`])(exitCost(terms,Math.min(4,terms.lock_in_months))),
   report.clauses.length&&["#practise","Practise",`Talk to your ${parties[deal]}`]].filter(Boolean);
 return <>{header}<main>
   <div className="top-band"><section className="verdict"><h1>{conflicts?`This agreement contradicts itself in ${conflicts} ${conflicts===1?"place":"places"}`:report.clauses.length?`${report.clauses.length} ${report.clauses.length===1?"term needs":"terms need"} your attention`:"No risky terms found"}</h1>
     <p className="quiet">{demo?"Prewritten sample, not a live check.":(report.restored?"Saved live result from ":"Checked ")+new Date(report.produced_at).toLocaleString()+"."} {count("High")} high, {count("Medium")} medium and {count("Low")} low risk.</p>{settled>0&&<p className="settled" role="status">{settled} of {conflicts} {conflicts===1?"contradiction":"contradictions"} added to your message.</p>}</section>
   <nav className="jumps" aria-label="Your result">{jumps.map(([to,big,small])=><a key={to} href={to}><strong>{big}</strong><span>{small}</span></a>)}</nav></div>
   {conflicts>0&&<p className="guide">The {asks.includes(pick)?"thread is cut because this change is in your message":"red thread joins two clauses that don’t agree with each other"}. Choose a finding below to see it on your pages.</p>}
   <Board pages={report.pages} images={report.page_images} regions={report.page_regions} marks={report.marks} clauses={report.clauses} selected={pick} onSelect={P} loose={asks.includes(pick)}/>
   {problem}
   {c&&<div className="findings" id="findings">
     <nav aria-label="Findings"><div className="filters">{["All",...levels].map(x=><button key={x} aria-pressed={filter===x} onClick={()=>F(x)}>{x}</button>)}</div>
       <ul>{order.map(([c,i])=><li key={i}><button aria-current={pick===i||undefined} onClick={()=>P(i)}><span>{c.category}</span><small className={c.contradiction?"conflict":c.risk_level}>{c.contradiction?"Contradiction":c.risk_level+" risk"}</small></button></li>)}</ul>{!order.length&&<p className="quiet">No {filter.toLowerCase()} risk terms.</p>}</nav>
     <article key={pick}>
       <h2>{c.category}</h2><p className="lead">{c.plain_language_summary}</p>
       {c.financial_exposure_inr>0&&<p className="stake">Amount involved: <strong>{money(c.financial_exposure_inr)}</strong></p>}
       <div className="quotes" data-conflict={c.contradiction||undefined}>{c.evidence.map((v,j)=><blockquote key={j}><cite>Page {v.page} says</cite>{v.quote}</blockquote>)}</div>
       <h3>Ask for this instead</h3><p>{c.suggested_redline}</p>
       <div className="buttons"><button className={asks.includes(pick)?"":"primary"} onClick={()=>toggleAsk(pick)}>{asks.includes(pick)?"Remove from my message":"Ask for this change"}</button><Listen key={visit+"-"+pick} text={c.plain_language_summary+" "+c.suggested_redline} language={speak}/></div>
     </article></div>}
   {asks.length>0&&<Message clauses={asks.map(i=>report.clauses[i])} language={speak} kind={deal}/>}
   <Balance rows={report.balance} kind={deal}/>
   {terms&&<ExitSlider terms={terms}/>}
   {report.clauses.length>0&&<Rehearse key={visit} clauses={report.clauses} language={speak} kind={deal} demo={demo} post={post}/>}
   <section className="act"><div>
     <h2>More help from Gemma</h2><p>Work out costs, write an email, prepare a list of changes or set a reminder.</p>
     <form onSubmit={ask}><label>Tell Gemma what you need<input required disabled={busy} maxLength={1000} placeholder="Write a firm email to my landlord in Gujarati" value={question} onChange={e=>{setQuestion(e.target.value);if(call)O("")}}/></label>
       <details><summary>Add a date for a reminder</summary><label>Deadline<input type="date" disabled={busy} value={date} onChange={e=>{setDate(e.target.value);if(call)O("")}}/></label></details>
       <button className="primary" disabled={busy||!question.trim()}>{busy&&!tool?"Gemma is choosing a tool":"Ask Gemma"}</button>{demo&&<p className="quiet">This sends the sample to the live API.</p>}</form>
     <p className="or">Or choose a tool yourself</p>
     <div className="tools">{Object.keys(actions).map(a=><button aria-pressed={tool===a} disabled={busy} key={a} onClick={()=>selectTool(a)}>{a}</button>)}</div>
   </div><div>
 {tool&&<form onSubmit={act}><h3>{tool}</h3>{tool==="Cost calculator"&&<>{field("Monthly amount (₹)","base_amount","number",0,1e10)}{field("Rent increase (%)","escalation_pct","number",0,100)}{field("Increase every (months)","escalation_every_months","number",1,120)}{field("Lock-in (months)","lock_in_months","number",1,120)}
 {field("Months stayed (blank for full term)","months_stayed","number",0,120,false)}
 {field("Security deposit (₹, if known)","security_deposit","number",0,1e10,false)}
 {check("Deposit forfeited on early exit","deposit_forfeited")}
 {check("Remaining lock-in rent payable","remaining_rent_payable")}</>}{tool==="Negotiation email"&&<>{field("Recipient","recipient")}<label>Tone<select value={fields.tone} onChange={e=>{O("");S({...fields,tone:e.target.value})}}>{["Polite","Firm"].map(option)}</select></label></>}{tool==="Deadline reminder"&&<>{field("Event title","event_type")}{field("Deadline date","date","date")}</>}{tool==="Redline document"&&<p>Include all {report.clauses.length} flagged clauses.</p>}<button className="primary" disabled={busy}>{busy?"Working":"Create"}</button></form>}
 {out&&<div className="result" role="status">{call&&<p className="picked">Gemma chose <code>{call.name}</code><span>{Object.entries(call.args).filter(([,v])=>v!==null).map(([k,v])=>k.replaceAll("_"," ")+": "+v).join(", ")}</span></p>}{calendar?<p>Your calendar reminder is ready.</p>:<pre>{out}</pre>}<button onClick={()=>download(out,calendar?"deadline.ics":resultName==="generate_redline_document"?"redlines.md":"clauselens.txt",calendar?"text/calendar":"text/plain")}>Download {calendar?"calendar event":"result"}</button></div>}
 {!tool&&!out&&<p className="empty">Your email, counter-proposal, cost breakdown or reminder will appear here.</p>}
   </div></section>
   <details className="how"><summary>How this was checked</summary>{!demo&&<><Stages data={report}/><p className="quiet">Every quote is matched against your page before it is shown. {report.dropped_evidence} did not match and {report.dropped_evidence===1?"was":"were"} removed.</p></>}{report.pages.map((p,i)=><section key={i}><h3>Page {i+1} as read</h3><pre>{p}</pre></section>)}</details>
 </main></>;
}
const app=window.webkit?.messageHandlers;
function option(x){return <option key={x}>{x}</option>}
createRoot(document.getElementById("root")).render(<App/>);
