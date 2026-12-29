# Every name and ARN here is fictional. The mocked provider never calls AWS.
mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = {
      account_id = "123456789012"
    }
  }

  mock_resource "aws_scheduler_schedule_group" {
    defaults = {
      arn = "arn:aws:scheduler:us-east-2:123456789012:schedule-group/example-demo-shutdown"
    }
  }

  mock_resource "aws_sqs_queue" {
    defaults = {
      arn = "arn:aws:sqs:us-east-2:123456789012:example-demo-shutdown-failures"
    }
  }

  mock_resource "aws_iam_role" {
    defaults = {
      arn = "arn:aws:iam::123456789012:role/example-demo-shutdown"
    }
  }
}

variables {
  name             = "example-demo"
  ecs_cluster_name = "example-demo"
  ecs_services = {
    gateway     = "arn:aws:ecs:us-east-2:123456789012:service/example-demo/gateway"
    bed-service = "arn:aws:ecs:us-east-2:123456789012:service/example-demo/bed-service"
  }
  db_instance = {
    identifier = "example-demo"
    arn        = "arn:aws:rds:us-east-2:123456789012:db:example-demo"
  }
  demo_ends_at = "2030-01-31T18:00:00"
}

run "stops_everything_at_both_times" {
  assert {
    condition = toset(keys(aws_scheduler_schedule.shutdown)) == toset([
      "demo-end-gateway", "demo-end-bed-service", "demo-end-database",
      "nightly-gateway", "nightly-bed-service", "nightly-database",
    ])
    error_message = "Each service and the database need both schedules."
  }

  assert {
    condition = alltrue([
      for key, schedule in aws_scheduler_schedule.shutdown :
      schedule.schedule_expression == (startswith(key, "nightly-") ? "cron(0 23 * * ? *)" : "at(2030-01-31T18:00:00)")
    ])
    error_message = "The schedules must run at the end of the demo and at 23:00."
  }

  assert {
    condition = alltrue([
      for schedule in aws_scheduler_schedule.shutdown :
      schedule.schedule_expression_timezone == "America/Sao_Paulo" && schedule.state != "DISABLED"
    ])
    error_message = "The schedules must be active, in Brasilia time."
  }
}

run "calls_only_the_stop_actions" {
  assert {
    condition = alltrue([
      for moment in ["demo-end", "nightly"] : alltrue([
        for service in ["gateway", "bed-service"] :
        aws_scheduler_schedule.shutdown["${moment}-${service}"].target[0].arn == "arn:aws:scheduler:::aws-sdk:ecs:updateService" &&
        jsondecode(aws_scheduler_schedule.shutdown["${moment}-${service}"].target[0].input) == {
          Cluster = "example-demo", Service = service, DesiredCount = 0
        }
      ])
    ])
    error_message = "Services must go to zero tasks."
  }

  assert {
    condition = alltrue([
      for moment in ["demo-end", "nightly"] :
      aws_scheduler_schedule.shutdown["${moment}-database"].target[0].arn == "arn:aws:scheduler:::aws-sdk:rds:stopDBInstance" &&
      jsondecode(aws_scheduler_schedule.shutdown["${moment}-database"].target[0].input) == { DbInstanceIdentifier = "example-demo" }
    ])
    error_message = "The database must be stopped, never deleted."
  }
}

run "gives_up_after_one_hour_and_records_the_failure" {
  assert {
    condition = alltrue([
      for schedule in aws_scheduler_schedule.shutdown :
      schedule.target[0].retry_policy[0].maximum_event_age_in_seconds == 3600 &&
      schedule.target[0].dead_letter_config[0].arn == aws_sqs_queue.failures.arn
    ])
    error_message = "A late retry could stop the demo of the next day."
  }
}

run "has_the_least_permission" {
  assert {
    condition = {
      for statement in jsondecode(aws_iam_role_policy.shutdown.policy).Statement :
      statement.Action => toset(flatten([statement.Resource]))
      } == {
      "ecs:UpdateService"  = toset(values(var.ecs_services))
      "rds:StopDBInstance" = toset([var.db_instance.arn])
      "sqs:SendMessage"    = toset([aws_sqs_queue.failures.arn])
    }
    error_message = "The role may only stop these services and this database, and record failures."
  }

  assert {
    condition = jsondecode(aws_iam_role.shutdown.assume_role_policy).Statement == [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "scheduler.amazonaws.com" }
      Condition = {
        StringEquals = {
          "aws:SourceAccount" = "123456789012"
          "aws:SourceArn"     = aws_scheduler_schedule_group.shutdown.arn
        }
      }
    }]
    error_message = "Only this schedule group, in this account, may use the role."
  }
}

run "tags_the_module" {
  assert {
    condition = alltrue([
      for tags in [aws_scheduler_schedule_group.shutdown.tags, aws_sqs_queue.failures.tags, aws_iam_role.shutdown.tags] :
      tags["module"] == "spend-control"
    ])
    error_message = "Every resource that accepts tags needs the module tag."
  }
}

run "refuses_a_wildcard_service" {
  command = plan

  variables {
    ecs_services = { gateway = "arn:aws:ecs:us-east-2:123456789012:service/*" }
  }

  expect_failures = [var.ecs_services]
}

run "refuses_an_empty_service_list" {
  command = plan

  variables {
    ecs_services = {}
  }

  expect_failures = [var.ecs_services]
}

run "refuses_a_wildcard_database" {
  command = plan

  variables {
    db_instance = { identifier = "example-demo", arn = "*" }
  }

  expect_failures = [var.db_instance]
}

run "refuses_an_impossible_date" {
  command = plan

  variables {
    demo_ends_at = "2030-02-31T18:00:00"
  }

  expect_failures = [var.demo_ends_at]
}
