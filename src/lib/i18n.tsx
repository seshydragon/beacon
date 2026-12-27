/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ES } from './i18n-es';

export type Lang = 'en' | 'es';

const LANG_KEY = 'beacon.lang.v1';
const EN_TITLE = 'Beacon — Offline ransomware response for clinics';
const EN_DESCRIPTION =
  'Beacon is an offline console for small clinics. Contain a ransomware attack, keep patient care running on paper, and track the HIPAA notices that follow.';
const ES_TITLE = 'Beacon — Respuesta a ransomware sin conexión para clínicas';
const ES_DESCRIPTION =
  'Beacon es una consola sin conexión para clínicas pequeñas. Contenga un ataque de ransomware, mantenga la atención en papel y siga las notificaciones de HIPAA.';

let currentLang: Lang = 'en';

export function getLang(): Lang {
  return currentLang;
}

function readStoredLang(): Lang {
  try {
    const value = window.localStorage.getItem(LANG_KEY);
    if (value === 'es' || value === 'en') return value;
  } catch {
    /* storage may be unavailable in private mode */
  }
  return 'en';
}

/* ------------------------------ translator core --------------------------- */

function hasKey(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(ES, key);
}

function lookup(key: string): string | undefined {
  return hasKey(key) ? ES[key] : undefined;
}

