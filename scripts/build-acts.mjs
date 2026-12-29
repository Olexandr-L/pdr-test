/**
 * Builds src/assets/acts/*.json: full texts of the acts that questions refer to.
 *
 *   node scripts/build-acts.mjs            downloads the acts (cached in node_modules/.cache/acts) and builds them
 *   node scripts/build-acts.mjs --refresh  downloads everything again, e.g. for a new edition
 *
 * Source: https://docs.dtkt.ua, which follows the editions of zakon.rada.gov.ua. The Rada itself does not
 * answer scripts: the site has bot protection and its open-data API returns 429 even at the allowed rate.
 *
 * Every excerpt in src/assets/rules (copied from zakon.rada.gov.ua) must be found in the text word for word;
 * otherwise the script fails: either the act has changed or the source is wrong, and the excerpt needs a look.
 *
 * Pictures: signs and markings come from Wikimedia Commons (scripts/fetch-act-images.mjs), traffic lights,
 * controller signals and vehicle signs from the pictures of questions. What Commons does not have was taken by hand
 * from the appendices to the government resolutions (src/assets/acts/images/official):
 *   No. 1091 of 29.09.2021, https://www.kmu.gov.ua/npas/pro-vnesennya-zmin-do-pravil-dorozhnogo-ruhu-i290921-1091
 *   No. 1238 of 07.10.2026 (7.30, 1.40, "Водій, який перевозить дітей віком до трьох років"), also at kmu.gov.ua
 *   Markings 1.18-1.39 (src/assets/acts/images/dstu): a draft of the standard DSTU 2587 by its developer, checked against
 *   the text of the rules: https://dorndi.org.ua/files/upload/%D0%BF%D1%80._%D0%94%D0%A1%D0%A2%D0%A3_2587_2_%D1%80%D0%B5%D0%B4.pdf
 *   Appendices 3 and 4 (traffic lights, vehicle signs): https://document.vobu.ua/wp-content/uploads/2023/05/pdr.pdf
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { leadingNumbers, sectionBlocks, SIGN_VARIANTS } from './act-numbers.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cacheDir = join(root, 'node_modules/.cache/acts');
const outDir = join(root, 'src/assets/acts');
const imagesDir = join(outDir, 'images');
const PAUSE_MS = 1500;

/** `sources`: documents the act consists of. `keep`: the part of the act worth reading. */
const ACTS = [
    {
        doc: 'pdr',
        sources: ['1306-2001-п'],
        // Without the resolution, and without the appendices after the road markings.
        keep: (blocks) => between(blocks, /^1\. Загальні положення$/, /^Додаток 1$/),
    },
    { doc: 'zdr', sources: ['3353-12'], keep: (blocks) => between(blocks, /^Розділ I\b/) },
    {
        doc: 'kupap',
        // Articles 1–212-21 and the rest.
        sources: ['80731-10', '80732-10'],
        // Offences on the road; detention, search, seizure, sobriety tests.
        keep: (blocks) => articles(blocks, (number) => (number >= 121 && number < 131) || (number >= 260 && number < 268)),
    },
    { doc: 'moz441', sources: ['z0356-22'], keep: (blocks) => between(blocks, /^Порядок /) },
    { doc: 'osago', sources: ['3720-20'], keep: (blocks) => between(blocks, /^Розділ I\b/) },
    {
        doc: 'p340',
        sources: ['340-93-п'],
        // Without the resolution and the appendix with licence codes.
        keep: (blocks) => between(blocks, /^Загальні положення$/, /^Додаток 1$/),
    },
];

function between(blocks, from, to) {
    const start = blocks.findIndex(({ text }) => from.test(text));
    const end = to ? blocks.findIndex(({ text }, index) => index > start && to.test(text)) : blocks.length;
    if (start === -1 || end === -1) {
        throw new Error(`The act has changed: ${start === -1 ? from : to} not found`);
    }
    return blocks.slice(start, end);
}

function articles(blocks, wanted) {
    let keep = false;
    return blocks.filter(({ text, level }) => {
        if (level) {
            const number = text.match(/^Стаття (\d+)/)?.[1];
            keep = number !== undefined && wanted(Number(number));
        }
        return keep;
    });
}

