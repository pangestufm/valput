// Membuat ulang gambar dan PDF panduan: node docs/panduan/build.cjs
// Butuh Chrome terpasang, Playwright, dan .qa/xlsx.cjs (lihat tests/README.md). Semua data di gambar adalah data uji.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), os = require('node:os');
const { execFileSync } = require('node:child_process');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('C:/Users/Ando/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }

const root = path.resolve(__dirname, '../..');
const img = path.join(__dirname, 'img');
const output = path.join(root, 'downloads', 'Panduan-C3-dan-Validator-Caput.pdf');
const extensionZip = path.join(root, 'downloads', 'C3-Persetujuan-Caput-v0.1.4.zip');
const XLSX = require(path.join(root, '.qa/xlsx.cjs'));

function fixture() {
    const first = ['NO', 'Kode Satker', 'Nama Satker', 'Kode Eselon 1', 'Periode', 'Program', 'Kegiatan', 'KRO/RO', 'Uraian RO', 'Belanja Data OMSPAN', null, null, 'Keluaran Data SAKTI'];
    first[20] = 'GAP'; first[21] = 'Kode Ket';
    const second = Array(22).fill(null);
    ['Pagu', 'Realisasi*', '%', 'Target', 'Satuan', 'Bulan Ini'].forEach((v, i) => second[9 + i] = v);
    second[17] = 'S.d Bulan Ini';
    const third = Array(22).fill(null);
    ['RVRO', 'TPCRO (%)', 'PCRO (%)', 'RVRO', 'TPCRO (%)', 'PCRO (%)'].forEach((v, i) => third[14 + i] = v);
    const rows = [
        ['1', '000001', 'SATKER CONTOH SATU', '00000', '10', 'AA', '0001', 'UJI001', 'Output Uji 1', 1000000, 687729, 68.77, '10', 'Orang', '0', '8.37', '10.13', '0', '58.35', '68.77', '0', '00'],
        ['2', '000001', 'SATKER CONTOH SATU', '00000', '10', 'BB', '0002', 'UJI002', 'Output Uji 2', 2500000, 1000000, 40, '4', 'Layanan', '0', '5', '2', '1', '50', '30', '0', '99'],
        ['3', '000002', 'SATKER CONTOH DUA', '00000', '10', 'CC', '0003', 'UJI003', 'Output Uji 3', 500000, 450000, 90, '5', 'Dokumen', '1', '20', '20', '5', '90', '95', '0', '01']
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Detail Kertas Kerja Capaian RO'], [], first, second, third, ...rows]), 'Data');
    return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
function serve(dir) {
    const server = http.createServer((req, res) => {
        const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        const target = path.resolve(dir, '.' + (name === '/' ? '/index.html' : name));
        if (!target.startsWith(dir) || !fs.existsSync(target) || !fs.statSync(target).isFile()) { res.writeHead(404); return res.end(); }
        res.setHeader('Content-Type', types[path.extname(target)] || 'application/octet-stream');
        res.end(fs.readFileSync(target));
    });
    return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function shootC3(browser, url) {
    // 1480px: tabel hasil muat penuh tanpa scroll samping.
    const ctx = await browser.newContext({ viewport: { width: 1480, height: 820 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    await ctx.route(/umami\.is/, r => r.abort());
    await ctx.route('https://cdnjs.cloudflare.com/ajax/libs/xlsx/**', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(root, '.qa/xlsx.cjs'), 'utf8') }));
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(img, 'c3-landing.png') });

    // Koordinat dokumen (bukan layar), karena potongan diambil dari halaman penuh.
    const clipBetween = (top, bottom, pad = 16) => page.evaluate(([top, bottom, pad]) => {
        const r = sel => { const b = document.querySelector(sel).getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height }; };
        const a = r(top), b = r(bottom), c = r('.container');
        return { x: c.x, y: a.y - pad, width: c.w, height: b.y + b.h - a.y + pad * 2 };
    }, [top, bottom, pad]);
    await page.setInputFiles('#excelFileInput', { name: 'kertas-kerja-contoh.xlsx', mimeType: 'application/octet-stream', buffer: fixture() });
    await page.evaluate(() => document.getElementById('aplikasi').scrollIntoView());
    await page.screenshot({ path: path.join(img, 'c3-unggah.png'), clip: await clipBetween('.header', '.upload-section'), fullPage: true });

    await page.click('#processButton');
    await page.waitForFunction(() => document.getElementById('summaryGrid').style.display === 'grid');
    await page.waitForTimeout(800);
    // Gambar hasil: ringkasan dan tabel saja; bagian pesan difoto terpisah.
    await page.addStyleTag({ content: '#recap-section, #exportActions { display: none !important; }' });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(img, 'c3-hasil.png'), clip: await clipBetween('#summaryGrid', '#result-container'), fullPage: true });
    await page.addStyleTag({ content: '#recap-section { display: block !important; } #exportActions:not([hidden]) { display: flex !important; } #recap-list .recap-card + .recap-card { display: none; }' });
    // Animasi muncul punya jeda; tunggu sampai bagian pesan dan tombol ekspor tampil penuh.
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(img, 'c3-pesan.png'), clip: await clipBetween('#recap-section', '#exportActions'), fullPage: true });

    await page.evaluate(() => { document.querySelector('.extension-picker').open = true; });
    await page.locator('.extension-picker').screenshot({ path: path.join(img, 'c3-unduh-ekstensi.png') });
    await ctx.close();
}

