// Prova di «Interrogami»: linguaggio parlato, scelta di chi interroga (compagno / professore all'orale),
// pulsanti sempre visibili durante la conversazione, scelta ricordata.
const { chromium } = require('playwright');
const serve = require('./_server.cjs');
(async () => {
  const srv = serve(process.argv[2] || '.', 8783);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ok = (c, l) => { console.log(`${c ? '✓' : '✗'} ${l}`); if (!c) process.exitCode = 1; };
  const bodies = [];
  await page.route('https://generativelanguage.googleapis.com/**', (route) => {
    bodies.push(JSON.parse(route.request().postData()));
    return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Allora, mi spieghi come funziona il ciclo idrologico?' }] } }] })}\n\n` });
  });
  await page.addInitScript(() => localStorage.setItem('compagno.settings', localStorage.getItem('compagno.settings') || JSON.stringify({ onboarded: true, annotate: false, key: 'TEST', mute: true })));
  await page.goto('http://localhost:8783/');
  await page.click('button[data-mode="interrogami"]');
  const chips = await page.$$eval('.examiner-pick button', (b) => b.map((x) => `${x.textContent}:${x.getAttribute('aria-checked')}`));
  ok(chips.join(',') === 'Compagno di corso:true,Professore:false', `scelta di chi interroga: ${chips.join(', ')}`);
  await page.fill('#text-input', 'sono pronto');
  await page.press('#text-input', 'Enter');
  await page.waitForSelector('.bubble.bot >> text=mi spieghi');
  let sys = bodies[bodies.length - 1].systemInstruction.parts[0].text;
  ok(sys.includes('COLLOQUIALE') && sys.includes('Allora, mi spieghi come funziona') && sys.includes('COMPAGNO DI CORSO'), 'istruzioni: linguaggio parlato e compagno di corso');
  ok(await page.isVisible('.examiner-pick') && !(await page.isVisible('.mode-text')), 'durante la conversazione i pulsanti restano, il testo d\'aiuto si nasconde');
  await page.click('.examiner-pick button:has-text("Professore")');
  ok((await page.getAttribute('.examiner-pick button:has-text("Professore")', 'aria-checked')) === 'true', 'scelto il professore');
  await page.fill('#text-input', 'il ciclo parte dall\'evaporazione');
  await page.press('#text-input', 'Enter');
  await page.waitForFunction(() => document.querySelectorAll('.bubble.bot').length >= 2);
  sys = bodies[bodies.length - 1].systemInstruction.parts[0].text;
  ok(sys.includes('PROFESSORE') && sys.includes('esame orale') && sys.includes('trentesimi') && !sys.includes('COMPAGNO DI CORSO che lo interroga'), 'istruzioni: professore all\'orale con voto in trentesimi');
  await page.screenshot({ path: `${process.argv[3] || '.'}/interrogami.png` });
  await page.reload();
  await page.click('button[data-mode="interrogami"]');
  ok((await page.getAttribute('.examiner-pick button:has-text("Professore")', 'aria-checked')) === 'true', 'scelta ricordata dopo la ricarica');
  await page.click('button[data-mode="racconto"]');
  ok(!(await page.isVisible('.examiner-pick')), 'nelle altre modalità i pulsanti non compaiono');
  await page.fill('#text-input', 'prova');
  await page.press('#text-input', 'Enter');
  await page.waitForTimeout(400);
  ok(!bodies[bodies.length - 1].systemInstruction.parts[0].text.includes('CHI INTERROGA'), 'il ruolo di chi interroga vale solo in Interrogami');
  console.log('errori pagina:', errors.length ? errors : 'nessuno');
  if (errors.length) process.exitCode = 1;
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
