// Annotates an evidence screenshot the way Standing Rules #13 asks: a green
// (pass) or red (fail) border around the image, and a caption bar drawn INSIDE
// the image — verdict + date, the page URL, and the measured viewport — so
// nothing needs to sit as separate text underneath it in the Jira comment.
//
// The caption states only what can be known from the image and the check
// itself (the width is measured from the pixels, never taken from a device
// label). Never throws: if annotation fails the caller gets the original image
// back, flagged, so evidence is never lost to a drawing problem.
import sharp from 'sharp';

export interface EvidenceCaption {
  verdict: 'pass' | 'fail';
  // What the frame shows, e.g. "QA site" or "Live site, frame 2 of 4".
  label?: string;
  url?: string;
  geo?: string;
  platform?: string;
  // Optional box around the area the finding is about, as fractions (0-1) of the
  // image: x/y = top-left corner, width/height = size. Drawn in the verdict colour.
  box?: { x: number; y: number; width: number; height: number } | null;
  // dd/mm/yyyy
  date: string;
}

const PASS_COLOUR = '#16a34a';
const FAIL_COLOUR = '#dc2626';
const MAX_URL_LINES = 3;

const escapeXml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Breaks a long string (URLs have no spaces) into lines of at most `max` chars.
function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  for (let i = 0; i < text.length; i += max) lines.push(text.slice(i, i + max));
  if (lines.length > MAX_URL_LINES) {
    const kept = lines.slice(0, MAX_URL_LINES);
    kept[MAX_URL_LINES - 1] = `${kept[MAX_URL_LINES - 1].slice(0, Math.max(0, max - 3))}...`;
    return kept;
  }
  return lines;
}

// A phone screenshot taken at a pixel ratio above 1 (Pixel 5 is 2.75) is that many
// times wider than the page the phone really shows, so the caption's measured
// width would read 1081px for a 393px view. Shrinking by the pixel ratio puts it
// back in page pixels. Never throws: the original comes back if it can't be done.
export async function toPagePixels(input: Buffer, pixelRatio: number): Promise<Buffer> {
  if (!(pixelRatio > 1)) return input;
  try {
    const meta = await sharp(input).metadata();
    if (!meta.width || meta.width < 2) return input;
    return await sharp(input).resize({ width: Math.max(1, Math.round(meta.width / pixelRatio)) }).png().toBuffer();
  } catch {
    return input;
  }
}

// A normalised box turned into pixels inside the image, or null when it is
// missing, not numbers, or too small/odd to be a real area (no box beats a wrong one).
export function boxRect(box: EvidenceCaption['box'], width: number, height: number): { left: number; top: number; width: number; height: number } | null {
  if (!box) return null;
  const { x, y, width: w, height: h } = box;
  if (![x, y, w, h].every(n => Number.isFinite(n)) || w <= 0.01 || h <= 0.01) return null;
  const left = Math.max(0, Math.min(width - 1, Math.round(x * width)));
  const top = Math.max(0, Math.min(height - 1, Math.round(y * height)));
  const right = Math.max(left + 1, Math.min(width, Math.round((x + w) * width)));
  const bottom = Math.max(top + 1, Math.min(height, Math.round((y + h) * height)));
  return { left, top, width: right - left, height: bottom - top };
}

export const todayDdMmYyyy = (): string =>
  new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });

export async function annotateEvidence(input: Buffer, caption: EvidenceCaption): Promise<{ buffer: Buffer; error: string | null }> {
  try {
    const meta = await sharp(input).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (width < 2 || height < 2) return { buffer: input, error: 'image has no readable size' };

    const colour = caption.verdict === 'pass' ? PASS_COLOUR : FAIL_COLOUR;
    const border = Math.max(6, Math.round(width * 0.005));
    const outerW = width + border * 2;

    // Font scales with the image so the caption stays legible when the image is
    // shrunk to fit a Jira comment, but never gets tiny or enormous.
    const fontSize = Math.min(34, Math.max(16, Math.round(outerW / 55)));
    const lineHeight = Math.round(fontSize * 1.4);
    const pad = Math.round(fontSize * 0.7);
    const charsPerLine = Math.max(20, Math.floor((outerW - pad * 2) / (fontSize * 0.58)));

    const verdictWord = caption.verdict === 'pass' ? 'PASS' : 'FAIL';
    const lines: Array<{ text: string; bold?: boolean }> = [
      { text: `${verdictWord} - ${caption.date}${caption.label ? ` - ${caption.label}` : ''}`, bold: true },
    ];
    if (caption.url) for (const l of wrap(`URL: ${caption.url}`, charsPerLine)) lines.push({ text: l });
    const facts = [
      `Viewport: ${width}px wide (measured)`,
      caption.platform ? `Platform: ${caption.platform}` : '',
      caption.geo ? `GEO: ${caption.geo}` : '',
    ].filter(Boolean);
    // One line when it fits; on a narrow (phone) image each fact gets its own
    // line so nothing is cut off the end (Standing Rules #13, 1a).
    const factsLine = facts.join('  |  ');
    if (factsLine.length <= charsPerLine) lines.push({ text: factsLine });
    else for (const f of facts) for (const l of wrap(f, charsPerLine)) lines.push({ text: l });

    const barHeight = pad * 2 + lines.length * lineHeight;
    const outerH = height + border * 2 + barHeight;

    const textSvg = lines.map((l, i) =>
      `<text x="${pad}" y="${pad + (i + 1) * lineHeight - Math.round(lineHeight * 0.3)}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="${l.bold ? 700 : 400}" fill="#ffffff">${escapeXml(l.text)}</text>`,
    ).join('');
    const barSvg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${outerW}" height="${barHeight}"><rect width="${outerW}" height="${barHeight}" fill="${colour}"/>${textSvg}</svg>`,
    );

    const layers: Array<{ input: Buffer; left: number; top: number }> = [{ input, left: border, top: border }];
    const frame = boxRect(caption.box, width, height);
    if (frame) {
      const stroke = Math.max(4, Math.round(width * 0.004));
      layers.push({
        input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect x="${frame.left + stroke / 2}" y="${frame.top + stroke / 2}" width="${Math.max(1, frame.width - stroke)}" height="${Math.max(1, frame.height - stroke)}" fill="none" stroke="${colour}" stroke-width="${stroke}"/></svg>`),
        left: border, top: border,
      });
    }
    const buffer = await sharp({ create: { width: outerW, height: outerH, channels: 3, background: colour } })
      .composite([
        ...layers,
        { input: barSvg, left: 0, top: height + border * 2 },
      ])
      .png()
      .toBuffer();
    return { buffer, error: null };
  } catch (e) {
    return { buffer: input, error: e instanceof Error ? e.message : String(e) };
  }
}
