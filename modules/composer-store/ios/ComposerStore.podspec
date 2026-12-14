Pod::Spec.new do |s|
  s.name           = 'ComposerStore'
  s.version        = '1.0.0'
  s.summary        = 'Atomic local storage for Chex drafts and pending sends'
  s.author         = ''
  s.homepage       = 'https://github.com/AVGVSTVS96/chex-app'
  s.license        = 'MIT'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
