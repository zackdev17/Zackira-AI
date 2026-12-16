/*
 * ZACKIRA AI - Modern WhatsApp Bot
 * (c) 2026 ZACK.
 * LICENCE : NCL
 *
 * Contact : +62 896-0686-0329
 * GitHub  : https://github.com/zackdev17
 *
 * Do not sell, monetize, or re-upload this script to other sites or repositories without explicit permission from ZACK.
 *
 * You may modify or share this script as long as you keep this header intact, do not alter the watermark, and credit ZACK as the original author and developer.
 *
 * Please don't remove or change the watermark.
 */

const K = (s) => [s, 'k'];
const I = (s) => [s, 'i'];
const P = (s) => [s, 'p'];
const X = (s) => [s, 'x'];
const cap = (w) => w[0].toUpperCase() + w.slice(1);

const DEFAULTS = {
    q: "'",
    end: '',
    v: '',
    dot: '.',
    awaitKw: '',
    block: 'brace',
    decl: (a) => [K('const '), a],
    assign: ' = ',
    ifLine: (cond) => [K('if '), X('('), ...cond, X(') {')],
    forLine: (a, list) => [K('for '), X('('), K('const '), a, K(' of '), ...list, X(') {')],
    fnLine: (name, params) => [K('function '), name, X('('), ...params, X(') {')],
    param: (v) => [v],
    and: ' && ',
    inc: (a) => [a, X('++')],
};

const braceFor = (kw, mid) => (a, list) => [K('for '), X('('), K(kw), a, typeof mid === 'string' && mid.trim() === ':' ? X(mid) : K(mid), ...list, X(') {')];
const bareFor = (mid) => (a, list) => [K('for '), a, K(mid), ...list, X(' {')];
const bareIf = (cond) => [K('if '), ...cond, X(' {')];
const typed = (type) => (v) => [K(type), v];

