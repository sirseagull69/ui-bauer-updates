// Schein-Claude-Code für test/ablauf.js: verhält sich je nach SCHEIN wie verschiedene Versionen
const a = process.argv.slice(2), art = process.env.SCHEIN || 'gut', aus = m => process.stdout.write(JSON.stringify(m) + '\n');
const kennt = { alt: ['--tools', '--max-turns'], uralt: ['--tools', '--disallowedTools'] }[art] || [];
const fremd = a.find(x => kennt.includes(x));
if (fremd) { process.stderr.write("error: unknown option '" + fremd + "'\n"); process.exit(1); }
process.stdin.resume(); process.stdin.on('data', () => {}); process.stdin.on('end', () => {
  aus({ type: 'system', subtype: 'init', model: 'claude-test', tools: art === 'werkzeuge' ? ['Bash', 'Read'] : art === 'stumm' ? undefined : [] });
  setTimeout(() => { aus({ type: 'result', subtype: 'success', is_error: false, result: JSON.stringify(a) }); }, art === 'werkzeuge' ? 300 : 0);
});
