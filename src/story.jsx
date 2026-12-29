import React, {useEffect, useRef, useState} from "react";

const steps = [
  ["Photograph every page", "Use your phone, or upload a PDF. Tilted photos are fine."],
  ["Gemma compares every clause", "A red thread ties together the ones that contradict each other."],
  ["See what it could cost you", "You get the amount in rupees, worked out from your own agreement."],
  ["Ask for a fair change", "Send the message ClauseLens writes, or practise the conversation first."]
];

// A 3D walk through the product, driven by scrolling. Without WebGL, or with reduced motion, the drawn steps show instead.
export function Story({children}) {
  const root = useRef(null), canvas = useRef(null), [step, setStep] = useState(0), [still, setStill] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (still) return;
    let world, dead = false, near = false;
    function scroll() {
      const box = root.current.getBoundingClientRect(), p = Math.min(1, Math.max(0, -box.top / (box.height - innerHeight)));
      world?.go(p);
      setStep(Math.min(3, Math.floor(p * 4)));
    }
    const seen = new IntersectionObserver(([e]) => { near = e.isIntersecting; world?.run(near); }, {rootMargin: "10%"});
    seen.observe(root.current);
    addEventListener("scroll", scroll, {passive: true});
    import("./world").then(m => m.createWorld(canvas.current)).then(w => {
      if (dead) return w.dispose();
      world = w; scroll(); w.run(near);
    }).catch(() => { if (!dead) setStill(true); });
    return () => { dead = true; seen.disconnect(); removeEventListener("scroll", scroll); world?.dispose(); };
  }, [still]);
  if (still) return children;
  return <section className="story" id="how" ref={root} aria-labelledby="how-title"><div className="stage">
    <canvas ref={canvas} aria-hidden="true"/>
    <div className="told"><h2 id="how-title">How it works</h2>
      <ol>{steps.map(([title, text], i) => <li key={title} data-on={i === step || undefined}><h3>{title}</h3><p>{text}</p></li>)}</ol></div>
  </div></section>;
}
