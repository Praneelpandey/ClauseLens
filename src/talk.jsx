import React, {useEffect, useRef, useState} from "react";

export const parties = {Rental: "landlord", "Offer letter": "employer", Loan: "lender"};
const tags = {English: "en-IN", Hindi: "hi-IN", Gujarati: "gu-IN"};

// A device voice for the language, or null. Without one the listen controls stay hidden.
function useVoice(language) {
  const [voice, setVoice] = useState(null);
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const pick = () => {
      const code = tags[language].slice(0, 2), all = synth.getVoices().filter(v => v.lang.toLowerCase().startsWith(code));
      setVoice(all.find(v => v.lang.replace("_", "-") === tags[language]) ?? all[0] ?? null);
    };
    pick();
    synth.addEventListener?.("voiceschanged", pick);
    return () => { synth.removeEventListener?.("voiceschanged", pick); synth.cancel(); };
  }, [language]);
  return voice;
}
function say(text, voice, done) {
  speechSynthesis.cancel();
  const words = new SpeechSynthesisUtterance(text);
  words.voice = voice; words.lang = voice.lang; words.rate = .95;
  words.onend = words.onerror = () => done?.();
  speechSynthesis.speak(words);
}

export function Listen({text, language}) {
  const voice = useVoice(language), [on, setOn] = useState(false);
  if (!voice) return null;
  return <button onClick={() => {
    if (on) { speechSynthesis.cancel(); setOn(false); }
    else { setOn(true); say(text, voice, () => setOn(false)); }
  }}>{on ? "Stop" : "Listen"}</button>;
}

export function Balance({rows, kind}) {
  if (!rows?.length) return null;
  const party = parties[kind], Party = party[0].toUpperCase() + party.slice(1);
  const you = rows.filter(r => r.favours === "you").length, other = rows.filter(r => r.favours === "other").length;
  // One block in the pan for each term that favours that side.
  const blocks = (n, x) => Array.from({length: n}, (_, i) => <rect key={i} className="block" x={x - 19 + i % 2 * 20} y={60 - Math.floor(i / 2) * 13} width="18" height="11" rx="2"/>);
  const tilt = (other - you) / rows.length * 11;
  return <section className="balance" id="favours">
    <div className="weigh"><h2>{other > you ? `${other} of ${rows.length} terms favour the ${party}` : you > other ? `${you} of ${rows.length} terms favour you` : "These terms are evenly balanced"}</h2>
      <svg viewBox="0 0 300 150" role="img" aria-label={`Scale: ${you} for you, ${other} for the ${party}`}>
        <path d="M150 34V140M108 142H192"/>
        <g className="beam" style={{"--tilt": tilt + "deg"}}><path d="M40 34H260"/><circle cx="150" cy="34" r="6"/>
          <g className="pan"><path d="M40 34L8 74M40 34L72 74"/>{blocks(you, 40)}<path className="tray" d="M2 74H78Q70 90 40 90T2 74Z"/><text x="40" y="112">You</text></g>
          <g className="pan right"><path d="M260 34L228 74M260 34L292 74"/>{blocks(other, 260)}<path className="tray" d="M222 74H298Q290 90 260 90T222 74Z"/><text x="260" y="112">{Party}</text></g></g>
      </svg></div>
    <table><thead><tr><th scope="col">Term</th><th scope="col">You</th><th scope="col">{Party}</th></tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}><th scope="row">{r.topic}<details><summary>Page {r.page}</summary>{r.quote}</details></th>
        <td data-better={r.favours === "you" || undefined}>{r.you}</td><td data-better={r.favours === "other" || undefined}>{r.other}</td></tr>)}</tbody></table>
  </section>;
}

const letters = {
  English: ["Hello, I have read the agreement carefully. Before I sign, please change these points:", "page", "Please confirm these changes in writing. Thank you."],
  Hindi: ["नमस्ते, मैंने एग्रीमेंट ध्यान से पढ़ा है। हस्ताक्षर करने से पहले कृपया ये बदलाव करें:", "पन्ना", "कृपया इन बदलावों की लिखित पुष्टि करें। धन्यवाद।"],
  Gujarati: ["નમસ્તે, મેં કરાર ધ્યાનથી વાંચ્યો છે. સહી કરતાં પહેલાં કૃપા કરીને આ ફેરફારો કરશો:", "પાનું", "કૃપા કરીને આ ફેરફારોની લેખિતમાં પુષ્ટિ કરશો. આભાર."]
};
export function Message({clauses, language, kind}) {
  const [hello, page, bye] = letters[language];
  const draft = [hello, ...clauses.map((c, i) => `${i + 1}. ${c.suggested_redline} (${page} ${[...new Set(c.evidence.map(e => e.page))].join(", ")})`), bye].join("\n\n");
  const box = useRef(null), [text, setText] = useState(draft), [copied, setCopied] = useState("");
  useEffect(() => { setText(draft); setCopied(""); }, [draft]);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied("Copied"); }
    catch {
      // Clipboard access needs HTTPS, so fall back to copying the selected text.
      box.current.select();
      setCopied(document.execCommand("copy") ? "Copied" : "Text selected");
    }
  }
  return <section className="message" id="message">
    <div><h2>Your message to the {parties[kind]}</h2><p>{clauses.length} {clauses.length === 1 ? "change" : "changes"} to ask for before you sign. Edit anything you like. Nothing is sent until you send it yourself.</p>
      <div className="row"><a className="pick primary" target="_blank" rel="noreferrer" href={"https://wa.me/?text=" + encodeURIComponent(text)}>Open in WhatsApp</a>
        <button onClick={copy}>{copied || "Copy"}</button></div></div>
    <textarea ref={box} aria-label="Message" value={text} rows={Math.min(16, 7 + clauses.length * 3)} onChange={e => { setText(e.target.value); setCopied(""); }}/>
  </section>;
}

