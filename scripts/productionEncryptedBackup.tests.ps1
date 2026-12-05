$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

Import-Module (Join-Path $PSScriptRoot 'productionEncryptedBackup.psm1') -Force

function Assert-Equal {
  param(
    [Parameter(Mandatory = $true)][string]$Expected,
    [Parameter(Mandatory = $true)][string]$Actual,
    [Parameter(Mandatory = $true)][string]$Message
  )

  if ($Expected -cne $Actual) {
    throw $Message
  }
}

function Get-EncryptedBytes {
  param([Parameter(Mandatory = $true)][AllowEmptyCollection()][byte[]]$Bytes)

  $input = [System.IO.MemoryStream]::new($Bytes, $false)
  $encrypted = [System.IO.MemoryStream]::new()
  Protect-ProductionBackupStream -InputStream $input -OutputStream $encrypted
  return $encrypted.ToArray()
}

function Get-DecryptedHash {
  param([Parameter(Mandatory = $true)][byte[]]$Bytes)

  $encrypted = [System.IO.MemoryStream]::new($Bytes, $false)
  return Get-ProductionBackupPlaintextSha256 -InputStream $encrypted
}

$empty = [byte[]]::new(0)
$emptyEncrypted = Get-EncryptedBytes -Bytes $empty
$emptyExpectedHash = [Convert]::ToHexString([System.Security.Cryptography.SHA256]::HashData($empty))
Assert-Equal -Expected $emptyExpectedHash -Actual (Get-DecryptedHash -Bytes $emptyEncrypted) -Message 'Empty archive hash did not round-trip.'

$payload = [System.Security.Cryptography.RandomNumberGenerator]::GetBytes((4 * 1024 * 1024) + 1)
$payloadHash = [Convert]::ToHexString([System.Security.Cryptography.SHA256]::HashData($payload))
$encryptedPayload = Get-EncryptedBytes -Bytes $payload
Assert-Equal -Expected $payloadHash -Actual (Get-DecryptedHash -Bytes $encryptedPayload) -Message 'Multi-chunk archive hash did not round-trip.'

$tampered = [byte[]]$encryptedPayload.Clone()
$tampered[$tampered.Length - 1] = $tampered[$tampered.Length - 1] -bxor 1
$tamperRejected = $false
try {
  [void](Get-DecryptedHash -Bytes $tampered)
} catch [System.Security.Cryptography.CryptographicException] {
  $tamperRejected = $true
}
if (-not $tamperRejected) {
  throw 'Tampered archive was not rejected.'
}

$truncated = [byte[]]::new($encryptedPayload.Length - 1)
[Array]::Copy($encryptedPayload, $truncated, $truncated.Length)
$truncationRejected = $false
try {
  [void](Get-DecryptedHash -Bytes $truncated)
} catch [System.IO.EndOfStreamException] {
  $truncationRejected = $true
}
if (-not $truncationRejected) {
  throw 'Truncated archive was not rejected.'
}

if ($IsWindows) {
  $testDirectory = Join-Path $env:TEMP ('neargrow-backup-stream-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $testDirectory -ErrorAction Stop | Out-Null
  $streamArchivePath = Join-Path $testDirectory 'stream.ngdb'
  $earlyCloseArchivePath = Join-Path $testDirectory 'early-close.ngdb'
  $tamperedEarlyCloseArchivePath = Join-Path $testDirectory 'tampered-early-close.ngdb'
  try {
    $pwshPath = (Get-Command pwsh -ErrorAction Stop).Source
    $outputScript = '[Console]::OpenStandardOutput().Write([byte[]]@(1,0,255,42),0,4)'
    Invoke-ProductionBackupCommandToEncryptedArchive `
      -ExecutablePath $pwshPath `
      -Arguments @('-NoProfile', '-Command', $outputScript) `
      -EncryptedArchivePath $streamArchivePath

    $expectedStreamHash = [Convert]::ToHexString(
      [System.Security.Cryptography.SHA256]::HashData([byte[]]@(1, 0, 255, 42))
    )
    $streamInput = [System.IO.File]::OpenRead($streamArchivePath)
    try {
      $actualStreamHash = Get-ProductionBackupPlaintextSha256 -InputStream $streamInput
    } finally {
      $streamInput.Dispose()
    }
    Assert-Equal -Expected $expectedStreamHash -Actual $actualStreamHash -Message 'Native command output was not encrypted without changing its bytes.'

    $inputScript = '$m=[System.IO.MemoryStream]::new();[Console]::OpenStandardInput().CopyTo($m);[Console]::Write([Convert]::ToHexString([System.Security.Cryptography.SHA256]::HashData($m.ToArray())))'
    $verified = Invoke-ProductionBackupCommandWithDecryptedArchive `
      -ExecutablePath $pwshPath `
      -Arguments @('-NoProfile', '-Command', $inputScript) `
      -EncryptedArchivePath $streamArchivePath
    Assert-Equal -Expected $expectedStreamHash -Actual $verified.StandardOutput.Trim() -Message 'Decrypted command input did not match the encrypted stream.'

    [System.IO.File]::WriteAllBytes($earlyCloseArchivePath, $encryptedPayload)
    $earlyCloseScript = '$null=[Console]::OpenStandardInput().ReadByte()'
    $earlyCloseResult = Invoke-ProductionBackupCommandWithDecryptedArchive `
      -ExecutablePath $pwshPath `
      -Arguments @('-NoProfile', '-Command', $earlyCloseScript) `
      -EncryptedArchivePath $earlyCloseArchivePath
    Assert-Equal -Expected '0' -Actual ([string]$earlyCloseResult.ExitCode) -Message 'A successful consumer that closed stdin early was not handled.'

    $tamperedEarlyClose = [byte[]]$encryptedPayload.Clone()
    $tamperedEarlyClose[$tamperedEarlyClose.Length - 1] = $tamperedEarlyClose[$tamperedEarlyClose.Length - 1] -bxor 1
    [System.IO.File]::WriteAllBytes($tamperedEarlyCloseArchivePath, $tamperedEarlyClose)
    $tamperedEarlyCloseRejected = $false
    try {
      Invoke-ProductionBackupCommandWithDecryptedArchive `
        -ExecutablePath $pwshPath `
        -Arguments @('-NoProfile', '-Command', $earlyCloseScript) `
        -EncryptedArchivePath $tamperedEarlyCloseArchivePath
    } catch [System.Security.Cryptography.CryptographicException] {
      $tamperedEarlyCloseRejected = $true
    }
    if (-not $tamperedEarlyCloseRejected) {
      throw 'An archive tampered after an early successful consumer exit was not rejected.'
    }

    $failedCloseScript = '$null=[Console]::OpenStandardInput().ReadByte();[Console]::Error.Write("restore test failure");exit 7'
    $failedCloseReported = $false
    try {
      Invoke-ProductionBackupCommandWithDecryptedArchive `
        -ExecutablePath $pwshPath `
        -Arguments @('-NoProfile', '-Command', $failedCloseScript) `
        -EncryptedArchivePath $earlyCloseArchivePath
    } catch {
      $failedCloseReported = $_.Exception.Message -match 'exit code 7' -and
        $_.Exception.Message -match 'restore test failure'
    }
    if (-not $failedCloseReported) {
      throw 'A restore process failure after closing stdin early was not preserved.'
    }
  } finally {
    if (Test-Path -LiteralPath $testDirectory -PathType Container) {
      Remove-Item -LiteralPath $testDirectory -Recurse -Force
    }
  }
}

Write-Output 'Encrypted backup tests passed: empty, multi-chunk, tamper detection, truncation detection, and native process streaming.'
