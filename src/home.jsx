import React, {useEffect, useMemo, useState} from "react";
import {Board} from "./board";
import {ExitSlider} from "./exit";
import {sample} from "./sample";
import {Story} from "./story";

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

// The first thing a visitor can do: change the unfair clause and watch the thread let go.
const unfair = "4. If the tenant leaves during the first six months, the entire security deposit is forfeited.";
const fair = "4. If the tenant leaves during the first six months, only documented costs are deducted from the deposit.";

function Scene({example}) {
  const [fixed, setFixed] = useState(false);
  const shown = useMemo(() => {
    if (!fixed) return example;
    const clause = example.clauses[0];
    return {pages: example.pages.map(p => p.replace(unfair, fair)),
      clauses: [{...clause, evidence: clause.evidence.map(e => e.page === 2 ? {...e, quote: fair} : e)}, ...example.clauses.slice(1)]};
  }, [fixed, example]);
  const flip = () => setFixed(!fixed);
  return <div className="scene" data-fixed={fixed || undefined}>
    <Board pages={shown.pages} clauses={shown.clauses} selected={0} onSelect={flip} loose={fixed}
      notes={["Page 1 says you get your deposit back.", fixed ? "Now page 2 is fair too." : "Page 2 says you can lose it."]}/>
    <div className="sticky"><p aria-live="polite">{fixed ? <>The full deposit is <strong>not at risk</strong></> : <>This tenant could lose <strong>₹30,000</strong></>}</p>
      <button onClick={flip}>{fixed ? "Put the trap back" : "Make it fair"}</button></div>
  </div>;
}

function Tongues({lang, setLang}) {
  const text = sample(lang).clauses[0].plain_language_summary;
  return <section className="tongues" aria-labelledby="tongues">
    <div><h2 id="tongues">Read it in your language</h2>
      <p>The agreement can stay in English. The explanation, the message and the practice conversation come in the language you choose.</p>
      <div className="speak">{languages.map(([v, label]) => <button key={v} aria-pressed={v === lang} onClick={() => setLang(v)}>{label}</button>)}</div></div>
    <blockquote key={lang} lang={{English: "en", Hindi: "hi", Gujarati: "gu"}[lang]}><p><span>{text}</span></p></blockquote>
  </section>;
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
        <h1>AI that finds the traps in your agreement before you sign</h1>
        <div className="lead"><p>Upload photos of your rent agreement, offer letter or loan. In about two minutes you get:</p>
          <ul className="gets"><li>Clauses that <b>contradict each other</b></li><li>What they <b>could cost you</b>, in rupees</li><li>A <b>ready message</b> asking for a fair change</li></ul></div>
        <div className="buttons"><button className="primary go" onClick={go}>Check my agreement</button><button className="go" onClick={openExample}>See an example</button></div>
        <p className="quiet">Free to try, with no sign-up. Explained in English, हिन्दी or ગુજરાતી.</p>
        {saved && <button className="link" onClick={restore}>Open my last result</button>}
      </div>
      <Scene example={example}/>
    </section>

    <Story><section className="steps" aria-labelledby="how"><h2 id="how">How it works</h2>
      <svg className="line" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 60C90 5 150 10 235 48S420 100 500 48S690 0 765 48S930 96 1000 30"/></svg>
      <ol>
        <li><svg viewBox="0 0 200 130" aria-hidden="true"><rect className="sheet" x="62" y="14" width="76" height="102" rx="3"/><path className="ink" d="M76 34h34M76 50h48M76 62h48M76 78h40M76 90h48"/><path className="stamp" d="M48 28V6h22M130 6h22v22M152 102v22h-22M70 124H48v-22"/></svg>
          <h3>Photograph every page</h3><p>Use your phone, or upload a PDF.</p></li>
        <li><svg viewBox="0 0 200 130" aria-hidden="true"><rect className="gap" x="80" y="0" width="40" height="130"/><rect className="sheet" x="16" y="18" width="68" height="94" rx="3"/><rect className="sheet" x="116" y="18" width="68" height="94" rx="3"/><path className="ink" d="M28 36h30M28 84h44M28 96h34M128 36h30M128 50h44M128 96h34"/><rect className="hit" x="25" y="50" width="50" height="20" rx="3"/><rect className="hit" x="125" y="62" width="50" height="20" rx="3"/><path className="red" d="M75 60C92 88 106 88 125 72"/></svg>
          <h3>See what doesn’t match</h3><p>A red thread joins the clauses that contradict each other.</p></li>
        <li><svg viewBox="0 0 200 130" aria-hidden="true"><path className="sheet" d="M34 20h132a8 8 0 0 1 8 8v62a8 8 0 0 1-8 8H74l-24 20V98H34a8 8 0 0 1-8-8V28a8 8 0 0 1 8-8z"/><path className="ink" d="M44 42h84M44 58h108"/><path className="stamp" d="M126 78l8 8 18-18"/></svg>
          <h3>Ask for a fair change</h3><p>Send a ready message, or practise the conversation first.</p></li>
      </ol></section></Story>

    <div className="cost"><ExitSlider terms={example.money_terms}/></div>
    <Tongues lang={lang} setLang={setLang}/>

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
