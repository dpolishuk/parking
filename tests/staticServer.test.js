import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import http from 'node:http';

const HOST = '127.0.0.1';
const STARTUP_TIMEOUT_MS = 10000;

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

function requestPath(port, path) {
    return new Promise((resolve, reject) => {
        const req = http.request({ host: HOST, port, path }, (res) => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', chunk => {
                body += chunk;
            });
            res.on('end', () => {
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body,
                });
            });
        });
        req.once('error', reject);
        req.setTimeout(3000, () => {
            req.destroy(new Error(`Timed out requesting ${path}`));
        });
        req.end();
    });
}

async function waitForStaticServer(proc, port) {
    const readyText = `Static server running on http://${HOST}:${port}`;
    let output = '';

    proc.stdout.on('data', data => {
        output += data.toString();
    });
    proc.stderr.on('data', data => {
        output += data.toString();
    });

    const started = Date.now();
    while (Date.now() - started < STARTUP_TIMEOUT_MS) {
        if (proc.exitCode !== null) {
            throw new Error(`Static server exited early with code ${proc.exitCode}:\n${output}`);
        }
        if (output.includes(readyText)) {
            const response = await requestPath(port, '/');
            if (response.status === 200) return;
        }
        await new Promise(resolve => setTimeout(resolve, 50));
    }

    throw new Error(`Static server did not become ready on port ${port}:\n${output}`);
}

async function startStaticServer() {
    const port = await getFreePort();
    const proc = spawn(process.execPath, ['tools/static-server.js'], {
        cwd: process.cwd(),
        env: { ...process.env, PORT: String(port) },
        stdio: ['ignore', 'pipe', 'pipe'],
    });

    await waitForStaticServer(proc, port);
    return { port, proc };
}

async function stopStaticServer(proc) {
    if (proc.exitCode !== null || proc.signalCode !== null) return;

    await new Promise(resolve => {
        const timeout = setTimeout(resolve, 2000);
        proc.once('exit', () => {
            clearTimeout(timeout);
            resolve();
        });
        proc.kill('SIGTERM');
    });
}

test.describe('static server hardening', () => {
    let server;

    test.beforeAll(async () => {
        server = await startStaticServer();
    });

    test.afterAll(async () => {
        await stopStaticServer(server.proc);
    });

    test('blocks raw, encoded, and private path traversal without wildcard CORS', async () => {
        const ok = await requestPath(server.port, '/');
        expect(ok.status).toBe(200);
        expect(ok.headers['access-control-allow-origin']).not.toBe('*');

        const blockedPaths = [
            '/../package.json',
            '/%2e%2e/package.json',
            '/%2e%2E/package.json',
            '/%2e./package.json',
            '/%2e%2e%2fpackage.json',
            '/%2e%2e%5cpackage.json',
            '/.git/config',
            '/.beads/issues.jsonl',
            '/.serena/project.yml',
            '/.codegraph/index.sqlite',
            '/node_modules/@playwright/test/package.json',
            '/test-results/report.html',
        ];

        for (const path of blockedPaths) {
            const response = await requestPath(server.port, path);
            expect(response.status, path).toBe(403);
            expect(response.headers['access-control-allow-origin'], path).not.toBe('*');
            expect(response.body, path).not.toContain('"name": "parking"');
        }
    });

    test('returns 400 for malformed encodings', async () => {
        const response = await requestPath(server.port, '/%E0%A4%A');
        expect(response.status).toBe(400);
        expect(response.headers['access-control-allow-origin']).not.toBe('*');
    });
});
