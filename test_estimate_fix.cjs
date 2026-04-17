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
    console.log('--- Testing Estimate Bid Paths ---');
    
    // Test 1: /estimate/average-position-bid/keyword (PC, key)
    console.log('\nTesting: /estimate/average-position-bid/keyword');
    const res1 = await callNaver('POST', '/estimate/average-position-bid/keyword', {
        device: 'PC',
        items: [{ key: '성형외과', position: 1 }]
    });
    console.log('Result 1:', JSON.stringify(res1, null, 2).slice(0, 500));

    // Test 2: /ncc/keywords
    console.log('\nTesting: /ncc/keywords (Single Object)');
    const res2 = await callNaver('POST', '/ncc/keywords', {
        nccAdgroupId: 'someId',
        keyword: '성형외과테스트',
        bid: 70,
        status: 'PAUSED'
    });
    console.log('Result 2:', JSON.stringify(res2, null, 2).slice(0, 500));

    // Test 2b: /ncc/keywords (Array Format)
    console.log('\nTesting: /ncc/keywords (Array Format)');
    const res2b = await callNaver('POST', '/ncc/keywords', [{
        nccAdgroupId: 'someId',
        keyword: '성형외과테스트',
        bid: 70,
        status: 'PAUSED'
    }]);
    console.log('Result 2b:', JSON.stringify(res2b, null, 2).slice(0, 500));
}

main();
