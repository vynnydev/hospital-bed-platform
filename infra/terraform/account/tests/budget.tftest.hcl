mock_provider "aws" {}

variables {
  account_id  = "123456789012"
  alert_email = "alerts@example.com"
}

run "alerts_on_the_real_monthly_spend" {
  command = plan

  assert {
    condition     = aws_budgets_budget.monthly.limit_amount == "5" && aws_budgets_budget.monthly.limit_unit == "USD"
    error_message = "The default budget must be 5 US dollars."
  }

  assert {
    condition     = aws_budgets_budget.monthly.time_unit == "MONTHLY"
    error_message = "The budget must be monthly."
  }

  assert {
    condition     = toset([for n in aws_budgets_budget.monthly.notification : n.threshold]) == toset([50, 80, 100])
    error_message = "Alerts must fire at 50, 80 and 100 percent."
  }

  assert {
    condition     = alltrue([for n in aws_budgets_budget.monthly.notification : n.notification_type == "ACTUAL"])
    error_message = "Alerts must use the real spend: forecasts need weeks of usage."
  }

  assert {
    condition     = alltrue([for n in aws_budgets_budget.monthly.notification : n.subscriber_email_addresses == toset(["alerts@example.com"])])
    error_message = "Every alert must reach the given address."
  }

  assert {
    condition     = aws_budgets_budget.monthly.cost_types[0].include_credit == false
    error_message = "Credits must stay out, or the spend shows as zero on the free plan."
  }

  assert {
    condition     = length(aws_budgets_budget.monthly.cost_filter) == 0
    error_message = "The budget must cover the whole account."
  }
}

run "carries_the_four_cost_tags" {
  command = plan

  assert {
    condition = (
      toset(keys(merge(local.default_tags, aws_budgets_budget.monthly.tags))) ==
      toset(["project", "environment", "managed-by", "module"])
    )
    error_message = "Resources must carry project, environment, managed-by and module."
  }
}

run "refuses_an_invalid_address" {
  command = plan

  variables {
    alert_email = "not-an-address"
  }

  expect_failures = [var.alert_email]
}

run "refuses_an_invalid_account" {
  command = plan

  variables {
    account_id = "123"
  }

  expect_failures = [var.account_id]
}

run "refuses_a_zero_budget" {
  command = plan

  variables {
    monthly_budget_usd = 0
  }

  expect_failures = [var.monthly_budget_usd]
}
