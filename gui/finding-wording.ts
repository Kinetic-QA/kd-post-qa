// Standing Rules #28 (QA Lessons, 2026-12-01 pack): findings are observations,
// not instructions. A finding, defect bullet, Remarks line or ticket field says
// what was observed and where it differs from the ticket or content doc — never
// what the developer should do or how to fix it.
//
// Pure function, no network. Shared by the new-bug popup (jira-ticket.ts), the
// JIRA Checker's bug-ticket drafts (jira-checker-bug.ts) and the comment commit
// (jira-checker.ts). It looks for wording that tells someone to act; plain
// "should" in an expected result ("the CTA should open the sign-up page") is
// NOT flagged, because Expected Result says what the ticket asks for.

const FIX_VERBS = 'fix|update|change|resize|replace|remove|add|correct|amend|swap|rename|reduce|increase|adjust|restore|revert';

const ADVICE_PATTERNS: RegExp[] = [
  // "Please fix …", "pls update …"
  new RegExp(`\\b(?:please|pls|kindly)\\s+(?:${FIX_VERBS}|check|look|investigate|review)\\b`, 'i'),
  // A sentence that opens with an instruction: "Resize the banner to 1200×600."
  new RegExp(`^\\s*(?:[-•*]\\s*)?(?:${FIX_VERBS})\\s+(?:the|this|that|these|those|it|them|a|an|to)\\b`, 'i'),
  // "The developer should …", "Dev needs to …"
  /\b(?:developers?|devs?|engineers?|engineering|the dev team|the team)\s+(?:should|needs? to|must|has to|have to|can|could|ought to)\b/i,
  // "… needs to be fixed", "should be updated", "must be replaced"
  new RegExp(`\\b(?:should|must|needs? to|has to|have to|ought to)\\s+be\\s+(?:fixed|updated|changed|resized|replaced|removed|corrected|amended|adjusted|restored|reverted)\\b`, 'i'),
  // "fix this", "resolve the issue"
  /\b(?:fix|resolve|address)\s+(?:this|it|the issue|the bug|the problem)\b/i,
  // "I suggest …", "we recommend …", "a suggested fix"
  /\b(?:suggest(?:s|ed|ion)?|recommend(?:s|ed|ation)?|advise[sd]?)\b/i,
  // "the fix is to …", "to fix this, …"
  /\b(?:the fix is|to fix (?:this|it)|a fix would be|the solution is)\b/i,
];

// The sentences (or lines) in `text` that read as an instruction or a fix.
export function adviceSentences(text: string): string[] {
  const hits: string[] = [];
  for (const line of String(text ?? '').split('\n')) {
    for (const part of line.split(/(?<=[.!?])\s+/)) {
      const sentence = part.trim();
      if (sentence && ADVICE_PATTERNS.some(re => re.test(sentence))) hits.push(sentence);
    }
  }
  return hits;
}

// One plain problem line per field that carries advice, in the same voice as the
// other draft checks. `fields` maps a label to the text written under it.
export function adviceProblems(fields: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [label, value] of Object.entries(fields)) {
    const hits = adviceSentences(value);
    if (hits.length) {
      out.push(`"${label}" tells someone what to do ("${hits[0].slice(0, 90)}"). State what was observed and where it differs from the ticket — leave the fix to the developer (Standing Rules #28).`);
    }
  }
  return out;
}
