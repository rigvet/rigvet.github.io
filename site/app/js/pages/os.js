import { h, page, card, kv, note, table } from '../ui.js';
import * as P from '../probes.js';
import { commandList } from './network.js';
import { t } from '../i18n.js';

const BROWSER_UPDATE = {
  Chrome: 'Menu ⋮ → Help → About Google Chrome. Chrome updates itself and asks you to relaunch.',
  'Microsoft Edge': 'Menu … → Help and feedback → About Microsoft Edge.',
  Opera: 'Menu → Update & Recovery.',
  Brave: 'Menu → About Brave.',
  Vivaldi: 'Menu → Help → Check for Updates.',
  Firefox: 'Menu ≡ → Help → About Firefox.',
  Safari: 'Safari updates with the system: install the latest macOS or iOS update.',
  'Samsung Internet': 'Galaxy Store → Menu → Updates.',
};

function osUpdate(sys) {
  if (sys.os === 'Windows') return { text: t('Settings → Windows Update.'), link: ['ms-settings:windowsupdate', t('Open Windows Update')] };
  if (sys.os === 'macOS') return { text: t('System Settings → General → Software Update.'), link: ['x-apple.systempreferences:com.apple.preferences.softwareupdate', t('Open Software Update')] };
  if (sys.os === 'iOS' || sys.os === 'iPadOS') return { text: t('Settings → General → Software Update.') };
  if (sys.os === 'Android') return { text: t('Settings → System → Software updates (the name differs between makers). Also check Google Play system updates under Settings → Security.') };
  if (sys.os === 'ChromeOS') return { text: t('Settings → About ChromeOS → Check for updates.') };
  return { text: t('Use your distribution\'s updater, or the commands below.') };
}

const OS_COMMANDS = [
  { t: 'OS name and version', d: 'Edition, release and build',
    win: 'Get-ComputerInfo -Property OsName,OsDisplayVersion,OsBuildNumber,OsArchitecture', mac: 'sw_vers', linux: 'cat /etc/os-release; uname -r' },
  { t: 'Installed updates', d: 'Most recent first',
    win: 'Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 15', mac: 'softwareupdate --history', linux: 'grep " install " /var/log/dpkg.log | tail -20' },
  { t: 'Check for updates', d: 'List what is waiting to be installed',
    win: 'winget upgrade', mac: 'softwareupdate --list', linux: 'sudo apt update && apt list --upgradable' },
  { t: 'Last boot and uptime', d: 'A long uptime often means updates are waiting for a restart',
    win: '(Get-CimInstance Win32_OperatingSystem).LastBootUpTime', mac: 'uptime', linux: 'uptime -s' },
  { t: 'Activation / licence', d: 'Windows activation status',
    win: 'slmgr /xv', mac: 'system_profiler SPHardwareDataType | grep -E "Model|Serial"', linux: 'hostnamectl' },
  { t: 'Repair system files', d: 'Run from an administrator terminal',
    win: 'DISM /Online /Cleanup-Image /RestoreHealth; sfc /scannow', mac: 'diskutil verifyVolume /', linux: 'sudo fsck -N' },
  { t: 'Drive health', d: 'What the OS reports about the disks',
    win: 'Get-PhysicalDisk | Select-Object FriendlyName,MediaType,HealthStatus,Size', mac: 'diskutil info disk0 | grep -i smart', linux: 'sudo smartctl -H /dev/sda' },
  { t: 'Battery report', d: 'Capacity history and wear',
    win: 'powercfg /batteryreport /output "$env:USERPROFILE\\battery-report.html"', mac: 'system_profiler SPPowerDataType', linux: 'upower -i $(upower -e | grep BAT)' },
  { t: 'Developer tool versions', d: 'What is installed and on PATH',
    win: 'git --version; node --version; python --version; dotnet --list-sdks; wsl --list --verbose', mac: 'git --version; node --version; python3 --version; xcode-select -p; brew --version', linux: 'git --version; node --version; python3 --version; gcc --version | head -1; docker --version' },
  { t: 'PATH, one entry per line', d: 'Spot missing or duplicate folders',
    win: '$env:Path -split ";"', mac: 'echo "$PATH" | tr ":" "\\n"', linux: 'echo "$PATH" | tr ":" "\\n"' },
  { t: 'Developer mode and long paths', d: 'Windows settings many dev tools need',
    win: 'Get-ItemProperty HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\AppModelUnlock, HKLM:\\SYSTEM\\CurrentControlSet\\Control\\FileSystem | Select-Object AllowDevelopmentWithoutDevLicense,LongPathsEnabled' },
  { t: 'Hosts file', d: 'Local name overrides',
    win: 'Get-Content $env:windir\\System32\\drivers\\etc\\hosts', mac: 'cat /etc/hosts', linux: 'cat /etc/hosts' },
];