function norm(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function count(value: string, one: string, many: string): string {
  const n = Number(value.replace(/,/g, ''));
  return `${value} ${n === 1 ? one : many}`;
}

type Rule = [RegExp, (...match: string[]) => string | null];

const RULES: Rule[] = [
  /* ------------------------------ air-gap relay ------------------------- */
  [
    /^Encrypted and split into ([\d,]+) frames?\.$/,
    (_m, c) => `Cifrado y dividido en ${count(c, 'fragmento', 'fragmentos')}.`,
  ],
  [
    /^Frame (\d+) of (\d+) captured\. Keep both screens steady\.$/,
    (_m, a, b) => `Fragmento ${a} de ${b} capturado. Mantenga ambas pantallas quietas.`,
  ],
  [
    /^Received ([\d,]+) records? from (.+)\. ([\d,]+) new records? merged; duplicates were skipped\.$/,
    (_m, a, b, c) =>
      `Se recibieron ${count(a, 'registro', 'registros')} de ${tr(b)}. Se combinaron ${count(c, 'registro nuevo', 'registros nuevos')}; se omitieron los duplicados.`,
  ],
  [
    /^([\d,]+) patient records? merged from the air-gap relay\.$/,
    (_m, c) =>
      `${count(c, 'registro de pacientes combinado', 'registros de pacientes combinados')} desde la transferencia por QR.`,
  ],
  [
    /^Air-gap relay received ([\d,]+) patient records?\.$/,
    (_m, c) => `La transferencia por QR recibió ${count(c, 'registro de pacientes', 'registros de pacientes')}.`,
  ],

  /* ------------------------------ labels & counts ----------------------- */
  [
    /^(\d+) percent(?: (.+))?$/,
    (_m, p, c) => `${p} por ciento${c ? ` ${tr(c)}` : ''}`,
  ],
  [/^(.+?) readiness$/, (_m, group) => `Preparación: ${tr(group)}`],
  [/^T− (\d+) days$/, (_m, d) => `T− ${d} días`],
  [/^T− (\d+)$/, (_m, d) => `T− ${d}`],
  [/^(\d+) entries$/, (_m, c) => count(c, 'entrada', 'entradas')],
  [/^(\d+) records$/, (_m, c) => count(c, 'registro', 'registros')],
  [/^(\d+) meds$/, (_m, c) => count(c, 'medicamento', 'medicamentos')],
  [/^(\d+) done$/, (_m, c) => count(c, 'hecho', 'hechos')],
  [/^(\d+) critical still open$/, (_m, c) => `${c} críticos aún abiertos`],
  [/^(\d+) reported symptoms$/, (_m, c) => count(c, 'síntoma reportado', 'síntomas reportados')],
  [
    /^(.+) · (.+) · (\d+) reported symptoms$/,
    (_m, date, loc, c) => `${date} · ${loc} · ${count(c, 'síntoma reportado', 'síntomas reportados')}`,
  ],
  [
    /^60-day limit · ([\d,]+) individuals$/,
    (_m, c) => `Límite de 60 días · ${count(c, 'persona', 'personas')}`,
  ],
  [
    /^Mark (.+) (done|not done)$/,
    (_m, title, state) => `Marcar ${tr(title)} como ${state === 'done' ? 'hecho' : 'pendiente'}`,
  ],
  [
    /^(\d+) critical devices? still open\.?$/,
    (_m, c) => `${count(c, 'dispositivo crítico aún abierto', 'dispositivos críticos aún abiertos')}.`,
  ],

  /* ------------------------------ continuity ----------------------------- */
  [
    /^(\d+) downtime records? are encrypted on this device\. Enter the passphrase to open the clinical record\.$/,
    (_m, c) =>
      `${count(c, 'registro de contingencia está cifrado', 'registros de contingencia están cifrados')} en este dispositivo. Escriba la contraseña para abrir el expediente clínico.`,
  ],
  [
    /^(\d+) records? cannot be decrypted\. Print the chart if you need a fallback\.$/,
    (_m, c) =>
      `${count(c, 'registro no se puede descifrar', 'registros no se pueden descifrar')}. Imprima el expediente si necesita un respaldo.`,
  ],
  [/^Detected (.+)$/, (_m, date) => `Detectado: ${date}`],
  [/^Record a dose for (.+)$/, (_m, name) => `Registrar dosis para ${name}`],
  [/^Add vitals for (.+)$/, (_m, name) => `Agregar signos vitales para ${name}`],
  [/^Downtime chart — (.+)$/, (_m, name) => `Expediente de contingencia — ${name}`],
  [/^(\d+) yrs$/, (_m, age) => `${age} años`],
  [/^· witness (.+)$/, (_m, who) => `· testigo ${who}`],
  [/^(.+) · generated (.+)$/, (_m, name, date) => `${tr(name)} · generado ${date}`],
  [
    /^Downtime clock: (.+) · incident lead \/ charge: (.+)$/,
    (_m, clock, rest) => `Reloj de contingencia: ${tr(clock)} · responsable del incidente / a cargo: ${rest}`,
  ],
  [
    /^Patients: (\d+) \((\d+) waiting, (\d+) in treatment, (\d+) transferred, (\d+) discharged\)$/,
    (_m, n, a, b, c, d) =>
      `Pacientes: ${n} (${a} en espera, ${b} en tratamiento, ${c} transferidos, ${d} de alta)`,
  ],
  [/^Room (.+)$/, (_m, room) => `Sala ${room}`],
  [/^arrived (.+)$/, (_m, time) => `llegada ${time}`],
  [/^Meds \((\d+)\): (.+)$/, (_m, n, rest) => `Medicamentos (${n}): ${tr(rest)}`],
  [
    /^Last vitals: (\d{1,2}:\d{2}) BP (\S+) HR (\S+) RR (\S+) T (\S+) SpO2 (\S+)$/,
    (_m, time, bp, hr, rr, temp, spo2) =>
      `Últimos signos vitales: ${time} PA ${bp} FC ${hr} FR ${rr} T ${temp} SpO₂ ${spo2}`,
  ],

  /* ------------------------------ clinic & defense ----------------------- */
  [/^(\d+) automatic actions?$/, (_m, c) => count(c, 'acción automática', 'acciones automáticas')],
  [/^Finished (.+) · demo tenant$/, (_m, date) => `Finalizado ${date} · entorno de demostración`],
  [/^by (.+)$/, (_m, name) => `por ${tr(name)}`],
  [
    /^Autopilot contained a ransomware event in ([\d.]+)s\.?$/,
    (_m, s) => `El piloto automático contuvo un evento de ransomware en ${s} s.`,
  ],
  [
    /^([\d,]+) endpoints isolated, ([\d,]+) sessions revoked\.$/,
    (_m, a, b) => `${count(a, 'equipo aislado', 'equipos aislados')}, ${count(b, 'sesión revocada', 'sesiones revocadas')}.`,
  ],
  [
    /^Autopilot contained the simulated event in ([\d.]+)s: 3 endpoints isolated, 4 sessions revoked, 2 accounts disabled, one immutable restore point locked, and life-safety devices preserved for human review\.$/,
    (_m, s) =>
      `El piloto automático contuvo el evento simulado en ${s} s: 3 equipos aislados, 4 sesiones revocadas, 2 cuentas deshabilitadas, un punto de restauración inmutable bloqueado y dispositivos de seguridad vital preservados para revisión humana.`,
  ],
  [
    /^Credential sealed in the vault · fingerprint (.+)$/,
    (_m, fp) => `Credencial sellada en la bóveda · huella ${fp}`,
  ],
  [
    /^Autopilot armed by (.+)\. Fully automatic containment is now enabled\.$/,
    (_m, who) => `Piloto automático activado por ${tr(who)}. La contención totalmente automática está activada.`,
  ],
  [
    /^Assault repelled across five rings in ([\d.]+)s\. No life-safety action was taken\.$/,
    (_m, s) => `Ataque repelido en los cinco anillos en ${s} s. No se tomó ninguna acción sobre dispositivos de seguridad vital.`,
  ],
  [
    /^Snapshot ([\w-]+) restored, one host reimaged, every credential re-keyed\. ([\d.]+)s in this demo; (\d+) minutes of records at risk\.$/,
    (_m, snap, s, m) =>
      `Instantánea ${snap} restaurada, un equipo reimaginado, todas las credenciales renovadas. ${s} s en esta demostración; ${m} minutos de registros en riesgo.`,
  ],
  [
    /^Bundle written locally and hashed SHA-256 ([a-f0-9]+)\. No patient records were copied\.$/i,
    (_m, hash) => `Paquete escrito localmente con hash SHA-256 ${hash}. No se copió ningún registro de pacientes.`,
  ],
  [
    /^([A-Z][\w .&/-]{2,60}) connected through (.+)\.$/,
    (_m, name, provider) => `${tr(name)} conectado mediante ${provider}.`,
  ],
  [
    /^([A-Z][^:]{2,60}): (.+)$/,
    (_m, action, target) => {
      const translated = lookup(action) ?? translateCore(action, 0);
      if (translated === action) return null;
      return `${translated}: ${tr(target)}`;
    },
  ],
  [
    /^([\d,]+) waves? repelled$/,
    (_m, c) => count(c, 'oleada repelida', 'oleadas repelidas'),
  ],
  [/^([\d,]+) assaults? repelled$/, (_m, c) => count(c, 'ataque repelido', 'ataques repelidos')],
  [/^([\d,]+) rings? under pressure$/, (_m, c) => count(c, 'anillo bajo presión', 'anillos bajo presión')],
  [
    /^([\d,]+) blocked(?: · (.+))?$/,
    (_m, c, time) => `${count(c, 'bloqueado', 'bloqueados')}${time ? ` · ${time}` : ''}`,
  ],
  [
    /^([\d,]+) taken · ([\d,]+) safety holds?$/,
    (_m, n, s) => `${n} realizadas · ${count(s, 'retención de seguridad vital', 'retenciones de seguridad vital')}`,
  ],
  [
    /^Five defensive rings: (.+)$/,
    (_m, list) =>
      `Cinco anillos defensivos: ${list
        .split(', ')
        .map((item) => {
          const match = /^(Data & backups|Clinical safety|Perimeter|Identity|Endpoint) (watch|holding|degraded|engaged|repelled|restored|sealed|breached)$/.exec(item);
          if (!match) return tr(item);
          return `${tr(match[1])} ${tr(match[2])}`;
        })
        .join(', ')}`,
  ],
  [/^(.+) · (\d+) min RPO$/, (_m, point, mins) => `${point} · ${mins} min de RPO`],

  /* ------------------------------ people --------------------------------- */
  [/^Step (\d+) of (\d+) · (.+)$/, (_m, a, b, title) => `Paso ${a} de ${b} · ${tr(title)}`],
  [
    /^(\d+) critical roles? still unassigned$/,
    (_m, c) => count(c, 'rol crítico aún sin asignar', 'roles críticos aún sin asignar'),
  ],
  [
    /^(\d+) essential lines? missing a number$/,
    (_m, c) => count(c, 'línea esencial sin número', 'líneas esenciales sin número'),
  ],
  [
    /^Add a number for the (.+)\. A blank line is an honest gap — until the morning you need it\.$/,
    (_m, names) =>
      `Agregue un número para ${names
        .split(', ')
        .map((name) => tr(name))
        .join(', ')}. Una línea en blanco es una brecha honesta, hasta la mañana en que la necesite.`,
  ],
  [/^Edit (.+)$/, (_m, name) => `Editar ${tr(name)}`],
  [/^Delete call with (.+)$/, (_m, name) => `Eliminar llamada con ${tr(name)}`],
  [/^(\d+) gaps$/, (_m, c) => count(c, 'brecha', 'brechas')],
  [/^Remove ([A-Z]{2})$/, (_m, code) => `Quitar ${code}`],
  [/^([A-Z]{2}) · state law$/, (_m, code) => `${code} · ley estatal`],
  [
    /^Generated locally on (.+) · verify before filing$/,
    (_m, date) => `Generado localmente el ${date} · verifique antes de presentar`,
  ],

  /* ------------------------------ notify --------------------------------- */
  [
    /^(\d+) obligations? overdue\.$/,
    (_m, c) => `${count(c, 'obligación vencida', 'obligaciones vencidas')}.`,
  ],
  [/^Date filed for (.+)$/, (_m, title) => `Fecha de presentación: ${tr(title)}`],
  [/^filed (.+)$/, (_m, date) => `presentado el ${date}`],
  [/^(.+) · (\d+)d over$/, (_m, date, days) => `${date} · ${days} d de retraso`],
  [/^(.+) · (\d+)d$/, (_m, date, days) => `${date} · ${days} d`],
  [/^(\d+)d over$/, (_m, days) => `${days} d de retraso`],
  [/^(\d+)d$/, (_m, days) => `${days} d`],
  [
    /^days past the deadline\. Notify now and document the delay\.$/,
    () => 'días después de la fecha límite. Notifique ahora y documente el retraso.',
  ],
  [
    /^days left to notify individuals( and HHS| and log with HHS)?(; media notice also triggered\.|\.)$/,
    (_m, h, tail) =>
      `días restantes para notificar a las personas${h === ' and HHS' ? ' y al HHS' : ' y registrarlo con el HHS'}${
        tail.startsWith(';') ? '; también se activa el aviso a los medios.' : '.'
      }`,
  ],
];

const MONTHS_ES = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre';
const MONTHS_SHORT_ES = 'ene|feb|mar|abr|may|jun|jul|ago|sept|sep|oct|nov|dic';
const MONTHS_EN = 'January|February|March|April|May|June|July|August|September|October|November|December';
const MONTHS_SHORT_EN = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec';
const TOKEN_RE = new RegExp(
  `\\b\\d{1,2} de (?:${MONTHS_ES}) de \\d{4}\\b` +
    `|\\b\\d{1,2} (?:${MONTHS_SHORT_ES}) \\d{4}\\b` +
    `|\\b(?:${MONTHS_EN}) \\d{1,2}, \\d{4}\\b` +
    `|\\b(?:${MONTHS_SHORT_EN}) \\d{1,2}, \\d{4}\\b` +
    '|privacy@cedarhollow\\.example|cedarhollow\\.example|annualcreditreport\\.com|ic3\\.gov' +
    '|412 Mill Street|Ashland, OH(?: 44805)?' +
    '|Cedar Hollow Family Medicine|Dana Whitfield|Dr\\. Miriam Okafor' +
    '|\\d[\\d,]*(?:\\.\\d+)?',
  'g',
);

/**
 * Legal-draft lines are stored with numbered placeholders (dates, names, numbers,
 * contact details). Canonicalise the input the same way and substitute back.
 */
function lookupTokenized(body: string): string | undefined {
  const values: string[] = [];
  const key = body.replace(TOKEN_RE, (match) => {
    values.push(match);
    return `{{${values.length - 1}}}`;
  });
  if (values.length === 0) return undefined;
  const template = lookup(key);
  if (template === undefined) return undefined;
  return template.replace(/\{\{(\d+)\}\}/g, (match, index: string) => values[Number(index)] ?? match);
}

function translateCore(body: string, depth: number): string {
  const exact = lookup(body);
  if (exact !== undefined) return exact;

  if (body === norm(body)) {
    const tokenized = lookupTokenized(body);
    if (tokenized !== undefined) return tokenized;
  }

  if (depth < 6) {
    for (const [pattern, apply] of RULES) {
      const match = pattern.exec(body);
      if (!match) continue;
      const result = apply(...match);
      if (result !== null) return result;
    }
  }

  for (const separator of [' · ', ' — ']) {
    if (depth < 3 && body.includes(separator)) {
      const parts = body.split(separator);
      const translatedParts = parts.map((part) => translateCore(part, depth + 1));
      if (translatedParts.some((part, index) => part !== parts[index])) {
        return translatedParts.join(separator);
      }
    }
  }

  if (body.endsWith(':')) {
    const head = body.slice(0, -1);
    const translated = lookup(head);
    if (translated) return `${translated}:`;
  }

  return body;
}

/** Translate one UI string. Keeps outer whitespace so inline JSX stays intact. */
export function tr(input: string): string {
  if (!input) return input;
  const direct = translateCore(input, 0);
  if (direct !== input) return direct;

  const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(input);
  if (!match) return input;
  const [, lead, body, trail] = match;
  if (!body) return input;

  const compact = norm(body);
  const translated = translateCore(compact, 0);
  if (translated !== compact) return lead + translated + trail;

  const bullet = /^([·—–\-•]\s*)(.+)$/.exec(body);
  if (bullet) {
    const translated = translateCore(bullet[2], 0);
    if (translated !== bullet[2]) return lead + bullet[1] + translated + trail;
  }

  return input;
}

/** Translate multi-line text (legal drafts, handoff summaries, print letters). */
export function translateMultiline(raw: string): string {
  if (!raw.includes('\n')) return tr(raw);
  const lines = raw.split('\n');
  let changed = false;
  const translated = lines.map((line) => {
    const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(line);
    if (!match || !match[2]) return line;
    const body = match[2];
    const result = tr(body);
    if (result !== body) {
      changed = true;
      return match[1] + result + match[3];
    }
    return line;
  });
  return changed ? translated.join('\n') : raw;
}

function translateNodeText(raw: string): string {
  return raw.includes('\n') ? translateMultiline(raw) : tr(raw);
}

/* ------------------------------ DOM engine -------------------------------- */

const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'] as const;

interface TextRecord {
  source: string;
  translated: string;
}

const trackedText = new WeakMap<Text, TextRecord>();
const trackedAttrs = new WeakMap<Element, Map<string, TextRecord>>();

function skipDom(element: Element | null, allowTextareaSelf = false): boolean {
  let current: Element | null = element;
  while (current) {
    const tag = current.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return true;
    // A textarea's text is the user's draft, never UI copy. Its placeholder still is.
    if (tag === 'TEXTAREA' && !(allowTextareaSelf && current === element)) return true;
    if (current.hasAttribute('data-no-i18n') || current.getAttribute('translate') === 'no') return true;
    if ((current as HTMLElement).isContentEditable) return true;
    current = current.parentElement;
  }
  return false;
}

function translateTextNode(node: Text): void {
  const raw = node.nodeValue ?? '';
  if (!raw || !raw.trim()) return;
  const parent = node.parentElement;
  if (!parent || skipDom(parent)) return;

  const previous = trackedText.get(node);
  if (previous) {
    if (raw === previous.translated) return;
    if (raw === previous.source) {
      if (previous.translated !== previous.source) node.nodeValue = previous.translated;
      return;
    }
  }

  const translated = translateNodeText(raw);
  trackedText.set(node, { source: raw, translated });
  if (translated !== raw) node.nodeValue = translated;
}

function translateAttr(element: Element, attr: string): void {
  if (skipDom(element, true) || !element.hasAttribute(attr)) return;
  const raw = element.getAttribute(attr) ?? '';
  if (!raw.trim()) return;

  let map = trackedAttrs.get(element);
  const previous = map?.get(attr);
  if (previous) {
    if (raw === previous.translated) return;
    if (raw === previous.source) {
      if (previous.translated !== previous.source) element.setAttribute(attr, previous.translated);
      return;
    }
  }

  const translated = tr(raw);
  if (!map) {
    map = new Map();
    trackedAttrs.set(element, map);
  }
  map.set(attr, { source: raw, translated });
  if (translated !== raw) element.setAttribute(attr, translated);
}

function translateElementAttrs(element: Element): void {
  if (skipDom(element, true)) return;
  for (const attr of ATTRS) translateAttr(element, attr);
}

function processTree(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const element = root as Element;
  translateElementAttrs(element);
  if (skipDom(element)) return;

  for (const child of Array.from(element.querySelectorAll('*'))) translateElementAttrs(child);

  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  for (const node of nodes) translateTextNode(node);
}

function restoreEnglish(): void {
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walk.nextNode()) nodes.push(walk.currentNode as Text);
  for (const node of nodes) {
    const record = trackedText.get(node);
    if (record && record.source !== record.translated && node.nodeValue === record.translated) {
      node.nodeValue = record.source;
    }
  }

  for (const element of Array.from(document.body.querySelectorAll('*'))) {
    const map = trackedAttrs.get(element);
    if (!map) continue;
    for (const [attr, record] of map) {
      if (record.source !== record.translated && element.getAttribute(attr) === record.translated) {
        element.setAttribute(attr, record.source);
      }
    }
  }
}

