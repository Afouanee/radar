# Variables : jamais de mot de passe ou de clé API en dur dans un .tf.
# Fournies via terraform.tfvars (fichier local, jamais committé - voir
# .gitignore) ou via -var à la ligne de commande.

variable "db_password" {
  description = "Mot de passe de l'utilisateur radar_admin sur RDS"
  type        = string
  sensitive   = true
}

variable "mistral_api_key" {
  description = "Clé API Mistral (perso), stockée ensuite dans Secrets Manager"
  type        = string
  sensitive   = true
}
