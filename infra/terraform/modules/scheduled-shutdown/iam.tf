resource "aws_iam_role" "shutdown" {
  name = "${var.name}-shutdown"
  tags = local.tags

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "scheduler.amazonaws.com" }
      Condition = {
        StringEquals = {
          "aws:SourceAccount" = data.aws_caller_identity.current.account_id
          "aws:SourceArn"     = aws_scheduler_schedule_group.shutdown.arn
        }
      }
    }]
  })
}

# No create, delete or start. ecs:UpdateService allows more than changing the count, and IAM cannot
# narrow it to that: the fixed schedule input does.
resource "aws_iam_role_policy" "shutdown" {
  name = "stop-demo"
  role = aws_iam_role.shutdown.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "StopServices"
        Effect   = "Allow"
        Action   = "ecs:UpdateService"
        Resource = values(var.ecs_services)
      },
      {
        Sid      = "StopDatabase"
        Effect   = "Allow"
        Action   = "rds:StopDBInstance"
        Resource = var.db_instance.arn
      },
      {
        Sid      = "RecordFailures"
        Effect   = "Allow"
        Action   = "sqs:SendMessage"
        Resource = aws_sqs_queue.failures.arn
      },
    ]
  })
}
