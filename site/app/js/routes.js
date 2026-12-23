/* Every page of the web app, grouped like the desktop app's sidebar. `load` imports the page module on first open. */

const I = {
  home: 'M2.5 7.5 8 3l5.5 4.5V13h-11z M6.5 13V9.5h3V13',
  check: 'M3 8.5 6.5 12 13 4.5',
  export: 'M8 2v8m0 0L5 7m3 3 3-3M3 13h10',
  dash: 'M2.5 11.5a5.5 5.5 0 1 1 11 0M8 11.5l3-3.5',
  system: 'M2.5 3h11v8h-11zM6 13.5h4M8 11v2.5',
  battery: 'M2 5h10.5v6H2zM14 7v2',
  cpu: 'M4.5 4.5h7v7h-7zM6.5 2v2.5M9.5 2v2.5M6.5 11.5V14M9.5 11.5V14M2 6.5h2.5M2 9.5h2.5M11.5 6.5H14M11.5 9.5H14',
  gpu: 'M1.5 4.5h13v7h-13zM4 11.5v2M11 11.5v2M5.5 8a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0',
  memory: 'M2 5h12v6H2zM4.5 5v6M7 5v6M9.5 5v6M12 5v6',
  storage: 'M3 3h10v10H3zM3 9.5h10M11 11.25v.1',
  ports: 'M8 2v8M5 5.5h6M5 5.5v-2M11 5.5v-2M8 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4',
  display: 'M2 3h12v8H2zM5.5 14h5',
  speed: 'M2.5 11.5a5.5 5.5 0 1 1 11 0M8 11.5l3-3.5',
  globe: 'M8 2a6 6 0 1 0 0 12A6 6 0 1 0 8 2M2 8h12M8 2c2 2 2 10 0 12M8 2c-2 2-2 10 0 12',
  ping: 'M2 8h3l1.5-4 3 8L11 8h3',
  dns: 'M3 3h10v4H3zM3 9h10v4H3zM5.5 5v.1M5.5 11v.1',
  terminal: 'M2.5 3h11v10h-11zM5 6.5l2 1.5-2 1.5M8.5 10H11',
  bench: 'M3 13V9M6.5 13V6M10 13V8M13.5 13V3',
  hash: 'M6 2.5 5 13.5M11 2.5l-1 11M2.5 6h11M2 10h11',
  disk: 'M3 3h10v10H3zM5.5 3v3.5h5V3',
  os: 'M2.5 3h11v10h-11zM2.5 5.5h11',
  features: 'M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z',
  code: 'M5.5 4 2 8l3.5 4M10.5 4 14 8l-3.5 4',
  keyboard: 'M1.5 4.5h13v7h-13zM4 7h.1M6.5 7h.1M9 7h.1M11.5 7h.1M5 9.5h6',
  mouse: 'M5 4.5a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM8 2v3',
  pixels: 'M2 3h12v8H2zM5.5 14h5M5 6h2v2H5zM9 7h2v2H9z',
  speaker: 'M2.5 6h2.5L8.5 3v10L5 10H2.5zM11 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6 6 0 0 1 0 9',
  mic: 'M6 2.5h4v6.5a2 2 0 0 1-4 0zM3.5 8a4.5 4.5 0 0 0 9 0M8 12.5V14',
  camera: 'M1.5 5h9v7h-9zM10.5 7.5l4-2v6l-4-2',
  gamepad: 'M3 6h10l1 5.5-2.5 1-2-2.5h-3l-2 2.5-2.5-1zM5 7.5v2M4 8.5h2M10.5 8h.1M11.5 9.5h.1',
  back: 'M10 3 5 8l5 5',
};

