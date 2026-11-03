# ECR (Elastic Container Registry) : l'équivalent AWS de Docker Hub, mais
# privé. L'image Docker de l'API Radar (déjà buildable en local avec un
# Dockerfile classique Node.js) serait poussée ici avant qu'ECS puisse la
# récupérer pour lancer un conteneur.

resource "aws_ecr_repository" "radar_api" {
  name                 = "radar-api"
  image_tag_mutability = "MUTABLE"
}