function updateMeta(lang: Lang): void {
  document.title = lang === 'es' ? ES_TITLE : EN_TITLE;
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.setAttribute('content', lang === 'es' ? ES_DESCRIPTION : EN_DESCRIPTION);
}

/* ------------------------------ print documents --------------------------- */

function translateStaticDom(root: ParentNode): void {
  const doc = root.ownerDocument ?? document;
  const walker = doc.createTreeWalker(root as Node, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const node of texts) {
    const parent = node.parentElement;
    if (!parent || skipDom(parent)) continue;
    const raw = node.nodeValue ?? '';
    if (!raw.trim()) continue;
    let translated = translateNodeText(raw);
    if (raw.includes('\n') && !parent.closest('pre, .letter-text, textarea')) {
      // HTML paragraphs in print templates often wrap across source lines.
      const flat = norm(raw);
      const flatTranslated = tr(flat);
      if (flatTranslated !== flat && translated === raw) translated = flatTranslated;
    }
    if (translated !== raw) node.nodeValue = translated;
  }

  const elements: Element[] =
    root instanceof Element
      ? [root, ...Array.from(root.querySelectorAll('*'))]
      : Array.from(root.querySelectorAll('*'));
  for (const element of elements) {
    if (skipDom(element)) continue;
    for (const attr of ATTRS) {
      const raw = element.getAttribute(attr);
      if (!raw || !raw.trim()) continue;
      const translated = tr(raw);
      if (translated !== raw) element.setAttribute(attr, translated);
    }
  }
}