export function Rehearse({clauses, language, kind, demo, post}) {
  const party = parties[kind], [turns, setTurns] = useState([]), [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [hearing, setHearing] = useState(false), [aloud, setAloud] = useState(true);
  const voice = useVoice(language), mic = useRef(null), log = useRef(null), alive = useRef(true);
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  useEffect(() => { alive.current = true; return () => { alive.current = false; mic.current?.abort(); }; }, []);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [turns, busy]);
  const clash = clauses.find(c => c.contradiction && c.evidence.length > 1);
  const pages = clash && [...new Set(clash.evidence.map(e => e.page))];
  const openers = {
    English: [clash && `Page ${pages[0]} and page ${pages[1]} say different things. Which one is right?`, "Can we make this fair for both of us?"],
    Hindi: [clash && `पन्ना ${pages[0]} और पन्ना ${pages[1]} पर अलग-अलग बातें लिखी हैं। कौन सी सही है?`, "क्या हम इसे दोनों के लिए उचित बना सकते हैं?"],
    Gujarati: [clash && `પાના ${pages[0]} અને પાના ${pages[1]} પર અલગ અલગ લખ્યું છે. સાચું કયું?`, "શું આપણે આને બંને માટે વાજબી બનાવી શકીએ?"]
  }[language].filter(Boolean);
  const agreed = [...new Set(turns.flatMap(t => t.agreed ?? []))].map(id => clauses.find(c => c.clause_id === id)?.category).filter(Boolean);
  const full = turns.length >= 22;

  async function send(text) {
    text = text.trim();
    if (!text || busy || full) return;
    mic.current?.abort();
    window.speechSynthesis?.cancel();
    const before = turns, next = [...turns, {role: "you", text}];
    setTurns(next); setDraft(""); setErr(""); setBusy(true);
    try {
      const r = await post("/api/rehearse", {headers: {"Content-Type": "application/json"}, body: JSON.stringify({kind, language, clauses, history: next.map(({role, text}) => ({role, text: text.slice(0, 1000)}))})});
      if (!alive.current) return;
      setTurns([...next, {role: "other", text: r.reply, tip: r.tip, agreed: r.agreed_clause_ids}]);
      if (aloud && voice) say(r.reply, voice);
    } catch (e) { if (alive.current) { setTurns(before); setDraft(text); setErr(e.message); } }
    finally { if (alive.current) setBusy(false); }
  }
  function listen() {
    if (hearing) return mic.current?.stop();
    window.speechSynthesis?.cancel();
    const ear = new Recognition();
    mic.current = ear;
    ear.lang = tags[language]; ear.interimResults = true;
    ear.onresult = e => setDraft([...e.results].map(r => r[0].transcript).join(""));
    ear.onerror = e => { if (e.error !== "aborted") setErr(e.error === "no-speech" ? "Nothing was heard. Try again or type instead." : "The microphone is not available. Type your message instead."); };
    ear.onend = () => setHearing(false);
    setErr("");
    try { ear.start(); setHearing(true); } catch { setErr("The microphone is not available. Type your message instead."); }
  }
  return <section className="rehearse" id="practise">
    <div><h2>Practise the conversation</h2>
      <p>Gemma plays your {party} and coaches you as you go. Try your words here before you say them for real.</p>
      {voice && <label className="tick"><input type="checkbox" checked={aloud} onChange={e => { setAloud(e.target.checked); if (!e.target.checked) speechSynthesis.cancel(); }}/>Read replies aloud</label>}
      {agreed.length > 0 && <div className="won"><h3>In practice, they agreed on</h3><ul>{agreed.map(a => <li key={a}>{a}</li>)}</ul></div>}
      <p className="quiet">Practice only. Your real {party} may answer differently.{demo ? " This sends the sample to the live API." : ""}{Recognition ? " Speech is turned into text by your browser’s speech service." : ""}</p></div>
    <div className="chat"><div className="log" ref={log} aria-live="polite">
      {!turns.length && <div className="openers"><p>Start with</p>{openers.map(o => <button key={o} disabled={busy} onClick={() => send(o)}>{o}</button>)}</div>}
      {turns.map((t, i) => <div key={i} className={"turn " + t.role}><p>{t.text}</p>{t.tip && <p className="tip"><b>Coach</b> {t.tip}</p>}</div>)}
      {busy && <p className="quiet">Your {party} is thinking</p>}</div>
      {err && <p className="error" role="alert">{err}</p>}
      {full ? <button onClick={() => setTurns([])}>Start again</button> : <form onSubmit={e => { e.preventDefault(); send(draft); }}>
        <input aria-label={"Say something to your " + party} placeholder="Type or speak" maxLength={1000} value={draft} onChange={e => setDraft(e.target.value)}/>
        {Recognition && <button type="button" aria-pressed={hearing} disabled={busy} onClick={listen}>{hearing ? "Stop" : "Speak"}</button>}
        <button className="primary" disabled={busy || !draft.trim()}>Send</button></form>}
    </div></section>;
}
