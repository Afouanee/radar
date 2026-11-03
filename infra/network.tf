# Réseau minimal : un VPC (réseau privé isolé), deux sous-réseaux (RDS exige
# au moins 2 zones de disponibilité pour son "subnet group", même en mono-AZ),
# et deux security groups (pare-feu) : un pour la base, un pour l'API.
#
# Rien ici n'est exposé sur Internet : c'est un choix volontaire, pas un
# oubli. Une vraie prod ajouterait un Application Load Balancer public
# devant ECS ; on ne le fait pas pour ce projet pédagogique, mais le
# security group "ecs" est déjà écrit pour l'accueillir (voir commentaire).

resource "aws_vpc" "radar" {
  cidr_block = "10.0.0.0/16"
  tags = { Name = "radar-vpc" }
}

resource "aws_subnet" "a" {
  vpc_id            = aws_vpc.radar.id
  cidr_block        = "10.0.1.0/24"
  availability_zone = "eu-west-3a"
  tags = { Name = "radar-subnet-a" }
}

resource "aws_subnet" "b" {
  vpc_id            = aws_vpc.radar.id
  cidr_block        = "10.0.2.0/24"
  availability_zone = "eu-west-3b"
  tags = { Name = "radar-subnet-b" }
}

resource "aws_db_subnet_group" "radar" {
  name       = "radar-db-subnet-group"
  subnet_ids = [aws_subnet.a.id, aws_subnet.b.id]
}

# Security group de la base : n'autorise le port Postgres (5432) qu'en
# provenance du security group de l'API, jamais depuis Internet (pas de
# 0.0.0.0/0 en entrée).
resource "aws_security_group" "db" {
  name   = "radar-db-sg"
  vpc_id = aws_vpc.radar.id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.ecs.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# Security group de l'API : ouvre le port 3001 (celui de l'Express de
# Radar). En vraie prod avec un Load Balancer, ce serait restreint au SG du
# LB plutôt qu'à 0.0.0.0/0 - simplifié ici volontairement.
resource "aws_security_group" "ecs" {
  name   = "radar-ecs-sg"
  vpc_id = aws_vpc.radar.id

  ingress {
    from_port   = 3001
    to_port     = 3001
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
