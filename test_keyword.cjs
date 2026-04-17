
const https = require('https');
const crypto = require('crypto');

const keys = {
    customerId: "2468307",
    accessLicense: "01000100000ed29a43a6d9cc7633215be11b2382029fb91667dbf8da64c017dd86435bc20e",
    secretKey: "AQAAAAAg6Hk86fK7E1C87D6Y0G8U4I3G2F1E0D9C8B7A6Z5Y4X3"
};

const timestamp = Date.now().toString();
const method = 'GET';
const purePath = '/keywordstool';
const fullPath = '/keywordstool?hintKeywords=%EA%B0%95%EB%82%A8%ED%97%AC%EC%8A%A4%EC%9E%A5&showDetail=1';

const signatureMessage = `${timestamp}.${method}.${purePath}`;
const signature = crypto.createHmac('sha256', keys.secretKey).update(signatureMessage).digest('base64');

const options = {
    hostname: 'api.searchad.naver.com',
    path: fullPath,
    method: method,
    headers: {
        'X-Timestamp': timestamp,
        'X-API-KEY': keys.accessLicense,
        'X-Customer': keys.customerId,
        'X-Signature': signature,
        'Content-Type': 'application/json'
    }
};

console.log('Testing Keyword Tool...');
console.log('Sig Message:', signatureMessage);

const req = https.request(options, (res) => {
    let data = '';
    res.on('data', (d) => data += d);
    res.on('end', () => {
        console.log('Status:', res.statusCode);
        console.log('Body:', data);
    });
});

req.on('error', (e) => console.error(e));
req.end();