/** Translate a standalone HTML print document when Spanish is active. */
export function translateHtml(html: string): string {
  if (currentLang !== 'es' || typeof DOMParser === 'undefined') return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.documentElement.lang = 'es';
  translateStaticDom(doc.documentElement);
  return `<!doctype html>\n${doc.documentElement.outerHTML}`;
}

/* ------------------------------ React provider ---------------------------- */

interface LangContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
}

const LangContext = createContext<LangContextValue>({
  lang: 'en',
  setLang: () => undefined,
  toggleLang: () => undefined,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (typeof window === 'undefined' ? 'en' : readStoredLang()));
  currentLang = lang;

  const setLang = useCallback((next: Lang) => {
    currentLang = next;
    try {
      window.localStorage.setItem(LANG_KEY, next);
    } catch {
      /* storage may be unavailable in private mode */
    }
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLang(currentLang === 'es' ? 'en' : 'es');
  }, [setLang]);

  useLayoutEffect(() => {
    currentLang = lang;
    document.documentElement.lang = lang;
    updateMeta(lang);

    if (lang !== 'es') {
      restoreEnglish();
      return undefined;
    }

    // Translate what React already rendered, then watch for new content.
    processTree(document.body);

    const observer = new MutationObserver((mutations) => {
      if (currentLang !== 'es') return;
      for (const mutation of mutations) {
        if (mutation.type === 'characterData') {
          if (mutation.target.nodeType === Node.TEXT_NODE) translateTextNode(mutation.target as Text);
        } else if (mutation.type === 'attributes') {
          if (mutation.attributeName) translateAttr(mutation.target as Element, mutation.attributeName);
        } else if (mutation.type === 'childList') {
          for (const added of Array.from(mutation.addedNodes)) processTree(added);
        }
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...ATTRS],
    });

    return () => observer.disconnect();
  }, [lang]);

  // Keep separate tabs in sync with the saved preference.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== LANG_KEY) return;
      const value = event.newValue;
      if (value === 'es' || value === 'en') {
        currentLang = value;
        setLangState(value);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const value = useMemo<LangContextValue>(() => ({ lang, setLang, toggleLang }), [lang, setLang, toggleLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang(): LangContextValue {
  return useContext(LangContext);
}
