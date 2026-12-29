import React, {useEffect, useMemo} from "react";
import {Board} from "./board";

const kinds = [["Rental", "Rent agreement", "deposit, rent increases, late fees, lock-in, repairs, notice and renewal"],
  ["Offer letter", "Offer letter", "pay deductions, probation, termination, ownership of your work and restrictions"],
  ["Loan", "Loan", "interest, processing fees, late charges, early repayment and the payment schedule"]];
const languages = [["English", "English"], ["Hindi", "हिन्दी"], ["Gujarati", "ગુજરાતી"]];

function Choice({legend, name, options, value, onChange}) {
  return <fieldset className="choice"><legend>{legend}</legend><div>{options.map(([v, label]) =>
    <label key={v} data-on={v === value || undefined}><input type="radio" name={name} value={v} checked={v === value} onChange={() => onChange(v)}/>{label}</label>)}</div></fieldset>;
}

function Files({files, setFiles}) {
  const thumbs = useMemo(() => files.map(f => f.type.startsWith("image/") ? URL.createObjectURL(f) : null), [files]);
  useEffect(() => () => thumbs.forEach(t => t && URL.revokeObjectURL(t)), [thumbs]);
  const swap = i => { const next = [...files]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; setFiles(next); };
  return <ol className="files">{files.map((f, i) => <li key={i}>
    {thumbs[i] ? <img src={thumbs[i]} alt=""/> : <span className="pdf">PDF</span>}
    <span className="name">{thumbs[i] ? "Photo " + (i + 1) : f.name}</span>
    {i > 0 && <button aria-label={"Move " + f.name + " earlier"} onClick={() => swap(i)}>Move up</button>}
    <button aria-label={"Remove " + f.name} onClick={() => setFiles(files.filter((_, j) => j !== i))}>Remove</button></li>)}</ol>;
}

// Inside the iPhone app, pages come from Apple's document scanner.
const scanner = window.webkit?.messageHandlers?.scan;

export function Home({example, openExample, files, setFiles, add, kind, setKind, lang, setLang, audit, problem, saved, restore}) {
  useEffect(() => {
    window.addScannedPages = pages => add(pages.map((data, i) => new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], `Scan ${i + 1}.jpg`, {type: "image/jpeg"})));
    return () => { delete window.addScannedPages; };
  });
  const input = e => { add(e.target.files); e.target.value = ""; };
  const go = () => document.querySelector("#check").scrollIntoView({behavior: "smooth"});
  return <main className="home">
    <section className="hero">
      <div className="pitch">
        <h1>Find the traps in your agreement before you sign it</h1>
        <p className="lead">Take a photo of each page. ClauseLens finds clauses that contradict each other, explains what they could cost you, and helps you ask for a fair change.</p>
        <div className="buttons"><button className="primary go" onClick={go}>Check my agreement</button><button className="go" onClick={openExample}>See an example</button></div>
        <p className="quiet">For rent agreements, offer letters and loans. Explained in English, हिन्दी or ગુજરાતી.</p>
        {saved && <button className="link" onClick={restore}>Open my last result</button>}
      </div>
      <div className="scene">
        <Board pages={example.pages} clauses={example.clauses} selected={0} onSelect={openExample} notes={["Page 1 says you get your deposit back.", "Page 2 says you can lose it."]}/>
        <p className="sticky">This tenant could lose <strong>₹30,000</strong></p>
      </div>
    </section>

    <section className="steps" aria-labelledby="how"><h2 id="how">How it works</h2>
      <svg className="line" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 60C90 5 150 10 235 48S420 100 500 48S690 0 765 48S930 96 1000 30"/></svg>
      <ol>
        <li><svg viewBox="0 0 200 130" aria-hidden="true"><rect className="sheet" x="62" y="14" width="76" height="102" rx="3"/><path className="ink" d="M76 34h34M76 50h48M76 62h48M76 78h40M76 90h48"/><path className="stamp" d="M48 28V6h22M130 6h22v22M152 102v22h-22M70 124H48v-22"/></svg>
          <h3>Photograph every page</h3><p>Use your phone, or upload a PDF.</p></li>
        <li><svg viewBox="0 0 200 130" aria-hidden="true"><rect className="gap" x="80" y="0" width="40" height="130"/><rect className="sheet" x="16" y="18" width="68" height="94" rx="3"/><rect className="sheet" x="116" y="18" width="68" height="94" rx="3"/><path className="ink" d="M28 36h30M28 84h44M28 96h34M128 36h30M128 50h44M128 96h34"/><rect className="hit" x="25" y="50" width="50" height="20" rx="3"/><rect className="hit" x="125" y="62" width="50" height="20" rx="3"/><path className="red" d="M75 60C92 88 106 88 125 72"/></svg>
          <h3>See what doesn’t match</h3><p>A red thread joins the clauses that contradict each other.</p></li>
        <li><svg viewBox="0 0 200 130" aria-hidden="true"><path className="sheet" d="M34 20h132a8 8 0 0 1 8 8v62a8 8 0 0 1-8 8H74l-24 20V98H34a8 8 0 0 1-8-8V28a8 8 0 0 1 8-8z"/><path className="ink" d="M44 42h84M44 58h108"/><path className="stamp" d="M126 78l8 8 18-18"/></svg>
          <h3>Ask for a fair change</h3><p>Send a ready message, or practise the conversation first.</p></li>
      </ol></section>

    <section className="check" id="check">
      <div className="about"><h2>Check your agreement</h2>
        <p>Answer three quick questions. Reading and comparing usually takes one to two minutes.</p>
        <p className="quiet">Your pages are sent to Google’s Gemini API and read by Gemma 4. The latest result is saved only in this browser. ClauseLens helps you ask better questions. It is not legal advice.</p></div>
      <div className="form">
        <Choice legend="What are you signing?" name="kind" options={kinds} value={kind} onChange={setKind}/>
        <p className="quiet looks">We’ll look at {kinds.find(k => k[0] === kind)[2]}.</p>
        <Choice legend="Which language should we explain it in?" name="lang" options={languages} value={lang} onChange={setLang}/>
        <div className="pages" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); add(e.dataTransfer.files); }}>
          <h3>Add your pages, starting with page 1</h3>
          <div className="row">{scanner ? <button className="pick" onClick={() => scanner.postMessage("scan")}>Scan pages</button>
            : <label className="pick">Take a photo<input type="file" accept="image/*" capture="environment" onChange={input}/></label>}
            <label className="pick">Choose photos or PDF<input type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" onChange={input}/></label></div>
          {files.length > 0 ? <Files files={files} setFiles={setFiles}/> : <p className="quiet">Up to 20 pages and 12 MB. You can also drop files here.</p>}
        </div>
        <button className="primary go" disabled={!files.length} onClick={audit}>{files.length ? "Check my agreement" : "Add a page to continue"}</button>
        {problem}
      </div>
    </section>
  </main>;
}
