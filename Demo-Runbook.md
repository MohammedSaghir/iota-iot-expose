# Exposé 11 · Live demo runbook

**Mohammed Saghir, Abdellatif Tazarni and Ilyas Meziani**
**Prof. Mohamed Fartitchou · ENIAD Berkane**

## Set up before class

Run these commands from the `Expose` project folder with Node.js 22.13 or later. Install the dependencies once with `npm ci` while you have internet access.

```sh
# Terminal A, keep running
npm run node
```

```sh
# Terminal B, deploy after Terminal A starts, then keep Vite running
npm run deploy -- local
npm run dev
```

Open [the local demo](http://127.0.0.1:5173/?network=local). The page should show **Réseau EVM local · 31337** and a **Compte local** dropdown. The local accounts are already funded. If Vite prints a different port, use that port with `/?network=local`. To replay after a rehearsal, use a fresh serial such as `CF-DEMO-02`. For an empty registry, run `npm run deploy -- local` again and restart Vite so it uses the new address. If Ganache restarts, redeploy before opening the app.

## Walk through the demo

| Step | What to do in the browser | What to show and explain |
|---|---|---|
| 1 | Choose **Gestionnaire**. Enter `CF-DEMO-01` for **Numéro de série**, `Cold Room A` for **Nom de l’objet**, and the reporter address below for **Adresse de publication**. Click **Inscrire le capteur**. | The new object is **Actif**. The transaction sender becomes its owner and assigns the reporter address. |
| 2 | Choose **Capteur**. In **Température simulée**, enter `4.50` and click **Publier le relevé**. | The history shows **4,50 °C · Normal**. The contract stores `450` in hundredths of a degree. |
| 3 | Stay on **Capteur**. Publish `9.25` and wait for confirmation. | The history shows **9,25 °C · Alerte**. The contract applies the inclusive threshold of `800`, or **8.00 °C**. |
| 4 | Choose **Tiers**. Try to publish `5.00`. | The app displays **Seule l’adresse de publication du capteur peut envoyer un relevé.** The preflight simulation returned `NotReporter`. |
| 5 | Choose **Gestionnaire**. Click **Suspendre le capteur** and wait for confirmation. | The object is **Suspendu**. Its two confirmed readings are still visible. |
| 6 | Choose **Capteur** again. Try to publish `5.00`. | The app displays **Le capteur est suspendu. Le contrat refuse le relevé.** The simulation returned `DeviceInactive`, and the count remains **2**. |

Copy this complete local reporter address into the registration form.

```text
0xFFcf8FDEE72ac11b5c542428B35EEF5769C409f0
```

## Show the public proof

If internet is available, open [the DApp’s public read view](http://127.0.0.1:5173/) and select **IOTA EVM Testnet · 1076**. Open **Chambre froide A**, serial `CF-MXLY6B2B`. It is suspended and has the two confirmed readings. Open the alert transaction linked below and point out its success status, sender, and block. If the connection fails, the deck includes a screenshot of the verified public state. [Contract on IOTA EVM Testnet](https://explorer.evm.testnet.iota.cafe/address/0xdAEd5C8DA5882A2Ba6D485B63941369301A52209) · [Alert transaction](https://explorer.evm.testnet.iota.cafe/tx/0xc00296db1c24d705225223895666cd04793a1d483968338dd2e480c7e9811052)

## Explain what happens under the hood

- **Read path.** The JavaScript frontend uses the contract’s ABI and an Ethers.js JSON-RPC provider to call `getDevice` and `getReading`. These read calls return data from contract storage and do not require the visitor to sign a transaction.
- **Write path.** The interface converts `9.25` to `925` and encodes `recordTemperature(id, 925)`. The preflight `staticCall` simulates the operation with the chosen sender. On success, a signer authorizes the real transaction. The app waits for the receipt and then reads the updated state. MetaMask can sign public writes from the UI. Ganache signs for the selected local account in the demo. The recorded public proof used dedicated test accounts through the project script.
- **Contract checks.** Solidity compares `msg.sender` with the registered reporter, checks the device status and validates the range. It stores the integer temperature, block timestamp and alert flag. It also emits `ReadingRecorded`, which can be indexed or inspected in the transaction logs.
- **Trust boundary.** The contract can authenticate an account’s submission and preserve its history. The measurement is simulated, and the block timestamp gives ledger time. A physical installation would need a trustworthy sensor and a gateway that protects its key.

If useful, show `contracts/IoTRegistry.sol` in Remix. The verified compiler settings are **Solidity 0.8.20**, **Paris**, and **optimizer enabled with 200 runs**. Remix VM is a separate in-browser execution environment. The proof transactions use IOTA EVM Testnet and the interactive rehearsal uses a local EVM node, with separate contract state.
