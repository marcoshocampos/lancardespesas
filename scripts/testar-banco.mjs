#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ARQUIVO_ENV = '.env';

// Corta no primeiro =: a URL tem = na query string.
function lerDoEnv(chave) {
  if (!existsSync(ARQUIVO_ENV)) return null;
  for (const linha of readFileSync(ARQUIVO_ENV, 'utf8').split(/\r?\n/)) {
    const limpa = linha.trim();
    if (limpa.startsWith('#') || !limpa.includes('=')) continue;
    const corte = limpa.indexOf('=');
    if (limpa.slice(0, corte).trim() !== chave) continue;
    return limpa
      .slice(corte + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
  }
  return null;
}

function endpoint(url) {
  try {
    return new URL(url).host.split('.')[0];
  } catch {
    return null;
  }
}

function abortar(mensagem) {
  console.error(`\n${mensagem}\n`);
  process.exit(1);
}

const urlTeste = lerDoEnv('DATABASE_URL_TESTE');
if (!urlTeste) {
  abortar(
    'DATABASE_URL_TESTE nao esta no .env.\n' +
      'Crie uma branch no Neon so para teste e aponte essa variavel para ela.\n' +
      'NAO use a URL de producao: esta suite apaga todo lancamento que encontrar.',
  );
}

const urlProducao = lerDoEnv('DATABASE_URL');
if (urlProducao && endpoint(urlProducao) === endpoint(urlTeste)) {
  abortar(
    'DATABASE_URL_TESTE aponta para o MESMO endpoint da DATABASE_URL.\n' +
      'Recuso rodar: a suite apagaria a financa real do casal.',
  );
}

console.log(`Testes de banco contra o endpoint ${endpoint(urlTeste)} (nao o de producao).\n`);

const urlTesteDireta = urlTeste.replace('-pooler.', '.');
const prismaCli = fileURLToPath(new URL('../node_modules/prisma/build/index.js', import.meta.url));
const migracao = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: urlTesteDireta, DIRECT_URL: urlTesteDireta },
});
if (migracao.status !== 0) {
  abortar('Nao consegui aplicar as migrations no banco de teste. A suite nao rodou.');
}

const vitest = fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url));
if (!existsSync(vitest)) {
  abortar(`Nao achei o vitest em ${vitest}. Rode \`npm install\`.`);
}

// Em serie de proposito: nao paralelize sem dar a cada arquivo o proprio banco.
const filho = spawn(
  process.execPath,
  [vitest, 'run', '--no-file-parallelism', ...process.argv.slice(2)],
  {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: urlTeste, TESTE_DESTRUTIVO: '1' },
  },
);

filho.on('exit', (codigo) => process.exit(codigo ?? 1));
