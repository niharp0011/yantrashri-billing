const { spawn } = require('child_process');
const path = require('path');

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
env.ELECTRON_START_STANDALONE = '1';

const electronBinary = path.join(__dirname, '..', 'node_modules', 'electron', 'dist', 'electron.exe');
const child = spawn(electronBinary, [path.join(__dirname, '..', 'electron', 'main.js')], {
  stdio: 'inherit',
  env,
});

child.on('exit', (code) => {
  process.exit(code || 0);
});
