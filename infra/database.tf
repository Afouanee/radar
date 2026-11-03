# RDS PostgreSQL, équivalent du projet Supabase actuel. pgvector est une
# extension standard supportée nativement par RDS Postgres (depuis la
# version 15+) : `create extension vector;` fonctionne sans configuration
# spéciale, contrairement à certaines extensions qui exigent RDS Custom.
#
# db.t3.micro : éligible au Free Tier AWS (750h/mois gratuites la première
# année) si un jour ce projet tourne sur du vrai AWS plutôt que LocalStack.

resource "aws_db_instance" "radar" {
  identifier     = "radar-db"
  engine         = "postgres"
  engine_version = "16.4"
  instance_class = "db.t3.micro"

  allocated_storage = 20
  storage_type      = "gp3"

  db_name  = "radar"
  username = "radar_admin"
  password = var.db_password # jamais en dur : voir variables.tf

  db_subnet_group_name   = aws_db_subnet_group.radar.name
  vpc_security_group_ids = [aws_security_group.db.id]

  skip_final_snapshot = true # acceptable pour un projet démo, pas pour une vraie prod
  publicly_accessible  = false
}
