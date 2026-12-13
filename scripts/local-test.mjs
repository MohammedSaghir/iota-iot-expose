import assert from 'node:assert/strict';
import ganache from 'ganache';
import { deploy, providerFor, scenario } from './workshop.mjs';

const chainId = 31337;
const server = ganache.server({ chain: { chainId }, logging: { quiet: true } });
await server.listen(0, '127.0.0.1');
const provider = providerFor({ rpc: `http://127.0.0.1:${server.address().port}`, chainId });
try {
  const [owner, sensor, other] = await Promise.all([0, 1, 2].map(index => provider.getSigner(index)));
  const { contract } = await deploy(provider, owner);
  const result = await scenario(contract, owner, sensor, other, 'CF-TEST');
  assert.equal(result.id, '1');
  assert.equal(await contract.deviceCount(), 1n);
  await (await contract.setReporter(1, await other.getAddress())).wait();
  await (await contract.setActive(1, true)).wait();
  await assert.rejects(contract.connect(sensor).recordTemperature.staticCall(1, 800), { reason: 'NotReporter()' });
  await (await contract.connect(other).recordTemperature(1, 800)).wait();
  assert.equal((await contract.getReading(1, 3)).alert, true);
  console.log('Parcours validé : inscription, télémétrie, seuil, refus, suspension, réactivation et rotation du signataire.');
} finally {
  provider.destroy();
  await server.close();
}
