const { spawn } = require('child_process');
const http = require('http');

const HOST = '127.0.0.1';
const STARTUP_TIMEOUT_MS = 10000;

function parseRequestedPort(value) {
  if (!value) return null;

  const port = Number(value);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT: ${value}`);
  }
  return port;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = http.createServer();
    probe.once('error', reject);
    probe.listen(0, HOST, () => {
      const address = probe.address();
      probe.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(address.port);
      });
    });
  });
}

function waitForServer(url, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    let settled = false;

    const tryConnect = () => {
      if (settled) return;

      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode === 200) {
          settled = true;
          resolve();
        } else {
          retry();
        }
      });
      req.on('error', retry);
      req.setTimeout(500, retry);
    };

    const retry = () => {
      if (settled) return;
      if (Date.now() - start > timeoutMs) {
        settled = true;
        reject(new Error(`Server did not become available at ${url}`));
        return;
      }
      setTimeout(tryConnect, 100);
    };

    tryConnect();
  });
}

function waitForServerReady(server, url, output, port, timeoutMs = STARTUP_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const readyText = `Static server running on ${url}`;

    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearInterval(interval);
      clearTimeout(timeout);
      server.off('exit', onExit);
      server.off('error', onError);
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    };

    const checkOutput = () => {
      if (!output().includes(readyText)) return;
      waitForServer(url, 2000).then(() => finish(), finish);
    };

    const onExit = (code, signal) => {
      finish(new Error(`Static server exited before it was ready (code ${code}, signal ${signal})`));
    };

    const onError = (error) => {
      finish(error);
    };

    const interval = setInterval(checkOutput, 50);
    const timeout = setTimeout(() => {
      finish(new Error(`Static server did not report readiness on port ${port}`));
    }, timeoutMs);

    server.once('exit', onExit);
    server.once('error', onError);
    checkOutput();
  });
}

function waitForServerExit(server, shouldIgnoreExit) {
  return new Promise((_, reject) => {
    server.once('exit', (code, signal) => {
      if (shouldIgnoreExit()) return;
      reject(new Error(`Static server exited unexpectedly (code ${code}, signal ${signal})`));
    });
    server.once('error', reject);
  });
}

function waitForBindError(server, port) {
  return new Promise((_, reject) => {
    server.stderr.on('data', (data) => {
      const text = data.toString();
      if (/EADDRINUSE|failed to bind|address already in use/i.test(text)) {
        reject(new Error(`Static server could not bind port ${port}`));
      }
    });
  });
}

function waitForProcessExit(proc, timeoutMs = 2000) {
  if (proc.exitCode !== null || proc.signalCode !== null) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const timeout = setTimeout(resolve, timeoutMs);
    proc.once('exit', () => {
      clearTimeout(timeout);
      resolve();
    });
  });
}

function runCommand(command, args, options) {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, options);
    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data) => {
      stdout += data.toString();
      process.stdout.write(data);
    });

    proc.stderr.on('data', (data) => {
      stderr += data.toString();
      process.stderr.write(data);
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const err = new Error(`Command failed with exit code ${code}`);
        err.stdout = stdout;
        err.stderr = stderr;
        err.code = code;
        reject(err);
      }
    });
    proc.on('error', reject);
  });
}

async function main() {
  const requestedPort = parseRequestedPort(process.env.PORT);
  const port = requestedPort ?? await getFreePort();
  const serverUrl = `http://${HOST}:${port}`;

  console.log(`Starting static server on port ${port}...`);
  const server = spawn('node', ['tools/static-server.js'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port) },
  });

  let stoppingServer = false;
  let serverOutput = '';
  server.stdout.on('data', (data) => {
    serverOutput += data.toString();
    process.stdout.write(data);
  });
  server.stderr.on('data', (data) => {
    serverOutput += data.toString();
    process.stderr.write(data);
  });

  const serverExit = waitForServerExit(server, () => stoppingServer);
  const bindError = waitForBindError(server, port);

  try {
    await Promise.race([
      waitForServerReady(server, serverUrl, () => serverOutput, port),
      serverExit,
      bindError,
    ]);
    console.log(`Server ready at ${serverUrl}`);

    const testArgs = process.argv.slice(2);
    await Promise.race([
      runCommand('npx', ['playwright', 'test', ...testArgs], {
        env: { ...process.env, PORT: String(port) },
      }),
      serverExit,
      bindError,
    ]);
  } finally {
    console.log('Stopping static server...');
    stoppingServer = true;
    if (server.exitCode === null && server.signalCode === null) {
      server.kill('SIGTERM');
    }
    await waitForProcessExit(server);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(err.code || 1);
});
