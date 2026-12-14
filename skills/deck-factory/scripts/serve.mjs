// Serve the project for a live run: node serve.mjs [--port 5340] [--root folder] [--open]
// Then present from http://localhost:5340/decks/<id>/ in Chrome or Edge.
import { spawn } from 'node:child_process';
import { arg, serve, decks, ROOT } from './lib.mjs';

const want = Number(arg('port', process.env.PORT ?? 5340));
const srv = await serve({ port: want }).catch(() => serve({ port: 0 }));   // the usual port, or any free one
console.log(`Serving ${ROOT}\n${srv.url}/`);
for (const d of decks()) console.log(`  ${srv.url}/decks/${d}/`);
if (arg('open')) {
  const target = `${srv.url}/${decks().length === 1 ? `decks/${decks()[0]}/` : ''}`;
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', target]] : process.platform === 'darwin' ? ['open', [target]] : ['xdg-open', [target]];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).unref();
}
