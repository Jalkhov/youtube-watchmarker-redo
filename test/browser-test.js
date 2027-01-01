'use strict';

// Runs the options page in a temporary Firefox profile, imports fake videos and
// checks the search scroll, result limit and backup layout.
const assert = require('assert');
const childProcess = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const fakeHistory = require('./fake-history');

const root = path.join(__dirname, '..');
const fakeCount = 1200;

const functionFreePort = function() {
    return new Promise(function(resolve, reject) {
        const objServer = net.createServer();

        objServer.on('error', reject);
        objServer.listen(0, '127.0.0.1', function() {
            const intPort = objServer.address().port;
            objServer.close(function() {
                resolve(intPort);
            });
        });
    });
};

const functionSleep = function(intMs) {
    return new Promise(function(resolve) {
        setTimeout(resolve, intMs);
    });
};

const functionWaitFor = async function(functionCheck, strDescription, intTimeout = 15000) {
    const intDeadline = Date.now() + intTimeout;

    while (Date.now() < intDeadline) {
        if ((await functionCheck()) === true) {
            return;
        }
        await functionSleep(100);
    }

    throw new Error('timed out waiting for ' + strDescription);
};

const functionKillFirefox = function(strProfile) {
    const strListing = childProcess.execFileSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8' });

    for (const strLine of strListing.split('\n')) {
        const objMatch = strLine.trim().match(/^(\d+)\s+(.+)$/);

        if (objMatch === null || objMatch[2].includes(strProfile) === false) {
            continue;
        }

        if (/\/firefox( |$)/.test(objMatch[2]) === false) {
            continue;
        }

        try {
            process.kill(Number(objMatch[1]), 'SIGTERM');
        } catch (objError) {
            // Process already exited.
        }
    }
};

