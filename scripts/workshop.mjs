import { readFile, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { Contract, ContractFactory, JsonRpcProvider, Wallet, ZeroAddress } from 'ethers';
import artifact from '../deployments/IoTRegistry.json' with { type: 'json' };
import networks from '../deployments/networks.json' with { type: 'json' };

const localFile = new URL('../deployments/local.local.json', import.meta.url);
const networkFile = new URL('../deployments/networks.json', import.meta.url);

export function providerFor(network) {
  return new JsonRpcProvider(network.rpc, network.chainId, { cacheTimeout: -1, batchMaxCount: 1, pollingInterval: 1200 });
}

async function getAccounts(name, provider) {
  if (name === 'local') return Promise.all([0, 1, 2].map(index => provider.getSigner(index)));
  if (!process.env.IOT_WORKSHOP_KEYS) throw new Error('Définir IOT_WORKSHOP_KEYS vers le fichier privé des trois comptes de test.');
  const keys = JSON.parse(await readFile(process.env.IOT_WORKSHOP_KEYS, 'utf8'));
  return ['owner', 'sensor', 'other'].map(role => new Wallet(keys[role], provider));
}

export async function deploy(provider, owner) {
  const contract = await new ContractFactory(artifact.abi, artifact.bytecode, owner).deploy();
  const receipt = await contract.deploymentTransaction().wait();
  assert.equal(receipt.status, 1);
  const address = await contract.getAddress();
  assert.equal(await provider.getCode(address), artifact.deployedBytecode);
  return { contract, address, startBlock: receipt.blockNumber, deploymentHash: receipt.hash };
}

async function expectRevert(promise, error) {
  await assert.rejects(promise, failure => failure.revert?.name === error || failure.reason === error);
}

export async function scenario(contract, owner, sensor, other, serial, registrationReceipt) {
  const ownerAddress = await owner.getAddress();
  const sensorAddress = await sensor.getAddress();
  const sent = {};
  async function confirm(action, transaction) {
    const receipt = await (await transaction).wait();
    assert.equal(receipt.status, 1);
    sent[action] = { hash: receipt.hash, block: receipt.blockNumber, gas: receipt.gasUsed.toString() };
    return receipt;
  }

  const registration = registrationReceipt ?? await confirm('registration', contract.registerDevice(serial, 'Chambre froide A', sensorAddress));
  if (registrationReceipt) {
    assert.equal(registration.status, 1);
    assert.equal(registration.to, await contract.getAddress());
    sent.registration = { hash: registration.hash, block: registration.blockNumber, gas: registration.gasUsed.toString() };
  }
  const event = registration.logs.map(log => contract.interface.parseLog(log)).find(log => log?.name === 'DeviceRegistered');
  const id = event.args.id;
  const initial = await contract.getDevice(id);
  assert.equal(initial.owner, ownerAddress);
  assert.equal(initial.reporter, sensorAddress);
  assert.equal(initial.serial, serial);
  assert.equal(initial.active, true);
  assert.equal(initial.readingCount, 0n);

  const fromSensor = contract.connect(sensor);
  const fromOther = contract.connect(other);
  await expectRevert(fromOther.recordTemperature.staticCall(id, 450), 'NotReporter');
  await expectRevert(fromOther.setActive.staticCall(id, false), 'NotOwner');
  await expectRevert(fromOther.setReporter.staticCall(id, ownerAddress), 'NotOwner');
  await expectRevert(contract.setReporter.staticCall(id, ZeroAddress), 'InvalidReporter');
  await expectRevert(contract.registerDevice.staticCall(serial, 'Doublon', sensorAddress), 'DuplicateSerial');
  await expectRevert(contract.registerDevice.staticCall('minuscules', 'Série invalide', sensorAddress), 'InvalidSerial');
  await expectRevert(fromSensor.recordTemperature.staticCall(id, 10001), 'InvalidTemperature');
  await expectRevert(contract.getReading(id, 0), 'UnknownReading');

  await confirm('normal', fromSensor.recordTemperature(id, 450));
  await confirm('alert', fromSensor.recordTemperature(id, 925));
  const normal = await contract.getReading(id, 1);
  const alert = await contract.getReading(id, 2);
  assert.deepEqual([normal.centiCelsius, normal.alert, alert.centiCelsius, alert.alert], [450n, false, 925n, true]);
  assert.ok(normal.recordedAt > 0n && alert.recordedAt >= normal.recordedAt);

  await confirm('suspension', contract.setActive(id, false));
  await expectRevert(fromSensor.recordTemperature.staticCall(id, 500), 'DeviceInactive');
  const suspended = await contract.getDevice(id);
  assert.equal(suspended.active, false);
  assert.equal(suspended.readingCount, 2n);

  return { id: id.toString(), serial, owner: ownerAddress, sensor: sensorAddress, sent, rejected: ['NotReporter', 'NotOwner', 'InvalidReporter', 'DuplicateSerial', 'InvalidSerial', 'InvalidTemperature', 'UnknownReading', 'DeviceInactive'] };
}

async function main() {
  const [, , action, name = 'local'] = process.argv;
  if (!Object.hasOwn(networks, name)) throw new Error('Réseaux disponibles : local, iota.');
  const network = networks[name];
  const provider = providerFor(network);
  try {
    await provider.getNetwork();
    const [owner, sensor, other] = await getAccounts(name, provider);
    if (action === 'deploy') {
      const { address, startBlock, deploymentHash } = await deploy(provider, owner);
      const result = { address, startBlock, deploymentHash };
      const target = name === 'local' ? localFile : networkFile;
      const contents = name === 'local' ? result : { ...networks, [name]: { ...network, ...result } };
      const temporary = new URL(`${target.pathname}.${process.pid}.tmp`, target);
      await writeFile(temporary, `${JSON.stringify(contents, null, 2)}\n`, { flag: 'wx' });
      await rename(temporary, target);
      console.log(JSON.stringify({ network: network.name, ...result }, null, 2));
    } else if (action === 'demo') {
      const deployment = name === 'local' ? JSON.parse(await readFile(localFile, 'utf8')) : network;
      if (!deployment.address || await provider.getCode(deployment.address) !== artifact.deployedBytecode) {
        throw new Error('Déployer la version actuelle du contrat avant de lancer la démonstration.');
      }
      const contract = new Contract(deployment.address, artifact.abi, owner);
      const serial = `CF-${Date.now().toString(36).toUpperCase()}`;
      console.log(JSON.stringify(await scenario(contract, owner, sensor, other, serial), null, 2));
    } else {
      throw new Error('Actions disponibles : deploy, demo.');
    }
  } finally {
    provider.destroy();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
