# Exposé 11 — Atelier pratique IOTA

**Développement d’une DApp basée sur IOTA pour la gestion des objets IoT**

**ENIAD Berkane** · IRSI 3 / S9 · Technologie Blockchain
**Étudiant** Mohammed Saghir · **Enseignant** Prof. Mohamed Fartitchou

## Le projet en une minute

Imaginez une chambre froide dont le gestionnaire veut suivre la température. Un premier relevé de **4,50 °C** est normal. Un second, à **9,25 °C**, déclenche une alerte parce que le seuil de l’exercice est fixé à **8,00 °C**. Si le gestionnaire suspend le capteur, les deux relevés restent consultables et le contrat refuse toute nouvelle publication pour cet appareil.

### Où est l’IoT dans ce projet ?

L’**Internet des objets**, ou **IoT**, désigne ici un appareil connecté qui observe le monde physique et transmet une donnée. Dans une vraie chambre froide, une sonde mesure la température et un appareil connecté ou une passerelle transmet la mesure. Dans l’atelier, on saisit une température dans le navigateur pour simuler cette transmission. L’objet géré par la DApp est la fiche du capteur, avec son numéro de série, son propriétaire, son adresse de publication et son historique. [Définition de l’IoT par le NIST](https://www.nist.gov/itl/applied-cybersecurity/nist-cybersecurity-iot-program/faqs)

### Pourquoi ajouter une blockchain ?

Le problème choisi est celui du **suivi des relevés entre plusieurs acteurs**. Par exemple, l’exploitant de la chambre froide gère le capteur, l’appareil transmet ses mesures et un contrôleur consulte l’historique. Le registre public leur donne une référence commune. Le contrôleur peut retrouver les transactions dans l’explorateur et vérifier quel compte a envoyé un relevé et dans quel bloc il a été enregistré. Si un seul exploitant gère les données et que ses utilisateurs lui font confiance, une base de données classique suffit souvent.

### IOTA, EVM et Solidity

- **IOTA** est le nom de l’écosystème blockchain utilisé dans l’atelier. Le réseau de base d’IOTA est sa couche 1. [Produits IOTA](https://www.iota.org/products/product-suite)
- **EVM** signifie *Ethereum Virtual Machine*. C’est le moteur qui exécute les instructions d’un contrat compilé. **IOTA EVM** est la couche compatible EVM d’IOTA. Cette compatibilité permet d’utiliser des outils comme Solidity, Remix et MetaMask. [IOTA EVM](https://www.iota.org/products/evm)
- **Solidity** est le langage dans lequel on écrit les règles du registre. Une fois le code compilé et déployé, le contrat a une adresse sur le réseau. Le navigateur utilise cette adresse pour lire les données ou appeler une fonction. [Anatomie d’un contrat](https://ethereum.org/developers/docs/smart-contracts/anatomy/)

Le contrat public de l’atelier tourne sur **IOTA EVM Testnet**, le réseau d’essai identifié par `1076`. Les transactions y consomment du **gas**, payé en IOTA de test. Ethereum Sepolia est un autre réseau d’essai compatible EVM. Déployer le même fichier sur Sepolia créerait une instance indépendante, avec son propre historique. [IOTA EVM](https://www.iota.org/products/evm) · [Réseaux Ethereum](https://ethereum.org/developers/docs/networks/)

## Ce qui se passe sous le capot

La **DApp** est l’application visible dans le navigateur. Son interface JavaScript affiche le registre et contient les formulaires. **Ethers.js** prépare les appels. Il utilise l’**ABI**, la description des fonctions et de leurs paramètres, pour encoder les instructions et décoder les réponses. Le navigateur communique avec un **nœud** par **JSON-RPC**, une interface qui reçoit des demandes telles que « lire ce relevé » ou « transmettre cette transaction ». Le contrat et ses données sont sur le réseau sélectionné. [API JSON-RPC](https://ethereum.org/developers/docs/apis/json-rpc/) · [Interaction avec un contrat](https://ethereum.org/developers/docs/smart-contracts/interacting/)

```mermaid
flowchart LR
    UI["DApp dans le navigateur"] -->|Ethers.js et JSON-RPC| RPC["Nœud du réseau"]
    RPC -->|Lecture ou transaction| EVM["Contrat IoTRegistry"]
    EVM --> DATA["Objets et relevés"]
    WALLET["Compte de signature"] -->|Autorise une écriture| UI
```

| Compte | Rôle dans le scénario |
|---|---|
| Gestionnaire | Inscrit le capteur, choisit l’adresse de publication et peut suspendre ou réactiver l’appareil. |
| Capteur simulé | Utilise l’adresse de publication désignée pour signer les relevés. |
| Tiers | Consulte l’historique comme tout visiteur. Le contrat lui refuse la publication. |

Le **portefeuille** gère la clé qui autorise les transactions d’un compte. Pour écrire depuis l’interface sur le testnet public, MetaMask peut jouer ce rôle. Pendant la démonstration locale, Ganache fournit les trois comptes de test et signe pour le compte sélectionné dans le menu. Une transaction réussie aboutit à un reçu que la DApp peut consulter. [Transactions et signatures](https://ethereum.org/developers/docs/transactions/)

### Lire une température et en publier une sont deux actions différentes

**Lire l’historique.** À l’ouverture de la page, l’interface interroge le contrat pour obtenir les fiches et les relevés. Un appel de lecture `eth_call` retourne immédiatement des données via le nœud. On peut donc consulter le registre public sans connecter de portefeuille. [Appels de lecture et écritures](https://ethereum.org/developers/docs/smart-contracts/interacting/)

**Publier `9,25 °C`.** L’interface convertit la valeur en `925` pour travailler en centièmes de degré, puis prépare l’appel `recordTemperature(id, 925)`. Elle le simule avec le compte choisi grâce à `staticCall` dans Ethers.js. Si la simulation réussit, le compte signe la transaction. Le contrat vérifie le signataire (`msg.sender`), le statut du capteur et la plage de mesure. Une fois la transaction confirmée, l’interface lit le nouveau relevé et affiche **Alerte**. Un refus pendant la simulation laisse l’historique intact et l’interface s’arrête avant l’envoi. [Exécution de `eth_call`](https://ethereum.org/developers/docs/apis/json-rpc/#eth_call)

**Où se trouvent les données ?** Le contrat conserve les mesures dans son état, avec un numéro de relevé, la valeur, l’heure du bloc et l’indicateur d’alerte. Il émet aussi un événement `ReadingRecorded` qui apparaît dans les journaux de la transaction. Le tableau de la DApp relit l’état du contrat. L’explorateur permet de consulter la transaction et ses journaux.

## Contrat Solidity commenté

`registerDevice` associe un numéro de série au compte gestionnaire et mémorise l’adresse qui publie les relevés. Le numéro de série est unique pour un même gestionnaire. `setActive` suspend ou réactive l’objet. `setReporter` permet au gestionnaire de remplacer l’adresse de publication. Chaque objet possède un identifiant numérique et ses relevés sont numérotés à partir de `1`.

Voici la fonction de publication issue de `contracts/IoTRegistry.sol`, avec ses étapes commentées.

```solidity
function recordTemperature(uint256 id, int16 centiCelsius) external {
    Device storage device = getDeviceInternal(id);

    // Vérifier le compte signataire, le statut et la plage de mesure.
    if (msg.sender != device.reporter) revert NotReporter();
    if (!device.active) revert DeviceInactive();
    if (centiCelsius < -5000 || centiCelsius > 10000) revert InvalidTemperature();

    // Stocker les centièmes de degré et l’heure du bloc.
    uint256 sequence = ++device.readingCount;
    uint64 recordedAt = uint64(block.timestamp);
    bool alert = centiCelsius >= ALERT_THRESHOLD; // 800 correspond à 8,00 °C.
    readings[id][sequence] = Reading(centiCelsius, recordedAt, alert);
    emit ReadingRecorded(id, sequence, msg.sender, centiCelsius, recordedAt, alert);
}
```

Le type `int16` accepte aussi les températures négatives. `readingCount` augmente après les vérifications et sert à numéroter le relevé. `block.timestamp` donne l’heure du bloc qui contient la transaction. La signature identifie le compte qui a envoyé la valeur. La confiance dans la mesure physique dépend toujours du capteur et de la passerelle.

## Compilation et déploiement

**Remix** est l’outil qui permet d’ouvrir, de compiler et d’essayer le contrat Solidity dans le navigateur. La compilation transforme le fichier source en instructions exécutables par l’EVM, appelées **bytecode**. Le déploiement crée une instance de ce contrat à une adresse donnée. [Compilateur Remix](https://remix-ide.readthedocs.io/en/latest/compile.html) · [Déploiement avec Remix](https://remix-ide.readthedocs.io/en/latest/run.html)

1. Créer `IoTRegistry.sol` dans Remix et coller le fichier complet du projet depuis `contracts/IoTRegistry.sol`.
2. Dans **Solidity Compiler**, choisir **0.8.20**, sélectionner **Paris** comme version de l’EVM et activer l’optimisation avec `200` dans **Runs**. Cliquer sur **Compile**.
3. Ouvrir **Deploy & Run**, choisir **Remix VM**, puis cliquer sur **Deploy**. L’instance apparaît dans **Deployed Contracts**. Ce déploiement en mémoire a été vérifié pendant l’atelier.
4. Déplier l’instance et appeler `deviceCount`. Une instance fraîche affiche `0`. Remarquer que ce compteur appartient à la chaîne de Remix VM. Le registre public présenté plus bas possède son propre compteur.

![Compilation de IoTRegistry dans Remix](expose-assets/01-compilation-remix.png)

Pour le déploiement public, un **faucet**, un service qui distribue des jetons d’essai, a fourni des jetons sur IOTA Testnet. Le pont IOTA a permis de les transférer vers IOTA EVM Testnet pour y payer le gas. Le déploiement public a ensuite été signé par un compte dédié avec le script Ethers.js du projet. Le bytecode lu sur le réseau a été comparé à celui produit par le compilateur local. [Faucet IOTA Testnet](https://faucet.testnet.iota.cafe/) · [Pont IOTA Testnet](https://testnet.evm-bridge.iota.org/)

| Paramètre | Valeur |
|---|---|
| Réseau et identifiant | IOTA EVM Testnet · `1076` |
| JSON-RPC | `https://json-rpc.evm.testnet.iota.cafe` |
| Contrat | [`0xdAEd5C8DA5882A2Ba6D485B63941369301A52209`](https://explorer.evm.testnet.iota.cafe/address/0xdAEd5C8DA5882A2Ba6D485B63941369301A52209) |
| Déploiement | [Transaction confirmée, bloc 152657](https://explorer.evm.testnet.iota.cafe/tx/0x6454b37b22117488dcdee28800f5d3ee31ec62424d6228078704513f1548d12a) |

![Transaction de création du contrat confirmée dans l’explorateur IOTA EVM](expose-assets/02-deploiement-iota.png)

## Démonstration et résultats

L’essai public a utilisé deux comptes de test distincts pour gérer le capteur et publier les relevés. L’objet **Chambre froide A**, numéro **CF-MXLY6B2B**, porte l’identifiant `1`. Les écritures ont été envoyées par le script de démonstration. La DApp a relu les résultats sur le testnet depuis le navigateur.

| Opération | Résultat observé |
|---|---|
| Inscrire le capteur | Objet `#1` créé et actif. [Bloc 152658](https://explorer.evm.testnet.iota.cafe/tx/0x0357d379d0293fff0ab09415c26d0128cbab098068fd7b28f01d6c2eaf626fbf) |
| Publier `4,50 °C` | Relevé `#1`, état **Normal**. [Bloc 152660](https://explorer.evm.testnet.iota.cafe/tx/0x7222538d0a2ad5b5f0f2deb209024248aeab9b744e14f5f86f932f8bbeb482b7) |
| Publier `9,25 °C` | Relevé `#2`, état **Alerte**. [Bloc 152661](https://explorer.evm.testnet.iota.cafe/tx/0xc00296db1c24d705225223895666cd04793a1d483968338dd2e480c7e9811052) |
| Publier avec un compte tiers | La simulation `eth_call` renvoie `NotReporter`. |
| Suspendre l’objet | Statut **Suspendu**, deux relevés toujours consultables. [Bloc 152662](https://explorer.evm.testnet.iota.cafe/tx/0xe866a616fa0fbfb5093174ad410fb1de588b1549d7182831fb48f69cfe74c386) |
| Publier après suspension | La simulation `eth_call` renvoie `DeviceInactive`, même depuis l’adresse de publication. |

![Historique public du capteur suspendu avec les deux relevés confirmés](expose-assets/03-registre-public.png)

Les refus ont été vérifiés par simulation sur le réseau public. Les tentatives simulées laissent l’état intact. Le même parcours a été rejoué dans la DApp sur un réseau EVM local, où le compte tiers reçoit le message ci-dessous avant l’envoi d’une transaction.

![Refus d’un relevé depuis le compte tiers lors du parcours local](expose-assets/04-refus-local.png)

## Rejouer la démonstration pas à pas

Le direct se fait sur un réseau EVM **local** avec Ganache. Les trois comptes de démonstration sont déjà alimentés. Les transactions restent sur la machine. Le registre **public** sur IOTA EVM Testnet contient le scénario déjà exécuté et sert ensuite à montrer les preuves sur le réseau IOTA.

### 1. Préparer l’application

1. Ouvrir un terminal, se placer dans le dossier du projet, à côté de `package.json` et vérifier que Node.js est en version **22.13 ou supérieure** avec `node --version`. Installer les dépendances avec `npm ci` avant la séance.
2. Dans le **terminal A**, lancer `npm run node` et le laisser ouvert. Ganache démarre le réseau local `31337` sur le port `8545`.
3. Dans le **terminal B**, revenir dans le même dossier, lancer `npm run deploy -- local` et attendre l’affichage de l’adresse du contrat. Lancer ensuite `npm run dev` et laisser le terminal ouvert.
4. Ouvrir `http://127.0.0.1:5173/?network=local`. Si Vite affiche un autre port, utiliser celui affiché. Vérifier que l’en-tête indique **Réseau EVM local · 31337** et que le menu **Compte local** est visible. Ce menu remplace le portefeuille dans le mode local.

### 2. Inscrire le capteur et envoyer deux relevés

1. Dans **Compte local**, sélectionner **Gestionnaire**.
2. Dans **Inscrire un capteur**, saisir `CF-DEMO-01` dans **Numéro de série** et `Chambre froide A` dans **Nom de l’objet**. Coller dans **Adresse de publication** l’adresse du compte local **Capteur**.

   ```text
   0xFFcf8FDEE72ac11b5c542428B35EEF5769C409f0
   ```

3. Cliquer sur **Inscrire le capteur**. Attendre **Capteur inscrit.** et vérifier que l’objet porte le statut **Actif**. Sélectionner sa fiche si nécessaire.
4. Passer au compte **Capteur**. Dans **Température simulée (°C)**, saisir `4,50` et cliquer sur **Publier le relevé**. Attendre la confirmation. La ligne `4,50 °C` doit afficher **Normal**.
5. Avec le même compte, saisir `9,25` et cliquer à nouveau sur **Publier le relevé**. La ligne `9,25 °C` doit afficher **Alerte**. Le compteur de relevés indique `2`.

### 3. Montrer les deux refus

1. Choisir **Tiers** dans **Compte local**, saisir `5,00` et cliquer sur **Publier le relevé**. L’interface affiche **Seule l’adresse de publication du capteur peut envoyer un relevé.** Une simulation a renvoyé `NotReporter` et le compteur reste à `2`.
2. Repasser sur **Gestionnaire** et cliquer sur **Suspendre le capteur**. Attendre **Capteur suspendu.** et vérifier que le statut est **Suspendu**. Les deux lignes de l’historique restent visibles.
3. Repasser sur **Capteur**. Saisir de nouveau `5,00` et cliquer sur **Publier le relevé**. L’interface affiche **Le capteur est suspendu. Le contrat refuse le relevé.** Le compte est bien l’adresse de publication et la simulation renvoie `DeviceInactive`. Le compteur reste à `2`.

Pour recommencer sur la même instance, utiliser un nouveau numéro de série, par exemple `CF-DEMO-02`. Si Ganache a été arrêté, relancer le nœud et redéployer le contrat avant de relancer Vite. Pour repartir avec un registre vide lors d’une répétition, redéployer le contrat local et relancer Vite.

### 4. Montrer la preuve sur IOTA EVM Testnet

1. Avec Vite toujours en marche, ouvrir `http://127.0.0.1:5173/` ou choisir **IOTA EVM Testnet** dans le menu réseau. Vérifier l’identifiant `1076`. Cette partie demande une connexion internet et la consultation se fait sans portefeuille.
2. Sélectionner **Chambre froide A** avec le numéro `CF-MXLY6B2B`. Vérifier la présence des deux relevés confirmés et le statut **Suspendu**. La capture de la section **Démonstration et résultats** permet de montrer cet écran si le réseau est indisponible.
3. Ouvrir la transaction du relevé en alerte. Pointer le statut **Success**, le bloc `152661` et l’adresse de l’expéditeur. Dans l’onglet **Logs**, montrer que la transaction comporte le journal du relevé. [Transaction du relevé à 9,25 °C](https://explorer.evm.testnet.iota.cafe/tx/0xc00296db1c24d705225223895666cd04793a1d483968338dd2e480c7e9811052)

Les commandes `npm test` et `npm run build` ont été exécutées avec succès. Le test local vérifie aussi qu’après réactivation et changement de l’adresse de publication, le nouveau compte peut publier une mesure au seuil exact de `8,00 °C` et que cette mesure déclenche une alerte.

## Conclusion

Le registre a accepté deux relevés signés par l’adresse autorisée, reconnu le dépassement du seuil et conservé l’historique après suspension. La démonstration porte sur des valeurs simulées. En production, une passerelle devrait protéger sa clé et authentifier le capteur. Le registre étant public et chaque écriture ayant un coût, un flux fréquent pourrait conserver les mesures détaillées hors chaîne et inscrire périodiquement une preuve d’intégrité sur le registre.