export async function os(view, ctx) {
  page(view, t('Operating system'), t('Version and support status of the system and the browser, as far as a browser can see them, and where to update both. The Windows app reads the exact release, update history, activation and installed developer tools.'));
  const sys = await P.system();
  if (ctx.signal.aborted) return;
  const support = P.osSupport(sys);
  const grid = h('div', { class: 'grid' });
  const o = card(t('System'));
  o.body.append(kv([
    [t('Operating system'), P.osDisplayName(sys)],
    support ? [t('Support'), support.text, support.tone] : null,
    [t('Version reported'), sys.platformVersion || sys.osVersion],
    [t('Architecture'), sys.architecture ? sys.architecture + (sys.bitness ? ', ' + t('{0}-bit', sys.bitness) : '') : null],
  ]));
  if (sys.os === 'Windows' && !sys.platformVersion) o.body.append(note(t('This browser can\'t tell Windows 10 from 11. Chrome and Edge can.')));
  if (sys.os === 'macOS' && !sys.platformVersion) o.body.append(note(t('Safari and Firefox always report macOS 10.15.7. Chrome and Edge report the real version.')));
  const u = osUpdate(sys);
  o.body.append(kv([[t('Update'), u.text]]));
  if (u.link) o.body.append(h('div', { class: 'actions' }, h('a', { class: 'btn btn-secondary btn-sm', href: u.link[0], text: u.link[1] })));

  const b = card(t('Browser'));
  b.body.append(kv([
    [t('Browser'), `${sys.browser} ${sys.browserVersion || ''}`],
    [t('Engine'), sys.engine],
    [t('Update'), t(BROWSER_UPDATE[sys.browser] || 'Look for "About" in the browser\'s menu.')],
  ]), note(t('Browsers update themselves, but only after a restart. If the version above is older than the one on the About page, restart the browser.')));
  grid.append(o.el, b.el);
  view.append(grid);

  const { tabs, list } = commandList(OS_COMMANDS, 'rigvet-web-os');
  const c = card(t('OS and developer commands'), { actions: [tabs] });
  c.body.append(list);
  view.append(c.el);
}

export async function features(view, ctx) {
  page(view, t('Web features & codecs'), t('Which parts of the web platform this browser has. Useful when a web app or a video site doesn\'t work as expected.'));
  const groups = P.features();
  const total = groups.reduce((n, [, rows]) => n + rows.length, 0);
  const yes = groups.reduce((n, [, rows]) => n + rows.filter((r) => r[1]).length, 0);
  view.append(note(t('{0} of {1} features are available in this browser.', yes, total)));
  const codecCard = card(t('Video and audio codecs'), { wide: true });
  codecCard.body.append(note(t('Checking…')));
  view.append(codecCard.el);
  const grid = h('div', { class: 'grid' });
  for (const [group, rows] of groups) {
    const c = card(t(group));
    c.body.append(h('div', { class: 'table-wrap' }, h('table', { class: 'data' }, h('tbody', null, rows.map(([name, ok]) =>
      h('tr', null, h('td', { text: t(name) }), h('td', { class: ok ? 'yes' : 'no', text: ok ? t('Yes') : t('No') })))))));
    grid.append(c.el);
  }
  view.append(grid);
  const codecs = await P.codecs();
  if (ctx.signal.aborted) return;
  const yn = (v) => (v == null ? '-' : v ? t('Yes') : t('No'));
  codecCard.body.textContent = '';
  codecCard.body.append(table([t('Codec'), t('Kind'), t('Plays'), t('4K60 smooth'), t('Power-efficient (hardware)')],
    codecs.map((r) => [r.name, t(r.kind === 'video' ? 'Video' : 'Audio'), yn(r.supported), yn(r.smooth4k60), yn(r.powerEfficient)])),
  note(t('"Power-efficient" usually means the GPU decodes it. HEVC often needs a hardware decoder or a paid extension on Windows.')));
}
