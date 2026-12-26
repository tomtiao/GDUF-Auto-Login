import { detectPortal } from '../util/portal-detection.js';
import { login } from '../util/login-request.js';
import { backgroundPermissions, createBasicNotification, defaultUsername } from '../util.js';

const api = globalThis.browser ?? chrome;
const detectionAlarmName = 'shouldDetect';
const LOGIN_ERROR = 'login-error';

async function getDetectionSettings() {
    const { backgroundAutoLogin, username, password } = await api.storage.sync.get([
        'backgroundAutoLogin', 'username', 'password'
    ]);

    if (backgroundAutoLogin && username && username !== defaultUsername && password
        && await api.permissions.contains(backgroundPermissions)) {
        return { username, password };
    }
}

async function detectAndLogin() {
    const settings = await getDetectionSettings();
    if (!settings) return;

    const loginURL = await detectPortal();
    if (!loginURL) return;

    const currentSettings = await getDetectionSettings();
    if (!currentSettings || currentSettings.username !== settings.username
        || currentSettings.password !== settings.password) return;

    const response = await login({ ...settings, loginURL });
    if (+response.code !== 0) {
        await createBasicNotification(
            LOGIN_ERROR,
            response.message,
            [
                { title: chrome.i18n.getMessage('openSettings') },
                { title: chrome.i18n.getMessage('tryAgainButton') }
            ]
        );
    }
}

let detectionInProgress;

function runDetection() {
    if (!detectionInProgress) {
        detectionInProgress = detectAndLogin()
            .catch(() => console.error('Background portal detection or login failed.'))
            .finally(() => { detectionInProgress = undefined; });
    }
}

let alarmUpdate = Promise.resolve();

function updateDetectionAlarm() {
    alarmUpdate = alarmUpdate.then(async () => {
        if (!await getDetectionSettings()) {
            await api.alarms.clear(detectionAlarmName);
        } else if (!await api.alarms.get(detectionAlarmName)) {
            await api.alarms.create(detectionAlarmName, { when: Date.now(), periodInMinutes: 1 });
        }
    }).catch(console.error);
}

chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === detectionAlarmName) runDetection();
});

chrome.notifications.onButtonClicked?.addListener((id, buttonIndex) => {
    if (id !== LOGIN_ERROR) return;
    if (buttonIndex === 0) chrome.runtime.openOptionsPage();
    if (buttonIndex === 1) runDetection();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'sync' && ['username', 'password', 'backgroundAutoLogin'].some(key => key in changes)) {
        updateDetectionAlarm();
    }
});

chrome.permissions.onAdded.addListener(updateDetectionAlarm);
chrome.permissions.onRemoved.addListener(updateDetectionAlarm);
chrome.runtime.onStartup.addListener(updateDetectionAlarm);
chrome.runtime.onInstalled.addListener(updateDetectionAlarm);

updateDetectionAlarm();
