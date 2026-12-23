param(
  [int]$Port = 8137,
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'

$root = [System.IO.Path]::GetFullPath((Split-Path -Parent $MyInvocation.MyCommand.Path))
$rootPrefix = $root.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar

$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.htm'  = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'text/javascript; charset=utf-8'
  '.mjs'  = 'text/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.wasm' = 'application/wasm'
  '.task' = 'application/octet-stream'
  '.map'  = 'application/json; charset=utf-8'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
  '.txt'  = 'text/plain; charset=utf-8'
  '.md'   = 'text/plain; charset=utf-8'
  '.mp3'  = 'audio/mpeg'
  '.wav'  = 'audio/wav'
  '.ogg'  = 'audio/ogg'
}

function Send-Text {
  param([System.Net.HttpListenerResponse]$Response, [int]$Status, [string]$Text)
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($Text)
  $Response.StatusCode = $Status
  $Response.ContentType = 'text/plain; charset=utf-8'
  $Response.ContentLength64 = $bytes.Length
  $Response.OutputStream.Write($bytes, 0, $bytes.Length)
}

$listener = $null
$boundPort = 0

for ($i = 0; $i -lt 20; $i++) {
  $tryPort = $Port + $i
  $candidate = $null
  try {
    $candidate = New-Object System.Net.HttpListener
    $candidate.Prefixes.Add("http://localhost:$tryPort/")
    $candidate.Start()
    $listener = $candidate
    $boundPort = $tryPort
    break
  } catch {
    if ($candidate) { try { $candidate.Close() } catch { } }
  }
}

if (-not $listener) {
  Write-Host "Could not start local server on ports $Port..$($Port + 19)." -ForegroundColor Red
  exit 1
}

$url = "http://localhost:$boundPort/"

Write-Host ""
Write-Host "  Xian Luo - rhythm game with celestial lyre" -ForegroundColor Yellow
Write-Host "  $url" -ForegroundColor Cyan
Write-Host "  Keyboard mode works anywhere. Gesture mode needs camera permission" -ForegroundColor DarkGray
Write-Host "  (localhost or HTTPS). If the camera is unavailable, the game falls back to" -ForegroundColor DarkGray
Write-Host "  the keyboard mode or to the built-in motion-sensing gesture mode." -ForegroundColor DarkGray
Write-Host "  Press Ctrl + C to stop the server." -ForegroundColor DarkGray
Write-Host ""

if (-not $NoBrowser) {
  try { Start-Process $url } catch { Write-Host "Open this URL manually: $url" -ForegroundColor Yellow }
}

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response

    try {
      $method = $request.HttpMethod
      if ($method -ne 'GET' -and $method -ne 'HEAD') {
        Send-Text $response 405 'Method Not Allowed'
        continue
      }

      $urlPath = $request.Url.AbsolutePath
      try { $urlPath = [System.Uri]::UnescapeDataString($urlPath) } catch { }
      if ([string]::IsNullOrEmpty($urlPath) -or $urlPath -eq '/') { $urlPath = '/index.html' }

      $relative = $urlPath.TrimStart('/').Replace('/', [System.IO.Path]::DirectorySeparatorChar)
      $full = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($root, $relative))

      if (-not $full.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
        Send-Text $response 403 'Forbidden'
        continue
      }
      if (-not [System.IO.File]::Exists($full)) {
        Send-Text $response 404 'Not Found'
        continue
      }

      $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant()
      $contentType = $mime[$ext]
      if (-not $contentType) { $contentType = 'application/octet-stream' }

      $bytes = [System.IO.File]::ReadAllBytes($full)
      $length = $bytes.Length
      $start = [int64]0
      $end = [int64]($length - 1)
      $partial = $false

      $rangeHeader = $request.Headers['Range']
      if ($rangeHeader -and ($rangeHeader -match 'bytes=(\d*)-(\d*)')) {
        $s = $Matches[1]
        $e = $Matches[2]
        if ($s -ne '') {
          $start = [int64]$s
          if ($e -ne '') { $end = [Math]::Min([int64]$e, [int64]($length - 1)) }
        } elseif ($e -ne '') {
          $start = [Math]::Max([int64]0, [int64]($length - [int64]$e))
          $end = [int64]($length - 1)
        }
        if ($start -gt $end -or $start -ge $length -or $start -lt 0) {
          $response.StatusCode = 416
          $response.Headers['Content-Range'] = "bytes */$length"
          $response.ContentLength64 = 0
          continue
        }
        $partial = $true
      }
      $outLen = [int]($end - $start + 1)

      $response.Headers['Accept-Ranges'] = 'bytes'
      $response.Headers['Cache-Control'] = 'no-store'
      if ($partial) { $response.StatusCode = 206 } else { $response.StatusCode = 200 }
      $response.ContentType = $contentType
      $response.ContentLength64 = $outLen
      if ($partial) { $response.Headers['Content-Range'] = "bytes $start-$end/$length" }

      if ($method -ne 'HEAD' -and $outLen -gt 0) {
        $response.OutputStream.Write($bytes, [int]$start, $outLen)
      }
    } catch {
      try { Send-Text $response 500 'Internal Server Error' } catch { }
    } finally {
      try { $response.Close() } catch { }
    }
  }
} finally {
  try { $listener.Stop() } catch { }
  try { $listener.Close() } catch { }
  Write-Host "Local server stopped." -ForegroundColor DarkGray
}
