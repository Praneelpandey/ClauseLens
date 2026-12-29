import React, {useLayoutEffect, useRef, useState} from "react";

const squash = text => text.normalize("NFKC").toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

// Crop each photo to the part with writing on it, so clauses stay readable side by side.
function frameOf(regions) {
  if (!regions?.length) return [0, 0, 1000, 1000];
  const edge = (i, pick) => pick(...regions.map(r => r.box[i]));
  return [Math.max(0, edge(0, Math.min) - 45), Math.max(0, edge(1, Math.min) - 50),
          Math.min(1000, edge(2, Math.max) + 45), Math.min(1000, edge(3, Math.max) + 50)];
}

function Photo({image, regions, marks, selected, onSelect, reading}) {
  const [y0, x0, y1, x1] = frameOf(regions), w = x1 - x0, h = y1 - y0;
  const place = ([a, b, c, d]) => ({top: (a - y0) / h * 100 + "%", left: (b - x0) / w * 100 + "%", height: (c - a) / h * 100 + "%", width: (d - b) / w * 100 + "%"});
  return <div className="photo" style={{aspectRatio: `${w * image.width} / ${h * image.height}`}}>
    <img src={image.src} alt="" style={{width: 100000 / w + "%", left: -x0 / w * 100 + "%", top: -y0 / h * 100 + "%"}}/>
    {reading && regions?.map((r, i) => <span key={i} className="read" style={{...place(r.box), animationDelay: i * 90 + "ms"}}/>)}
    {marks.map((m, i) => <button key={i} className="mark" style={place(m.box)} data-end={m.clauses.includes(selected) || undefined}
      aria-pressed={m.clauses.includes(selected)} aria-label={"Show finding: " + m.label} onClick={() => onSelect(m.clauses[0])}/>)}
  </div>;
}

function Typed({text, cited, selected, onSelect}) {
  return <div className="typed">{text.split(/\n+/).filter(Boolean).map((line, i) => {
    const hit = cited.filter(c => squash(line).includes(squash(c.quote)) || squash(c.quote).includes(squash(line)) && line.length > 12);
    if (!hit.length) return i ? <p key={i}>{line}</p> : <h3 key={i}>{line}</h3>;
    const on = hit.some(c => c.clause === selected);
    return <p key={i}><button className="mark" data-end={on || undefined} aria-pressed={on} onClick={() => onSelect(hit[0].clause)}>{line}</button></p>;
  })}</div>;
}

export function Board({pages, images, regions, marks, clauses = [], selected = -1, onSelect = () => {}, reading = false, loose = false, notes}) {
  const box = useRef(null), [thread, setThread] = useState(null);
  const conflict = clauses[selected]?.contradiction;
  const count = pages?.length ?? images?.length ?? 0;
  const citedPages = [...new Set(clauses[selected]?.evidence.map(e => e.page) ?? [])];
  const wide = count > 3 && !reading;
  const shown = Array.from({length: count}, (_, i) => i + 1).filter(p => !wide || !citedPages.length || citedPages.includes(p));

  useLayoutEffect(() => {
    const root = box.current;
    if (!root) return;
    function measure() {
      const at = root.getBoundingClientRect();
      const ends = [...root.querySelectorAll("[data-page]")].map(p => p.querySelector("[data-end]")).filter(Boolean).map(el => el.getBoundingClientRect());
      if (!conflict || ends.length < 2) return setThread(null);
      let path = "";
      const knots = [];
      for (let i = 0; i < ends.length - 1; i++) {
        const a = ends[i], b = ends[i + 1], beside = b.left > a.right - 4;
        const ax = (beside ? a.right : a.right - 14) - at.left, ay = (a.top + a.bottom) / 2 - at.top;
        const bx = (beside ? b.left : b.right - 14) - at.left, by = (b.top + b.bottom) / 2 - at.top;
        const sag = beside ? Math.min(90, 30 + Math.abs(bx - ax) * .16) : 0, pull = Math.max(26, (bx - ax) * .35);
        path += beside ? `M${ax} ${ay}C${ax + pull} ${ay + sag} ${bx - pull} ${by + sag} ${bx} ${by}`
                       : `M${ax} ${ay}C${ax + 34} ${ay + 30} ${bx + 34} ${by - 30} ${bx} ${by}`;
        knots.push([ax, ay], [bx, by]);
      }
      setThread(old => old?.path === path ? old : {path, knots});
    }
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(root);
    root.querySelectorAll("[data-page]").forEach(p => watch.observe(p));
    return () => watch.disconnect();
  }, [selected, conflict, pages, images, regions, count]);

  return <div className="board" ref={box} data-loose={loose || undefined} data-count={Math.min(shown.length, 3)}>
    {shown.map(page => {
      const image = images?.[page - 1], found = [];
      const cited = clauses.flatMap((c, i) => c.evidence.filter(e => e.page === page).map(e => ({clause: i, quote: e.quote})));
      clauses.forEach((c, i) => marks?.[i]?.forEach(m => {
        if (m.page !== page || !m.box) return;
        const same = found.find(f => String(f.box) === String(m.box));
        same ? same.clauses.push(i) : found.push({box: m.box, clauses: [i], label: c.category});
      }));
      return <figure key={page} data-page={page}>
        {image ? <Photo image={image} regions={regions?.[page - 1]} marks={found} selected={selected} onSelect={onSelect} reading={reading}/>
               : <Typed text={pages?.[page - 1] ?? ""} cited={cited} selected={selected} onSelect={onSelect}/>}
        <figcaption>{notes?.[page - 1] ?? "Page " + page}</figcaption>
      </figure>;
    })}
    {thread && <svg className="thread" aria-hidden="true" key={selected + String(loose)}>
      <path className="shade" d={thread.path} pathLength="1"/><path d={thread.path} pathLength="1"/>
      {thread.knots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="6"/>)}
    </svg>}
  </div>;
}
