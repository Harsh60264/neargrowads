$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

if (-not ('NearGrowAds.ProductionBackup.EncryptedArchive' -as [type])) {
  $protectedDataAssembly = [System.Security.Cryptography.ProtectedData].Assembly.Location
  $cryptoAssembly = [System.Security.Cryptography.AesGcm].Assembly.Location
  $memoryAssembly = [System.MemoryExtensions].Assembly.Location
  Add-Type -Language CSharp -ReferencedAssemblies @(
    $protectedDataAssembly,
    $cryptoAssembly,
    $memoryAssembly
  ) -TypeDefinition @'
using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;

namespace NearGrowAds.ProductionBackup
{
    public static class EncryptedArchive
    {
        private static readonly byte[] Magic = Encoding.ASCII.GetBytes("NGADSDB1");
        private static readonly byte[] Entropy = SHA256.HashData(
            Encoding.UTF8.GetBytes("NearGrowAds production database archive key v1"));
        private const int Version = 1;
        private const int KeyLength = 32;
        private const int NoncePrefixLength = 8;
        private const int TagLength = 16;
        private const int ChunkSize = 4 * 1024 * 1024;
        private const int MaximumWrappedKeyLength = 8192;

        public static void Encrypt(Stream plaintext, Stream encrypted)
        {
            ArgumentNullException.ThrowIfNull(plaintext);
            ArgumentNullException.ThrowIfNull(encrypted);
            if (!plaintext.CanRead || !encrypted.CanWrite)
                throw new ArgumentException("Backup streams must be readable and writable.");

            byte[] key = RandomNumberGenerator.GetBytes(KeyLength);
            byte[] noncePrefix = RandomNumberGenerator.GetBytes(NoncePrefixLength);
            byte[] wrappedKey = null;
            byte[] header = null;
            byte[] plaintextChunk = new byte[ChunkSize];
            byte[] ciphertextChunk = new byte[ChunkSize];
            byte[] tag = new byte[TagLength];
            try
            {
                wrappedKey = ProtectedData.Protect(
                    key,
                    Entropy,
                    DataProtectionScope.CurrentUser);
                if (wrappedKey.Length == 0 || wrappedKey.Length > MaximumWrappedKeyLength)
                    throw new CryptographicException("The protected backup key has an invalid length.");

                using (var headerBuffer = new MemoryStream())
                using (var writer = new BinaryWriter(headerBuffer, Encoding.UTF8, true))
                {
                    writer.Write(Magic);
                    writer.Write((byte)Version);
                    writer.Write(wrappedKey.Length);
                    writer.Write(wrappedKey);
                    writer.Write(noncePrefix);
                    writer.Write(ChunkSize);
                    writer.Flush();
                    header = headerBuffer.ToArray();
                }

                encrypted.Write(header, 0, header.Length);
                using var aes = new AesGcm(key, TagLength);
                uint chunkIndex = 0;
                while (true)
                {
                    int count = ReadChunk(plaintext, plaintextChunk);
                    if (count == 0)
                        break;

                    byte[] nonce = BuildNonce(noncePrefix, chunkIndex);
                    byte[] aad = BuildAad(header, chunkIndex, count);
                    aes.Encrypt(
                        nonce,
                        new ReadOnlySpan<byte>(plaintextChunk, 0, count),
                        new Span<byte>(ciphertextChunk, 0, count),
                        tag,
                        aad);
                    WriteInt32(encrypted, count);
                    encrypted.Write(ciphertextChunk, 0, count);
                    encrypted.Write(tag, 0, tag.Length);
                    CryptographicOperations.ZeroMemory(nonce);
                    CryptographicOperations.ZeroMemory(aad);
                    CryptographicOperations.ZeroMemory(new Span<byte>(plaintextChunk, 0, count));
                    CryptographicOperations.ZeroMemory(new Span<byte>(ciphertextChunk, 0, count));
                    CryptographicOperations.ZeroMemory(tag);
                    chunkIndex = checked(chunkIndex + 1);
                }

                byte[] endNonce = BuildNonce(noncePrefix, chunkIndex);
                byte[] endAad = BuildAad(header, chunkIndex, 0);
                aes.Encrypt(
                    endNonce,
                    ReadOnlySpan<byte>.Empty,
                    Span<byte>.Empty,
                    tag,
                    endAad);
                WriteInt32(encrypted, 0);
                encrypted.Write(tag, 0, tag.Length);
                encrypted.Flush();
                CryptographicOperations.ZeroMemory(endNonce);
                CryptographicOperations.ZeroMemory(endAad);
            }
            finally
            {
                CryptographicOperations.ZeroMemory(key);
                CryptographicOperations.ZeroMemory(noncePrefix);
                CryptographicOperations.ZeroMemory(plaintextChunk);
                CryptographicOperations.ZeroMemory(ciphertextChunk);
                CryptographicOperations.ZeroMemory(tag);
                if (wrappedKey != null)
                    CryptographicOperations.ZeroMemory(wrappedKey);
                if (header != null)
                    CryptographicOperations.ZeroMemory(header);
            }
        }

        public static void Decrypt(Stream encrypted, Stream plaintext)
        {
            ArgumentNullException.ThrowIfNull(encrypted);
            ArgumentNullException.ThrowIfNull(plaintext);
            if (!encrypted.CanRead || !plaintext.CanWrite)
                throw new ArgumentException("Backup streams must be readable and writable.");

            byte[] magic = ReadExactly(encrypted, Magic.Length);
            if (!CryptographicOperations.FixedTimeEquals(magic, Magic))
                throw new InvalidDataException("Encrypted backup format is not recognized.");

            int version = encrypted.ReadByte();
            if (version != Version)
                throw new InvalidDataException("Encrypted backup version is unsupported.");

            byte[] wrappedLengthBytes = ReadExactly(encrypted, sizeof(int));
            int wrappedLength = BitConverter.ToInt32(wrappedLengthBytes, 0);
            if (wrappedLength <= 0 || wrappedLength > MaximumWrappedKeyLength)
                throw new InvalidDataException("Encrypted backup key metadata is invalid.");

            byte[] wrappedKey = ReadExactly(encrypted, wrappedLength);
            byte[] noncePrefix = ReadExactly(encrypted, NoncePrefixLength);
            byte[] chunkSizeBytes = ReadExactly(encrypted, sizeof(int));
            int chunkSize = BitConverter.ToInt32(chunkSizeBytes, 0);
            if (chunkSize != ChunkSize)
                throw new InvalidDataException("Encrypted backup chunk size is unsupported.");

            byte[] header;
            using (var headerBuffer = new MemoryStream())
            {
                headerBuffer.Write(magic, 0, magic.Length);
                headerBuffer.WriteByte((byte)version);
                headerBuffer.Write(wrappedLengthBytes, 0, wrappedLengthBytes.Length);
                headerBuffer.Write(wrappedKey, 0, wrappedKey.Length);
                headerBuffer.Write(noncePrefix, 0, noncePrefix.Length);
                headerBuffer.Write(chunkSizeBytes, 0, chunkSizeBytes.Length);
                header = headerBuffer.ToArray();
            }

            byte[] key = null;
            byte[] ciphertextChunk = null;
            byte[] plaintextChunk = null;
            byte[] tag = null;
            try
            {
                key = ProtectedData.Unprotect(
                    wrappedKey,
                    Entropy,
                    DataProtectionScope.CurrentUser);
                if (key.Length != KeyLength)
                    throw new CryptographicException("Protected backup key length is invalid.");

                ciphertextChunk = new byte[chunkSize];
                plaintextChunk = new byte[chunkSize];
                tag = new byte[TagLength];
                using var aes = new AesGcm(key, TagLength);
                uint chunkIndex = 0;
                while (true)
                {
                    byte[] lengthBytes = ReadExactly(encrypted, sizeof(int));
                    int count = BitConverter.ToInt32(lengthBytes, 0);
                    if (count == 0)
                    {
                        ReadExactly(encrypted, tag);
                        byte[] endNonce = BuildNonce(noncePrefix, chunkIndex);
                        byte[] endAad = BuildAad(header, chunkIndex, 0);
                        aes.Decrypt(
                            endNonce,
                            ReadOnlySpan<byte>.Empty,
                            tag,
                            Span<byte>.Empty,
                            endAad);
                        CryptographicOperations.ZeroMemory(endNonce);
                        CryptographicOperations.ZeroMemory(endAad);
                        if (encrypted.ReadByte() != -1)
                            throw new InvalidDataException("Encrypted backup contains trailing data.");
                        break;
                    }

                    if (count < 0 || count > chunkSize)
                        throw new InvalidDataException("Encrypted backup record length is invalid.");
                    ReadExactly(encrypted, ciphertextChunk, count);
                    ReadExactly(encrypted, tag);
                    byte[] nonce = BuildNonce(noncePrefix, chunkIndex);
                    byte[] aad = BuildAad(header, chunkIndex, count);
                    aes.Decrypt(
                        nonce,
                        new ReadOnlySpan<byte>(ciphertextChunk, 0, count),
                        tag,
                        new Span<byte>(plaintextChunk, 0, count),
                        aad);
                    plaintext.Write(plaintextChunk, 0, count);
                    CryptographicOperations.ZeroMemory(nonce);
                    CryptographicOperations.ZeroMemory(aad);
                    CryptographicOperations.ZeroMemory(new Span<byte>(ciphertextChunk, 0, count));
                    CryptographicOperations.ZeroMemory(new Span<byte>(plaintextChunk, 0, count));
                    CryptographicOperations.ZeroMemory(tag);
                    chunkIndex = checked(chunkIndex + 1);
                }
                plaintext.Flush();
            }
            finally
            {
                CryptographicOperations.ZeroMemory(magic);
                CryptographicOperations.ZeroMemory(wrappedLengthBytes);
                CryptographicOperations.ZeroMemory(wrappedKey);
                CryptographicOperations.ZeroMemory(noncePrefix);
                CryptographicOperations.ZeroMemory(chunkSizeBytes);
                CryptographicOperations.ZeroMemory(header);
                if (key != null)
                    CryptographicOperations.ZeroMemory(key);
                if (ciphertextChunk != null)
                    CryptographicOperations.ZeroMemory(ciphertextChunk);
                if (plaintextChunk != null)
                    CryptographicOperations.ZeroMemory(plaintextChunk);
                if (tag != null)
                    CryptographicOperations.ZeroMemory(tag);
            }
        }

        public static byte[] DecryptSha256(Stream encrypted)
        {
            using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            using var sink = new HashingWriteStream(hash);
            Decrypt(encrypted, sink);
            return hash.GetHashAndReset();
        }

        private sealed class HashingWriteStream : Stream
        {
            private readonly IncrementalHash hash;

            public HashingWriteStream(IncrementalHash hash)
            {
                this.hash = hash;
            }

            public override bool CanRead => false;
            public override bool CanSeek => false;
            public override bool CanWrite => true;
            public override long Length => throw new NotSupportedException();
            public override long Position
            {
                get => throw new NotSupportedException();
                set => throw new NotSupportedException();
            }

            public override void Flush() { }
            public override int Read(byte[] buffer, int offset, int count) =>
                throw new NotSupportedException();
            public override long Seek(long offset, SeekOrigin origin) =>
                throw new NotSupportedException();
            public override void SetLength(long value) =>
                throw new NotSupportedException();
            public override void Write(byte[] buffer, int offset, int count) =>
                hash.AppendData(buffer, offset, count);
            public override void Write(ReadOnlySpan<byte> buffer) =>
                hash.AppendData(buffer);
        }

        private static int ReadChunk(Stream input, byte[] buffer)
        {
            int total = 0;
            while (total < buffer.Length)
            {
                int count = input.Read(buffer, total, buffer.Length - total);
                if (count == 0)
                    break;
                total += count;
            }
            return total;
        }

        private static byte[] ReadExactly(Stream input, int count)
        {
            byte[] buffer = new byte[count];
            ReadExactly(input, buffer, count);
            return buffer;
        }

        private static void ReadExactly(Stream input, byte[] buffer)
        {
            ReadExactly(input, buffer, buffer.Length);
        }

        private static void ReadExactly(Stream input, byte[] buffer, int count)
        {
            int total = 0;
            while (total < count)
            {
                int read = input.Read(buffer, total, count - total);
                if (read == 0)
                    throw new EndOfStreamException("Encrypted backup ended unexpectedly.");
                total += read;
            }
        }

        private static byte[] BuildNonce(byte[] prefix, uint index)
        {
            byte[] nonce = new byte[12];
            Buffer.BlockCopy(prefix, 0, nonce, 0, prefix.Length);
            Buffer.BlockCopy(BitConverter.GetBytes(index), 0, nonce, prefix.Length, sizeof(uint));
            return nonce;
        }

        private static byte[] BuildAad(byte[] header, uint index, int count)
        {
            byte[] aad = new byte[header.Length + 8];
            Buffer.BlockCopy(header, 0, aad, 0, header.Length);
            Buffer.BlockCopy(BitConverter.GetBytes(index), 0, aad, header.Length, sizeof(uint));
            Buffer.BlockCopy(BitConverter.GetBytes(count), 0, aad, header.Length + sizeof(uint), sizeof(int));
            return aad;
        }

        private static void WriteInt32(Stream output, int value)
        {
            byte[] bytes = BitConverter.GetBytes(value);
            output.Write(bytes, 0, bytes.Length);
        }
    }
}
'@
}

