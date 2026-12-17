# Mon portfolio

Vous trouverez ici le code de mon portfolio, fait en Next.js en utilisant du SCSS pour le style.

# Installation et utilisation

Pour installer le projet, il vous suffit de cloner le dépôt et d'installer les dépendances avec la commande suivante :

```bash
npm install
```

La fonctionnalité de proposition d’événements utilise Resend pour les emails de confirmation. Installez le client avec `npm install resend`, puis configurez les variables d’environnement `RESEND_API_KEY` et `RESEND_FROM_EMAIL` (adresse d’expédition vérifiée chez Resend). Le stockage Redis existant doit également être configuré avec `STORAGE_KV_REST_API_URL` et `STORAGE_KV_REST_API_TOKEN` ou `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN`.

Pour lancer le projet, il vous suffit de lancer la commande suivante :

```bash
npm start
```

# Auteur

Ce projet a été réalisé par Ewen Rodrigues de Oliveira (moi-même). Toute reproduction publiée ou non est interdite sans mon accord.
Je vous invite à me contacter pour toute demande d'utilisation de ce projet : @funoxpanda (discord) ou par e-mail: contact@ewenrdo.fr.


2024 - 2026 (c) Tous droits réservés. Ewen Rodrigues de Oliveira.