async function getPage(source, name, page) {
    const path = join(cacheDir, `${name}-${page}.html`);
    if (existsSync(path) && !process.argv.includes('--refresh')) {
        return readFileSync(path, 'utf8');
    }
    const response = await fetch(`https://docs.dtkt.ua/doc/${encodeURIComponent(source)}?page=${page}`);
    if (!response.ok) {
        throw new Error(`${source}, page ${page}: HTTP ${response.status}`);
    }
    const html = await response.text();
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(path, html);
    await sleep(PAUSE_MS);
    return html;
}

async function getPages(source, name) {
    const first = await getPage(source, name, 1);
    const count = Math.max(1, ...[...first.matchAll(/\?page=(\d+)/g)].map((match) => Number(match[1])));
    const pages = [first];
    for (let page = 2; page <= count; page++) {
        pages.push(await getPage(source, name, page));
    }
    return pages;
}

const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', laquo: '«', raquo: '»', ndash: '–', mdash: '—' };

function toText(html) {
    return html
        .replace(/\s+/g, ' ')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
        .replace(/&([a-z]+);/gi, (entity, name) => ENTITIES[name] ?? entity)
        .split('\n')
        .map((line) => line.replace(/[ \u00a0]+/g, ' ').trim())
        .filter(Boolean)
        .join('\n');
}

const PROPER_NAMES = ['Україн', 'Кабінету Міністрів', 'Автономної Республіки Крим', 'МТСБУ'];

/** "1. ЗАГАЛЬНІ ПОЛОЖЕННЯ" → "1. Загальні положення": capitals are hard to read in a list of contents. */
function sentenceCase(heading) {
    const [prefix] = heading.match(/^(?:Розділ [IVX]+\.?\s*|\d+\.\s*)?/);
    const text = heading.slice(prefix.length);
    if (!text || /[а-яіїєґ]{3}/.test(text)) {
        return heading;
    }
    const lower = PROPER_NAMES.reduce((result, name) => result.replaceAll(name.toLowerCase(), name), text.toLowerCase());
    return prefix + lower[0].toUpperCase() + lower.slice(1);
}

/** Classes of the source: sections, titles and articles. The rest are paragraphs. */
const LEVELS = { roz: 1, gla: 1, tit: 1, sta: 2, cen: 2 };

function parse(html) {
    const elements = html.matchAll(/<div class="d_([a-z]+)">([\s\S]*?)<\/div>|<table class="d_(rta)">([\s\S]*?)<\/table>/g);
    const blocks = [];
    for (const [, kind, content, table, rows] of elements) {
        // Notes about amendments and marks like "__________".
        if (kind === 'com') {
            continue;
        }
        const text = table
            ? [...rows.matchAll(/<tr[\s\S]*?<\/tr>/gi)]
                .map(([row]) => [...row.matchAll(/<td[\s\S]*?<\/td>/gi)].map(([cell]) => toText(cell).replace(/\n/g, ' ')).join(' | '))
                .join('\n')
            : toText(content);
        // Repealed articles have neither a title nor a text.
        if (!text || /^_+$/.test(text) || /^Стаття [\d-]+\.$/.test(text)) {
            continue;
        }

        const level = LEVELS[kind];
        const previous = blocks.at(-1);
        // A heading split into lines: "Розділ I" + "ЗАГАЛЬНІ ПОЛОЖЕННЯ".
        if (level === 1 && previous?.kind === kind) {
            previous.text += (/^Розділ [IVX]+$/.test(previous.text) ? '. ' : ' ') + (/^Розділ/.test(previous.text) ? sentenceCase(text) : text);
            continue;
        }
        blocks.push({ kind, text: level ? sentenceCase(text) : text, ...(level && { level }) });
    }
    return blocks;
}

/** Quotes, dashes, punctuation, case and spaces differ between the sites; words and numbers must not. */
const normalize = (text) =>
    text
        .replace(/[¹²³]/g, (digit) => '¹²³'.indexOf(digit) + 1)
        .toLowerCase()
        .replace(/[^\p{L}\p{N}%/+*]/gu, '');

/**
 * Where the excerpt is in the text: [first, last] block. An excerpt often starts with the line that introduces
 * a list ("Обгін заборонено:"), which may be far above the item, so only the end of the excerpt is contiguous.
 */
