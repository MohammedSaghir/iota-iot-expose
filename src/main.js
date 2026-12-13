import { BrowserProvider, Contract, FetchRequest, JsonRpcProvider, getAddress, ZeroAddress } from 'ethers';
import { abi } from '../deployments/IoTRegistry.json';
import networks from '../deployments/networks.json';
import './style.css';

const local = import.meta.glob('../deployments/local.local.json', { eager: true, import: 'default' });
const localDeployment = Object.values(local)[0];
const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const available = { iota: networks.iota };
if (localDeployment && isLoopback) available.local = { ...networks.local, ...localDeployment };

const $ = id => document.getElementById(id);
const formatTemp = value => `${(Number(value) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} °C`;
const short = value => `${value.slice(0, 8)}…${value.slice(-6)}`;
const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' });
const errors = {
  NotReporter: 'Seule l’adresse de publication du capteur peut envoyer un relevé.',
  NotOwner: 'Seul le propriétaire peut modifier ce capteur.',
  DuplicateSerial: 'Vous avez déjà inscrit un capteur avec ce numéro de série.',
  InvalidSerial: 'Le numéro de série doit contenir de 1 à 24 lettres majuscules, chiffres ou tirets.',
  InvalidLabel: 'Le nom du capteur doit occuper de 1 à 64 octets.',
  InvalidReporter: 'L’adresse de publication est invalide.',
  InvalidTemperature: 'Saisissez une température comprise entre −50 et 100 °C, avec deux décimales au maximum.',
  DeviceInactive: 'Le capteur est suspendu. Le contrat refuse le relevé.',
};
const state = { key: 'iota', devices: [], selected: null, readings: [], count: 0n, busy: false, revision: 0 };

function element(name, content, className) {
  const tag = document.createElement(name);
  if (content) tag.textContent = content;
  if (className) tag.className = className;
  return tag;
}

function link(url, text) {
  const a = element('a', text);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

function status(text, { error = false, hash } = {}) {
  const target = $('status');
  target.hidden = !text;
  target.classList.toggle('error', error);
  target.textContent = text;
  if (hash && state.network.explorer) target.append(' ', link(`${state.network.explorer}/tx/${hash}`, 'Ouvrir la transaction'));
  else if (hash) target.append(` ${short(hash)}`);
}

function describe(error) {
  if (error.code === 'ACTION_REJECTED' || error.code === 4001) return 'Action annulée dans le portefeuille.';
  if (error.code === 'INSUFFICIENT_FUNDS') return 'Solde de test insuffisant pour le gaz.';
  return errors[error.revert?.name] || errors[error.message] || error.shortMessage || error.message || 'Erreur de connexion.';
}

function renderControls() {
  $('network').disabled = state.busy;
  $('local-account').disabled = state.busy;
  $('refresh').disabled = state.busy || !state.contract;
  $('connect').disabled = state.busy;
  $('register').disabled = state.busy || !state.signer || !state.contract;
  $('record').disabled = state.busy || !state.signer || !state.contract;
  for (const button of $('owner-actions').querySelectorAll('button')) button.disabled = state.busy;
  const ownsDevice = state.selected && state.address === state.selected.data.owner;
  $('owner-actions').hidden = !ownsDevice;
  $('signer-info').textContent = state.address ? `Compte ${short(state.address)}` : 'Lecture publique';
  $('signer-info').title = state.address || '';
  $('connect').textContent = state.address ? 'Portefeuille connecté' : 'Connecter MetaMask';
}

function renderDevices() {
  const container = $('devices');
  container.replaceChildren();
  if (!state.devices.length) container.append(element('p', 'Aucun objet dans le registre.'));
  for (const { id, data } of state.devices) {
    const button = element('button', '', 'device');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(id === state.selected?.id));
    const label = element('span', data.label, 'device-name');
    label.append(element('small', `#${id} · ${data.serial}`));
    button.append(label, element('span', data.active ? 'Actif' : 'Suspendu', data.active ? 'badge' : 'badge muted'));
    button.addEventListener('click', () => void run(() => selectDevice(id)));
    button.disabled = state.busy;
    container.append(button);
  }
  $('more-devices').hidden = !state.devices.length || state.devices.at(-1).id === 1n;
}

