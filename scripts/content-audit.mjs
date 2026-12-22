import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'data');
const EXPECTED_DOMAIN = 'www.samjoosm-doriko.com';
const issues = [];

const expectedOwnersByVessel = new Map([
  ['AH SHIN', 'SAMJOO MARITIME CO., LTD.'],
  ['GMT ASTRO', 'SAMJOO MARITIME CO., LTD.'],
  ['HAE SHIN', 'SAMJOO MARITIME CO., LTD.'],
  ['SANG SHIN', 'SAMJOO MARITIME CO., LTD.'],
  ['SOO SHIN', 'SAMJOO MARITIME CO., LTD.'],
  ['YOUNG SHIN', 'SAMJOO MARITIME CO., LTD.'],
  ['G POSEIDON', 'GMT'],
  ['BT TREVIA', 'DAEBO L&S'],
  ['SJ ASIA', 'SAMJOO MARITIME CO., LTD.'],
  ['SJ BUSAN', 'SAMJOO MARINE CO., LTD.'],
  ['SJ COLOMBO', 'SAMJOO MARITIME CO., LTD.'],
  ['SJ GLORY', 'SAMJOO MARINE CO., LTD.'],
]);

const expectedOwners = [
  'SAMJOO MARITIME CO., LTD.',
  'SAMJOO MARINE CO., LTD.',
  'DAEBO L&S',
  'GMT',
];

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.keys(value).sort().map(key => [key, stable(value[key])]),
  );
}

function sameData(left, right) {
  return JSON.stringify(stable(left)) === JSON.stringify(stable(right));
}

function auditFleet(label, fleet) {
  if (!fleet || !Array.isArray(fleet.vessels)) {
    issues.push(`${label}: vessels must be an array`);
    return;
  }

  const names = new Set();
  for (const vessel of fleet.vessels) {
    if (names.has(vessel.name)) {
      issues.push(`${label}: duplicate vessel name "${vessel.name}"`);
    }
    names.add(vessel.name);

    const expected = expectedOwnersByVessel.get(vessel.name);
    if (!expected) {
      issues.push(`${label}: unexpected vessel "${vessel.name}" needs an audited owner`);
      continue;
    }

    if (vessel.owner !== expected) {
      issues.push(`${label}: ${vessel.name} owner must be "${expected}", found "${vessel.owner}"`);
    }
  }

  for (const expectedName of expectedOwnersByVessel.keys()) {
    if (!names.has(expectedName)) {
      issues.push(`${label}: expected vessel "${expectedName}" is missing`);
    }
  }

  if (!sameData(fleet.owners, expectedOwners)) {
    issues.push(`${label}: owner list must be ${JSON.stringify(expectedOwners)}`);
  }

  const bulk = fleet.vessels.filter(vessel => vessel.type === 'BULK').length;
  const pctc = fleet.vessels.length - bulk;
  const summary = fleet.summary || {};
  if (summary.total !== fleet.vessels.length || summary.bulk !== bulk || summary.pctc !== pctc) {
    issues.push(
      `${label}: summary must match vessels (total ${fleet.vessels.length}, bulk ${bulk}, pctc ${pctc})`,
    );
  }
}

async function parseJsonFiles() {
  const files = (await readdir(DATA_DIR)).filter(file => file.endsWith('.json')).sort();
  const datasets = {};

  for (const file of files) {
    try {
      datasets[path.basename(file, '.json')] = JSON.parse(
        await readFile(path.join(DATA_DIR, file), 'utf8'),
      );
    } catch (error) {
      issues.push(`data/${file}: invalid JSON (${error.message})`);
    }
  }

  return datasets;
}

async function auditRequiredFiles() {
  const required = [
    'CNAME',
    'index.html',
    'css/style.css',
    'js/api.js',
    'js/data.js',
    'js/i18n.js',
    'js/icons.js',
    'js/main.js',
  ];

  for (const relativePath of required) {
    try {
      await access(path.join(ROOT, relativePath));
    } catch {
      issues.push(`${relativePath}: required deployment file is missing`);
    }
  }
}

await auditRequiredFiles();

const datasets = await parseJsonFiles();
if (datasets.fleet) auditFleet('data/fleet.json', datasets.fleet);
if (datasets.fleet && datasets.company) {
  const { total, bulk, pctc } = datasets.fleet.summary;
  const page = await readFile(path.join(ROOT, 'index.html'), 'utf8');
  for (const [, count] of page.matchAll(/(\d+)척 관리/g)) {
    if (Number(count) !== total) issues.push(`index.html: "${count}척 관리" does not match the ${total} vessels of the register`);
  }
  const building = datasets.fleet.newbuildings?.length ?? 3;
  const said = Object.fromEntries(Object.entries(datasets.company.description).map(([lang, text]) => [lang, text.replaceAll('\u00a0', ' ')]));
  if (!said.ko.includes(`자동차운반선 ${pctc}척·벌크선 ${bulk}척`)) issues.push(`data/company.json: the first screen must name ${pctc} car carriers and ${bulk} bulk carriers (ko)`);
  if (!said.en.includes(`${pctc} car carriers and ${bulk} bulk carriers`)) issues.push(`data/company.json: the first screen must name ${pctc} car carriers and ${bulk} bulk carriers (en)`);
  if (!said.ko.includes(`신조 벌크선 ${building}척`) || !said.en.includes(`${building} bulk carrier newbuildings`)) issues.push(`data/company.json: the first screen must name ${building} newbuildings`);
  const [vessels, mix] = datasets.company.kpi;
  if (vessels.value !== String(total) || mix.value !== `${bulk}/${pctc}`) issues.push(`data/company.json: kpi must be ${total} and ${bulk}/${pctc}`);
}

