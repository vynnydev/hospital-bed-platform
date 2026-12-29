output "failures_queue_url" {
  description = "Queue with the shutdowns that failed, for up to 14 days."
  value       = aws_sqs_queue.failures.url
}
