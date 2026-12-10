/** Setup-only summary for Home; complete booking information stays in the detail panel. */
export function rentalSetupDetails(details) {
  return (details ?? '').split(/\n\s*\n/).filter(part => {
    const split = part.indexOf(':\n');
    return split >= 0 && !/^(?:calendar|name|phone|email|price|paid online)$/i.test(part.slice(0, split).trim());
  }).join('\n\n');
}

export function calendarDescriptionText(description = '') {
  if (typeof description !== 'string') return '';
  return description.replace(/\[Smooth Studios rental team\][\s\S]*?\[\/Smooth Studios rental team\]/g, '')
    .replace(/<br\s*\/?\s*>|<\/p>|<\/div>/gi, '\n').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&#39;|&apos;/gi, "'").replace(/&quot;/gi, '"')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '');
}

/** Client-facing booking details for the owner and assigned staff; never copy admin links, credentials or team sync notes. */
export function rentalDetails(description) {
  if (typeof description !== 'string') return '';
  const source = calendarDescriptionText(description);
  const groups = []; let current = null;
  const setup = /studio|backdrop|background|lighting|lights|equipment|photoshoot|photo shoot|video shoot|shoot type|type of shoot|rental|set[ -]?up|props|guests?|people|attendees|participants|special requests?|additional (?:details|information|notes)|anything else|notes|assistance|purpose/i;
  const bookingField = /^(?:calendar|name|phone|email|price|paid online)$/i;
  const privateField = /^(?:address|payment|card|certificate|signature|agree|terms|cancellation|reschedul)|password|token|acuity|https?:\/\//i;
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^[-=_]{3,}$/.test(line)) continue;
    if (privateField.test(line)) { current = null; continue; }
    if (/^(?:studio\b.*|rental\b.*)form\s*$/i.test(line)) {
      groups.push({ heading: line }); current = null; continue;
    }
    const field = line.match(/^(.{2,220}?):\s*(.*)$/);
    if (field) {
      current = (bookingField.test(field[1]) || setup.test(field[1])) && !privateField.test(field[1]) ? { label: field[1], lines: field[2] ? [field[2]] : [] } : null;
      if (current) groups.push(current);
    } else if (current && !/form$|^\d{1,2}[:/]\d{2}/i.test(line)) current.lines.push(line);
  }
  return groups.map(group => group.heading ?? `${group.label}:\n${group.lines.join('\n') || 'Not provided'}`).join('\n\n').slice(0, 8000);
}

// Acuity can put answers on the same line as a label or on the next line.
// Only intake fields travel to the assigned team's booking details.
export function photoshootDetails(description) {
  const lines = calendarDescriptionText(description).split(/\r?\n/);
  const questions = [];
  const metadata = /^(?:calendar|name|phone|email|price|paid online|amount paid|balance due|booking id)\s*:/i;
  const privateField = /\b(?:password|token|certificate|signature|credit card|payment|billing|agree|agreement|waiver|terms|polic(?:y|ies)|cancel(?:lation)?|reschedul\w*|(?:change|edit|manage|view) (?:this |your )?(?:appointment|booking)|booking link|acuityid)\b/i;
  const topic = /\b(?:locations?|shoot|school|graduat\w*|looks?|outfits?|backdrops?|guests?|people|props?|deadline|inspirations?|poses?|mood[ -]?board|instagram|consult\w*|requests?|equipment|notes?)\b/i;
  let current = null;
  let form = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || /^[-=_]{3,}$/.test(line)) continue;
    if (/^.{0,100}\bform:?$/i.test(line)) {
      current = null;
      form = privateField.test(line) ? "private" : "intake";
      continue;
    }
    if (form === "private" || metadata.test(line) || privateField.test(line)) { current = null; continue; }
    const field = line.match(/^(?!\d{1,2}:)([^:]{2,300}?):(?!\/\/)\s*(.*)$/);
    const label = field ? field[1].trim() : line;
    const prompt = /\?(?:\s*\(.*\))?$/.test(label) || /^(?:\d+[.)]\s*)?(?:upload|select|choose|please (?:list|enter|provide|describe))\b/i.test(label);
    if (field || prompt) {
      current = null;
      if (!(prompt || (field && (form === "intake" || topic.test(label))))) continue;
      current = { label, lines: [] };
      questions.push(current);
    }
    if (!current) continue;
    const answer = field || prompt ? field?.[2]?.trim() : line;
    if (!answer) continue;
    if (/https?:\/\//i.test(answer)) {
      // Reference fields may contain private Acuity management or file links.
      if (/upload|inspiration|mood[ -]?board|instagram|reference/i.test(current.label)) {
        const clientLink = /^https:\/\/(?:www\.)?(?:instagram\.com|pinterest\.com|pin\.it|drive\.google\.com)\/[^\s]+$/i;
        current.lines.push(clientLink.test(answer) ? answer : 'Reference provided in Acuity');
      }
      continue;
    }
    if (!current.lines.length && /^\(.+\)$/.test(answer)) current.label += ' ' + answer;
    else current.lines.push(answer);
  }
  return questions.map(({ label, lines }) => `${label}:\n${lines.join('\n') || 'Not provided'}`).join('\n\n').slice(0, 8000);
}
