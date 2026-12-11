Pod::Spec.new do |s|
  s.name           = 'Sidebar'
  s.version        = '1.0.0'
  s.summary        = 'The whole app slid aside over a sidebar underneath it, by a drag from the leading edge'
  s.author         = ''
  s.homepage       = 'https://github.com/AVGVSTVS96/chex-app'
  s.license        = 'MIT'
  s.platforms      = { :ios => '18.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
