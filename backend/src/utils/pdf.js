/**
 * Minimal, zero-dependency valid PDF 1.4 text-report builder.
 * Wraps long ASCII lines cleanly across multi-page A4/Letter text streams
 * so exported reports open in every browser, Acrobat, and Preview viewer.
 */

function toAsciiSafe(text) {
  return String(text ?? '')
    .replace(/[\r\t]+/g, ' ')
    .replace(/[—–]/g, '-')
    .replace(/[·•]/g, '*')
    .replace(/[^\x20-\x7E\n]/g, ' ');
}

function escapePdfString(str) {
  return str.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapLine(text, maxChars = 88) {
  const safe = toAsciiSafe(text).trimEnd();
  if (!safe) return [''];
  const words = safe.split(/\s+/);
  const out = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
      if (word.length > maxChars) {
        let rest = word.slice(maxChars);
        while (rest.length > maxChars) {
          out.push(current);
          current = rest.slice(0, maxChars);
          rest = rest.slice(maxChars);
        }
        if (rest) {
          out.push(current);
          current = rest;
        }
      }
      continue;
    }
    if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      out.push(current);
      current = word;
    }
  }
  if (current) out.push(current);
  return out;
}

/**
 * Generates a valid multi-page PDF Buffer from structured sections.
 * @param {object} docSpec
 * @param {string} docSpec.title
 * @param {string} [docSpec.subtitle]
 * @param {Array<{ heading: string, lines: string[] }>} docSpec.sections
 * @returns {Buffer}
 */
export function buildTextReportPdf({ title, subtitle = '', sections = [] }) {
  const rawLines = [];
  rawLines.push({ text: toAsciiSafe(title), bold: true, size: 15 });
  if (subtitle) {
    rawLines.push({ text: toAsciiSafe(subtitle), bold: false, size: 10 });
  }
  rawLines.push({ text: '', bold: false, size: 10 });

  for (const section of sections) {
    rawLines.push({ text: toAsciiSafe(section.heading), bold: true, size: 12 });
    for (const entry of section.lines || []) {
      const wrapped = wrapLine(entry, 90);
      for (const w of wrapped) {
        rawLines.push({ text: w, bold: false, size: 9.5 });
      }
    }
    rawLines.push({ text: '', bold: false, size: 9.5 });
  }

  // Paginate lines (52 visual lines per Letter page 612x792)
  const linesPerPage = 52;
  const pages = [];
  for (let i = 0; i < rawLines.length; i += linesPerPage) {
    pages.push(rawLines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) {
    pages.push([{ text: toAsciiSafe(title || 'PlacePilot AI Report'), bold: true, size: 14 }]);
  }

  // Build PDF object table:
  // 1 = Catalog, 2 = Pages, 3 = F1 (Helvetica), 4 = F2 (Helvetica-Bold)
  // Then for each page i: (5 + i*2) = Page obj, (6 + i*2) = Content stream
  const objects = new Array(4 + pages.length * 2 + 1).fill('');
  const pageIds = [];

  for (let p = 0; p < pages.length; p += 1) {
    const pageObjId = 5 + p * 2;
    const contentObjId = 6 + p * 2;
    pageIds.push(pageObjId);

    const streamOps = ['BT'];
    let y = 746;
    for (const line of pages[p]) {
      const font = line.bold ? '/F2' : '/F1';
      streamOps.push(`${font} ${line.size} Tf`);
      streamOps.push(`1 0 0 1 46 ${y} Tm`);
      streamOps.push(`(${escapePdfString(line.text)}) Tj`);
      y -= line.size >= 14 ? 19 : line.size >= 12 ? 16 : 13;
    }
    streamOps.push('BT /F1 8 Tf 1 0 0 1 46 28 Tm (PlacePilot AI - Smart DSA Preparation Report - Page ' + (p + 1) + ' of ' + pages.length + ') Tj ET');
    streamOps.splice(streamOps.length - 1, 0, 'ET');
    const stream = streamOps.join('\n');

    objects[pageObjId] =
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`;
    objects[contentObjId] =
      `${contentObjId} 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`;
  }

  objects[1] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>\nendobj\n`;
  objects[3] = `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`;
  objects[4] = `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`;

  const chunks = ['%PDF-1.4\n'];
  const offsets = [0];
  let cursor = Buffer.byteLength(chunks[0], 'utf8');

  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = cursor;
    chunks.push(objects[id]);
    cursor += Buffer.byteLength(objects[id], 'utf8');
  }

  const xrefOffset = cursor;
  const xrefLines = [`xref\n0 ${objects.length}\n0000000000 65535 f \n`];
  for (let id = 1; id < objects.length; id += 1) {
    xrefLines.push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(chunks.join('') + xrefLines.join('') + trailer, 'utf8');
}
