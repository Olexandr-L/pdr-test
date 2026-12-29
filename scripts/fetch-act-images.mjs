/**
 * Downloads pictures of road signs and markings from Wikimedia Commons to src/assets/acts/images
 * and describes them (size, author, licence) in scripts/act-images.json, which build-acts.mjs reads.
 *
 *   node scripts/fetch-act-images.mjs            downloads what is missing
 *   node scripts/fetch-act-images.mjs --refresh  downloads everything again
 *
 * Needs src/assets/acts/pdr.json: the numbers are taken from the text.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { leadingNumbers, sectionBlocks, SIGN_VARIANTS } from './act-numbers.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const imagesDir = join(root, 'src/assets/acts/images');
const manifestPath = join(root, 'scripts/act-images.json');
const PAUSE_MS = 10_000;

/** The drawing did not change in 2021, but the file is named after the old standard. */
const OLD_NAMES = { '1.6': '1.6 (1991–2021)', '1.7': '1.7 (1991–2021)' };

async function get(url) {
    for (let attempt = 0; attempt < 10; attempt++) {
        const response = await fetch(url, { headers: { 'User-Agent': 'RoadSignsFetcher/1.0 (one-off educational use)' } });
        if (response.ok) {
            return response;
        }
        if (response.status !== 429 && response.status < 500) {
            throw new Error(`HTTP ${response.status}: ${url}`);
        }
        const seconds = Math.max(Number(response.headers.get('retry-after')) || 0, 20) + attempt;
        console.log(`HTTP ${response.status}, waiting ${seconds} s`);
        await sleep(seconds * 1000);
    }
    throw new Error(`No answer: ${url}`);
}

async function getInfo(titles) {
    const found = new Map();
    for (let index = 0; index < titles.length; index += 50) {
        const query = new URLSearchParams({
            action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo',
            iiprop: 'url|size|extmetadata', iiextmetadatafilter: 'LicenseShortName|Artist',
            titles: titles.slice(index, index + 50).map((title) => `File:${title}`).join('|'),
        });
        const { query: result, error } = await (await get(`https://commons.wikimedia.org/w/api.php?${query}`)).json();
        if (error) {
            throw new Error(error.info);
        }
        for (const { title, imageinfo } of result.pages) {
            if (imageinfo) {
                found.set(title.replace('File:', ''), imageinfo[0]);
            }
        }
        await sleep(PAUSE_MS);
    }
    return found;
}

const { blocks } = JSON.parse(readFileSync(join(root, 'src/assets/acts/pdr.json'), 'utf8'));
const numbersOf = (title) => [...new Set(sectionBlocks(blocks, title).flatMap(({ text }) => leadingNumbers(text)))];

/** Where to save → possible names on Commons, the best first. */
const wanted = new Map();
for (const number of numbersOf(/^33\. /).flatMap((value) => SIGN_VARIANTS[value] ?? [value])) {
    const names = [number, `${number} (2021)`, ...(OLD_NAMES[number] ? [OLD_NAMES[number]] : [])];
    wanted.set(`signs/${number}.svg`, names.map((name) => `UA road sign ${name}.svg`));
}
// Markings from 1.18 on are taken from the draft standard, see build-acts.mjs.
const isOnCommons = (number) => /^1\.(\d|1[0-7])(\.\d)?$/.test(number);
for (const number of numbersOf(/^34\. /).filter(isOnCommons)) {
    wanted.set(`markings/${number}.png`, [`Розмітка ${number}.png`]);
}

const info = await getInfo([...new Set([...wanted.values()].flat())]);
const manifest = {};
const missing = [];
mkdirSync(join(imagesDir, 'signs'), { recursive: true });
mkdirSync(join(imagesDir, 'markings'), { recursive: true });
for (const [path, names] of wanted) {
    const name = names.find((value) => info.has(value));
    if (!name) {
        missing.push(path);
        continue;
    }
    const { url, width, height, extmetadata } = info.get(name);
    const target = join(imagesDir, path);
    if (!existsSync(target) || process.argv.includes('--refresh')) {
        const content = Buffer.from(await (await get(url)).arrayBuffer());
        if (path.endsWith('.svg') && /<script|<foreignObject|\son\w+\s*=|javascript:/i.test(content.toString('utf8'))) {
            throw new Error(`Active content in ${name}`);
        }
        writeFileSync(target, content);
        await sleep(PAUSE_MS);
    }
    manifest[path] = {
        width,
        height,
        author: extmetadata.Artist?.value.replace(/<[^>]+>/g, '').trim() ?? '',
        license: extmetadata.LicenseShortName.value,
        source: name,
    };
}
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 4)}\n`);
console.log(`${Object.keys(manifest).length} pictures; not on Commons: ${missing.join(', ') || 'none'}`);
