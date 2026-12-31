# Security policy

Report suspected vulnerabilities through the private contact channel on the [Creator OS website](https://creatoros.com.cn/). Include the CLI version, operating system, relevant command and redacted reproduction steps. Keep credentials, article contents and real account data out of reports.

The current supported release line is 1.4.x. Keep service credentials in a secret manager and inject them into the CLI process. Use an origin you trust. Article commands return data from your account, so treat their output as sensitive.
