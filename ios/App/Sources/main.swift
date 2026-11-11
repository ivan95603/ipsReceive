import UIKit

// UIKit entry point. `main.swift` uses top level code, so the application
// delegate is wired up explicitly instead of using the @main attribute.
UIApplicationMain(
  CommandLine.argc,
  CommandLine.unsafeArgv,
  nil,
  NSStringFromClass(AppDelegate.self)
)