function renderDevice() {
  const entry = state.selected;
  $('device-empty').hidden = Boolean(entry);
  $('device-detail').hidden = !entry;
  $('device-tag').hidden = !entry;
  if (!entry) return;
  const { id, data } = entry;
  $('detail-title').textContent = data.label;
  $('device-tag').textContent = data.active ? 'Actif' : 'Suspendu';
  $('device-tag').className = data.active ? 'badge' : 'badge muted';
  $('toggle-active').textContent = data.active ? 'Suspendre le capteur' : 'Réactiver le capteur';
  const info = $('device-meta');
  info.replaceChildren();
  for (const [name, value] of [['Objet', `#${id} · ${data.serial}`], ['Propriétaire', data.owner], ['Publication', data.reporter], ['Relevés', data.readingCount.toString()]]) {
    info.append(element('dt', name), element('dd', value));
  }
  const history = $('history');
  history.replaceChildren();
  if (!state.readings.length) history.append(element('p', 'Aucun relevé confirmé.'));
  else {
    const table = element('table');
    const headings = table.createTHead().insertRow();
    for (const label of ['N°', 'Date du bloc (UTC)', 'Température', 'État']) {
      const header = element('th', label);
      header.scope = 'col';
      headings.append(header);
    }
    const body = table.createTBody();
    for (const { sequence, data: reading } of state.readings) {
      const row = body.insertRow();
      for (const value of [sequence.toString(), dateFormat.format(Number(reading.recordedAt) * 1000), formatTemp(reading.centiCelsius)]) row.insertCell().textContent = value;
      row.insertCell().append(element('span', reading.alert ? 'Alerte' : 'Normal', reading.alert ? 'badge alert' : 'badge'));
    }
    history.append(table);
  }
  $('more-readings').hidden = !state.readings.length || state.readings.at(-1).sequence === 1n;
}

async function loadDevices(from) {
  const ids = [];
  for (let id = from; id > 0n && ids.length < 10; id--) ids.push(id);
  const items = await Promise.all(ids.map(async id => ({ id, data: await state.contract.getDevice(id) })));
  state.devices.push(...items);
}

async function loadReadings(from) {
  const sequences = [];
  for (let sequence = from; sequence > 0n && sequences.length < 10; sequence--) sequences.push(sequence);
  const id = state.selected.id;
  const items = await Promise.all(sequences.map(async sequence => ({ sequence, data: await state.contract.getReading(id, sequence) })));
  state.readings.push(...items);
}

async function selectDevice(id) {
  state.selected = { id, data: await state.contract.getDevice(id) };
  state.readings = [];
  await loadReadings(state.selected.data.readingCount);
}

async function refresh(id = state.selected?.id) {
  state.count = await state.contract.deviceCount();
  state.devices = [];
  await loadDevices(state.count);
  if (id && id <= state.count) await selectDevice(id);
  else if (state.count) await selectDevice(state.count);
  else state.selected = null;
}

async function run(action) {
  if (state.busy) return false;
  state.busy = true;
  renderControls();
  try {
    await action();
    return true;
  } catch (error) {
    status(describe(error), { error: true });
    return false;
  } finally {
    state.busy = false;
    renderDevices();
    renderDevice();
    renderControls();
  }
}

async function clearSigner() {
  state.revision++;
  state.signer = null;
  state.address = null;
}

async function openNetwork(key) {
  await clearSigner();
  state.provider?.destroy();
  const network = available[key];
  Object.assign(state, { key, network, selected: null, devices: [], readings: [], contract: null });
  $('detail-title').textContent = 'Relevés';
  $('chain-info').textContent = `${network.name} · ${network.chainId}`;
  $('contract-info').replaceChildren();
  $('local-label').hidden = key !== 'local';
  $('connect').hidden = key === 'local';
  status('');
  if (!network.address) throw new Error('Contrat non configuré sur ce réseau.');
  const contractName = `Contrat ${short(network.address)}`;
  $('contract-info').append(network.explorer ? link(`${network.explorer}/address/${network.address}`, contractName) : contractName);
  $('contract-info').title = network.address;
  const request = new FetchRequest(network.rpc);
  request.timeout = 10000;
  state.provider = new JsonRpcProvider(request, network.chainId, { staticNetwork: true, cacheTimeout: -1, batchMaxCount: 1, pollingInterval: 1200 });
  if (Number(await state.provider.send('eth_chainId', [])) !== network.chainId) throw new Error('Le RPC répond pour un autre réseau.');
  if (await state.provider.getCode(network.address) === '0x') throw new Error('Contrat absent à cette adresse. Redéployez le registre.');
  state.contract = new Contract(network.address, abi, state.provider);
  if (key === 'local') {
    const accounts = await state.provider.send('eth_accounts', []);
    const roles = ['Gestionnaire', 'Capteur', 'Tiers'];
    $('local-account').replaceChildren(new Option('Lecture publique', ''), ...roles.map((role, index) => new Option(`${role} · ${short(accounts[index])}`, accounts[index])));
  }
  await refresh();
}

