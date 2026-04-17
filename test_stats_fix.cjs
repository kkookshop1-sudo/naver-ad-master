const https = require('https');
const crypto = require('crypto');

const keys = {
    customerId: "1014865",
    accessLicense: "01000000005d2ee749454b8074cfd2080f93d2cfac006f9e530d54748c319b6c67f81e9998",
    secretKey: "AQAAAABdLudJRUuAdM/SCA+T0s+sM3BMB4XjzXBbS1mqc7XMwQ=="
};

async function testCall(path) {
    const method = 'GET';
    const timestamp = Date.now().toString();
    const purePath = path.split('?')[0];
    const signatureMessage = `${timestamp}.${method}.${purePath}`;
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
            res.on('end', () => resolve({ status: res.statusCode, data }));
        });
        req.on('error', e => resolve({ error: e.message }));
        req.end();
    });
}

async function run() {
    const fields = JSON.stringify(["impCnt", "clkCnt", "ctr", "salesAmt", "convAmt"]);
    const timeRange = JSON.stringify({ since: "2026-03-01", until: "2026-03-07" });

    const multiId = "cmp-a001-02-000000007975682,cmp-a001-02-000000008629321";

    console.log("--- Testing Summary Stats (ids) WITH ENCODED COMMAS ---");
    const path1 = `/stats?fields=${encodeURIComponent(fields)}&ids=${encodeURIComponent(multiId)}&statTy=CAMPAIGN&timeRange=${encodeURIComponent(timeRange)}`;
    const res1 = await testCall(path1);
    console.log("Status:", res1.status);
    console.log("Response:", res1.data);

    console.log("\n--- Testing Summary Stats (ids) WITHOUT ENCODED COMMAS ---");
    const path2 = `/stats?fields=${encodeURIComponent(fields)}&ids=${multiId}&statTy=CAMPAIGN&timeRange=${encodeURIComponent(timeRange)}`;
    const res2 = await testCall(path2);
    console.log("Status:", res2.status);
    console.log("Response:", res2.data);
}
run();
