# Provider AWS pointé vers LocalStack plutôt que le vrai AWS.
# Les identifiants "test"/"test" ne sont pas de vraies clés : LocalStack les
# accepte sans vérification, il ne parle jamais au vrai AWS.
#
# Pour basculer sur le vrai AWS un jour : supprimer le bloc `endpoints` et
# `skip_*`, et fournir de vrais access_key/secret_key (via variables d'env
# AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY, jamais en dur ici).

terraform {
  required_version = ">= 1.5"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region                      = "eu-west-3"
  access_key                  = "test"
  secret_key                  = "test"
  skip_credentials_validation = true
  skip_metadata_api_check     = true
  skip_requesting_account_id  = true

  endpoints {
    rds            = "http://localhost:4566"
    ecs             = "http://localhost:4566"
    ecr             = "http://localhost:4566"
    secretsmanager  = "http://localhost:4566"
    logs            = "http://localhost:4566"
    iam             = "http://localhost:4566"
    ec2             = "http://localhost:4566"
  }
}