function locate(blocks, normalized, key, excerpt) {
    // "16.13 абз. 2" is looked for in paragraph 16.13: the same sentence may be repeated in others.
    const paragraph = key.match(/^\d+\.\d+/)?.[0];
    const isElsewhere = (index) => {
        const start = blocks.slice(0, index + 1).findLast(({ text }) => /^\d+\.\d+/.test(text));
        return paragraph !== undefined && start?.text.match(/^\d+\.\d+/)[0] !== paragraph;
    };
    const lines = excerpt.split('\n').map(normalize).filter(Boolean);
    let best = null;
    normalized.forEach((text, last) => {
        if (text !== lines.at(-1) || isElsewhere(last)) {
            return;
        }
        let line = lines.length - 1;
        let first = last;
        while (line > 0 && normalized[first - 1] === lines[line - 1]) {
            line--;
            first--;
        }
        // The introducing lines: the nearest ones above.
        let distance = 0;
        let position = first;
        for (let index = line - 1; index >= 0; index--) {
            const above = normalized.lastIndexOf(lines[index], position - 1);
            if (position === 0 || above === -1) {
                return;
            }
            distance += position - above;
            position = above;
        }
        if (!best || distance < best.distance) {
            best = { range: [first, last], distance, count: 1 };
        } else if (distance === best.distance) {
            best.count++;
        }
    });
    return best;
}

/** Boxes the pictures are fitted into. */
const SIGN = [168, 84];
const MARKING = [220, 130];
const LIGHT = [180, 110];
const VEHICLE_SIGN = [300, 100];
const SITUATION = [300, 200];
const SCHEME = [560, 300];

