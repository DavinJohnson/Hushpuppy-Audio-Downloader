'use strict';

const fs = require('fs');
const https = require('https');
const path = require('path');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function multipartPost(url, fields, filePath, fileFieldName) {
  return new Promise((resolve, reject) => {
    const boundary = `----HushpuppyBoundary${Date.now()}`;
    const filename = path.basename(filePath);
    const fileData = fs.readFileSync(filePath);

    const parts = [];
    for (const [name, value] of Object.entries(fields)) {
      parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
    }
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${fileFieldName}"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`));
    parts.push(fileData);
    parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));

    const body = Buffer.concat(parts);
    const urlObj = new URL(url);

    const options = {
      hostname: urlObj.hostname,
      path: urlObj.pathname,
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': body.length,
        'User-Agent': UA,
      },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => resolve({ status: res.statusCode, body: data.trim() }));
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function uploadToLitterbox(filePath) {
  // Try catbox.moe (permanent, up to 200MB, same operator as Litterbox)
  try {
    const { status, body } = await multipartPost(
      'https://catbox.moe/user/api.php',
      { reqtype: 'fileupload', userhash: '' },
      filePath,
      'fileToUpload'
    );
    if (status === 200 && body.startsWith('https://')) return body;
    console.warn(`[upload] catbox failed (${status}), trying Litterbox fallback`);
  } catch (err) {
    console.warn(`[upload] catbox error: ${err.message}, trying Litterbox fallback`);
  }

  // Fallback: Litterbox (72h temp links, up to 1GB)
  const { status, body } = await multipartPost(
    'https://litterbox.catbox.moe/resources/internals/api.php',
    { reqtype: 'fileupload', time: '72h' },
    filePath,
    'fileToUpload'
  );
  if (status === 200 && body.startsWith('https://')) return body;
  throw new Error(`All upload services failed. Last response (${status}): ${body.slice(0, 200)}`);
}

module.exports = { uploadToLitterbox };
