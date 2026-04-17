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

async function callNaver(method, path) {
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
                    resolve(JSON.parse(data));
                } catch (e) {
                    resolve(data);
                }
            });
        });
        req.on('error', (e) => reject(e));
        req.end();
    });
}

async function main() {
    console.log('--- Checking Campaigns ---');
    const campaigns = await callNaver('GET', '/ncc/campaigns');
    console.log('Campaigns Response Structure:', JSON.stringify(campaigns, null, 2).slice(0, 1000));

    const campList = Array.isArray(campaigns) ? campaigns : (campaigns.list || []);
    if (campList.length > 0) {
        console.log(`Found ${campList.length} campaigns.`);
        const types = {};
        campList.forEach(c => types[c.campaignTp] = (types[c.campaignTp] || 0) + 1);
        console.log('Campaign Types Distribution:', types);
    }

    console.log('\n--- Checking Stats (Last 7 days) ---');
    const today = new Date().toISOString().split('T')[0];
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // Get all campaign IDs
    const campaignIds = campList.map(c => c.nccCampaignId).join(',');

    if (campaignIds) {
        const timeRange = JSON.stringify({ since: since, until: today });
        const fields = JSON.stringify(["impCnt", "clkCnt", "salesAmt", "convAmt"]);

        const singleId = "cmp-a001-02-000000008867880";
        console.log(`\n--- Fetching Daily Stats for ID: ${singleId} (id parameter) ---`);
        const singlePath = `/stats?fields=${encodeURIComponent(fields)}&id=${singleId}&statTy=CAMPAIGN&timeRange=${encodeURIComponent(timeRange)}&timeIncrement=1`;
        const singleStats = await callNaver('GET', singlePath);
        console.log('Single ID Daily Stats Response:', JSON.stringify(singleStats, null, 2).slice(0, 1500));
    } else {
        console.log('No campaign ID found to test stats.');
    }
}

main();
