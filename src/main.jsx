import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import {sample} from "./sample";
import "./style.css";

const actions={"Cost calculator":"calculate_hidden_costs","Redline document":"generate_redline_document","Negotiation email":"draft_negotiation_email","Deadline reminder":"create_deadline_alert"};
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
      update({...event, started:performance.now()});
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
  return <div className="fine">
    {data?.stages?.map(s=><div key={s.stage}>{s.stage} · {s.model} · {s.seconds}s</div>)}
    {data?.active && <div>{data.active}{data.model && " · "+data.model} · {Math.max(0,(now-data.started)/1000).toFixed(1)}s</div>}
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
 const [files,setFiles]=useState([]),[lang,L]=useState("English"),[kind,K]=useState("Rental"),[report,R]=useState(null),[demo,D]=useState(false),[busy,B]=useState(false),[err,E]=useState(""),[filter,F]=useState("All"),[tool,T]=useState(""),[out,O]=useState("");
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
 function show(report,isDemo){setQuestion("");setDate("");setCall(null);R(report);D(isDemo);F("All");T("");O("");E("");window.scrollTo(0,0)}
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
     catch { E("This browser couldn’t save the report. It’s available until you reload."); }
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
 const risk=report?Math.min(100,report.clauses.reduce((n,c)=>n+({High:35,Medium:15,Low:5}[c.risk_level]),0)):0;
 return <><header><div className="brand"><span className="mark">⌕</span> ClauseLens</div><span className="headtag">Agreement review</span></header><main>
 {!report?<><section className="hero"><small>CONTRACT WORKSPACE</small><h1>Review an agreement</h1><p>Find the terms that affect your money, deadlines and commitments.</p></section>
 <div className="grid"><section className="card"><h2>Add your agreement</h2><p className="sub">Upload pages in reading order. Select a PDF or add photos from your phone.</p><div className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();add(e.dataTransfer.files)}}><div className="doc">▤</div><strong>Drop your agreement here</strong><span>PDF, JPG, PNG or WebP · 20 pages · 12 MB total</span><div className="row"><label className="pick">Choose files<input type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" onChange={e=>{add(e.target.files);e.target.value=""}}/></label><label className="pick soft">Take photo<input type="file" accept="image/*" capture="environment" onChange={e=>{add(e.target.files);e.target.value=""}}/></label></div></div>
 {files.map((f,i)=><div key={i} className="file">{i+1}. {f.name}<button disabled={busy} aria-label={"Remove "+f.name} onClick={()=>setFiles(files.filter((_,j)=>j!==i))}>×</button></div>)}
 <div className="controls"><label>Agreement type<select disabled={busy} value={kind} onChange={e=>K(e.target.value)}>{["Rental","Offer letter","Loan"].map(option)}</select></label><label>Review language<select disabled={busy} value={lang} onChange={e=>L(e.target.value)}>{["English","Hindi","Gujarati"].map(option)}</select></label></div>
 <button className="primary" disabled={!files.length||busy} onClick={audit}>{busy?"Reading and auditing pages…":"Run live audit →"}</button>{progress&&<Stages data={progress}/>}<p className="fine">Live review sends your selected pages to Google’s Gemini API. This browser saves the latest live report, including extracted pages.</p>
 {saved&&<button disabled={busy} onClick={restore}>Show last live result · {new Date(saved.produced_at).toLocaleString()}</button>}</section>
 <aside className="sample"><small>SAMPLE AGREEMENT</small><div className="paper"><i>RESIDENTIAL LEASE</i><b>Rental agreement</b><span/><span/><em>Security deposit · ₹30,000</em><span/></div><h2>Try a two-page lease</h2><p>See how a deposit promise on page one changes in the fine print on page two.</p><button disabled={busy} onClick={()=>show(sample(lang),true)}>Open sample review ↗</button><p className="fine">Prewritten example · works without an API key</p></aside></div></>:
 <><button className="back" disabled={busy} onClick={()=>show(null,false)}>← New review</button><section className="hero"><small>{demo?"SAMPLE AGREEMENT":report.restored?"SAVED LIVE AUDIT":"LIVE AUDIT"} · {lang.toUpperCase()}</small><h1>{demo?"Residential lease":kind+" agreement"}</h1><p>{report.pages.length} pages reviewed · {report.clauses.length} flagged terms · {report.clauses.filter(c=>c.contradiction).length} cross-page conflicts</p>
 {!demo&&<><p className="fine">Produced {new Date(report.produced_at).toLocaleString()}</p><Stages data={report}/></>}{!demo&&<p className="fine">Unmatched quotes removed: {report.dropped_evidence}</p>}</section>
 <div className="grid"><section><div className="filters">{["All","High","Medium","Low"].map(x=><button key={x} aria-pressed={filter===x} onClick={()=>F(x)}>{x}</button>)}</div>{report.clauses.filter(c=>filter==="All"||filter===c.risk_level).map((c,i)=><article className="card finding" key={i}><small className={c.risk_level}>{c.risk_level} risk</small> <small>Clause {c.clause_id}</small><h2>{c.category}</h2><p>{c.plain_language_summary}</p>{c.financial_exposure_inr!=null&&<strong>Potential exposure · {money(c.financial_exposure_inr)}</strong>}<details open={c.contradiction}><summary>{c.contradiction?"Cross-page conflict":"Source evidence"}</summary>{c.evidence.map((v,j)=><blockquote key={j}><b>Page {v.page}</b> {v.quote}</blockquote>)}</details><details><summary>Suggested redline</summary><p>{c.suggested_redline}</p></details></article>)}{!report.clauses.some(c=>filter==="All"||filter===c.risk_level)&&<p>No findings for this filter.</p>}<details className="card"><summary>Read extracted pages</summary>{report.pages.map((p,i)=><section key={i}><h3>Page {i+1}</h3><pre>{p}</pre></section>)}</details></section>
 <aside><section className="card"><small>REVIEW SCORE</small><h2>{risk} / 100</h2><p className="fine">Priority indicator. High findings add 35 points, medium 15 and low 5, capped at 100.</p><hr/>
 <form onSubmit={ask}>
   <h2>Ask ClauseLens</h2>
   {demo&&<p className="fine">Asking Gemma sends this sample and your request to the live API. The buttons below work offline.</p>}
   <label>Request<input required disabled={busy} maxLength={1000} placeholder="Draft a firm email to my landlord" value={question} onChange={e=>{setQuestion(e.target.value);if(call)O("")}}/></label>
   <label>Confirm date for reminders only<input type="date" disabled={busy} value={date} onChange={e=>{setDate(e.target.value);if(call)O("")}}/></label>
   <button className="primary" disabled={busy||!question.trim()}>{busy&&!tool?"Working...":"Ask Gemma"}</button>
 </form>
 <hr/><h2>Take action</h2>{Object.keys(actions).map(a=><button className="tool" disabled={busy} key={a} onClick={()=>selectTool(a)}>{a} <span>↗</span></button>)}
 {tool&&<form onSubmit={act}><h3>{tool}</h3>{tool==="Cost calculator"&&<>{field("Monthly amount (₹)","base_amount","number",0,1e10)}{field("Rent increase (%)","escalation_pct","number",0,100)}{field("Increase every (months)","escalation_every_months","number",1,120)}{field("Lock-in (months)","lock_in_months","number",1,120)}
 {field("Months stayed (blank for full term)","months_stayed","number",0,120,false)}
 {field("Security deposit (₹, if known)","security_deposit","number",0,1e10,false)}
 {check("Deposit forfeited on early exit","deposit_forfeited")}
 {check("Remaining lock-in rent payable","remaining_rent_payable")}</>}{tool==="Negotiation email"&&<>{field("Recipient","recipient")}<label>Tone<select value={fields.tone} onChange={e=>{O("");S({...fields,tone:e.target.value})}}>{["Polite","Firm"].map(option)}</select></label></>}{tool==="Deadline reminder"&&<>{field("Event title","event_type")}{field("Deadline date","date","date")}</>}{tool==="Redline document"&&<p>Include all {report.clauses.length} flagged clauses.</p>}<button className="primary" disabled={busy}>{busy?"Working…":"Generate"}</button></form>}
 {out&&<div role="status">{call&&<pre>Gemma called {call.name}({JSON.stringify(call.args)})</pre>}{calendar?<p>Calendar reminder ready.</p>:<pre>{out}</pre>}<button onClick={()=>download(out,calendar?"deadline.ics":resultName==="generate_redline_document"?"redlines.md":"clauselens.txt",calendar?"text/calendar":"text/plain")}>Download {calendar?"calendar event":"result"} ↓</button></div>}</section></aside></div></>}
 {err&&<div className="error" role="alert">{err}</div>}</main></>
}
function option(x){return <option key={x}>{x}</option>}
createRoot(document.getElementById("root")).render(<App/>);
