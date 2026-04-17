const crypto = require('crypto');
const https = require('https');

const API_KEY = {
    customerId: '1014865',
    accessLicense: '01000000005d2ee749454b8074cfd2080f93d2cfac006f9e530d54748c319b6c67f81e9998',
    secretKey: 'AQAAAABdLudJRUuAdM/SCA+T0s+sM3BMB4XjzXBbS1mqc7XMwQ=='
};

function generateSignature(method, path, secretKey) {
    const timestamp = Date.now().toString();
    const message = `${timestamp}.${method}.${path}`;
    const signature = crypto.createHmac('sha256', secretKey)
        .update(message)
        .digest('base64');
    return { signature, timestamp };
}

async function callNaver(method, path, body = null) {
    const purePath = path.split('?')[0];
    const { signature, timestamp } = generateSignature(method, purePath, API_KEY.secretKey);

    const options = {
        hostname: 'api.searchad.naver.com',
        path: path,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'X-Timestamp': timestamp,
            'X-API-KEY': API_KEY.accessLicense,
            'X-Customer': API_KEY.customerId,
            'X-Signature': signature
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, body: JSON.parse(data) });
                } catch (e) {
                    resolve({ status: res.statusCode, body: data });
                }
            });
        });
        req.on('error', (e) => reject(e));
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

async function main() {
    const keyword = '캠핑용품';
    const endpoints = [
        { method: 'POST', path: '/estimate/bid' },
        { method: 'POST', path: '/ncc/estimate/bid' },
        { method: 'GET', path: `/estimate/performance/keyword?keywords=${encodeURIComponent(keyword)}&device=PC` }
    ];

    for (const ep of endpoints) {
        console.log(`\n--- Testing ${ep.method} ${ep.path} ---`);
        const body = ep.method === 'POST' ? { device: 'PC', items: [{ keyword: keyword, position: 1 }] } : null;
        const res = await callNaver(ep.method, ep.path, body);
        console.log('Status:', res.status);
        console.log('Response:', JSON.stringify(res.body, null, 2).slice(0, 500));
    }
}

main();