/** Pictures set by hand: start of the paragraph → picture ("8/66" is a question), description and box. */
const PICTURES = [
    ['8.7.1. ', 'official/light-vertical.png', 'Світлофор з вертикальним розташуванням сигналів', LIGHT],
    ['8.7.1. ', 'official/light-horizontal.png', 'Світлофор з горизонтальним розташуванням сигналів', LIGHT],
    ['8.7.2. ', 'official/light-section.png', 'Світлофор з додатковою секцією', LIGHT],
    ['а) зелений дозволяє рух', '8/21', 'Зелений сигнал світлофора', SITUATION],
    ['б) зелений у вигляді стрілки', 'official/light-arrows.png', 'Світлофори для регулювання руху у визначених напрямках', LIGHT],
    ['г) чорна контурна стрілка', '8/53', 'Контурна стрілка на зеленому сигналі, додаткову секцію вимкнено', SITUATION],
    ['Стрілка зеленого кольору на табличці', '8/66', 'Червоний сигнал і табличка із зеленою стрілкою праворуч', SITUATION],
    ['д) жовтий миготливий сигнал', 'official/light-warning.png', 'Світлофори з одним і двома жовтими сигналами', LIGHT],
    ['д) жовтий миготливий сигнал', '8/87', 'Жовтий миготливий сигнал світлофора', SITUATION],
    ['е) червоний сигнал, у тому числі', '8/68', 'Горизонтальний світлофор із червоним сигналом', SITUATION],
    ['є) поєднання червоного і жовтого', '8/57', 'Червоний і жовтий сигнали ввімкнено разом', SITUATION],
    ['ж) чорні контурні стрілки', '8/60', 'Контурні стрілки на сигналах світлофора', SITUATION],
    ['з) вимкнений сигнал додаткової секції', '8/62', 'Зелений сигнал із контурними стрілками, додаткову секцію вимкнено', SITUATION],
    ['8.7.4. ', 'official/light-reversible.png', 'Реверсивний світлофор: червоний хрест і зелена стрілка', LIGHT],
    ['Основні сигнали реверсивного світлофора', 'official/light-yellow-arrow.png', 'Жовта стрілка, нахилена донизу праворуч', LIGHT],
    ['8.7.4. ', '8/50', 'Реверсивні світлофори над смугами', SITUATION],
    ['8.7.5. ', '8/37', 'Трамвайний світлофор із чотирма сигналами', SITUATION],
    ['8.7.6. ', 'official/light-railway.png', 'Світлофори для залізничних переїздів', LIGHT],
    ['а) миготливі червоні сигнали', '8/67', 'Світлофор залізничного переїзду з червоним сигналом', LIGHT],
    ['8.7.7. ', '8/13', 'Пішохідний світлофор', SITUATION],
    ['а) руки витягнуті в сторони', '8/45', 'Регулювальник: руки витягнуті в сторони', SITUATION],
    ['а) руки витягнуті в сторони', '8/2', 'Регулювальник: руки опущені', SITUATION],
    ['б) права рука витягнута вперед', '8/46', 'Регулювальник: права рука витягнута вперед', SITUATION],
    ['в) рука піднята вгору', '8/48', 'Регулювальник: рука піднята вгору', SITUATION],
    ['а) "Автопоїзд"', 'official/road-train.png', 'Знак «Автопоїзд»: три ліхтарі над кабіною', VEHICLE_SIGN],
    ['б) "Глухий водій"', '30/12', 'Знак «Глухий водій»', VEHICLE_SIGN],
    ['в) "Діти"', '30/10', 'Знак «Діти»', VEHICLE_SIGN],
    ['г) "Довгомірний', 'official/long-vehicle.png', 'Знак «Довгомірний транспортний засіб» від 12 до 22 м', VEHICLE_SIGN],
    ['Довгомірні транспортні засоби, довжина яких', 'official/long-vehicle-22.png', 'Знак довгомірного транспортного засобу понад 22 м', VEHICLE_SIGN],
    ['ґ) "Водій з інвалідністю"', '30/8', 'Знак «Водій з інвалідністю»', VEHICLE_SIGN],
    ['д) "Табличка оранжевого кольору"', '30/7', 'Табличка оранжевого кольору', VEHICLE_SIGN],
    ['е) "Знак небезпеки"', 'official/danger.png', 'Приклад знака небезпеки: займисті речовини', SIGN],
    ['є) "Колона"', 'official/convoy.png', 'Знак «Колона»', SIGN],
    ['ж) "Лікар"', '30/6', 'Знак «Лікар»', VEHICLE_SIGN],
    ['з) "Негабаритний вантаж"', '30/5', 'Щиток «Негабаритний вантаж»', VEHICLE_SIGN],
    ['и) "Обмеження максимальної швидкості"', 'signs/3.29-050.svg', 'Знак «Обмеження максимальної швидкості»', SIGN],
    ['і) "Розпізнавальний автомобільний', 'official/ukraine.png', 'Знак «UA»', SIGN],
    ['ї) "Розпізнавальний знак транспортного засобу"', '30/3', 'Стрічка з червоними і білими смугами', VEHICLE_SIGN],
    ['й) "Таксі"', '30/2', 'Знак «Таксі»', VEHICLE_SIGN],
    ['к) "Навчальний транспортний засіб"', 'official/training.png', 'Знак «Навчальний транспортний засіб»', SIGN],
    ['л) "Шипи"', '30/1', 'Знак «Шипи»', VEHICLE_SIGN],
    ['м) "Водій, який перевозить дітей', 'official/child-driver.jpg', 'Знак «Водій, який перевозить дітей віком до трьох років»', SIGN],
    ['30.6. ', 'official/emergency-stop.png', 'Знак аварійної зупинки', SIGN],
    ['5.66 "', 'official/5.66-1.png', 'Знак 5.66: європейська дорога E 40', SIGN],
    ['5.66 "', 'official/5.66-2.png', 'Знак 5.66: міжнародна дорога М-01', SIGN],
    ['5.66 "', 'official/5.66-3.png', 'Знак 5.66: національна дорога Н-03', SIGN],
    ['5.66 "', 'official/5.66-4.png', 'Знак 5.66: регіональна дорога Р-01', SIGN],
    ['5.66 "', 'official/5.66-5.png', 'Знак 5.66: територіальна дорога Т-25-01', SIGN],
    ['7.30 "', 'official/7.30.png', 'Знак 7.30: дитячий візок', SIGN],
    ['1.40 позначає місця', 'official/schemes/23.jpg', 'Схема стоянки з розміткою 1.40: дитячий візок на місці для паркування', SCHEME],
    ['2.1.1-2.1.6 - ', 'official/2.1-2.2-white.png', 'Схема: чорно-біла розмітка 2.1.1, 2.1.3 на опорах і 2.2.1 на прогоні', SCHEME],
    ['2.1.1-2.1.6 - ', 'official/2.1-2.2-yellow.png', 'Схема: жовто-червона розмітка 2.1.4-2.1.6 на опорах і 2.2.2 на прогоні', SCHEME],
    ['2.1.1-2.1.6 - ', '34/21', 'Вертикальна розмітка на опорах мосту', SITUATION],
    ['2.2.1, 2.2.2 - ', '34/7', 'Вертикальна розмітка над вʼїздом у тунель', SITUATION],
    ['2.3.1-2.3.3 - ', 'official/2.3.1-2.3.3.png', 'Схема: розмітка 2.3.1 і 2.3.3 під знаками обʼїзду перешкоди', SCHEME],
    ['2.3.1-2.3.3 - ', 'official/2.3.2.png', 'Схема: розмітка 2.3.2 на острівцях безпеки', SCHEME],
    ['2.4 - ', 'official/2.4-2.5.png', 'Схема: тумба з розміткою 2.4, стовпчики 2.5.1 і 2.5.2, бордюр 2.6', SCHEME],
    ['2.5 - ', '34/18', 'Напрямні стовпчики на заокругленні дороги', SITUATION],
    ['2.6 - ', 'official/2.6.png', 'Схема: розмітка бордюру 2.6', SCHEME],
    ['2.6 - ', '34/2', 'Розмітка бордюру біля опори мосту', SITUATION],
];

