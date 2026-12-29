variable "account_id" {
  description = "AWS account that may receive these resources. Any other account is refused."
  type        = string

  validation {
    condition     = can(regex("^[0-9]{12}$", var.account_id))
    error_message = "The account id must have 12 digits."
  }
}

variable "alert_email" {
  description = "Address that receives the spend alerts. Never commit it."
  type        = string
  sensitive   = true

  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.alert_email))
    error_message = "Provide a valid e-mail address."
  }
}

variable "monthly_budget_usd" {
  description = "Monthly amount that the alerts are measured against, in US dollars."
  type        = number
  default     = 5

  validation {
    condition     = var.monthly_budget_usd > 0
    error_message = "The budget must be greater than zero."
  }
}

variable "region" {
  description = "AWS region of the project."
  type        = string
  default     = "us-east-2"
}
