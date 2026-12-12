export { readImage, protect, unprotect, makePDF };
const enc = new TextEncoder();
async function draftKey(password, salt) {
  if (password.length < 12) throw Error('Use a passphrase of at least 12 characters.');
  const seed = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    seed,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}
const mode = (iv, id) => ({ name: 'AES-GCM', iv, additionalData: enc.encode('pw-recovery-draft-v1/' + id) });
async function protect(text, password, id) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt(mode(iv, id), await draftKey(password, salt), enc.encode(text));
  return JSON.stringify({ salt: [...salt], iv: [...iv], body: [...new Uint8Array(body)] });
}
async function unprotect(blob, password, id) {
  try {
    const { salt, iv, body } = JSON.parse(blob);
    const data = await crypto.subtle.decrypt(
      mode(new Uint8Array(iv), id),
      await draftKey(password, new Uint8Array(salt)),
      new Uint8Array(body)
    );
    return new TextDecoder().decode(data);
  } catch {
    throw Error('Could not unlock this draft. Check your passphrase.');
  }
}
const engine = [
  [
    'tesseract.js@6.0.1/dist/tesseract.esm.min.js',
    'da6267cfe5036ae718a59eece3b5744a4655b0b8faa9f16259362b783d74c9bb'
  ],
  [
    'tesseract.js@6.0.1/dist/worker.min.js',
    '38645599043239c0eb6db08a6504a92dcdc292200535f3e9339cd77c4443b842'
  ],
  [
    'tesseract.js-core@6.1.2/tesseract-core-lstm.wasm.js',
    '775a35df6f2ae100e02609443e6bd5cafcd07983dd6175454ca4a432a7730687'
  ],
  [
    '@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz',
    '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91'
  ]
];
async function loadEngine([path, hash]) {
  const url = 'https://cdn.jsdelivr.net/npm/' + path;
  const store = await caches.open('pw-recognition-1').catch(() => null);
  const result =
    (await store?.match(url)) ||
    (await fetch(url, {
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(30000)
    }));
  const bytes = await result.arrayBuffer();
  const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('');
  if (
    sum !== hash &&
    !(path.endsWith('.gz') && sum === '5dc5d8d640a212c9d6184921ba103b186f50e0fed9ee716c53e6b312b400d747')
  )
    throw Error('Recognition download did not pass verification.');
  await store?.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}
async function readImage(file) {
  if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 12000000)
    throw Error('Choose a PNG, JPEG or WebP screenshot under 12 MB.');
  if (globalThis.TextDetector) {
    try {
      const bitmap = await createImageBitmap(file);
      const found = await new TextDetector().detect(bitmap);
      bitmap.close();
      if (found.length) return found.map((x) => x.rawValue).join('\n');
    } catch {}
  }
  let worker;
  const links = [];
  const script = (bytes) => {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));
    links.push(url);
    return url;
  };
  try {
    const [esm, client, wasm, lang] = await Promise.all(engine.map(loadEngine));
    const { default: T } = await import(script(esm));
    const timeout = new Promise((_, reject) => setTimeout(() => reject(Error('Timed out')), 60000));
    const data = await Promise.race([
      timeout,
      (async () => {
        worker = await T.createWorker([{ code: 'eng', data: new Uint8Array(lang) }], 1, {
          // Tesseract 6 needs the language bytes for loading, then the ISO code for initialization.
          workerPath: script(
            "self.addEventListener('message',event=>{if(event.data.action==='initialize')event.data.payload.langs='eng'});importScripts(" +
              JSON.stringify(script(client)) +
              ');'
          ),
          corePath: script(wasm) + '#.js',
          workerBlobURL: false,
          cacheMethod: 'none',
          errorHandler: () => {}
        });
        return (await worker.recognize(file)).data.text;
      })()
    ]);
    return data;
  } catch {
    throw Error('Recognition is unavailable. Try a cropped image, or copy the text into the box.');
  } finally {
    await worker?.terminate();
    links.forEach((x) => URL.revokeObjectURL(x));
  }
}
// Vector text and rules. All offsets and lengths refer to the ASCII byte stream.
function makePDF(title, source, subtitle, pairs, notes) {
  const ascii = (s) =>
    String(s)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7e]/g, ' ')
      .replace(/[()\\]/g, '\\$&');
  const ink = '.08 .10 .08',
    paper = '.97 .96 .91',
    salmon = '.99 .53 .43',
    green = '.21 .31 .19';
  let stream = '';
  const rect = (x, y, w, h, color) => (stream += `${color} rg ${x} ${y} ${w} ${h} re f\n`);
  const line = (x, y, size, text, color = ink, bold = false) =>
    (stream += `BT /${bold ? 'B' : 'R'} ${size} Tf ${color} rg ${x} ${y} Td (${ascii(text)}) Tj ET\n`);
  rect(0, 0, 612, 792, paper);
  rect(0, 626, 612, 166, ink);
  rect(42, 742, 13, 13, salmon);
  line(65, 743, 14, 'PIMENTO WORKS    /    RECOVERY', paper, true);
  line(42, 686, 31, title, paper, true);
  line(42, 651, 12, source, salmon, true);
  line(42, 593, 12, subtitle, green, true);
  pairs.slice(0, 10).forEach(([label, value], i) => {
    const y = 549 - i * 38;
    line(42, y, 13, label);
    line(409, y, 14, value, green, true);
    rect(42, y - 13, 525, 0.6, '.76 .78 .73');
  });
  notes.slice(0, 4).forEach((n, i) => line(42, 159 - i * 18, 10, n, green));
  rect(42, 67, 525, 1, ink);
  line(42, 42, 10, 'PRIVATE    /    SUMMARY ONLY', ink, true);
  line(438, 42, 10, 'PIMENTOWORKS.COM', green, true);
  const items = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /R 4 0 R /B 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`
  ];
  let out = '%PDF-1.4\n',
    xref = 'xref\n0 7\n0000000000 65535 f \n';
  items.forEach((item, i) => {
    xref += String(out.length).padStart(10, '0') + ' 00000 n \n';
    out += `${i + 1} 0 obj\n${item}\nendobj\n`;
  });
  return new Blob([out + xref + `trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${out.length}\n%%EOF\n`], {
    type: 'application/pdf'
  });
}
