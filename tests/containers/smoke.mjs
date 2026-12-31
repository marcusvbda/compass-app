// Checks the processes of compose.production.yaml from the outside, as the proxy
// in front of them reaches them. Prints what failed and exits with 1.
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { request } from 'node:http';

const { REVERB_APP_ID: id, REVERB_APP_KEY: key, REVERB_APP_SECRET: secret, APP_URL: site } = process.env;
const web = { hostname: '127.0.0.1', port: process.env.WEB_PORT ?? 8000 };
const reverb = { hostname: '127.0.0.1', port: process.env.REVERB_PUBLISHED_PORT ?? 8080 };

function check(passed, what) {
    if (!passed) {
        console.error(`failed: ${what}`);
        process.exit(1);
    }
    console.log(`ok: ${what}`);
}

/** One request, and the first message of the socket when it becomes one. */
function send({ body, ...options }) {
    return new Promise((resolve, reject) => {
        const outgoing = request(options);
        outgoing.on('error', reject);
        outgoing.on('response', async (response) => {
            response.setEncoding('utf8');
            let text = '';
            for await (const chunk of response) {
                text += chunk;
            }
            resolve({ status: response.statusCode, text });
        });
        outgoing.on('upgrade', (response, socket, head) => {
            const finish = (data) => {
                socket.destroy();
                resolve({ status: response.statusCode, text: data.toString() });
            };
            if (head.length > 0) {
                finish(head);
            } else {
                socket.once('data', finish);
                socket.once('close', () => finish(''));
            }
        });
        outgoing.end(body);
    });
}

const visit = (path) => send({ ...web, path, headers: { Host: new URL(site).host } });

const connect = (origin) =>
    send({
        ...reverb,
        path: `/app/${key}?protocol=7&client=smoke&version=1`,
        headers: {
            Origin: origin,
            Connection: 'Upgrade',
            Upgrade: 'websocket',
            'Sec-WebSocket-Version': '13',
            'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
        },
    });

/** Publishes an event as the worker does. */
function publish(signedWith) {
    const body = JSON.stringify({ name: 'Smoke', channels: ['private-smoke'], data: '{}' });
    const path = `/apps/${id}/events`;
    const query = [
        `auth_key=${key}`,
        `auth_timestamp=${Math.floor(Date.now() / 1000)}`,
        'auth_version=1.0',
        `body_md5=${createHash('md5').update(body).digest('hex')}`,
    ].join('&');
    const signature = createHmac('sha256', signedWith).update(`POST\n${path}\n${query}`).digest('hex');

    return send({
        ...reverb,
        method: 'POST',
        path: `${path}?${query}&auth_signature=${signature}`,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
        body,
    });
}

check((await visit('/ready')).status === 200, 'the web process answers, with its database');
const login = await visit('/login');
const script = /src="([^"]*\/build\/assets\/app-[^"]+\.js)"/.exec(login.text)?.[1];
check(login.status === 200 && script, 'it renders a page');
const bundle = await visit(new URL(script, site).pathname);
check(bundle.status === 200, 'it serves the built assets');
check(!bundle.text.includes(secret), 'which do not carry the WebSocket secret');

const page = await connect(site);
check(page.status === 101 && page.text.includes('connection_established'), 'a page of the application connects');
check(!(await connect('https://elsewhere.test')).text.includes('connection_established'), 'another site does not');
check((await publish(secret)).status === 200, 'an event signed with the secret is published');
check((await publish('another')).status === 401, 'one signed with anything else is refused');
