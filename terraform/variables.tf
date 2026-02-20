# terraform/variables.tf

variable "project_name" {
  description = "Name of the project"
  type        = string
  default     = "simpredict"
}

variable "environment" {
  description = "Deployment environment"
  type        = string
  default     = "production"
  validation {
    condition     = contains(["development", "staging", "production"], var.environment)
    error_message = "Environment must be development, staging, or production."
  }
}

variable "region" {
  description = "AWS/GCP region"
  type        = string
  default     = "us-east-1"
}

variable "kubernetes_version" {
  description = "Kubernetes version"
  type        = string
  default     = "1.29"
}

variable "node_instance_type" {
  description = "Instance type for Kubernetes nodes"
  type        = string
  default     = "t3.xlarge"
}

variable "min_nodes" {
  description = "Minimum number of Kubernetes nodes"
  type        = number
  default     = 3
}

variable "max_nodes" {
  description = "Maximum number of Kubernetes nodes"
  type        = number
  default     = 10
}

variable "db_instance_class" {
  description = "RDS instance class for PostgreSQL"
  type        = string
  default     = "db.r6g.xlarge"
}

variable "db_storage_gb" {
  description = "PostgreSQL storage in GB"
  type        = number
  default     = 200
}

variable "domain_name" {
  description = "Main domain for the application"
  type        = string
  default     = "simpredict.io"
}

variable "alert_email" {
  description = "Email for CloudWatch alerts"
  type        = string
  default     = "ops@simpredict.io"
}

variable "solana_rpc_url" {
  description = "Solana RPC endpoint"
  type        = string
  sensitive   = true
}

variable "program_id" {
  description = "SimPredict program ID"
  type        = string
  default     = "SiMPrEdXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
}
