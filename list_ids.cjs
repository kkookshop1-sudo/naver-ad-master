const https = require('https');
const crypto = require('crypto');

const keys = {
    customerId: "1014865",
    accessLicense: "01000000005d2ee749454b8074cfd2080f93d2cfac006f9e530d54748c319b6c67f81e9998",
    secretKey: "AQAAAABdLudJRUuAdM/SCA+T0s+sM3BMB4XjzXBbS1mqc7XMwQ=="
};

async function callNaver(method, path) {
    const timestamp = Date.now().toString();
    const cleanPurePath = path.split('?')[0];
    const signatureMessage = `${timestamp}.${method}.${cleanPurePath}`;
    const signature = crypto.createHmac('sha256', keys.secretKey).update(signatureMessage).digest('base64');

    const options = {
        hostname: 'api.searchad.naver.com',
        path: path,
        method: method,
        headers: {
            'X-Timestamp': timestamp,
            'X-API-KEY': keys.accessLicense,
            'X-Customer': keys.customerId,
            'X-Signature': signature,
            'Content-Type': 'application/json'
        }
    };

    return new Promise((resolve) => {
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', d => data += d);
            res.on('end', () => resolve(JSON.parse(data)));
        });
        req.end();
    });
}

async function run() {
    const campaigns = await callNaver('GET', '/ncc/campaigns');
    const firstFive = (Array.isArray(campaigns) ? campaigns : campaigns.list).slice(0, 5);
    console.log(JSON.stringify(firstFive.map(c => ({ nccCampaignId: c.nccCampaignId, name: c.name })), null, 2));
}

run();
