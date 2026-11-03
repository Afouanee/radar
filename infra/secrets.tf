# Secrets Manager : la clé Mistral et le mot de passe DB ne doivent jamais
# apparaître en clair dans une définition de tâche ECS (contrairement à une
# simple variable d'environnement, visible par quiconque a accès à la
# console/API ECS). ECS va lire ces secrets au démarrage du conteneur et
# les injecter comme variables d'environnement, sans qu'ils transitent par
# du texte en clair dans la config.

resource "aws_secretsmanager_secret" "mistral_api_key" {
  name = "radar/mistral-api-key"
}

resource "aws_secretsmanager_secret_version" "mistral_api_key" {
  secret_id     = aws_secretsmanager_secret.mistral_api_key.id
  secret_string = var.mistral_api_key
}

resource "aws_secretsmanager_secret" "database_url" {
  name = "radar/database-url"
}

resource "aws_secretsmanager_secret_version" "database_url" {
  secret_id = aws_secretsmanager_secret.database_url.id
  secret_string = "postgresql://radar_admin:${var.db_password}@${aws_db_instance.radar.address}:5432/radar"
}
