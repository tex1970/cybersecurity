// Una piccola shell che gira nel browser: legge solo i file del laboratorio e non esegue nulla sul server.
// Copre i comandi che servono per analizzare un log, con le opzioni più usate.

/** Divide la riga in parole e pipe, rispettando gli apici. */
export function tokenize(line) {
  const stages = [[]];
  let word = null;
  let quote = '';
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = '';
      else word += c;
    } else if (c === "'" || c === '"') {
      quote = c;
      word ??= '';
    } else if (c === '\\' && i + 1 < line.length) {
      word = (word ?? '') + line[(i += 1)];
    } else if (c === '|') {
      if (word !== null) stages.at(-1).push(word);
      word = null;
      stages.push([]);
    } else if (/\s/.test(c)) {
      if (word !== null) stages.at(-1).push(word);
      word = null;
    } else if ('<>;&`'.includes(c)) {
      throw new Error(`"${c}" non è disponibile in questo laboratorio`);
    } else word = (word ?? '') + c;
  }
  if (quote) throw new Error('manca un apice di chiusura');
  if (word !== null) stages.at(-1).push(word);
  if (stages.length > 1 && stages.some((stage) => stage.length === 0)) throw new Error('una pipe è incompleta');
  return stages;
}

/** Separa opzioni e argomenti; withValue elenca le opzioni che ne vogliono uno. */
function options(args, flags, withValue = '') {
  const opts = {};
  const rest = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--') {
      rest.push(...args.slice(i + 1));
      break;
    }
    if (!/^-[a-zA-Z0-9]/.test(arg)) {
      rest.push(arg);
      continue;
    }
    for (let j = 1; j < arg.length; j += 1) {
      const flag = arg[j];
      if (withValue.includes(flag)) {
        opts[flag] = arg.slice(j + 1) || args[(i += 1)];
        if (opts[flag] === undefined) throw new Error(`l’opzione -${flag} vuole un valore`);
        break;
      }
      if (!flags.includes(flag)) throw new Error(`opzione -${flag} non disponibile`);
      opts[flag] = true;
    }
  }
  return { opts, rest };
}

function compile(pattern, extended, ignoreCase) {
  // Senza -E, come in grep, i simboli + ? | ( ) { } sono caratteri normali.
  const source = extended ? pattern : pattern.replace(/\\?[+?|(){}]/g, (m) => (m.length === 2 ? m[1] : `\\${m}`));
  try {
    return new RegExp(source, ignoreCase ? 'gi' : 'g');
  } catch {
    throw new Error('espressione regolare non valida');
  }
}

const count = (value, name) => {
  if (!/^\d+$/.test(value)) throw new Error(`${name}: numero di righe non valido`);
  return Number(value);
};

// "head -5" è una scorciatoia storica di "head -n 5".
const shorthand = (args) => args.flatMap((arg) => (/^-\d+$/.test(arg) ? ['-n', arg.slice(1)] : [arg]));

