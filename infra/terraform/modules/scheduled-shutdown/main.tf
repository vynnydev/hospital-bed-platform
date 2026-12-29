locals {
  tags = {
    module = "spend-control"
  }

  schedules = {
    demo-end = "at(${var.demo_ends_at})"
    nightly  = var.nightly_cron
  }

  stop_services = {
    for service in keys(var.ecs_services) : service => {
      action = "ecs:updateService"
      input = {
        Cluster      = var.ecs_cluster_name
        Service      = service
        DesiredCount = 0
      }
    }
  }

  stop_database = {
    database = {
      action = "rds:stopDBInstance"
      input = {
        DbInstanceIdentifier = var.db_instance.identifier
      }
    }
  }

  shutdowns = {
    for pair in setproduct(keys(local.schedules), keys(merge(local.stop_services, local.stop_database))) :
    "${pair[0]}-${pair[1]}" => {
      expression = local.schedules[pair[0]]
      action     = merge(local.stop_services, local.stop_database)[pair[1]].action
      input      = jsonencode(merge(local.stop_services, local.stop_database)[pair[1]].input)
    }
  }
}

data "aws_caller_identity" "current" {}

resource "aws_scheduler_schedule_group" "shutdown" {
  name = "${var.name}-shutdown"
  tags = local.tags
}

# A shutdown that failed leaves its reason here. An already stopped database also fails, so this is
# evidence to read, not an alarm.
resource "aws_sqs_queue" "failures" {
  name                      = "${var.name}-shutdown-failures"
  message_retention_seconds = 1209600
  sqs_managed_sse_enabled   = true
  tags                      = local.tags
}

# Stopping is not destroying: the load balancer, the database disk and the secret keep charging.
resource "aws_scheduler_schedule" "shutdown" {
  for_each = local.shutdowns

  name                         = each.key
  group_name                   = aws_scheduler_schedule_group.shutdown.name
  schedule_expression          = each.value.expression
  schedule_expression_timezone = var.timezone

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = "arn:aws:scheduler:::aws-sdk:${each.value.action}"
    role_arn = aws_iam_role.shutdown.arn
    input    = each.value.input

    # The default keeps trying for 24 hours and could stop the demo of the next day.
    retry_policy {
      maximum_event_age_in_seconds = 3600
      maximum_retry_attempts       = 10
    }

    dead_letter_config {
      arn = aws_sqs_queue.failures.arn
    }
  }

  # Without the permissions in place, a schedule would fail.
  depends_on = [aws_iam_role_policy.shutdown]
}
