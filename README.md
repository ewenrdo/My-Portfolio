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

# Configuration de l'environnement

Pour configurer l'environnement, vous devez créer un fichier `.env.local` à la racine du projet et y ajouter les variables d'environnement suivantes :

```bash
# Created by Vercel CLI
VERCEL_OIDC_TOKEN="VOTRE_TOKEN_ICI"

# Identifiants SMTP pour l'envoi d'e-mails
SMTP_HOST="smtp.domain.fr"
SMTP_PORT="587"
SMTP_USER="username"
SMTP_PASS="password"

# Module d'éditeur LaTeX (non intégré pour le moment)
GITHUB_TOKEN="VOTRE_TOKEN_POUR_PUSH_READ_ICI"
LATEX_EDITOR_PASSWORD="VOTRE_MOT_DE_PASSE_ICI"

# Stockage via Upstash (Redis)
STORAGE_KV_REST_API_READ_ONLY_TOKEN="VOTRE_TOKEN_ICI"
STORAGE_KV_REST_API_TOKEN="VOTRE_TOKEN_ICI"
STORAGE_KV_REST_API_URL="https://VOTRE_URL_ICI.upstash.io"
STORAGE_KV_URL="rediss://default:VOTRE_TOKEN_ICI@VOTRE_URL_ICI.upstash.io:6379"
STORAGE_REDIS_URL="rediss://default:VOTRE_TOKEN_ICI@VOTRE_URL_ICI.upstash.io:6379"

# Identifiants pour l'administration de l'EDT
ADMIN_SECRET=foobar
RESEND_API_KEY="VOTRE_TOKEN_ICI"
RESEND_FROM_EMAIL=Emploi du temps <noreply@domain.fr>
```

# Auteur

Ce projet a été réalisé par Ewen Rodrigues de Oliveira (moi-même). Toute reproduction publiée ou non est interdite sans mon accord.
Je vous invite à me contacter pour toute demande d'utilisation de ce projet : @funoxpanda (discord) ou par e-mail: contact@ewenrdo.fr.


2024 - 2026 (c) Tous droits réservés. Ewen Rodrigues de Oliveira.
