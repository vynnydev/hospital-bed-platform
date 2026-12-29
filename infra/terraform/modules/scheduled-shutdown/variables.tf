variable "name" {
  description = "Prefix of every resource, such as hospital-bed-platform-demo."
  type        = string

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{2,39}$", var.name))
    error_message = "Use 3 to 40 lowercase letters, digits and hyphens, starting with a letter."
  }
}

variable "ecs_cluster_name" {
  description = "Cluster of the services to stop."
  type        = string
}

variable "ecs_services" {
  description = "Services to stop: name => ARN."
  type        = map(string)

  validation {
    condition     = length(var.ecs_services) > 0 && alltrue([for arn in values(var.ecs_services) : !strcontains(arn, "*")])
    error_message = "Give at least one service, with full ARNs and no wildcard."
  }
}

variable "db_instance" {
  description = "Database instance to stop."
  type = object({
    identifier = string
    arn        = string
  })

  validation {
    condition     = !strcontains(var.db_instance.arn, "*")
    error_message = "Give the full ARN, with no wildcard."
  }
}

variable "demo_ends_at" {
  description = "Local date and time of the first shutdown, such as 2030-01-31T18:00:00. It must be in the future when applied."
  type        = string

  validation {
    condition = (
      can(regex("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}$", var.demo_ends_at)) &&
      can(timeadd("${var.demo_ends_at}Z", "0s"))
    )
    error_message = "Use yyyy-mm-ddThh:mm:ss, with no time zone."
  }
}

variable "nightly_cron" {
  description = "Safety net for a forgotten demo. It also stops a database that AWS restarted after seven days."
  type        = string
  default     = "cron(0 23 * * ? *)"
}

variable "timezone" {
  description = "Time zone of both schedules."
  type        = string
  default     = "America/Sao_Paulo"
}
