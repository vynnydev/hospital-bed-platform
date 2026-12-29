locals {
  project = "hospital-bed-platform"

  default_tags = {
    project     = local.project
    environment = "account"
    managed-by  = "terraform"
  }

  alert_thresholds_percent = [50, 80, 100]
}

provider "aws" {
  region              = var.region
  allowed_account_ids = [var.account_id]

  default_tags {
    tags = local.default_tags
  }
}

# Covers the whole account, with no tag filter: a forgotten resource without tags must count too.
# An alert arrives hours after the spend and stops nothing. The scheduled shutdown does that.
resource "aws_budgets_budget" "monthly" {
  name         = "${local.project}-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # Credits pay the bill on the free plan. Counting them would hide the real spend.
  cost_types {
    include_credit = false
    include_refund = false
  }

  dynamic "notification" {
    for_each = local.alert_thresholds_percent

    content {
      notification_type          = "ACTUAL"
      comparison_operator        = "GREATER_THAN"
      threshold                  = notification.value
      threshold_type             = "PERCENTAGE"
      subscriber_email_addresses = [var.alert_email]
    }
  }

  tags = {
    module = "spend-control"
  }
}