const functionMain = async function() {
    const strSnapCommon = path.join(os.homedir(), 'snap', 'firefox', 'common');
    const strProfileRoot = fs.existsSync(strSnapCommon) ? strSnapCommon : os.tmpdir();
    const strProfile = path.join(strProfileRoot, 'wm-browser-test-profile');
    const strFirefox = process.env.FIREFOX_BINARY || (fs.existsSync('/usr/bin/firefox') ? '/usr/bin/firefox' : 'firefox');
    const intPort = await functionFreePort();

    fs.rmSync(strProfile, { recursive: true, force: true });
    fs.mkdirSync(strProfile, { recursive: true });

    let strWebExtLog = '';
    let objChild = null;
    let objWebSocket = null;
    let functionSend = null;
    let strContext = null;
    let functionPage = null;

    try {
        objChild = childProcess.spawn('web-ext', [
            'run',
            '--source-dir', root,
            '--firefox=' + strFirefox,
            '--firefox-profile=' + strProfile,
            '--keep-profile-changes',
            '--no-reload',
            '--no-input',
            '--start-url=about:blank',
            '--args=--headless',
            '--args=--remote-debugging-port=' + intPort,
        ], {
            env: Object.assign({}, process.env, {
                MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1',
            }),
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        objChild.stdout.on('data', function(objChunk) {
            strWebExtLog += objChunk.toString();
        });
        objChild.stderr.on('data', function(objChunk) {
            strWebExtLog += objChunk.toString();
        });

        let strUuid = null;
        await functionWaitFor(function() {
            if (objChild.exitCode !== null) {
                throw new Error('web-ext exited early:\n' + strWebExtLog);
            }

            const strPrefs = path.join(strProfile, 'prefs.js');

            if (fs.existsSync(strPrefs) === false) {
                return false;
            }

            const objMatch = fs.readFileSync(strPrefs, 'utf8').match(/extensions\.webextensions\.uuids", "((?:\\.|[^"\\])*)"/);

            if (objMatch === null) {
                return false;
            }

            const objUuids = JSON.parse(JSON.parse('"' + objMatch[1] + '"'));
            strUuid = objUuids['youtube-watchmarker-redo@jalkhov'] || null;

            return strUuid !== null;
        }, 'temporary extension install', 30000);

        await functionWaitFor(async function() {
            try {
                objWebSocket = await new Promise(function(resolve, reject) {
                    const objSocket = new WebSocket('ws://127.0.0.1:' + intPort + '/session');

                    objSocket.addEventListener('open', function() {
                        resolve(objSocket);
                    }, { once: true });
                    objSocket.addEventListener('error', function() {
                        objSocket.close();
                        reject(new Error('WebDriver BiDi not ready'));
                    }, { once: true });
                });
                return true;
            } catch (objError) {
                return false;
            }
        }, 'WebDriver BiDi', 20000);

        let intMessageId = 0;
        const objPending = new Map();

        objWebSocket.addEventListener('message', function(objEvent) {
            const objMessage = JSON.parse(objEvent.data);

            if (objMessage.id !== undefined && objPending.has(objMessage.id)) {
                objPending.get(objMessage.id)(objMessage);
                objPending.delete(objMessage.id);
            }
        });

        functionSend = function(strMethod, objParams = {}) {
            return new Promise(function(resolve, reject) {
                const intId = ++intMessageId;

                objPending.set(intId, function(objMessage) {
                    if (objMessage.type === 'error') {
                        reject(new Error(objMessage.error + ': ' + objMessage.message));
                    } else {
                        resolve(objMessage.result);
                    }
                });
                objWebSocket.send(JSON.stringify({
                    id: intId,
                    method: strMethod,
                    params: objParams,
                }));
            });
        };

        await functionSend('session.new', {
            capabilities: {
                alwaysMatch: {
                    browserName: 'firefox',
                },
            },
        });

        const strOptionsUrl = 'moz-extension://' + strUuid + '/content/index.html';
        const objNavigation = await functionSend('browsingContext.navigate', {
            context: (await functionSend('browsingContext.getTree', {})).contexts[0].context,
            url: strOptionsUrl,
            wait: 'complete',
        });

        strContext = (await functionSend('browsingContext.getTree', {})).contexts[0].context;
        assert(objNavigation.url === strOptionsUrl, 'options page did not load');

        functionPage = async function(strExpression) {
            const objResult = await functionSend('script.evaluate', {
                expression: '(async () => (' + strExpression + '))().then((value) => JSON.stringify(value))',
                target: { context: strContext },
                awaitPromise: true,
                resultOwnership: 'none',
            });

            if (objResult.type === 'exception') {
                throw new Error('page script failed: ' + JSON.stringify(objResult.exceptionDetails));
            }

            return JSON.parse(objResult.result.value);
        };

        const functionReload = async function() {
            await functionSend('browsingContext.navigate', {
                context: strContext,
                url: strOptionsUrl,
                wait: 'complete',
            });
            await functionWaitFor(async function() {
                return (await functionPage('typeof document.getElementById("idDatabase_Size")')) === 'object';
            }, 'options page ready', 10000);
        };

        await functionReload();

        const strFakeBackup = fakeHistory.generate(fakeCount);
        await functionPage(`(() => {
            const objInput = document.getElementById('idDatabase_File');
            const objFile = new File([${JSON.stringify(strFakeBackup)}], 'fake-history.database', {
                type: 'application/octet-stream',
            });
            const objTransfer = new DataTransfer();
            objTransfer.items.add(objFile);
            objInput.files = objTransfer.files;
            objInput.dispatchEvent(new Event('change', { bubbles: true }));
            return true;
        })()`);

        await functionWaitFor(async function() {
            return (await functionPage(`(() => {
                const objClose = document.getElementById('idLoading_Close');
                const objContainer = document.getElementById('idLoading_Container');
                return objContainer.classList.contains('is-open') && objClose.classList.contains('disabled') === false;
            })()`)) === true;
        }, 'fake backup import', 30000);

        const objImportTitle = await functionPage(`(() => {
            const objTitle = document.getElementById('idLoading_Title');
            return {
                text: objTitle.textContent.trim(),
                expectedDone: chrome.i18n.getMessage('done'),
                spin: objTitle.querySelector('svg').classList.contains('icon-spin'),
                href: objTitle.querySelector('use').getAttribute('href'),
            };
        })()`);
        assert.strictEqual(objImportTitle.text, objImportTitle.expectedDone, 'import dialog should show the done title');
        assert.strictEqual(objImportTitle.spin, false, 'import dialog should stop the spinner');
        assert.strictEqual(objImportTitle.href, '#icon-square-check', 'import dialog should show the success icon');

        await functionPage(`(() => {
            document.getElementById('idLoading_Close').click();
            return true;
        })()`);
        await functionSleep(200);

        await functionReload();

        assert.strictEqual(
            Number(await functionPage(`document.getElementById('idDatabase_Size').textContent.replace(/\\D/g, '')`)),
            fakeCount,
            'summary should show the imported videos'
        );

        const objStyles = await functionPage(`chrome.storage.local.get([
            'extensions.Youwatch.Stylesheet.strFadeout',
            'extensions.Youwatch.Stylesheet.strGrayout',
        ])`);
        for (const strKey of ['extensions.Youwatch.Stylesheet.strFadeout', 'extensions.Youwatch.Stylesheet.strGrayout']) {
            assert(
                objStyles[strKey].includes('.ytp-modern-videowall-still-image') === true,
                strKey + ' should cover modern end-screen suggestions'
            );
        }

        assert.strictEqual(
            await functionPage(`(() => {
                const objExport = document.getElementById('idDatabase_Export');
                const objSearch = document.getElementById('idSearch_Lookup');
                return (objExport.compareDocumentPosition(objSearch) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
            })()`),
            true,
            'backup controls should appear before search'
        );

        await functionWaitFor(async function() {
            return (await functionPage(`document.querySelectorAll('#idSearch_Results .result').length`)) === 50;
        }, 'first batch of 50 results', 15000);

        assert.deepStrictEqual(
            await functionPage(`(() => {
                const objResults = document.getElementById('idSearch_Results');
                const objStyle = getComputedStyle(objResults);
                return {
                    overflowY: objStyle.overflowY,
                    withinMaxHeight: objResults.clientHeight <= 560,
                    scrollable: objResults.scrollHeight > objResults.clientHeight,
                };
            })()`),
            {
                overflowY: 'auto',
                withinMaxHeight: true,
                scrollable: true,
            },
            'results should use their own bounded scroll area'
        );

        for (let intTarget = 100; intTarget <= 1000; intTarget += 50) {
            await functionPage(`(() => {
                const objResults = document.getElementById('idSearch_Results');
                objResults.scrollTop = objResults.scrollHeight;
                return true;
            })()`);
            await functionWaitFor(async function() {
                return (await functionPage(`document.querySelectorAll('#idSearch_Results .result').length`)) >= intTarget;
            }, intTarget + ' results', 10000);
        }

        await functionSleep(500);
        assert.strictEqual(
            await functionPage(`document.querySelectorAll('#idSearch_Results .result').length`),
            1000,
            'auto-loading should stop at 1000 results'
        );
        assert.strictEqual(
            await functionPage(`document.getElementById('idSearch_More').hidden`),
            false,
            'load more notice should be visible at 1000 results'
        );

        await functionPage(`(() => {
            document.getElementById('idSearch_MoreButton').click();
            return true;
        })()`);
        await functionWaitFor(async function() {
            return (await functionPage(`document.querySelectorAll('#idSearch_Results .result').length`)) >= 1050;
        }, '50 more results', 10000);
        assert.strictEqual(
            await functionPage(`document.getElementById('idSearch_More').hidden`),
            true,
            'load more notice should hide after loading'
        );

        await functionPage(`(() => {
            document.getElementById('idSearch_Query').value = '0999';
            document.getElementById('idSearch_Lookup').click();
            return true;
        })()`);
        await functionWaitFor(async function() {
            return (await functionPage(`document.querySelectorAll('#idSearch_Results .result').length`)) === 1;
        }, 'filtered search result', 10000);
        assert.strictEqual(
            await functionPage(`document.querySelector('#idSearch_Results .result-title').textContent`),
            'Video de prueba 0999',
            'filtered search should match the expected video'
        );
        assert.strictEqual(
            await functionPage(`document.getElementById('idSearch_More').hidden`),
            true,
            'new search should reset the load more notice'
        );

        await functionPage(`(() => {
            document.querySelector('#idSearch_Results .icon-button').click();
            return true;
        })()`);
        await functionWaitFor(async function() {
            return (await functionPage(`(() => {
                const objClose = document.getElementById('idLoading_Close');
                const objContainer = document.getElementById('idLoading_Container');
                return objContainer.classList.contains('is-open') && objClose.classList.contains('disabled') === false;
            })()`)) === true;
        }, 'video deletion', 10000);
        assert.strictEqual(
            await functionPage(`(() => {
                const objTitle = document.getElementById('idLoading_Title');
                return objTitle.querySelector('svg').classList.contains('icon-spin') === false &&
                    objTitle.querySelector('use').getAttribute('href') === '#icon-square-check' &&
                    objTitle.textContent.trim() === chrome.i18n.getMessage('done');
            })()`),
            true,
            'delete dialog should show the done title without a spinner'
        );
        assert.strictEqual(
            await functionPage(`document.querySelectorAll('#idSearch_Results .result').length`),
            0,
            'deleted video should disappear from results'
        );
        await functionPage(`(() => {
            document.getElementById('idLoading_Close').click();
            return true;
        })()`);
        await functionWaitFor(async function() {
            return (await functionPage(`document.getElementById('idDatabase_Size').textContent.replace(/\\D/g, '')`)) === String(fakeCount - 1);
        }, 'updated video count', 5000);

        console.log(
            'ok - ' + fakeCount + ' fake videos imported, backup controls first, scroll capped at 1000, ' +
            'load more reached 1050, search reset worked, deletion updated the count'
        );
    } catch (objError) {
        if (strWebExtLog.trim() !== '') {
            console.error(strWebExtLog.trim().split('\n').slice(-10).join('\n'));
        }
        throw objError;
    } finally {
        try {
            if (functionSend !== null) {
                await functionSend('session.end', {});
            }
        } catch (objError) {
            // Session may already be gone.
        }

        if (objWebSocket !== null) {
            objWebSocket.close();
        }

        if (objChild !== null) {
            objChild.kill('SIGTERM');
        }

        await functionSleep(500);
        functionKillFirefox(strProfile);
        await functionSleep(500);
        fs.rmSync(strProfile, { recursive: true, force: true });
    }
};

functionMain().catch(function(objError) {
    console.error(objError.message || objError);
    process.exitCode = 1;
});
