# Mon portfolio

Vous trouverez ici le code de mon portfolio, fait en Next.js en utilisant du SCSS pour le style.

# Installation et utilisation

Pour installer le projet, il vous suffit de cloner le dépôt et d'installer les dépendances avec la commande suivante :

```bash
npm install
```

Pour lancer le projet, il vous suffit de lancer la commande suivante :

```bash
npm start
```

# Emploi du temps

L’agenda synchronise le calendrier officiel via une route proxy et stocke les modifications partagées dans Upstash Redis. Provisionnez Upstash Redis depuis Vercel Storage et configurez les variables serveur `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` et `ADMIN_SECRET` dans les environnements Vercel. `ADMIN_SECRET` est le mot de passe de connexion administrateur.

La dépendance Redis utilisée est `@upstash/redis` (déjà incluse dans les dépendances du projet).

# Auteur

Ce projet a été réalisé par Ewen Rodrigues de Oliveira (moi-même). Toute reproduction publiée ou non est interdite sans mon accord.
Je vous invite à me contacter pour toute demande d'utilisation de ce projet : @funoxpanda (discord) ou par e-mail: contact@ewenrdo.fr.


2024 - 2026 (c) Tous droits réservés. Ewen Rodrigues de Oliveira.