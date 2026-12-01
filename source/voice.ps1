$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$s=[Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]::new()
$s.Voice=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object DisplayName -eq 'Microsoft Huihui' | Select-Object -First 1
$taskMethod=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'} | Select-Object -First 1
$streamType=[Windows.Media.SpeechSynthesis.SpeechSynthesisStream,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$items=Get-Content "$PSScriptRoot\new-phrases.json" -Encoding UTF8 -Raw | ConvertFrom-Json
for ($i=0;$i -lt $items.Count;$i++) {
  $job=$taskMethod.MakeGenericMethod($streamType).Invoke($null,@($s.SynthesizeTextToStreamAsync($items[$i][0])))
  $stream=$job.GetAwaiter().GetResult()
  $reader=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
  $file=[IO.File]::Create("$PSScriptRoot\audio\$i.wav")
  try {$reader.CopyTo($file)} finally {$file.Dispose(); $reader.Dispose(); $stream.Dispose()}
}
Write-Output ("Generated " + $items.Count + " Mandarin clips")
