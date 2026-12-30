import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import YAML from 'yaml';
import { run, toLines } from '../shell.js';

const files = { 'a.txt': ['uno 10', 'due 9', 'uno 10', 'tre'], 'b.csv': ['x,y,z', '1,2,3'] };

test('comandi e pipe', () => {
  assert.deepEqual(run('ls', files), ['a.txt', 'b.csv']);
  assert.deepEqual(run("cat a.txt | grep uno | wc -l", files), ['2']);
  assert.deepEqual(run('sort a.txt | uniq -c | sort -rn | head -1', files), ['      2 uno 10']);
  assert.deepEqual(run('tail -n 1 a.txt', files), ['tre']);
  assert.deepEqual(run('cut -d , -f 1,3 b.csv', files), ['x,z', '1,3']);
  assert.deepEqual(run('cut -d, -f2- b.csv', files), ['y,z', '2,3']);
  assert.deepEqual(run("awk -F, '{print $NF, $(NF-1)}' b.csv", files), ['z y', '3 2']);
  assert.deepEqual(run('grep -vc uno a.txt', files), ['2']);
  assert.deepEqual(run("grep -oE '[0-9]+' a.txt", files), ['10', '9', '10']);
  assert.deepEqual(run('', files), []);
});

test('senza -E il punto interrogativo e il più sono caratteri normali, come in grep', () => {
  const f = { x: ['a+b', 'aab'] };
  assert.deepEqual(run("grep 'a+b' x", f), ['a+b']);
  assert.deepEqual(run("grep -E 'a+b' x", f), ['aab']);
  assert.deepEqual(run("grep 'a\\+b' x", f), ['aab']);
});

test('errori chiari', () => {
  assert.throws(() => run('rm -rf /', files), /rm: comando non disponibile/);
  assert.throws(() => run('cat manca', files), /file inesistente/);
  assert.throws(() => run('cat a.txt > b', files), /non è disponibile/);
  assert.throws(() => run('grep "uno a.txt', files), /apice/);
  assert.throws(() => run('ls | ', files), /incompleta/);
  assert.throws(() => run('grep -E "(" a.txt', files), /non valida/);
  assert.throws(() => run('constructor', files), /non disponibile/);
  assert.throws(() => run('cat __proto__', files), /inesistente/);
  assert.throws(() => run('grep uno', files), /indica un file/);
});

// Ogni laboratorio dichiara il comando che porta alla risposta: qui si controlla che sia vero.
const root = 'src/content/corsi';
const courses = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
for (const course of courses) {
  for (const name of readdirSync(path.join(root, course)).filter((f) => f.endsWith('.lab.yaml'))) {
    test(`le risposte di ${course}/${name} si ricavano dai file`, () => {
      const lab = YAML.parse(readFileSync(path.join(root, course, name), 'utf8'));
      const data = Object.fromEntries(lab.file.map((f) => [f, toLines(readFileSync(path.join(root, course, f), 'utf8'))]));
      for (const question of lab.domande.filter((d) => d.verifica)) {
        const output = run(question.verifica, data);
        assert.equal(output.length, 1, question.id);
        assert.ok(question.risposte.includes(output[0].trim()), `${question.id}: ${output[0]}`);
      }
    });
  }
}
