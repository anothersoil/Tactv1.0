$ErrorActionPreference='Stop'
$root=Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$toolRoot=Join-Path $root 'runtime\android-build'
New-Item -ItemType Directory -Force -Path $toolRoot | Out-Null
$info=Invoke-RestMethod 'https://api.adoptium.net/v3/assets/latest/21/hotspot?architecture=x64&image_type=jdk&os=windows&vendor=eclipse'
$pkg=$info[0].binary.package
Invoke-WebRequest $pkg.link -OutFile "$toolRoot\jdk.zip"
if((Get-FileHash "$toolRoot\jdk.zip" -Algorithm SHA256).Hash.ToLower() -ne $pkg.checksum){throw 'JDK checksum mismatch'}
Expand-Archive -LiteralPath "$toolRoot\jdk.zip" -DestinationPath "$toolRoot\jdk" -Force
[xml]$sdkIndex=(Invoke-WebRequest 'https://dl.google.com/android/repository/repository2-1.xml').Content
foreach($url in @('platform-35_r02.zip','build-tools_r35_windows.zip')){
 $a=$sdkIndex.'sdk-repository'.remotePackage.archives.archive.complete | Where-Object url -eq $url | Select-Object -First 1
 if(!$a){throw "SDK metadata not found: $url"}
 Invoke-WebRequest ('https://dl.google.com/android/repository/'+$url) -OutFile "$toolRoot\$url"
 if((Get-FileHash "$toolRoot\$url" -Algorithm SHA1).Hash.ToLower() -ne [string]$a.checksum){throw 'SDK checksum mismatch'}
 Expand-Archive -LiteralPath "$toolRoot\$url" -DestinationPath "$toolRoot\sdk" -Force
}
Write-Output 'Android build tools downloaded and checksums verified.'