/** Appendix 2: how horizontal markings are combined. Files are official/schemes/01.png and so on. */
const SCHEMES = [
    'Крутий поворот', 'Залізничний переїзд', 'Перехід і примусове зниження швидкості', 'Зʼїзд з дороги', 'Острівець безпеки на переході',
    'Перехрестя з напрямками руху по смугах', 'Прилягання другорядної дороги', 'Майданчик для паркування біля дороги', 'Кільцева розвʼязка',
    'Виїзд з другорядної дороги', 'Острівець і смуга для повороту праворуч', 'Велосипедна смуга та велосипедний переїзд', 'Дорога з реверсивною смугою',
    'Паркування вздовж вулиці', 'Виїзд з прилеглої території', 'Платна стоянка і місце для таксі', 'Перехрестя з розміткою 1.10.3', 'Перехід з острівцем безпеки',
    'Перехід з написами «Подивись»', 'Зупинки трамвая і маршрутного транспорту', 'Підʼїзд до кільця', 'Звуження дороги біля переходу',
    'Паркування з обох боків проїзду', 'Перехід зі зміщенням на розділювальній смузі', 'Перехід з острівцями на смугах', 'Звуження для заспокоєння руху',
];

/** Adds the schemes after the text about horizontal markings. */
function addSchemes(blocks) {
    const index = blocks.findIndex(({ text, level }) => level === 2 && text === '2. Вертикальна розмітка');
    if (index === -1) {
        throw new Error('The act has changed: vertical markings not found');
    }
    const images = SCHEMES.map((title, number) => {
        const name = `assets/acts/images/official/schemes/${String(number + 1).padStart(2, '0')}`;
        const src = ['png', 'jpg'].map((extension) => `${name}.${extension}`).find((path) => existsSync(join(root, 'src', path)));
        return { src, ...fit(imageSize(join(root, 'src', src)), ...SCHEME), alt: `Схема: ${title}`, label: title };
    });
    blocks.splice(
        index,
        0,
        { text: 'Схеми горизонтальної розмітки (додаток 2)', level: 2 },
        { text: 'Приклади того, як розмітка поєднується на дорозі. Числа на схемах - номери розмітки.', images },
    );
}