async function connect() {
  if (!window.ethereum?.request) throw new Error('Installez MetaMask pour signer sur IOTA EVM Testnet.');
  const network = state.network;
  await window.ethereum.request({ method: 'eth_requestAccounts' });
  const chainId = `0x${network.chainId.toString(16)}`;
  if (await window.ethereum.request({ method: 'eth_chainId' }) !== chainId) {
    try {
      await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
    } catch (error) {
      if (error.code !== 4902) throw error;
      await window.ethereum.request({ method: 'wallet_addEthereumChain', params: [{ chainId, chainName: network.name, nativeCurrency: { name: 'IOTA', symbol: 'IOTA', decimals: 18 }, rpcUrls: [network.rpc], blockExplorerUrls: [network.explorer] }] });
    }
  }
  if (await window.ethereum.request({ method: 'eth_chainId' }) !== chainId) throw new Error('Sélectionnez IOTA EVM Testnet dans MetaMask.');
  const signer = await new BrowserProvider(window.ethereum).getSigner();
  state.address = await signer.getAddress();
  state.signer = signer;
  status('Portefeuille connecté.');
}

async function write(method, args, message, selectedId) {
  if (!state.signer) throw new Error('Sélectionnez un compte pour signer.');
  const revision = state.revision;
  const call = state.contract.connect(state.signer)[method];
  await call.staticCall(...args);
  if (revision !== state.revision) throw new Error('Le compte a changé. Relancez l’action.');
  status('Transaction en cours de confirmation…');
  const transaction = await call(...args);
  const receipt = await transaction.wait();
  if (receipt.status !== 1) throw new Error('La transaction a échoué.');
  status(message, { hash: receipt.hash });
  if (method === 'registerDevice') selectedId = state.contract.interface.parseLog(receipt.logs[0]).args.id;
  try { await refresh(selectedId); }
  catch { status(`${message} Actualisez le registre pour relire son état.`, { hash: receipt.hash }); }
}

function addressFrom(id) {
  try {
    const address = getAddress($(id).value.trim());
    if (address !== ZeroAddress) return address;
  } catch { /* Message commun pour les adresses invalides. */ }
  throw new Error('InvalidReporter');
}

function temperature() {
  const text = $('temperature').value.trim().replace(',', '.');
  if (!/^-?\d{1,3}(?:\.\d{1,2})?$/.test(text)) throw new Error('InvalidTemperature');
  const value = Math.round(Number(text) * 100);
  if (value < -5000 || value > 10000) throw new Error('InvalidTemperature');
  return value;
}

$('network').replaceChildren(...Object.entries(available).map(([key, network]) => new Option(network.name, key)));
$('network').value = new URLSearchParams(location.search).get('network') === 'local' && available.local ? 'local' : 'iota';
$('network').addEventListener('change', event => void run(() => openNetwork(event.target.value)));
$('connect').addEventListener('click', () => void run(connect));
$('local-account').addEventListener('change', event => void run(async () => {
  await clearSigner();
  if (event.target.value) {
    state.signer = await state.provider.getSigner(event.target.value);
    state.address = await state.signer.getAddress();
  }
}));
for (const event of ['accountsChanged', 'chainChanged']) window.ethereum?.on?.(event, () => {
  if (state.key !== 'iota' || !state.signer) return;
  void clearSigner();
  renderControls();
  status('Compte ou réseau modifié. Reconnectez le portefeuille.');
});
$('refresh').addEventListener('click', () => void run(() => refresh()));
$('more-devices').addEventListener('click', () => void run(() => loadDevices(state.devices.at(-1).id - 1n)));
$('more-readings').addEventListener('click', () => void run(() => loadReadings(state.readings.at(-1).sequence - 1n)));
$('register-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (await run(() => write('registerDevice', [$('serial').value.trim().toUpperCase(), $('label').value.trim(), addressFrom('reporter')], 'Capteur inscrit.'))) event.target.reset();
});
$('reading-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (await run(() => write('recordTemperature', [state.selected.id, temperature()], 'Relevé confirmé.', state.selected.id))) event.target.reset();
});
$('toggle-active').addEventListener('click', () => void run(() => {
  const { id, data } = state.selected;
  return write('setActive', [id, !data.active], data.active ? 'Capteur suspendu.' : 'Capteur réactivé.', id);
}));
$('reporter-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (await run(() => write('setReporter', [state.selected.id, addressFrom('new-reporter')], 'Adresse de publication modifiée.', state.selected.id))) event.target.reset();
});
void run(() => openNetwork($('network').value));
