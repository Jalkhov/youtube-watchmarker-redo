'use strict';

// Generates a Watchmarker backup with fake videos for testing the options page.
const fs = require('fs');
const os = require('os');
const path = require('path');

const functionGenerate = function(intCount) {
    const arrVideos = [];
    const intBase = Date.UTC(2026, 0, 1);

    for (let intIndex = 1; intIndex <= intCount; intIndex++) {
        const strNumber = String(intIndex).padStart(4, '0');

        arrVideos.push({
            strIdent: 'fake' + String(intIndex).padStart(7, '0'),
            intTimestamp: intBase + (intIndex * 60000),
            strTitle: 'Video de prueba ' + strNumber,
            intCount: 1 + (intIndex % 3),
        });
    }

    return Buffer.from(JSON.stringify(arrVideos), 'utf8').toString('base64');
};

const functionWrite = function(strFile, intCount) {
    fs.writeFileSync(strFile, functionGenerate(intCount), 'utf8');
    return strFile;
};

if (require.main === module) {
    const intCount = Number(process.argv[2] || 1200);
    const strFile = process.argv[3] || path.join(os.tmpdir(), 'watchmarker-fake-history.database');

    if (Number.isInteger(intCount) === false || intCount < 1) {
        console.error('usage: node test/fake-history.js [count] [output]');
        process.exit(1);
    }

    functionWrite(strFile, intCount);
    console.log('wrote ' + intCount + ' fake videos to ' + strFile);
}

module.exports = {
    generate: functionGenerate,
    write: functionWrite,
};