async function shootPopup(browser) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c3-popup-'));
    // tar bawaan Windows membaca ZIP; tar Git Bash menganggap 'C:' sebagai host jarak jauh.
    const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\Windows', 'System32', 'tar.exe') : 'tar';
    execFileSync(tar, ['-xf', extensionZip, '-C', dir]);
    // Panel dirender dari popup.html asli tanpa skrip (API ekstensi tidak ada di luar browser), lalu diisi angka contoh.
    const html = fs.readFileSync(path.join(dir, 'popup.html'), 'utf8').replace(/<script\b[^>]*><\/script>/g, '');
    fs.writeFileSync(path.join(dir, 'panduan-popup.html'), html);
    const server = await serve(dir);
    const ctx = await browser.newContext({ viewport: { width: 440, height: 700 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const states = {
        validasi: { total: 36, pending: 2, approved: 34, labels: ['Total baris', 'Menunggu / X', 'Disetujui'],
            progress: 'Cek tanpa kirim: 36 baris; 2 X; 34 sudah disetujui. Tidak ada persetujuan dikirim.',
            start: 'Setujui seluruh baris X', decision: 'Saya menyetujui seluruh baris X pada cakupan ini.' },
        konfirmasi: { total: 36, pending: 5, approved: 31, labels: ['Total baris', 'Belum konfirmasi', 'Terkonfirmasi'],
            progress: 'Cek tanpa kirim: 36 baris; 5 belum terkonfirmasi; 31 sudah terkonfirmasi. Tidak ada konfirmasi dikirim.',
            start: 'Konfirmasi - Setuju', decision: 'Saya setujui konfirmasi dengan catatan “sesuai”.' }
    };
    for (const [mode, s] of Object.entries(states)) {
        await page.goto(`http://127.0.0.1:${server.address().port}/panduan-popup.html`, { waitUntil: 'load' });
        await page.evaluate(([mode, s]) => {
            const $ = id => document.getElementById(id);
            $('modeValidation').setAttribute('aria-pressed', String(mode === 'validasi'));
            $('modeConfirmation').setAttribute('aria-pressed', String(mode === 'konfirmasi'));
            $('scopeSatker').textContent = '000001 · SATKER CONTOH';
            $('scopePeriod').textContent = 'Oktober';
            $('scopeYear').textContent = '2026';
            $('phaseLabel').textContent = 'Sudah dicek'; $('phaseLabel').dataset.state = 'preview';
            [['countTotalLabel', 0], ['countPendingLabel', 1], ['countApprovedLabel', 2]].forEach(([id, i]) => { $(id).textContent = s.labels[i]; });
            $('totalCount').textContent = s.total; $('pendingCount').textContent = s.pending; $('approvedCount').textContent = s.approved;
            $('progress').textContent = s.progress;
            $('start').textContent = s.start; $('decisionText').textContent = s.decision;
            $('confirmed').checked = true; $('start').disabled = false; $('check').disabled = false;
        }, [mode, s]);
        await page.locator('main').screenshot({ path: path.join(img, `ekstensi-${mode}.png`) });
    }
    await ctx.close();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
}

(async () => {
    fs.mkdirSync(img, { recursive: true });
    const server = await serve(root);
    const url = `http://127.0.0.1:${server.address().port}/`;
    const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    try {
        await shootC3(browser, url);
        await shootPopup(browser);
        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        await page.goto(url + 'docs/panduan/panduan.html', { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.pdf({
            path: output, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
            headerTemplate: '<span></span>',
            footerTemplate: '<div style="width:100%;font-size:8px;color:#4f5866;padding:0 16mm;display:flex;justify-content:space-between"><span>Panduan C3 dan Validator Caput</span><span>Halaman <span class="pageNumber"></span> dari <span class="totalPages"></span></span></div>'
        });
        await ctx.close();
        console.log('PDF:', path.relative(root, output), fs.statSync(output).size, 'byte');
    } finally {
        await browser.close();
        server.close();
    }
})().catch(e => { console.error(e); process.exitCode = 1; });
