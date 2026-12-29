import React, {useState} from "react";

export const rupees = n => new Intl.NumberFormat("en-IN", {style: "currency", currency: "INR", maximumFractionDigits: 0}).format(n);

// Same arithmetic as calculate_hidden_costs in app.py.
export function exitCost(terms, stayed) {
  const every = terms.escalation_every_months || 12, rise = 1 + (terms.escalation_pct || 0) / 100;
  let rent = 0;
  for (let m = stayed; m < terms.lock_in_months; m++) rent += terms.monthly_rent * rise ** Math.floor(m / every);
  const early = stayed < terms.lock_in_months;
  return {rent: early && terms.remaining_rent_payable_on_early_exit ? rent : 0,
          deposit: early && terms.deposit_forfeited_on_early_exit ? terms.security_deposit : 0};
}

export function ExitSlider({terms}) {
  const [month, setMonth] = useState(Math.min(4, terms.lock_in_months));
  const {rent, deposit} = exitCost(terms, month), total = rent + (deposit ?? 0);
  return <section className="exit" id="leaving">
    <div>
      <h2>What if you leave early?</h2>
      <label htmlFor="exit-month">Drag to the month you might move out</label>
      <input id="exit-month" type="range" min="0" max={terms.lock_in_months} value={month} onChange={e => setMonth(Number(e.target.value))}
        aria-valuetext={`After ${month} months, ${rupees(total)}`} style={{"--at": month / terms.lock_in_months * 100 + "%"}}/>
      <div className="ends"><span>Move-in</span><span>Lock-in ends, month {terms.lock_in_months}</span></div>
    </div>
    <div className="bill" aria-live="polite">
      <p>Leaving after {month} {month === 1 ? "month" : "months"} costs you</p>
      <strong>{rupees(total)}</strong>
      <dl><div><dt>Rent you still owe</dt><dd>{rupees(rent)}</dd></div><div><dt>Deposit you lose</dt><dd>{deposit === null ? "Amount not stated" : rupees(deposit)}</dd></div></dl>
      <p className="quiet">On top of rent already paid. Based on {rupees(terms.monthly_rent)} a month{terms.escalation_pct ? `, rising ${terms.escalation_pct}% every ${terms.escalation_every_months || 12} months` : ""}. Late fees and repairs are not included.</p>
    </div>
  </section>;
}
