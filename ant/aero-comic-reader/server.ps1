$port = 80
$root = "C:\Users\steve\Desktop\ant\aero-comic-reader"
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $port)
$listener.Start()
Write-Host "Listening on http://decomics:80/ (and localhost)"

while($true) {
    if (!$listener.Pending()) {
        Start-Sleep -Milliseconds 100
        continue
    }

    $client = $listener.AcceptTcpClient()
    $stream = $client.GetStream()
    $reader = [System.IO.StreamReader]::new($stream)
    $writer = [System.IO.StreamWriter]::new($stream)
    
    $requestLine = $reader.ReadLine()
    if ([string]::IsNullOrEmpty($requestLine)) {
        $client.Close()
        continue
    }

    $method, $path, $protocol = $requestLine -split ' '
    $path = $path.TrimStart('/')
    if ($path -eq '' -or $path -like '?*') { $path = 'index.html' }
    
    $localPath = Join-Path $root $path
    
    # Read rest of headers
    while($true) {
        $header = $reader.ReadLine()
        if ([string]::IsNullOrEmpty($header)) { break }
    }

    if (Test-Path -LiteralPath $localPath -PathType Leaf) {
        $ext = [System.IO.Path]::GetExtension($localPath).ToLower()
        $contentType = switch ($ext) {
            ".html" { "text/html" }
            ".css"  { "text/css" }
            ".js"   { "application/javascript" }
            ".json" { "application/json" }
            ".png"  { "image/png" }
            ".jpg"  { "image/jpeg" }
            default { "application/octet-stream" }
        }
        
        $bytes = [System.IO.File]::ReadAllBytes($localPath)
        
        $writer.WriteLine("HTTP/1.1 200 OK")
        $writer.WriteLine("Content-Type: $contentType")
        $writer.WriteLine("Content-Length: $($bytes.Length)")
        $writer.WriteLine("Connection: close")
        $writer.WriteLine("")
        $writer.Flush()
        
        $stream.Write($bytes, 0, $bytes.Length)
    } else {
        $writer.WriteLine("HTTP/1.1 404 Not Found")
        $writer.WriteLine("Content-Length: 0")
        $writer.WriteLine("Connection: close")
        $writer.WriteLine("")
        $writer.Flush()
    }
    
    $client.Close()
}