/** The size on the page, not of the file: the reader must know it before the picture loads. */
function fit({ width, height }, maxWidth, maxHeight) {
    const scale = Math.min(maxWidth / width, maxHeight / height);
    return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function imageSize(path) {
    const file = readFileSync(path);
    if (file.readUInt32BE(0) === 0x89504e47) {
        return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
    }
    for (let offset = 2; offset < file.length; offset += 2 + file.readUInt16BE(offset + 2)) {
        if (file[offset + 1] >= 0xc0 && file[offset + 1] <= 0xc2) {
            return { width: file.readUInt16BE(offset + 7), height: file.readUInt16BE(offset + 5) };
        }
    }
    throw new Error(`No size in ${path}`);
}

/** Adds pictures to the blocks of the traffic rules; returns the numbers without a picture. */
function addPictures(blocks) {
    const manifest = JSON.parse(readFileSync(join(root, 'scripts/act-images.json'), 'utf8'));
    const missing = [];

    const addByNumber = (section, folder, extension, name, box, variants) => {
        const shown = new Set();
        for (const block of sectionBlocks(blocks, section)) {
            const images = [];
            // Later mentions ("3.1, 3.2 - на таксі ...") are about signs shown above.
            const numbers = leadingNumbers(block.text).filter((number) => !shown.has(number));
            numbers.forEach((number) => shown.add(number));
            for (const number of numbers.flatMap((value) => variants[value] ?? [value])) {
                const draft = join(imagesDir, `dstu/${number}.png`);
                const path = folder === 'markings' && existsSync(draft) ? `dstu/${number}.png` : `${folder}/${number}.${extension}`;
                const size = path.startsWith('dstu/') ? imageSize(draft) : manifest[path];
                if (size) {
                    images.push({ src: `assets/acts/images/${path}`, ...fit(size, ...box), alt: `${name} ${number}`, label: number });
                } else {
                    missing.push(`${name} ${number}`);
                }
            }
            if (images.length) {
                // A single picture stands by its number in the text.
                block.images = images.map(({ label, ...image }) => (images.length > 1 ? { ...image, label } : image));
            }
        }
    };
    addByNumber(/^33\. /, 'signs', 'svg', 'Знак', SIGN, SIGN_VARIANTS);
    addByNumber(/^34\. /, 'markings', 'png', 'Розмітка', MARKING, {});

    for (const [start, path, alt, box] of PICTURES) {
        const found = blocks.filter(({ text }) => text.startsWith(start));
        if (found.length !== 1) {
            throw new Error(`${found.length} paragraphs start with "${start}"`);
        }
        const src = /^\d/.test(path) ? `assets/images/${path}.jpg` : `assets/acts/images/${path}`;
        (found[0].images ??= []).push({ src, ...fit(manifest[path] ?? imageSize(join(root, 'src', src)), ...box), alt });
    }
    const byHand = new Set(PICTURES.flatMap(([start]) => leadingNumbers(start)));
    const without = missing.filter((name) => !byHand.has(name.split(' ')[1]));

    // Public domain and CC0 need no attribution, CC BY-SA does.
    const credits = {};
    for (const [path, { author, license }] of Object.entries(manifest)) {
        if (/BY/.test(license)) {
            ((credits[`${author}|${license}`] ??= { author, license, numbers: [] }).numbers).push(path.match(/([\d.]+)\.\w+$/)[1]);
        }
    }
    return { missing: without, credits: Object.values(credits) };
}

mkdirSync(outDir, { recursive: true });
for (const act of ACTS) {
    const problems = [];
    try {
        const pages = (await Promise.all(act.sources.map((source, index) => getPages(source, `${act.doc}${index + 1}`)))).flat();
        // "Втрата чинності" of the health ministry order is a mistake of the source: the order is in force.
        const editions = pages.flatMap((page) => {
            const match = toText(page).match(/(\d\d)\.(\d\d)\.(\d{4})\s*(?:внесення змін|прийняття|Визнання)/);
            return match ? [`${match[3]}-${match[2]}-${match[1]}`] : [];
        });
        const blocks = act.keep(pages.flatMap(parse)).map(({ text, level }) => ({ text, level }));
        if (act.doc === 'pdr') {
            addSchemes(blocks);
        }

        const { entries } = JSON.parse(readFileSync(join(root, `src/assets/rules/${act.doc}.json`), 'utf8'));
        const normalized = blocks.map(({ text }) => normalize(text));
        const rules = {};
        for (const [key, { text }] of Object.entries(entries)) {
            const found = locate(blocks, normalized, key, text);
            if (found) {
                rules[key] = found.range;
            }
            if (found?.count !== 1) {
                problems.push(`${key}: ${found ? `${found.count} equal places` : 'not found'}: ${text.split('\n').at(-1).slice(0, 150)}`);
            }
        }

        const edition = editions.sort().at(-1) ?? null;
        const pictures = act.doc === 'pdr' ? addPictures(blocks) : null;
        const json = JSON.stringify({ doc: act.doc, edition, blocks, rules, credits: pictures?.credits });
        writeFileSync(join(outDir, `${act.doc}.json`), json);
        console.log(`${act.doc}: ${edition}, ${blocks.length} blocks, ${Math.round(Buffer.byteLength(json) / 1024)} KB, ` +
            `excerpts ${Object.keys(rules).length}/${Object.keys(entries).length}`);
        if (pictures) {
            const count = blocks.reduce((sum, { images }) => sum + (images?.length ?? 0), 0);
            console.log(`  ${count} pictures; without a picture: ${pictures.missing.join(', ') || 'none'}`);
        }
    } catch (error) {
        // The text built earlier, if any, stays as it is.
        problems.push(error.message);
    }
    if (problems.length) {
        process.exitCode = 1;
        console.error(problems.map((problem) => `  ${act.doc}: ${problem}`).join('\n'));
    }
}
