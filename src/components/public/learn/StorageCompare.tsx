// BET deck slide 7: what fills the evening and multi day gaps today, and what could replace it.
const COLUMNS = [
  {
    name: "Lithium ion",
    hours: "2 to 4 hours",
    pros: ["Responds in milliseconds", "Costs falling fast", "Modular, proven at scale"],
    cons: ["Cannot cover multi day lulls", "Degrades with cycling", "Mineral supply chain and fire risk"],
    life: "About 10 to 20 years",
  },
  {
    name: "Long duration storage",
    hours: "8 to 100+ hours",
    pros: ["Covers overnight and multi day gaps", "Cheap, abundant materials", "Less fade over time"],
    cons: ["Mostly early stage", "Higher upfront cost per MW", "Lower round trip efficiency"],
    life: "20 to 30 years (flow); 50+ (pumped hydro)",
  },
  {
    name: "Gas peakers",
    hours: "As long as fuel lasts",
    pros: ["Dispatchable on demand", "Mature technology", "Existing fleet and pipelines"],
    cons: ["Carbon and local pollution", "Fuel price exposure", "Stranded asset risk"],
    life: "30 to 40+ years",
  },
];

export function StorageCompare() {
  return (
    <div className="scm">
      {COLUMNS.map((c) => (
        <article key={c.name} className="scm-col">
          <h3>{c.name}</h3>
          <span className="scm-hours mono">{c.hours}</span>
          <ul className="scm-pros">{c.pros.map((p) => <li key={p}>{p}</li>)}</ul>
          <ul className="scm-cons">{c.cons.map((p) => <li key={p}>{p}</li>)}</ul>
          <span className="scm-life mono">Life: {c.life}</span>
        </article>
      ))}
    </div>
  );
}
