# IAM : AWS refuse toute action par défaut ("deny by default"). Un rôle IAM
# est un ensemble de permissions explicites qu'on attache à une ressource
# (ici, aux conteneurs ECS) pour qu'elle puisse agir en notre nom - lire un
# secret, écrire un log - sans donner des clés d'accès en dur.
#
# Deux rôles distincts, un principe de moindre privilège :
# - execution_role : permissions dont ECS a besoin AVANT que le conteneur
#   démarre (tirer l'image depuis ECR, lire les secrets, créer le log group).
# - task_role : permissions dont le CODE de l'application aurait besoin une
#   fois lancé (Radar n'en a pas besoin aujourd'hui, mais le rôle existe
#   pour montrer la distinction - un vrai poste ECS sépare toujours les deux).

resource "aws_iam_role" "ecs_execution" {
  name = "radar-ecs-execution-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ecs-tasks.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "ecs_execution" {
  name = "radar-ecs-execution-policy"
  role = aws_iam_role.ecs_execution.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "ecr:GetAuthorizationToken",
          "ecr:BatchCheckLayerAvailability",
          "ecr:GetDownloadUrlForLayer",
          "ecr:BatchGetImage",
          "logs:CreateLogStream",
          "logs:PutLogEvents"
        ]
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = ["secretsmanager:GetSecretValue"]
        Resource = [
          aws_secretsmanager_secret.mistral_api_key.arn,
          aws_secretsmanager_secret.database_url.arn
        ]
      }
    ]
  })
}

resource "aws_iam_role" "ecs_task" {
  name = "radar-ecs-task-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ecs-tasks.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}
