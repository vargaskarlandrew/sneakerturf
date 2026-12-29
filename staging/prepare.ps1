$ErrorActionPreference='Stop'
$root=Join-Path $env:LOCALAPPDATA 'SneakerTurf-Staging'
New-Item -ItemType Directory -Force -Path $root | Out-Null
if((Get-Item -LiteralPath $root).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Unexpected private path'}
$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
icacls.exe $root /inheritance:r /grant:r "*${sid}:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F" | Out-Null
if($LASTEXITCODE -ne 0){throw 'Cannot restrict credentials'}
$rsa=[System.Security.Cryptography.RSA]::Create(2048)
$req=[System.Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=localhost',$rsa,[System.Security.Cryptography.HashAlgorithmName]::SHA256,[System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
$san=[System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
$san.AddIpAddress([ipaddress]::Loopback)
$san.AddDnsName('localhost')
$req.CertificateExtensions.Add($san.Build())
$cert=$req.CreateSelfSigned([DateTimeOffset]::Now.AddHours(-1),[DateTimeOffset]::Now.AddDays(30))
[IO.File]::WriteAllBytes((Join-Path $root 'loopback.pfx'),$cert.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Pfx,''))
$cert.Dispose()
$rsa.Dispose()