export const GROUPS = [
  { title: null, items: [
    { id: '', title: 'Home', icon: I.home, mod: 'home', fn: 'home' },
    { id: 'check', title: 'Device check', icon: I.check, mod: 'home', fn: 'check' },
    { id: 'export', title: 'Export report', icon: I.export, mod: 'home', fn: 'exportPage' },
  ] },
  { title: 'Diagnostics', items: [
    { id: 'dashboard', title: 'Dashboard', icon: I.dash, mod: 'diagnostics', fn: 'dashboard' },
    { id: 'system', title: 'System & browser', icon: I.system, mod: 'diagnostics', fn: 'system' },
    { id: 'battery', title: 'Battery', icon: I.battery, mod: 'diagnostics', fn: 'battery' },
    { id: 'cpu', title: 'CPU', icon: I.cpu, mod: 'diagnostics', fn: 'cpu' },
    { id: 'gpu', title: 'GPU', icon: I.gpu, mod: 'diagnostics', fn: 'gpu' },
    { id: 'memory', title: 'Memory', icon: I.memory, mod: 'diagnostics', fn: 'memory' },
    { id: 'storage', title: 'Storage', icon: I.storage, mod: 'diagnostics', fn: 'storage' },
    { id: 'devices', title: 'Ports & devices', icon: I.ports, mod: 'diagnostics', fn: 'devices' },
    { id: 'displays', title: 'Displays', icon: I.display, mod: 'diagnostics', fn: 'displays' },
  ] },
  { title: 'Network tools', items: [
    { id: 'speedtest', title: 'Speed test', icon: I.speed, mod: 'network', fn: 'speedtest' },
    { id: 'connection', title: 'Connection', icon: I.globe, mod: 'network', fn: 'connection' },
    { id: 'ping', title: 'HTTP ping', icon: I.ping, mod: 'network', fn: 'ping' },
    { id: 'dns', title: 'DNS lookup', icon: I.dns, mod: 'network', fn: 'dns' },
    { id: 'commands', title: 'Network commands', icon: I.terminal, mod: 'network', fn: 'commands' },
  ] },
  { title: 'Storage tools', items: [
    { id: 'benchmark', title: 'Benchmark', icon: I.bench, mod: 'storage', fn: 'benchmark' },
    { id: 'checksum', title: 'Image checksum', icon: I.hash, mod: 'storage', fn: 'checksum' },
    { id: 'disktools', title: 'Flash, format, clean up', icon: I.disk, mod: 'storage', fn: 'diskTools' },
  ] },
  { title: 'OS tools', items: [
    { id: 'os', title: 'Operating system', icon: I.os, mod: 'os', fn: 'os' },
    { id: 'features', title: 'Web features & codecs', icon: I.features, mod: 'os', fn: 'features' },
    { id: 'toolbox', title: 'Developer toolbox', icon: I.code, mod: 'toolbox', fn: 'toolbox' },
  ] },
  { title: 'Device tests', items: [
    { id: 'keyboard', title: 'Keyboard', icon: I.keyboard, mod: 'tests', fn: 'keyboard' },
    { id: 'pointer', title: 'Mouse & touch', icon: I.mouse, mod: 'tests', fn: 'pointer' },
    { id: 'screen', title: 'Screen pixels', icon: I.pixels, mod: 'tests', fn: 'screen' },
    { id: 'speakers', title: 'Speakers', icon: I.speaker, mod: 'tests', fn: 'speakers' },
    { id: 'mic', title: 'Microphone', icon: I.mic, mod: 'tests', fn: 'mic' },
    { id: 'camera', title: 'Camera', icon: I.camera, mod: 'tests', fn: 'camera' },
    { id: 'gamepad', title: 'Gamepad', icon: I.gamepad, mod: 'tests', fn: 'gamepad' },
  ] },
];

export const ROUTES = new Map(GROUPS.flatMap((g) => g.items).map((r) => [r.id, r]));
export const BACK_ICON = I.back;

const modules = {
  home: () => import('./pages/home.js'),
  diagnostics: () => import('./pages/diagnostics.js'),
  network: () => import('./pages/network.js'),
  storage: () => import('./pages/storage.js'),
  os: () => import('./pages/os.js'),
  toolbox: () => import('./pages/toolbox.js'),
  tests: () => import('./pages/tests.js'),
};

export async function load(route) {
  const mod = await modules[route.mod]();
  return mod[route.fn];
}
