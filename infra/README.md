# Infra Radar — AWS via Terraform (LocalStack)

Objectif : apprendre à provisionner une infra AWS réaliste (VPC, RDS +
pgvector, ECR, ECS Fargate, Secrets Manager, IAM) pour l'API de Radar,
sans dépenser un centime, en écrivant le même code Terraform qu'on
écrirait pour du vrai AWS.

## Ce qui est simulé, ce qui tourne réellement

**LocalStack (`docker-compose.localstack.yml`)** simule l'API AWS : les
appels Terraform (`plan`, `apply`, `destroy`) fonctionnent normalement,
les ressources IAM/ECR/ECS/Secrets Manager sont créées "pour de vrai" côté
LocalStack. C'est ce qui permet d'apprendre la syntaxe et l'enchaînement
des ressources sans compte AWS facturé.

**Exception : RDS.** LocalStack Community accepte les appels Terraform
pour RDS (la ressource `aws_db_instance.radar` s'applique sans erreur),
mais ne fait tourner aucun vrai moteur Postgres derrière — une base RDS
simulée en profondeur est réservée à LocalStack Pro (payant). Pour vérifier
que le schéma et l'API fonctionnent réellement, `docker-compose.postgres.yml`
lance un vrai Postgres avec pgvector en local, indépendamment de Terraform.

En résumé :
- Terraform + LocalStack → apprentissage de l'infra-as-code AWS (gratuit)
- Docker Postgres à part → vérification fonctionnelle réelle (gratuit)
- Pour une vraie démo AWS (ex. avant un entretien) → `terraform apply` sur
  le vrai AWS Free Tier, `terraform destroy` juste après (voir plus bas)

## Démarrage (mode apprentissage, gratuit, LocalStack)

```bash
cd infra
docker compose -f docker-compose.localstack.yml up -d
docker compose -f docker-compose.postgres.yml up -d

cp terraform.tfvars.example terraform.tfvars   # remplir db_password et mistral_api_key

terraform init
terraform plan     # affiche ce qui SERAIT créé, sans rien créer
terraform apply    # crée les ressources dans LocalStack
```

Vérifier ce qui a été créé :

```bash
terraform show
terraform output
```

Nettoyer :

```bash
terraform destroy
```

## Bascule sur le vrai AWS (Free Tier), pour une démo ponctuelle

1. Supprimer/commenter le bloc `endpoints { ... }` et les `skip_*` dans
   `providers.tf`.
2. Configurer de vraies credentials via variables d'environnement :
   `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (jamais en dur dans le code).
3. `terraform init && terraform apply` — surveille les quotas Free Tier
   (db.t3.micro RDS et petites tâches Fargate sont couvertes, mais Free
   Tier a des limites d'heures/mois).
4. `terraform destroy` dès la démo terminée pour éviter toute facturation.

## Ce que chaque fichier montre

- `network.tf` — VPC, subnets, security groups (règle : jamais 5432 ouvert
  à Internet, seulement depuis le SG de l'API).
- `database.tf` — RDS Postgres + pgvector (extension standard supportée
  nativement par RDS).
- `ecr.tf` — registre d'images Docker privé pour l'image de l'API.
- `iam.tf` — deux rôles distincts (execution vs task), principe de moindre
  privilège.
- `ecs.tf` — cluster, task definition (le "plan" d'un conteneur), service
  (l'orchestrateur qui maintient le conteneur en vie).
- `secrets.tf` — clé Mistral et URL de connexion DB jamais en clair dans la
  task definition.
- `variables.tf` / `terraform.tfvars.example` — aucun secret en dur dans le
  code versionné.