// The Korean words written in the page are the ones of the dictionary: search engines, link previews and visitors without
// JavaScript read them. The approved policy texts are left out: they are kept as they were issued. The marks for the lines
// (U+2060, U+2063) do not count.
try {
  const context = { window: {}, document: { documentElement: {}, querySelectorAll: () => [] } };
  vm.runInNewContext(await readFile(path.join(ROOT, 'js/i18n.js'), 'utf8'), context, { filename: 'js/i18n.js' });
  const { ko, en } = context.window.I18N;
  for (const key of Object.keys(ko)) if (!(key in en)) issues.push(`js/i18n.js: "${key}" has no English words`);
  for (const key of Object.keys(en)) if (!(key in ko)) issues.push(`js/i18n.js: "${key}" has no Korean words`);
  const page = await readFile(path.join(ROOT, 'index.html'), 'utf8');
  const plain = text => text.replace(/[\u2060\u2063]/g, '').replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  for (const [, , key, text] of page.matchAll(/<(\w+)[^<>]*\sdata-i18n="([^"]+)"[^<>]*>([^<]*)<\/\1>/g)) {
    if (key.startsWith('pol.')) continue;
    if (!(key in ko)) issues.push(`index.html: "${key}" is not in the dictionary`);
    else if (plain(text).trim() !== plain(ko[key])) issues.push(`index.html: "${key}" says "${plain(text).trim().slice(0, 40)}", the dictionary "${ko[key].slice(0, 40)}"`);
  }
} catch (error) {
  issues.push(`js/i18n.js: could not compare the words (${error.message})`);
}

try {
  const embeddedSource = await readFile(path.join(ROOT, 'js/data.js'), 'utf8');
  const context = { window: {} };
  vm.runInNewContext(embeddedSource, context, { filename: 'js/data.js' });
  for (const [name, data] of Object.entries(context.window.SAMJOO_DATA ?? {})) {
    if (name !== 'fleet' && datasets[name] && !sameData(datasets[name], data)) issues.push(`js/data.js: embedded ${name} data does not match data/${name}.json`);
  }
  const embeddedFleet = context.window.SAMJOO_DATA?.fleet;
  auditFleet('js/data.js', embeddedFleet);

  if (datasets.fleet && embeddedFleet && !sameData(datasets.fleet, embeddedFleet)) {
    issues.push('js/data.js: embedded fleet data does not match data/fleet.json');
  }
} catch (error) {
  issues.push(`js/data.js: could not evaluate embedded data (${error.message})`);
}

try {
  const cname = (await readFile(path.join(ROOT, 'CNAME'), 'utf8')).trim();
  if (cname !== EXPECTED_DOMAIN) {
    issues.push(`CNAME: expected "${EXPECTED_DOMAIN}", found "${cname}"`);
  }
} catch {
  // Missing CNAME is already reported by auditRequiredFiles().
}

try {
  const index = await readFile(path.join(ROOT, 'index.html'), 'utf8');
  const canonical = `https://${EXPECTED_DOMAIN}/`;
  if (!index.includes(`rel="canonical" href="${canonical}"`)) {
    issues.push(`index.html: canonical URL must be ${canonical}`);
  }
  if (!index.includes(`property="og:url" content="${canonical}"`)) {
    issues.push(`index.html: og:url must be ${canonical}`);
  }
} catch {
  // Missing index.html is already reported by auditRequiredFiles().
}

// 방침은 index.html #policy 섹션에 전문이 실린다. 승인 원본과 어긋나지 않도록
// 문서번호·개정번호·시행일과 각 방침의 첫 조항을 고정한다.
try {
  const index = await readFile(path.join(ROOT, 'index.html'), 'utf8');

  if (!index.includes('id="policy"')) {
    issues.push('index.html: the #policy section is missing');
  }

  const markers = [
    'MM-00 F-5',
    'MM-00 F-6',
    'MM-00 F-8',
    'Rev. 1.2',
    '시행일자 : 2026년 04월 15일',
    '근로자 및 그 대표의 협의와 참여를 보장하며',      // ISO 45001 5.2 f)
    '환경 보호(Zero spill)',                          // ISO 14001 5.2 오염방지
    'ISO 9001, ISO 14001, ISO 45001, ISM Code, ISPS Code',
  ];
  for (const marker of markers) {
    if (!index.includes(marker)) {
      issues.push(`index.html: policy text marker "${marker}" is missing`);
    }
  }

  for (const anchor of ['shqe', 'ethics', 'drug']) {
    if (!index.includes(`id="${anchor}"`)) {
      issues.push(`index.html: policy document anchor #${anchor} is missing`);
    }
  }
} catch {
  // Missing index.html is already reported by auditRequiredFiles().
}

if (issues.length) {
  console.error('Content audit failed:');
  for (const issue of issues) console.error(`- ${issue}`);
  process.exit(1);
}

console.log(`Content audit passed (${Object.keys(datasets).length} JSON datasets checked).`);