function Protect-ProductionBackupStream {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true)][System.IO.Stream]$InputStream,
    [Parameter(Mandatory = $true)][System.IO.Stream]$OutputStream
  )

  [NearGrowAds.ProductionBackup.EncryptedArchive]::Encrypt($InputStream, $OutputStream)
}

function Unprotect-ProductionBackupStream {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true)][System.IO.Stream]$InputStream,
    [Parameter(Mandatory = $true)][System.IO.Stream]$OutputStream
  )

  [NearGrowAds.ProductionBackup.EncryptedArchive]::Decrypt($InputStream, $OutputStream)
}

function Get-ProductionBackupPlaintextSha256 {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true)][System.IO.Stream]$InputStream
  )

  [Convert]::ToHexString(
    [NearGrowAds.ProductionBackup.EncryptedArchive]::DecryptSha256($InputStream)
  )
}

function Invoke-ProductionBackupCommandToEncryptedArchive {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true)][string]$ExecutablePath,
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [Parameter(Mandatory = $true)][string]$EncryptedArchivePath
  )

  $startInfo = [System.Diagnostics.ProcessStartInfo]::new()
  $startInfo.FileName = $ExecutablePath
  $startInfo.UseShellExecute = $false
  $startInfo.CreateNoWindow = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  foreach ($argument in $Arguments) {
    [void]$startInfo.ArgumentList.Add($argument)
  }

  $process = [System.Diagnostics.Process]::new()
  $process.StartInfo = $startInfo
  if (-not $process.Start()) {
    $process.Dispose()
    throw "Could not start the backup command: $ExecutablePath"
  }

  $stderrTask = $process.StandardError.ReadToEndAsync()
  $encrypted = $null
  try {
    $encrypted = [System.IO.File]::Open(
      $EncryptedArchivePath,
      [System.IO.FileMode]::CreateNew,
      [System.IO.FileAccess]::Write,
      [System.IO.FileShare]::None
    )
    Protect-ProductionBackupStream `
      -InputStream $process.StandardOutput.BaseStream `
      -OutputStream $encrypted
    $encrypted.Flush($true)
  } catch {
    if (-not $process.HasExited) {
      $process.Kill($true)
    }
    $process.WaitForExit()
    throw
  } finally {
    if ($null -ne $encrypted) {
      $encrypted.Dispose()
    }
  }

  $process.WaitForExit()
  $stderr = $stderrTask.GetAwaiter().GetResult()
  $exitCode = $process.ExitCode
  $process.Dispose()
  if ($exitCode -ne 0) {
    throw "Backup command failed (exit code $exitCode): $($stderr.Trim())"
  }
}

