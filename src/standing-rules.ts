// The QA Lessons — Standing Rules page is one long numbered list (31 rules and
// growing, ~97,000 characters). The ticket interpreter only needs the rules that
// shape what is checked, so this splits the page into its numbered rules and
// builds a compact text: an index of every rule title, then the full text of the
// rules that matter to the interpreter. Rules about comment layout, timing
// reports, VPN and screenshot technique are handled by the checker's own code, so
// they appear in the index only. A NEW rule is included in full unless its title
// matches the skip list, so an edit on the page is picked up without a code change.

export interface StandingRule { n: number; title: string; body: string }

// Numbered headings are found in sequence (1, 2, 3 …) so the numbered lists INSIDE a
// rule ("1. Annotate what was checked…") are not mistaken for new rules. Anything
// before rule 1 (the entry log) is dropped.
export function splitStandingRules(text: string): StandingRule[] {
  const lines = String(text ?? '').split('\n');
  const rules: StandingRule[] = [];
  let next = 1;
  for (const line of lines) {
    const m = line.match(/^(\d{1,3})\.\s+(\S.*)$/);
    if (m && Number(m[1]) === next) {
      rules.push({ n: next, title: m[2].trim(), body: '' });
      next++;
    } else if (rules.length) {
      const r = rules[rules.length - 1];
      r.body += (r.body ? '\n' : '') + line;
    }
  }
  for (const r of rules) r.body = r.body.trim();
  return rules;
}

// Rules the interpreter does not need in full: how a comment is laid out, timing
// metrics, VPN switching, the manual DevTools viewport method, the ?dem= conversion
// table, and how screenshots are drawn and embedded.
export const INTERPRETER_SKIP = /comment format|report timing|timing metrics|vpn switching|evidence screenshots|finishing a fail|comment voice|mobile viewport verification|dem= scheduling parameter/i;

export function standingRulesForInterpreter(text: string, skip: RegExp = INTERPRETER_SKIP): string | null {
  const rules = splitStandingRules(text);
  if (!rules.length) return null;
  const index = rules.map(r => `#${r.n} ${r.title}`).join('\n');
  const full = rules.filter(r => !skip.test(r.title)).map(r => `#${r.n} ${r.title}\n${r.body}`).join('\n\n');
  return `Index of every standing rule (the ones whose full text is not below are enforced elsewhere, in code):\n${index}\n\nFull text of the rules that apply when interpreting a ticket:\n\n${full}`;
}
