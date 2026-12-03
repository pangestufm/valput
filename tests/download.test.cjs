const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const file='C3-Persetujuan-Caput-v0.1.4.zip';

test('satu tombol footer membuka dua pilihan unduhan native Chrome dan Firefox',()=>{
    const summaries=[...html.matchAll(/<summary\b[^>]*id="kppnExtensionDownload"[^>]*>[\s\S]*?<\/summary>/g)];
    assert.equal(summaries.length,1,'Tombol pilihan harus tersedia tepat satu kali');
    assert.match(summaries[0][0],/Khusus KPPN - Validator Caput/);
    assert.match(summaries[0][0],/aria-describedby="extensionDownloadNote"/);
    const picker=html.match(/<details\b[^>]*class="extension-picker"[^>]*>([\s\S]*?)<\/details>/)?.[0];
    assert.ok(picker);assert.equal(/<details[^>]*\bopen\b/.test(picker),false);
    for(const [id,name] of [['kppnChromeDownload',file],['kppnFirefoxDownload','C3-Persetujuan-Caput-Firefox-v0.1.4.zip']]){
        const anchor=picker.match(new RegExp(`<a\\b[^>]*id="${id}"[^>]*>[\\s\\S]*?<\\/a>`))?.[0];
        assert.ok(anchor);assert.ok(anchor.includes(`href="downloads/${name}"`));assert.ok(anchor.includes(`download="${name}"`));
    }
    assert.match(picker,/sementara/i);assert.match(picker,/about:debugging/);
    assert.match(html,/<footer\b[^>]*>[\s\S]*?id="kppnExtensionDownload"[\s\S]*?<\/footer>/);
});

test('target unduhan adalah ZIP nyata dengan ukuran wajar, bukan halaman fallback',()=>{
    const data=fs.readFileSync(path.join(root,'downloads',file));
    assert.equal(data.readUInt32LE(0),0x04034b50);
    assert.ok(data.length>10000&&data.length<100000,'Paket hanya berisi runtime dan README');
});

test('paket Firefox adalah ZIP terpisah, bukan salinan paket Chrome',()=>{
    const data=fs.readFileSync(path.join(root,'downloads','C3-Persetujuan-Caput-Firefox-v0.1.4.zip'));
    assert.equal(data.readUInt32LE(0),0x04034b50);assert.ok(data.length>10000&&data.length<100000);
    assert.notDeepEqual(data,fs.readFileSync(path.join(root,'downloads',file)));
});

test('pilihan browser rapi dengan metadata setara dan petunjuk Firefox dilipat tanpa menyembunyikan batasan',()=>{
    assert.equal([...html.matchAll(/class="browser-details"/g)].length,2);
    assert.equal([...html.matchAll(/<small>ZIP · v0\.1\.4<\/small>/g)].length,2);
    assert.match(html,/id="firefoxCompatibilityNote"[^>]*>[^<]*sementara[^<]*ditutup/i);
    const help=html.match(/<details class="firefox-help">([\s\S]*?)<\/details>/)?.[0];
    assert.ok(help);assert.match(help,/<summary>Cara pasang Firefox<\/summary>/);
    assert.match(help,/<ol[\s>]/);assert.match(help,/Belum ditandatangani Mozilla/);
    assert.match(html,/id="kppnFirefoxDownload"[^>]*aria-describedby="firefoxCompatibilityNote"/);
});

test('tombol panduan di footer mengunduh PDF panduan yang nyata', () => {
    const guide = 'Panduan-C3-dan-Validator-Caput.pdf';
    const anchor = html.match(/<a\b[^>]*id="guideDownload"[^>]*>[\s\S]*?<\/a>/)?.[0];
    assert.ok(anchor, 'Tombol panduan harus ada');
    assert.ok(anchor.includes(`href="downloads/${guide}"`)); assert.ok(anchor.includes(`download="${guide}"`));
    assert.match(anchor, /Panduan/);
    assert.match(html, /<footer\b[^>]*>[\s\S]*?id="guideDownload"[\s\S]*?id="kppnExtensionDownload"[\s\S]*?<\/footer>/);
    const data = fs.readFileSync(path.join(root, 'downloads', guide));
    assert.equal(data.subarray(0, 5).toString('latin1'), '%PDF-');
    assert.ok(data.length > 50000 && data.length < 5000000, 'Ukuran PDF wajar');
});
