# Registre IoT sur IOTA EVM

Projet de l’exposé 11. Le gestionnaire inscrit un capteur, lui affecte une adresse de publication et peut le suspendre. Le capteur publie des températures simulées. Le contrat calcule une alerte à partir de 8 °C et conserve les relevés.

- [Rapport en français et captures](docs/expose.md)
- [Présentation PowerPoint en anglais](Expose-11-IOTA.pptx)
- [Guide de démonstration en anglais](Demo-Runbook.md)

## Consulter le registre public

Avec Node.js 22.13 ou supérieur, depuis ce dossier :

```sh
npm ci
npm run dev
```

Ouvrir `http://127.0.0.1:5173`. L’objet `#1` est consultable sans portefeuille. Pour écrire sur IOTA EVM Testnet, connecter MetaMask avec un compte de test alimenté. Le bouton propose le réseau `1076` si nécessaire. Les références du contrat et des transactions sont dans [l’explorateur](https://explorer.evm.testnet.iota.cafe/address/0xdAEd5C8DA5882A2Ba6D485B63941369301A52209).

## Rejouer l’atelier en local

Démarrer le RPC dans un premier terminal :

```sh
npm run node
```

Dans un second terminal, déployer le contrat puis démarrer la DApp :

```sh
npm run deploy -- local
npm run dev
```

Ouvrir `http://127.0.0.1:5173/?network=local`. Si Vite tournait déjà lors du premier déploiement, le redémarrer pour charger le nouveau fichier local. Choisir `Gestionnaire`, inscrire `CF-01` et renseigner l’adresse complète du capteur local `0xFFcf8FDEE72ac11b5c542428B35EEF5769C409f0`. Passer au compte `Capteur` pour publier `4,50`, puis `9,25`. Avec le compte `Tiers`, tenter `5` et constater le refus. Revenir au `Gestionnaire` pour suspendre l’objet, puis constater le refus depuis le compte `Capteur`. Le nœud local tourne en mémoire et le déploiement est à refaire après un redémarrage du nœud.

Le scénario en ligne de commande se lance également avec `npm run demo -- local` pendant que le nœud tourne.

## Code et tests

- `contracts/IoTRegistry.sol` contient le contrat commenté.
- `src/main.js` lit le contrat avec Ethers.js et utilise MetaMask pour les écritures publiques.
- `deployments/networks.json` contient l’adresse publique et le RPC. `deployments/local.local.json` est généré par le déploiement local.
- `npm run compile` génère l’ABI et le bytecode avec Solidity `0.8.20`, cible `Paris`, optimisation `200`.
- `npm test` déploie sur un nœud temporaire et vérifie inscriptions, relevés, contrôles d’accès, réactivation et changement de signataire.
- `npm run build` génère `dist/`.

Pour rejouer les transactions par script sur le testnet public, `IOT_WORKSHOP_KEYS` doit désigner un fichier privé hors projet avec les champs `owner`, `sensor` et `other`. Les deux premiers comptes doivent être alimentés en jetons de test. `npm run deploy -- iota` publie un nouveau contrat et met à jour l’adresse publique du projet. `npm run demo -- iota` ajoute un objet au contrat actuellement configuré et exécute le scénario.
