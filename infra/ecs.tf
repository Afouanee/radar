# ECS Fargate : Fargate = "serverless containers", pas de serveur EC2 à
# gérer soi-même, AWS provisionne le calcul à la demande pour chaque tâche.
#
# Trois niveaux à connaître :
#   cluster          -> regroupement logique (pas de ressource facturée en soi)
#   task_definition  -> le "plan" d'un conteneur : image, CPU/RAM, secrets, ports
#   service          -> maintient N instances de la task_definition en vie,
#                       les relance si elles crashent (c'est LUI l'orchestrateur)

resource "aws_ecs_cluster" "radar" {
  name = "radar-cluster"
}

resource "aws_cloudwatch_log_group" "radar_api" {
  name              = "/ecs/radar-api"
  retention_in_days = 7 # 7 jours suffisent pour un projet démo, pas pour une vraie prod
}

resource "aws_ecs_task_definition" "radar_api" {
  family                   = "radar-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc" # obligatoire sous Fargate
  cpu                      = "256"    # 0.25 vCPU : le plus petit palier Fargate
  memory                   = "512"    # 512 Mo : suffisant pour une API Express + LangGraph
  execution_role_arn       = aws_iam_role.ecs_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  container_definitions = jsonencode([
    {
      name      = "radar-api"
      image     = "${aws_ecr_repository.radar_api.repository_url}:latest"
      essential = true
      portMappings = [
        { containerPort = 3001, protocol = "tcp" }
      ]
      secrets = [
        { name = "MISTRAL_API_KEY", valueFrom = aws_secretsmanager_secret.mistral_api_key.arn },
        { name = "DATABASE_URL", valueFrom = aws_secretsmanager_secret.database_url.arn }
      ]
      environment = [
        { name = "PORT", value = "3001" }
      ]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group"         = aws_cloudwatch_log_group.radar_api.name
          "awslogs-region"        = "eu-west-3"
          "awslogs-stream-prefix" = "radar-api"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "radar_api" {
  name            = "radar-api-service"
  cluster         = aws_ecs_cluster.radar.id
  task_definition = aws_ecs_task_definition.radar_api.arn
  desired_count   = 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = [aws_subnet.a.id, aws_subnet.b.id]
    security_groups  = [aws_security_group.ecs.id]
    assign_public_ip = true # simplifié pour ce projet démo ; une vraie prod passerait par un ALB + NAT Gateway
  }
}
