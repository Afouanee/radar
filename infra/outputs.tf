output "db_endpoint" {
  value = aws_db_instance.radar.address
}

output "ecr_repository_url" {
  value = aws_ecr_repository.radar_api.repository_url
}

output "ecs_cluster_name" {
  value = aws_ecs_cluster.radar.name
}
