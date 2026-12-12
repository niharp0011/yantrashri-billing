const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

function checkEndpoint(url, maxRetries = 20, delayMs = 500) {
  return new Promise((resolve, reject) => {
    let retries = 0;
    function attempt() {
      retries++;
      const req = http.get(url, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          resolve({ statusCode: res.statusCode, bodyLength: body.length });
        });
      });
      req.on('error', (err) => {
        if (retries >= maxRetries) {
          reject(err);
        } else {
          setTimeout(attempt, delayMs);
        }
      });
      req.setTimeout(3000, () => {
        req.destroy();
        if (retries >= maxRetries) {
          reject(new Error(`Timeout requesting ${url}`));
        } else {
          setTimeout(attempt, delayMs);
        }
      });
    }
    attempt();
  });
}

async function runTest() {
  console.log('[Test Suite] Starting Desktop Application Verification...');

  const exeName = process.platform === 'win32' ? 'Yantrashri Billing Pro.exe' : 'yantrashri-pos';
  const exePath = path.join(__dirname, '..', 'dist', 'win-unpacked', exeName);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;

  console.log(`[Test Suite] Launching executable: ${exePath}`);
  const child = spawn(exePath, ['--enable-logging'], {
    env,
    cwd: path.dirname(exePath),
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (d) => {
    const s = d.toString().trim();
    if (s) console.log(`[App Stdout] ${s}`);
  });

  child.stderr.on('data', (d) => {
    const s = d.toString().trim();
    if (s && !s.includes('GLDriver') && !s.includes('passthrough')) {
      console.log(`[App Stderr] ${s}`);
    }
  });

  child.on('exit', (code, signal) => {
    console.log(`[App Exit] code: ${code}, signal: ${signal}`);
  });

  try {
    console.log('[Test Suite] Waiting for server and verifying endpoints...');

    // Test 1: Check /login
    const loginRes = await checkEndpoint('http://127.0.0.1:3050/login', 30, 500);
    console.log(`[Test Passed] GET /login -> HTTP ${loginRes.statusCode} (${loginRes.bodyLength} bytes)`);

    // Test 2: Check /api/auth/me
    const authRes = await checkEndpoint('http://127.0.0.1:3050/api/auth/me', 10, 500);
    console.log(`[Test Passed] GET /api/auth/me -> HTTP ${authRes.statusCode} (${authRes.bodyLength} bytes)`);

    // Test 3: Check /pos
    const posRes = await checkEndpoint('http://127.0.0.1:3050/pos', 10, 500);
    console.log(`[Test Passed] GET /pos -> HTTP ${posRes.statusCode} (${posRes.bodyLength} bytes)`);

    // Test 4: Check /invoices
    const invoicesRes = await checkEndpoint('http://127.0.0.1:3050/invoices', 10, 500);
    console.log(`[Test Passed] GET /invoices -> HTTP ${invoicesRes.statusCode} (${invoicesRes.bodyLength} bytes)`);

    console.log('\n======================================================');
    console.log('✅ ALL DESKTOP VERIFICATION CHECKS PASSED SUCCESSFULLY!');
    console.log('======================================================\n');
  } catch (err) {
    console.error('[Test Failed]', err);
    process.exitCode = 1;
  } finally {
    console.log('[Test Suite] Terminating application cleanly...');
    child.kill('SIGTERM');
  }
}

runTest();
