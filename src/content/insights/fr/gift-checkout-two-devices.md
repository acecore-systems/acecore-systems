---
title: Créer un site e-commerce permettant d'offrir un cadeau à une personne dont on ne connaît pas l'adresse. Comment refléter la saisie du destinataire sur l'écran de l'acheteur
description: Conception qui ne renvoie au donneur que le montant incluant les frais de port lorsque le destinataire saisit son adresse depuis un autre appareil. Vérification du comportement en cas d'onglet ancien ou de renvoi de l'adresse.
date: "2026-12-25T11:30:00+09:00"
author: gui
image: /images/insights/covers/cloudflare-payment-event-boundaries-cover-v1.webp
tags:
  - EC
  - Web API
  - JavaScript
processFigure:
  eyebrow: Schéma de structure
  title: Les écrans des deux personnes et l'état de la commande
  steps:
    - title: Écran du destinataire
      description: Valider l'adresse de livraison
      icon: i-lucide-inbox
    - title: Service de commandes
      description: Mettre à jour les frais de port et la version de la commande
      icon: i-lucide-settings
    - title: Écran du donneur
      description: Recharger uniquement le montant à payer
      icon: i-lucide-check
---

Le donneur laisse son panier ouvert pendant que le destinataire saisit son adresse depuis un autre smartphone. Quand activer le bouton de paiement ? Pour éviter un règlement sur la base d'anciens frais de port, il faut à la fois actualiser l'écran et vérifier la version juste avant le paiement.

Pour implémenter les commandes cadeaux, on crée une API qui refuse tout paiement basé sur d'anciens frais de port après la mise à jour par le destinataire.

Date de vérification : le 21/12/2026

## Générer deux réponses à partir d'une seule commande

La fonction ci-dessous est un exemple destiné à être utilisé côté serveur, une fois l'authentification de l'utilisateur et le contrôle d'accès à la commande terminés. Au donneur, elle ne renvoie que les champs autorisés. Si l'on envoie l'adresse au navigateur pour la masquer ensuite en CSS, l'adresse reste présente dans les communications.

Voici un exemple d'exécution avec Node.js 24 . Enregistrez le code suivant dans `example.mjs` et exécutez `node example.mjs`.

```javascript
import assert from "node:assert/strict";
const order = { rev: 1, price: 3000, shipping: null, address: null };
const notices = new Set();
function sender() {
  const { rev, price, shipping } = order;
  return { rev, total: shipping === null ? null : price + shipping };
}
function receive(address) {
  if (order.address !== null) return;
  Object.assign(order, { address, shipping: 600, rev: order.rev + 1 });
  notices.add("gift-42:ready");
}
const old = sender();
receive("架空の配送先");
receive("別の入力");
const latest = sender();
assert.equal(old.total, null);
assert.notEqual(old.rev, order.rev);
assert.deepEqual(latest, { rev: 2, total: 3600 });
assert.equal(notices.size, 1);
console.log(JSON.stringify(latest), notices.size);
```

Résultat de l'exécution

```text
{"rev":2,"total":3600} 1
```

Même après 2 saisies, le nombre de notifications candidates reste à 1. Au donneur, seuls la version et le total sont renvoyés. Avec la fonctionnalité cadeau existante, nous avons également vérifié, à l'aide d'une commande simulée, l'envoi de 1 e-mail après l'enregistrement et l'affichage des frais de port et du total dans un autre onglet.

Pour vérifier la spécification, utilisez [l'API de visibilité de page de MDN](https://developer.mozilla.org/ja/docs/Web/API/Page_Visibility_API).

## Recharger les données au retour dans l'onglet

Si vous rechargez les données lorsque l'événement visibilitychange du navigateur indique que la page est à nouveau visible, les personnes qui reviennent après avoir consulté leur e-mail recevront également la mise à jour. Nous conservons aussi une actualisation manuelle pour les personnes qui gardent la page ouverte. Si les réponses arrivent dans le désordre, nous n'affichons pas une version antérieure à la version actuelle.

Au moment du paiement, le serveur recalcule la version et le montant et, en cas d'écart, demande une nouvelle confirmation. Le Set en mémoire de l'exemple ci-dessus n'est pas partagé entre processus. En production, ajoutez une contrainte d'unicité sur l'ID de commande et le type de notification, et enregistrez la première validation de l'adresse et la réservation de la notification dans la même transaction.

Voici un extrait destiné à l'intégration. Il n'est pas inclus dans le résultat d'exécution ci-dessus.

```javascript
// ブラウザ側。render は画面表示用の関数
let shown = 0;
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible") return;
  const res = await fetch("/api/gift/current", { cache: "no-store" });
  if (!res.ok) return;
  const view = await res.json();
  if (view.rev > shown) {
    shown = view.rev;
    render(view);
  }
});
```

Consultez également [fetch sur MDN](https://developer.mozilla.org/ja/docs/Web/API/Window/fetch).

## Si le bouton d'achat est cliqué alors que l'écran n'est pas à jour

Cette étape s'exécute côté serveur, une fois l'authentification de l'acheteur et le contrôle d'accès à la commande concernée terminés. L'adresse est conservée ailleurs ; seuls la catégorie tarifaire et la version sont transmises ici. Dans cet exemple, le prix des articles est fixé à 1000 yens.

Vous pouvez vérifier la spécification des fonctions utilisées dans [Vérification de la réponse avec Fetch](https://developer.mozilla.org/ja/docs/Web/API/Fetch_API/Using_Fetch).

Dans un dossier de travail vide, enregistrez le code suivant dans `lab.py` et exécutez `python lab.py` avec Python 3.13.

```python
import sqlite3
db=sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE orders(id INT PRIMARY KEY,rev INT,zone TEXT,state TEXT);
CREATE TABLE outbox(id INT,kind TEXT,amount INT,PRIMARY KEY(id,kind));
INSERT INTO orders VALUES(1,1,'near','open');
""")
def checkout(order,rev,amount):
    db.execute("BEGIN IMMEDIATE")
    with db:
        row=db.execute("SELECT rev,zone FROM orders WHERE id=? AND state='open'",(order,)).fetchone()
        if not row: return 409
        price=1000+{"near":300,"far":800}[row[1]]
        if (rev,amount)!=(row[0],price): return 409
        db.execute("UPDATE orders SET state='pending' WHERE id=?",(order,))
        db.execute("INSERT INTO outbox VALUES(?,'pay',?)",(order,price))
        return 202
with db:
    db.execute("UPDATE orders SET zone='far',rev=rev+1 WHERE id=1 AND state='open'")
codes=[checkout(1,*p) for p in [(1,1300),(2,1300),(2,1800),(2,1800)]]
assert codes==[409,409,202,409]
print(codes,db.execute("SELECT * FROM outbox").fetchall())
```

Résultat de la vérification

```text
[409, 409, 202, 409] [(1, 'pay', 1800)]
```

L'écran qui reçoit 409 recharge la commande, indique la différence et demande confirmation à l'acheteur. 202 couvre uniquement l'enregistrement de la demande de paiement. Un traitement distinct envoie ensuite la demande au prestataire de paiement en utilisant l'ID de commande et le numéro de tentative de paiement comme clés, puis finalise l'opération après vérification du résultat. Autoriser une modification d'adresse en attente provoquerait à nouveau un écart de montant ; côté réception également, incluez donc open dans les conditions de mise à jour.

Article associé: [Traiter les webhooks de paiement et de remboursement en toute sécurité : rapprocher les états dans Workers](/insights/cloudflare-payment-event-boundaries/)