function Invoke-ProductionBackupCommandWithDecryptedArchive {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true)][string]$ExecutablePath,
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [Parameter(Mandatory = $true)][string]$EncryptedArchivePath
  )

  $startInfo = [System.Diagnostics.ProcessStartInfo]::new()
  $startInfo.FileName = $ExecutablePath
  $startInfo.UseShellExecute = $false
  $startInfo.CreateNoWindow = $true
  $startInfo.RedirectStandardInput = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  foreach ($argument in $Arguments) {
    [void]$startInfo.ArgumentList.Add($argument)
  }

  $process = [System.Diagnostics.Process]::new()
  $process.StartInfo = $startInfo
  if (-not $process.Start()) {
    $process.Dispose()
    throw "Could not start the archive verification command: $ExecutablePath"
  }

  $stdoutTask = $process.StandardOutput.ReadToEndAsync()
  $stderrTask = $process.StandardError.ReadToEndAsync()
  $decryptionFailure = $null
  $archive = $null
  try {
    $archive = [System.IO.File]::OpenRead($EncryptedArchivePath)
    Unprotect-ProductionBackupStream `
      -InputStream $archive `
      -OutputStream $process.StandardInput.BaseStream
  } catch {
    $decryptionFailure = $_
  } finally {
    if ($null -ne $archive) {
      $archive.Dispose()
    }
    $process.StandardInput.Close()
  }

  $inputPipeClosedEarly = $false
  if ($null -ne $decryptionFailure) {
    $failureCause = $decryptionFailure.Exception
    while ($null -ne $failureCause) {
      if ($failureCause -is [System.IO.IOException]) {
        $inputPipeClosedEarly = $true
        break
      }
      $failureCause = $failureCause.InnerException
    }
  }
  if ($null -ne $decryptionFailure -and -not $inputPipeClosedEarly -and -not $process.HasExited) {
    $process.Kill($true)
  }
  $process.WaitForExit()
  $stdout = $stdoutTask.GetAwaiter().GetResult()
  $stderr = $stderrTask.GetAwaiter().GetResult()
  $exitCode = $process.ExitCode
  $process.Dispose()

  if ($inputPipeClosedEarly -and $exitCode -eq 0) {
    $validationArchive = [System.IO.File]::OpenRead($EncryptedArchivePath)
    try {
      Unprotect-ProductionBackupStream `
        -InputStream $validationArchive `
        -OutputStream ([System.IO.Stream]::Null)
    } finally {
      $validationArchive.Dispose()
    }
  } elseif ($inputPipeClosedEarly -and $exitCode -ne 0) {
    throw "Archive verification command failed (exit code $exitCode): $($stderr.Trim())"
  } elseif ($null -ne $decryptionFailure) {
    throw $decryptionFailure
  }
  if ($exitCode -ne 0) {
    throw "Archive verification command failed (exit code $exitCode): $($stderr.Trim())"
  }

  return [pscustomobject]@{
    ExitCode = $exitCode
    StandardOutput = $stdout
    StandardError = $stderr
  }
}

Export-ModuleMember -Function `
  Protect-ProductionBackupStream, `
  Unprotect-ProductionBackupStream, `
  Get-ProductionBackupPlaintextSha256, `
  Invoke-ProductionBackupCommandToEncryptedArchive, `
  Invoke-ProductionBackupCommandWithDecryptedArchive
