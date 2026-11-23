param(
  [string]$Source = (Join-Path $env:USERPROFILE 'Downloads\livento-demo-saas-homepage.mp4')
)

$ErrorActionPreference = 'Stop'
$expectedOptimizedSha256 = '2931878619568F42B90D4F2F0E7E38A38BBA9521F98BB23DF71E2E91F6BCF74D'
$expectedOriginalSha256 = 'AF314ADD0B11BD8FA221F76C9F99FCB5F3D392EEDC9E3CD2E2ADBE3E1774A7D9'
$siteRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$filmDir = Join-Path $siteRoot 'public\assets\livento\film'
$videoFile = Join-Path $filmDir 'livento-demo-saas-homepage.mp4'
$posterFile = Join-Path $filmDir 'livento-demo-saas-poster.webp'

if (-not (Test-Path -LiteralPath $Source -PathType Leaf)) {
  throw "Cannot find DEMO SAAS video: $Source. Download the optimized MP4 from ChatGPT and save it to Downloads."
}
$sha = (Get-FileHash -LiteralPath $Source -Algorithm SHA256).Hash
if ($sha -notin @($expectedOptimizedSha256, $expectedOriginalSha256)) {
  throw "Incorrect video checksum: $sha. Only the exact user-supplied DEMO SAAS.mp4 or the approved web rendition is accepted."
}
New-Item -ItemType Directory -Force -Path $filmDir | Out-Null
$ffmpeg = Join-Path (Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..\..')) '_tools\ff\node_modules\ffmpeg-static\ffmpeg.exe'
if (-not (Test-Path -LiteralPath $ffmpeg)) {
  $cmd = Get-Command ffmpeg -ErrorAction SilentlyContinue
  if ($cmd) { $ffmpeg = $cmd.Source } else { throw 'ffmpeg not installed. Use the bundled project ffmpeg to create a verified web rendition.' }
}

if ($sha -eq $expectedOptimizedSha256) {
  Copy-Item -LiteralPath $Source -Destination $videoFile -Force
} else {
  $temp = Join-Path $filmDir 'livento-demo-saas-homepage.tmp.mp4'
  & $ffmpeg -hide_banner -loglevel error -y -i $Source -map 0:v:0 -map 0:a:0 -c:v libx264 -preset fast -crf 22 -pix_fmt yuv420p -profile:v high -level 4.1 -movflags +faststart -c:a aac -b:a 128k -ar 48000 $temp
  if ($LASTEXITCODE -ne 0) { throw 'Video optimization failed. Existing original untouched.' }
  Move-Item -LiteralPath $temp -Destination $videoFile -Force
}
& $ffmpeg -hide_banner -loglevel error -y -ss 10 -i $videoFile -frames:v 1 -vf 'scale=1280:-1' -c:v libwebp -quality 72 $posterFile
if ($LASTEXITCODE -ne 0) { throw 'Poster generation failed' }

$videoHash=(Get-FileHash -LiteralPath $videoFile -Algorithm SHA256).Hash
$posterHash=(Get-FileHash -LiteralPath $posterFile -Algorithm SHA256).Hash
Write-Output "SUCCESS: Verified DEMO SAAS video installed."
Write-Output "Video: $videoFile"
Write-Output "SHA256: $videoHash"
Write-Output "Poster: $posterFile"
Write-Output "Poster SHA256: $posterHash"
Write-Output 'Refresh the Homepage build. Existing historic films were NOT deleted or overwritten.'