const LANGS = {
    ts: { name: 'TypeScript', ext: 'ts', icon: 'typescript', run: (f) => `bun run ${f}`, awaitKw: 'await ',
        header: (f) => [K('async '), K('function '), P(f), X('() {')] },
    js: { name: 'JavaScript', ext: 'js', icon: 'javascript', run: (f) => `node ${f}`, awaitKw: 'await ',
        header: (f) => [K('async '), K('function '), P(f), X('() {')] },
    python: { name: 'Python', ext: 'py', icon: 'python', run: (f) => `python ${f}`, awaitKw: 'await ', block: 'indent',
        decl: (a) => [a], and: ' and ', inc: (a) => [a, X(' += '), I('1')],
        header: (f) => [K('async '), K('def '), P(f), X('():')],
        ifLine: (cond) => [K('if '), ...cond, X(':')],
        forLine: (a, list) => [K('for '), a, K(' in '), ...list, X(':')],
        fnLine: (name, params) => [K('def '), name, X('('), ...params, X('):')] },
    java: { name: 'Java', ext: 'java', icon: 'java', run: (f) => `java ${f}`, q: '"', end: ';',
        decl: (a) => [K('var '), a], header: (f) => [K('public '), K('void '), P(f), X('() {')],
        forLine: braceFor('var ', ' : '), fnLine: (name, params) => [K('void '), name, X('('), ...params, X(') {')],
        param: typed('String ') },
    kotlin: { name: 'Kotlin', ext: 'kt', icon: 'kotlin', run: (f) => `kotlinc -script ${f}`, q: '"',
        decl: (a) => [K('val '), a], header: (f) => [K('suspend '), K('fun '), P(f), X('() {')],
        forLine: braceFor('', ' in '), fnLine: (name, params) => [K('fun '), name, X('('), ...params, X(') {')] },
    go: { name: 'Go', ext: 'go', icon: 'go', run: (f) => `go run ${f}`, q: '"',
        decl: (a) => [a], assign: ' := ', header: (f) => [K('func '), P(f), X('() {')],
        ifLine: bareIf, forLine: (a, list) => [K('for '), I('_'), X(', '), a, X(' := '), K('range '), ...list, X(' {')],
        fnLine: (name, params) => [K('func '), name, X('('), ...params, K(' int'), X(') {')] },
    rust: { name: 'Rust', ext: 'rs', icon: 'rust', run: () => 'cargo run', q: '"', end: ';',
        decl: (a) => [K('let '), a], header: (f) => [K('async '), K('fn '), P(f), X('() {')],
        ifLine: bareIf, forLine: bareFor(' in '),
        fnLine: (name, params) => [K('fn '), name, X('('), ...params, X(') {')], param: (v) => [v, K(': u8')] },
    php: { name: 'PHP', ext: 'php', icon: 'php', run: (f) => `php ${f}`, end: ';', v: '$', dot: '->',
        decl: (a) => [a], header: (f) => [K('function '), P(f), X('() {')],
        forLine: (a, list) => [K('foreach '), X('('), ...list, K(' as '), a, X(') {')], reverseFor: true },
    ruby: { name: 'Ruby', ext: 'rb', icon: 'ruby', run: (f) => `ruby ${f}`, block: 'end',
        decl: (a) => [a], inc: (a) => [a, X(' += '), I('1')], header: (f) => [K('def '), P(f)],
        ifLine: (cond) => [K('if '), ...cond], forLine: (a, list) => [K('for '), a, K(' in '), ...list],
        fnLine: (name, params) => [K('def '), name, X('('), ...params, X(')')] },
    c: { name: 'C', ext: 'c', icon: 'c', run: (f) => `gcc ${f} && ./a.out`, q: '"', end: ';',
        decl: (a) => [K('auto '), a], header: (f) => [K('void '), P(f), X('() {')],
        forLine: (a, list) => [K('while '), X('('), a, X(' < '), ...list, X(') {')],
        fnLine: (name, params) => [K('void '), name, X('('), ...params, X(') {')], param: typed('int ') },
    cpp: { name: 'C++', ext: 'cpp', icon: 'cplusplus', run: (f) => `g++ ${f} && ./a.out`, q: '"', end: ';',
        decl: (a) => [K('auto '), a], header: (f) => [K('void '), P(f), X('() {')],
        forLine: braceFor('auto ', ' : '), fnLine: (name, params) => [K('void '), name, X('('), ...params, X(') {')],
        param: typed('int ') },
    csharp: { name: 'C#', ext: 'cs', icon: 'csharp', run: () => 'dotnet run', q: '"', end: ';', awaitKw: 'await ',
        decl: (a) => [K('var '), a], header: (f) => [K('async '), K('Task '), P(cap(f)), X('() {')],
        forLine: (a, list) => [K('foreach '), X('('), K('var '), a, K(' in '), ...list, X(') {')],
        fnLine: (name, params) => [K('void '), name, X('('), ...params, X(') {')], param: typed('int ') },
    swift: { name: 'Swift', ext: 'swift', icon: 'swift', run: (f) => `swift ${f}`, q: '"', awaitKw: 'await ',
        decl: (a) => [K('let '), a], inc: (a) => [a, X(' += '), I('1')],
        header: (f) => [K('func '), P(f), X('() '), K('async'), X(' {')],
        ifLine: bareIf, forLine: bareFor(' in '),
        fnLine: (name, params) => [K('func '), name, X('('), ...params, X(') {')], param: (v) => [v, K(': Int')] },
    dart: { name: 'Dart', ext: 'dart', icon: 'dart', run: (f) => `dart run ${f}`, end: ';', awaitKw: 'await ',
        decl: (a) => [K('final '), a], header: (f) => [K('Future '), P(f), X('() '), K('async'), X(' {')],
        forLine: braceFor('var ', ' in '), fnLine: (name, params) => [K('void '), name, X('('), ...params, X(') {')] },
    lua: { name: 'Lua', ext: 'lua', icon: 'lua', run: (f) => `lua ${f}`, block: 'end',
        decl: (a) => [K('local '), a], and: ' and ', inc: (a) => [a, X('()')], header: (f) => [K('function '), P(f), X('()')],
        ifLine: (cond) => [K('if '), ...cond, K(' then')],
        forLine: (a, list) => [K('for '), a, K(' in '), ...list, K(' do')],
        fnLine: (name, params) => [K('function '), name, X('('), ...params, X(')')] },
};

