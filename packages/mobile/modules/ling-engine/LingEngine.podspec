Pod::Spec.new do |s|
  s.name = 'LingEngine'
  s.version = '1.0.0'
  s.summary = 'Ling on-device OpenCode host'
  s.author = 'Ling'
  s.homepage = 'https://github.com/aqcool/ling-desktop'
  s.license = 'MIT'
  s.source = { git: 'https://github.com/aqcool/ling-desktop.git' }
  s.platform = :ios, '16.4'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = 'apple/*.swift'
  s.vendored_frameworks = 'vendor/ios/NodeMobile.xcframework'
  s.resources = 'vendor/assets/LingRuntime.bundle'
end
