// Schein-Claude-Code für test/ablauf.js: verhält sich je nach SCHEIN wie verschiedene Versionen
const a = process.argv.slice(2), art = process.env.SCHEIN || 'gut', aus = m => process.stdout.write(JSON.stringify(m) + '\n');
const kennt = { alt: ['--tools', '--max-turns'], uralt: ['--tools', '--disallowedTools'] }[art] || [];
const fremd = a.find(x => kennt.includes(x));
if (fremd) { process.stderr.write("error: unknown option '" + fremd + "'\n"); process.exit(1); }
process.stdin.resume(); process.stdin.on('data', () => {}); process.stdin.on('end', () => {
  aus({ type: 'system', subtype: 'init', model: 'claude-test', tools: art === 'werkzeuge' ? ['Bash', 'Read'] : art === 'stumm' ? undefined : [] });
  // Kein Durchkommen: drei neue Versuche, danach geht es weiter („warten“) oder Schluss („weg“)
  if (art === 'warten' || art === 'weg') { for (const attempt of [1, 2, 3]) aus({ type: 'system', subtype: 'api_retry', attempt, max_retries: 10, error_status: art === 'warten' ? 529 : null });
    if (art === 'warten') aus({ type: 'stream_event', event: { type: 'message_start' } }); else return aus({ type: 'result', subtype: 'success', is_error: true, result: 'API Error: Unable to connect to API (ECONNREFUSED)' }); }
  setTimeout(() => { aus({ type: 'result', subtype: 'success', is_error: false, result: JSON.stringify(a) }); }, art === 'werkzeuge' ? 300 : 0);
});
