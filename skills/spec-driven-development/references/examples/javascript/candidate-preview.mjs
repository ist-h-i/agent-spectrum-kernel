// Read the proposal's behavioral subset without loading another skill or running application code.
// A candidate comparison deliberately has neither a baseline nor an execution channel.
export function candidatePreview(input) {
  const check = ok => { if (!ok) throw new Error("Invalid specification candidates"); };
  const record = (value, required, optional=[]) => {
    check(value && typeof value === "object" && !Array.isArray(value) &&
      Object.keys(value).every(key=>required.includes(key)||optional.includes(key)));
    for (const key of required) check(typeof value[key]==="string" && value[key].trim());
  };
  record(input,["mode","title","question","premise","input"],["alternatives","language"]);
  const lang=input.language??"en";
  check(input.mode==="design-preview" && ["ja","en"].includes(lang) &&
    Array.isArray(input.alternatives) && input.alternatives.length>=2 && input.alternatives.length<=4);
  const ids=new Set(), labels=new Set();
  const fields=["expected","state","effects","owner","boundary","assumption","unknown"];
  for (const option of input.alternatives) {
    record(option,["id","label",...fields],["steps"]);
    check(!ids.has(option.id) && !labels.has(option.label));
    ids.add(option.id);
    labels.add(option.label);
    if (option.steps!==undefined) {
      check(Array.isArray(option.steps) && option.steps.length>=1 && option.steps.length<=6);
      for (const step of option.steps) record(step,["label","detail","shape"]);
    }
  }
  const [status,premise,action,...headings]=lang==="ja"
    ? ["仕様候補 · 未合意・未実行","共通の前提","操作","想定する結果","状態の変化","副作用","状態の管理者","責任の境界","仮定","確認が必要な点"]
    : ["Specification candidates · Not agreed · Not run","Shared premise","Action","Expected outcome","State change","Side effects","Owner","Boundary","Assumption","Open question"];
  const escape=value=>value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  return `<!doctype html><html lang="${lang}"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';base-uri 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(input.title)}</title>
<style>
body{font:16px/1.6 system-ui,sans-serif;max-width:72rem;margin:2rem auto;padding:0 1rem;color:#172c3a;background:#f4f7f8;overflow-wrap:anywhere}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(18rem,100%),1fr));gap:1rem}
article{padding:1rem;border-top:4px solid #285ced;background:white}
h1{font-size:clamp(1.5rem,4vw,2.4rem);line-height:1.3}h2{font-size:1.15rem;margin:0}
strong{color:#884712}dt{color:#526778;font-size:.85rem;margin-top:.8rem}dd{margin:0}dd:first-of-type{font-size:1.2rem;font-weight:700}
</style><body><strong>${status}</strong><h1>${escape(input.title)}</h1><p>${escape(input.question)}</p>
<p><b>${premise}</b>　${escape(input.premise)}<br><b>${action}</b>　${escape(input.input)}</p>
<main>${input.alternatives.map(option=>`<article><h2>${escape(option.label)}</h2><dl>
${fields.map((key,i)=>`<dt>${headings[i]}</dt><dd>${escape(option[key])}</dd>`).join("")}
</dl></article>`).join("")}</main></body></html>\n`;
}
