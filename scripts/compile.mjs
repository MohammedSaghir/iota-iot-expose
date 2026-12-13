import { readFile, writeFile } from 'node:fs/promises';
import solc from 'solc';

const name = 'IoTRegistry.sol';
const content = await readFile(new URL(`../contracts/${name}`, import.meta.url), 'utf8');
const settings = {
  optimizer: { enabled: true, runs: 200 },
  evmVersion: 'paris',
  outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } },
};
const result = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { [name]: { content } }, settings })));
for (const message of result.errors ?? []) console.error(message.formattedMessage);
if (result.errors?.some(({ severity }) => severity === 'error')) process.exit(1);
const { abi, evm } = result.contracts[name].IoTRegistry;
const artifact = {
  compiler: solc.version(),
  abi,
  bytecode: `0x${evm.bytecode.object}`,
  deployedBytecode: `0x${evm.deployedBytecode.object}`,
};
await writeFile(new URL('../deployments/IoTRegistry.json', import.meta.url), `${JSON.stringify(artifact, null, 2)}\n`);
console.log(`IoTRegistry compilé avec ${artifact.compiler} · EVM ${settings.evmVersion}`);
