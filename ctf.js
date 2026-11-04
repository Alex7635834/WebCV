/*
 * faux backoffice vulnérable à une injection SQL.
 * Tout est simulé côté navigateur : aucune vraie base de données,
 * aucune requête réseau. Un petit moteur SQL (tokenizer + parser)
 * évalue la clause WHERE sur une table fictive en mémoire.
 */
(() => {
  'use strict';

  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* ignore */ } }
  };
  store.set('ctf_bo', '1');

  // Mots de passe aléatoires à chaque chargement : impossible à deviner.
  const rnd = () => {
    const a = new Uint32Array(4);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => (a[i] = Math.random() * 2 ** 32));
    return [...a].map(n => n.toString(36)).join('');
  };

  const decode = (b64, key) => {
    const bin = atob(b64);
    let out = '';
    for (let i = 0; i < bin.length; i++) out += String.fromCharCode(bin.charCodeAt(i) ^ key.charCodeAt(i % key.length));
    return out;
  };

  const USERS = [
    { id: 1, username: 'admin', password: rnd(), role: 'administrateur', note: () => decode('MT0XSDwfDlEVLx9cDBEmUzoBBFsLSh4=', 'polycyber') },
    { id: 2, username: 'alexandre', password: rnd(), role: 'élève-ingénieur', note: () => 'Disponible pour un PFE dès février 2027' },
    { id: 3, username: 'recruteur', password: rnd(), role: 'invité', note: () => 'Bienvenue ! Le flag est réservé à admin.' }
  ];
  const COLUMNS = ['id', 'username', 'password', 'role'];

  /* ---------- Tokenizer ---------- */
  class SqlError extends Error {}

  function tokenize(src) {
    const t = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '-' && src[i + 1] === '-') break;           // commentaire SQL
      if (c === '#') break;                                   // commentaire MySQL
      if (c === ';') {
        const rest = src.slice(i + 1).replace(/(--|#).*$/s, '').trim();
        if (rest && !/^'?$/.test(rest)) throw new SqlError('Requêtes multiples (stacked queries) désactivées.');
        t.push({ type: 'end', pos: i }); break;
      }
      if (c === "'") {
        let j = i + 1, val = '';
        for (;;) {
          if (j >= src.length) throw new SqlError(`You have an error in your SQL syntax near '${src.slice(i, i + 24)}' : chaîne non terminée`);
          if (src[j] === "'" && src[j + 1] === "'") { val += "'"; j += 2; continue; }
          if (src[j] === "'") break;
          val += src[j++];
        }
        t.push({ type: 'str', value: val, pos: i });
        i = j + 1; continue;
      }
      if (/\d/.test(c)) {
        let j = i; while (j < src.length && /[\d.]/.test(src[j])) j++;
        t.push({ type: 'num', value: parseFloat(src.slice(i, j)), pos: i }); i = j; continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        let j = i; while (j < src.length && /\w/.test(src[j])) j++;
        const w = src.slice(i, j), up = w.toUpperCase();
        if (['AND', 'OR', 'NOT', 'TRUE', 'FALSE', 'LIKE'].includes(up)) t.push({ type: 'kw', value: up, pos: i });
        else if (['UNION', 'SELECT', 'DROP', 'DELETE', 'UPDATE', 'INSERT', 'SLEEP'].includes(up))
          throw new SqlError(`Mot-clé ${up} désactivé.`);
        else t.push({ type: 'id', value: w.toLowerCase(), pos: i });
        i = j; continue;
      }
      if (c === '|' && src[i + 1] === '|') { t.push({ type: 'kw', value: 'OR', pos: i }); i += 2; continue; }
      if (c === '&' && src[i + 1] === '&') { t.push({ type: 'kw', value: 'AND', pos: i }); i += 2; continue; }
      if (c === '!' && src[i + 1] === '=') { t.push({ type: 'op', value: '!=', pos: i }); i += 2; continue; }
      if (c === '<' && src[i + 1] === '>') { t.push({ type: 'op', value: '!=', pos: i }); i += 2; continue; }
      if (c === '=' ) { t.push({ type: 'op', value: '=', pos: i }); i++; continue; }
      if (c === '(' || c === ')') { t.push({ type: c, pos: i }); i++; continue; }
      throw new SqlError(`You have an error in your SQL syntax near '${src.slice(i, i + 20)}'`);
    }
    return t;
  }

  /* ---------- Parser (précédence SQL : NOT > AND > OR) ---------- */
  function parse(tokens, src) {
    let k = 0;
    const peek = () => tokens[k];
    const near = () => (peek() ? `'${src.slice(peek().pos, peek().pos + 20)}'` : 'end of query');
    const isKw = v => peek() && peek().type === 'kw' && peek().value === v;

    const atom = () => {
      const tk = peek();
      if (!tk) throw new SqlError('You have an error in your SQL syntax near end of query');
      if (tk.type === '(') { k++; const e = or(); if (!peek() || peek().type !== ')') throw new SqlError(`Parenthèse manquante near ${near()}`); k++; return e; }
      if (tk.type === 'str' || tk.type === 'num') { k++; return { t: 'lit', v: tk.value }; }
      if (tk.type === 'kw' && (tk.value === 'TRUE' || tk.value === 'FALSE')) { k++; return { t: 'lit', v: tk.value === 'TRUE' ? 1 : 0 }; }
      if (tk.type === 'id') {
        if (!COLUMNS.includes(tk.value)) throw new SqlError(`Unknown column '${tk.value}' in 'where clause'`);
        k++; return { t: 'col', v: tk.value };
      }
      throw new SqlError(`You have an error in your SQL syntax near ${near()}`);
    };
    const cmp = () => {
      const l = atom();
      if (peek() && (peek().type === 'op' || isKw('LIKE'))) { const op = peek().value; k++; return { t: 'cmp', op, l, r: atom() }; }
      return l;
    };
    const not = () => (isKw('NOT') ? (k++, { t: 'not', e: not() }) : cmp());
    const and = () => { let e = not(); while (isKw('AND')) { k++; e = { t: 'and', l: e, r: not() }; } return e; };
    const or = () => { let e = and(); while (isKw('OR')) { k++; e = { t: 'or', l: e, r: and() }; } return e; };

    const ast = or();
    if (peek() && peek().type !== 'end') throw new SqlError(`You have an error in your SQL syntax near ${near()}`);
    return ast;
  }

  /* ---------- Évaluation (sémantique « à la MySQL ») ---------- */
  const num = v => (typeof v === 'number' ? v : parseFloat(v) || 0);
  const truthy = v => num(v) !== 0;
  function evaluate(n, row) {
    switch (n.t) {
      case 'lit': return n.v;
      case 'col': return row[n.v];
      case 'not': return truthy(evaluate(n.e, row)) ? 0 : 1;
      case 'and': return truthy(evaluate(n.l, row)) && truthy(evaluate(n.r, row)) ? 1 : 0;
      case 'or': return truthy(evaluate(n.l, row)) || truthy(evaluate(n.r, row)) ? 1 : 0;
      case 'cmp': {
        const a = evaluate(n.l, row), b = evaluate(n.r, row);
        let eq;
        if (n.op === 'LIKE') {
          const re = new RegExp('^' + String(b).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i');
          return re.test(String(a)) ? 1 : 0;
        }
        if (typeof a === 'number' || typeof b === 'number') eq = num(a) === num(b);
        else eq = String(a).toLowerCase() === String(b).toLowerCase();
        return (n.op === '=' ? eq : !eq) ? 1 : 0;
      }
    }
    return 0;
  }

  function runQuery(u, p) {
    const where = `username = '${u}' AND password = '${p}'`;
    const ast = parse(tokenize(where), where);
    return USERS.filter(r => truthy(evaluate(ast, r)));
  }

  /* ---------- UI ---------- */
  const form = document.getElementById('login');
  const res = document.getElementById('result');
  let fails = 0;

  const say = (cls, ...nodes) => {
    res.className = 'bo-result ' + cls;
    res.textContent = '';
    nodes.forEach(n => res.append(n));
  };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };

  form.addEventListener('submit', e => {
    e.preventDefault();
    let rows;
    try {
      rows = runQuery(form.u.value, form.p.value);
    } catch (err) {
      if (err instanceof SqlError) return say('err', 'ERROR 1064 (42000): ' + err.message);
      throw err;
    }

    if (!rows.length) {
      fails++;
      return say('deny', fails >= 3 ? 'Identifiants invalides. (Les mots de passe sont aléatoires : inutile de bruteforcer.)' : 'Identifiants invalides.');
    }

    const user = rows[0];
    if (user.username !== 'admin') {
      return say('deny', `Connecté en tant que ${user.username}. Ce compte n'a pas accès au flag.`);
    }

    store.set('ctf_sqli', '1');
    const link = el('a', '', "Bien joué, vous pouvez m'envoyer le flag par mail, c'est un bon sujet de discussion ! Continuer la lecture.");
    link.href = 'index.html#challenge';
    say('ok', 'Bienvenue, admin.', el('span', 'bo-flag', user.note()), link);
  });
})();