const ALIASES = {
    typescript: 'ts', javascript: 'js', node: 'js', nodejs: 'js', py: 'python', kt: 'kotlin', golang: 'go', rs: 'rust',
    rb: 'ruby', 'c++': 'cpp', 'c#': 'csharp', cs: 'csharp',
};

function findLang(text) {
    const key = String(text || '').trim().toLowerCase();
    const id = ALIASES[key] || key;
    return Object.prototype.hasOwnProperty.call(LANGS, id) ? id : null;
}

const COMMENT = { python: '#', ruby: '#', lua: '--' };
const PRINT = {
    ts: 'console.log', js: 'console.log', python: 'print', java: 'System.out.println', kotlin: 'println', go: 'fmt.Println',
    rust: 'println!', php: 'echo', ruby: 'puts', c: 'printf', cpp: 'std::cout', csharp: 'Console.WriteLine', swift: 'print', dart: 'print', lua: 'print',
};
const LIST = {
    java: ['{', '}'], c: ['{', '}'], cpp: ['{', '}'], lua: ['{', '}'], go: ['[]any{', '}'], kotlin: ['listOf(', ')'],
    rust: ['vec![', ']'], csharp: ['new[] {', '}'],
};

function templatesFor(id) {
    const L = { ...DEFAULTS, ...LANGS[id] };
    const V = (w) => I(L.v + w);
    const Q = (w) => [`${L.q}${w}${L.q}`, 's'];
    const D = X(L.dot);
    const F = (s) => [s, 'f'];
    const list = (words) => words.flatMap((w, n) => (n ? [X(', '), V(w)] : [V(w)]));
    const params = (words) => words.flatMap((w, n) => (n ? [X(', '), ...L.param(V(w))] : L.param(V(w))));
    const aw = L.awaitKw ? [K(L.awaitKw)] : [];
    const ms = (words) => `${(words.join('').length * 7) % 40 + 3}ms`;

    const stmt = (toks, log) => ({ toks: L.end ? [...toks, X(L.end)] : toks, log });
    const open = (toks, log) => ({ toks, log, open: true });
    const call = (a, b, rest) =>
        stmt([...aw, V(a), D, P(b), X('('), ...list(rest), X(')')], [`✓ ${a}.${b}(${rest.join(', ')}) ${ms([a, b, ...rest])}`, 'ok']);
    const print = (values, words) => {
        const log = [words.join(' '), 'out'];
        if (id === 'php') return stmt([F('echo '), ...values], log);
        if (id === 'cpp') return stmt([F('std::cout'), X(' << '), ...values.map((t) => (t[0] === ', ' ? X(' << ') : t))], log);
        return stmt([F(PRINT[id]), X('('), ...values, X(')')], log);
    };
    const comment = (words) => ({ toks: [[`${COMMENT[id] || '//'} ${words.join(' ')}`, 'c']] });
    const array = (name, words) => {
        const [a, b] = LIST[id] || ['[', ']'];
        return stmt([...L.decl(V(name)), X(L.assign), X(a), ...list(words), X(b)], [`${name}[] ← ${words.length} item`, 'info']);
    };
    const set = (target, value, shown) => stmt([...target, X(' = '), ...value], [shown, 'dim']);
    const ret = (toks, shown) => stmt([K('return '), ...toks], [`← ${shown}`, 'info']);
    const assign = (a, value, shown) => stmt([...L.decl(V(a)), X(L.assign), ...value], [`${a} = ${shown}`, 'dim']);
    const when = (cond, shown) => open(L.ifLine(cond), [`? ${shown} → true`, 'info']);
    const loopWhile = (a, b) => {
        const cond = [V(a), D, P(b)];
        const toks =
            id === 'python' ? [K('while '), ...cond, X(':')]
            : id === 'ruby' ? [K('while '), ...cond]
            : id === 'lua' ? [K('while '), ...cond, K(' do')]
            : id === 'go' ? [K('for '), ...cond, X(' {')]
            : ['rust', 'swift'].includes(id) ? [K('while '), ...cond, X(' {')]
            : [K('while '), X('('), ...cond, X(') {')];
        return open(toks, [`↻ menunggu ${a}.${b}`, 'info']);
    };

    return {
        1: [
            ([a]) => stmt([...aw, P(a), X('()')], [`✓ ${a}() ${ms([a])}`, 'ok']),
            ([a]) => print([Q(a)], [a]),
            ([a]) => ret([V(a)], a),
            ([a]) => comment([a]),
            ([a]) => stmt(L.inc(V(a)), [`${a} → ${a.length}`, 'dim']),
            ([a]) => print([V(a)], [a]),
        ],
        2: [
            ([a, b]) => assign(a, [Q(b)], `"${b}"`),
            ([a, b]) => when([V(a), D, P(b)], `${a}.${b}`),
            ([a, b]) => print([Q(`${a} ${b}`)], [a, b]),
            ([a, b]) => call(a, b, []),
            ([a, b]) => comment([a, b]),
            ([a, b]) => array(a, [b]),
            ([a, b]) => loopWhile(a, b),
            ([a, b]) => set([V(a), D, P(b)], [K(id === 'python' ? 'True' : 'true')], `${a}.${b} diset true`),
            ([a, b]) => ret([V(a), D, P(b)], `${a}.${b}`),
        ],
        3: [
            ([a, b, c]) => call(a, b, [c]),
            ([a, b, c]) => print([Q(a), X(', '), V(b), D, P(c)], [a, b, c]),
            ([a, b, c]) => open(L.reverseFor
                ? [K('foreach '), X('('), V(a), D, P(b), K(' as '), V(c), X(') {')]
                : L.forLine(V(a), [V(b), D, P(c)]), [`↻ ${a}: ${(a.length % 3) + 2}x`, 'info']),
            ([a, b, c]) => assign(a, [V(b), D, P(c)], `${b}.${c}`),
            ([a, b, c]) => array(a, [b, c]),
            ([a, b, c]) => open(L.fnLine(P(a), params([b, c])), [`ƒ ${a}(${b}, ${c}) siap`, 'dim']),
            ([a, b, c]) => comment([a, b, c]),
            ([a, b, c]) => set([V(a), D, P(b)], [Q(c)], `${a}.${b} = "${c}"`),
            ([a, b, c]) => stmt([...aw, V(a), D, P(b), D, P(c), X('()')], [`✓ ${a}.${b}.${c}() ${ms([a, b, c])}`, 'ok']),
        ],
        4: [
            ([a, b, c, d]) => call(a, b, [c, d]),
            ([a, b, c, d]) => print([Q(`${a} ${b}`), X(', '), V(c), X(', '), V(d)], [a, b, c, d]),
            ([a, b, c, d]) => assign(a, [P(b), X('('), ...list([c, d]), X(')')], `${b}(${c}, ${d})`),
            ([a, b, c, d]) => array(a, [b, c, d]),
            ([a, b, c, d]) => when([V(a), D, P(b), X(L.and), V(c), D, P(d)], `${a}.${b} & ${c}.${d}`),
            ([a, b, c, d]) => comment([a, b, c, d]),
            ([a, b, c, d]) => stmt([V(a), D, P(b), X('('), V(c), X(')'), D, P(d), X('()')], [`✓ ${a}.${b}(${c}).${d}() ${ms([a, b, c, d])}`, 'ok']),
        ],
    };
}

const langInfo = (id) => ({ ...DEFAULTS, ...LANGS[id] });

module.exports = { LANGS, findLang, templatesFor, langInfo };
