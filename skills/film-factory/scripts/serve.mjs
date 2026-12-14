// Serve the project to watch a film in a browser: node serve.mjs [--port 5350] [--root folder] [--open]
// Then open http://localhost:5350/films/<id>/?play (space pauses, left and right step a second), or ?t=12.5 for one moment.
import { spawn } from 'node:child_process';
import { arg, serve, films, ROOT } from './lib.mjs';

const want = Number(arg('port', process.env.PORT ?? 5350));
const srv = await serve({ port: want }).catch(() => serve({ port: 0 }));   // the usual port, or any free one
console.log(`Serving ${ROOT}\n${srv.url}/`);
for (const d of films()) console.log(`  ${srv.url}/films/${d}/?play`);
if (arg('open')) {
  const target = `${srv.url}/${films().length === 1 ? `films/${films()[0]}/?play` : ''}`;
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', target]] : process.platform === 'darwin' ? ['open', [target]] : ['xdg-open', [target]];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).unref();
}