const commands = {
  help: () => HELP,
  ls: (_, __, files) => Object.keys(files),
  cat: (args, input, files) => source(options(args, '').rest, input, files),
  head(args, input, files) {
    const { opts, rest } = options(shorthand(args), '', 'n');
    return source(rest, input, files).slice(0, count(opts.n ?? '10', 'head'));
  },
  tail(args, input, files) {
    const { opts, rest } = options(shorthand(args), '', 'n');
    const n = count(opts.n ?? '10', 'tail');
    return n ? source(rest, input, files).slice(-n) : [];
  },
  grep(args, input, files) {
    const { opts, rest } = options(args, 'ivcoEF');
    if (!rest.length) throw new Error('scrivi che cosa cercare');
    const [pattern, ...names] = rest;
    const regex = compile(opts.F ? pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : pattern, opts.E || opts.F, opts.i);
    const lines = source(names, input, files);
    const matches = lines.filter((text) => {
      regex.lastIndex = 0;
      return regex.test(text) !== Boolean(opts.v);
    });
    if (opts.c) return [String(matches.length)];
    if (opts.o) return opts.v ? [] : matches.flatMap((text) => text.match(regex).filter(Boolean));
    return matches;
  },
  wc(args, input, files) {
    const { opts, rest } = options(args, 'lwc');
    const lines = source(rest, input, files);
    const words = lines.reduce((n, l) => n + l.split(/\s+/).filter(Boolean).length, 0);
    const bytes = lines.reduce((n, l) => n + l.length + 1, 0);
    const all = !opts.l && !opts.w && !opts.c;
    return [[(all || opts.l) && lines.length, (all || opts.w) && words, (all || opts.c) && bytes].filter((n) => n !== false && n !== undefined).join(' ')];
  },
  sort(args, input, files) {
    const { opts, rest } = options(args, 'nru');
    const number = (text) => Number.parseFloat(text) || 0;
    const text = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    let lines = [...source(rest, input, files)].sort((a, b) => (opts.n && number(a) - number(b)) || text(a, b));
    if (opts.u) lines = [...new Set(lines)];
    return opts.r ? lines.reverse() : lines;
  },
  uniq(args, input, files) {
    const { opts, rest } = options(args, 'cd');
    const groups = [];
    for (const line of source(rest, input, files)) {
      if (groups.at(-1)?.line === line) groups.at(-1).n += 1;
      else groups.push({ line, n: 1 });
    }
    return groups.filter((g) => !opts.d || g.n > 1).map((g) => (opts.c ? `${String(g.n).padStart(7)} ${g.line}` : g.line));
  },
  cut(args, input, files) {
    const { opts, rest } = options(args, '', 'df');
    if (!opts.f) throw new Error('indica i campi con -f');
    const delimiter = opts.d ?? '\t';
    const wanted = opts.f.split(',').map((part) => {
      const [, from, dash, to] = part.match(/^(\d*)(-?)(\d*)$/) ?? [];
      if (!from && !to) throw new Error('elenco dei campi non valido');
      return [Number(from || 1), dash ? Number(to || Infinity) : Number(from)];
    });
    return source(rest, input, files).map((line) => {
      const fields = line.split(delimiter);
      if (fields.length === 1) return line;
      return fields.filter((_, i) => wanted.some(([a, b]) => i + 1 >= a && i + 1 <= b)).join(delimiter);
    });
  },
  awk(args, input, files) {
    const { opts, rest } = options(args, '', 'F');
    const [program = '', ...names] = rest;
    const body = program.match(/^\s*\{\s*print\s*(.*?)\s*\}\s*$/);
    if (!body) throw new Error("qui awk accetta solo '{print $1, $2}'");
    const pieces = body[1] === '' ? ['$0'] : body[1].split(/\s*,\s*/);
    const readers = pieces.map((piece) => {
      const field = piece.match(/^\$(?:(\d+)|NF|\(NF\s*-\s*(\d+)\))$/);
      if (!field) throw new Error(`awk: "${piece}" non è un campo`);
      if (field[1] === '0') return (_, line) => line;
      if (field[1]) return (fields) => fields[Number(field[1]) - 1] ?? '';
      return (fields) => fields[fields.length - 1 - Number(field[2] ?? 0)] ?? '';
    });
    return source(names, input, files).map((line) => {
      const fields = opts.F ? line.split(opts.F) : line.trim().split(/\s+/);
      return readers.map((read) => read(fields, line)).join(' ');
    });
  },
};

const HELP = [
  'ls                     elenca i file',
  'cat FILE               mostra un file',
  'head -n 20 FILE        prime righe (tail: ultime)',
  "grep 'testo' FILE      righe che contengono il testo",
  '                       -c conta, -v esclude, -i ignora le maiuscole, -o solo il testo trovato, -E regex estese',
  "awk '{print $3}'       stampa una colonna ($NF è l’ultima)",
  "cut -d ' ' -f 1        stampa un campo",
  'sort                   ordina (-n numeri, -r inverso, -u senza doppioni)',
  'uniq -c                conta le righe uguali vicine: prima serve sort',
  'wc -l                  conta le righe',
  'clear                  pulisce lo schermo',
  'I comandi si uniscono con |, per esempio: grep Failed auth.log | wc -l',
];

function source(names, input, files) {
  if (!names.length) {
    if (input === null) throw new Error('indica un file oppure usa una pipe');
    return input;
  }
  return names.flatMap((name) => {
    const file = name.replace(/^\.\//, '');
    if (!Object.hasOwn(files, file)) throw new Error(`${name}: file inesistente`);
    return files[file];
  });
}

/** Esegue una riga di comando su file già divisi in righe. */
export function run(line, files) {
  const stages = tokenize(line);
  if (!stages[0].length) return [];
  let output = null;
  for (const [name, ...args] of stages) {
    if (!Object.hasOwn(commands, name)) throw new Error(`${name}: comando non disponibile. Scrivi help per l’elenco`);
    try {
      output = commands[name](args, output, files);
    } catch (error) {
      throw new Error(error.message.startsWith(name) ? error.message : `${name}: ${error.message}`);
    }
  }
  return output;
}

export const toLines = (text) => text.replace(/\n$/, '').split('\n');
