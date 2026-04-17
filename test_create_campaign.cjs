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
    const { signature, timestamp } = generateSignature(method, path, API_KEY.secretKey);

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

    return new Promise((resolve) => {
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                console.log(`[${res.statusCode}] ${method} ${path}`);
                try {
                    resolve(JSON.parse(data));
                } catch (e) {
                    resolve(data);
                }
            });
        });
        if (body) req.write(JSON.stringify(body));
        req.on('error', (e) => resolve({error: e.message}));
        req.end();
    });
}

async function main() {
    console.log('--- Testing Campaign Creation ---');
    const testName = `[AI] 테스트 캠페인 ${Date.now()}`;
    const payload = {
        name: testName,
        campaignTp: 'WEB_SITE',
        deliveryMethod: 'STANDARD',
        useDailyBudget: false,
        dailyBudget: 0,
        status: 'PAUSED'
    };

    const result = await callNaver('POST', '/ncc/campaigns', payload);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main();
