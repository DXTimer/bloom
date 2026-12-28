// Two things Blood's own window calls cannot do: raise the sidebar without taking the keyboard, and hand it to Orca.
#import <AppKit/AppKit.h>
#include <stdint.h>
#include <unistd.h>

uint64_t orca_raise_quietly(void) {
    @autoreleasepool {
        for (NSWindow *window in NSApp.windows) {
            if (window.visible && !window.miniaturized) [window orderFrontRegardless];
        }
    }
    return 1u;
}

uint64_t orca_front_parent(void) {
    @autoreleasepool {
        NSRunningApplication *parent = [NSRunningApplication runningApplicationWithProcessIdentifier:getppid()];
        if (!parent) return 0u;
        if (@available(macOS 14.0, *)) {
            [NSApp yieldActivationToApplication:parent];
            return [parent activateFromApplication:NSRunningApplication.currentApplication options:0] ? 1u : 0u;
        }
        return [parent activateWithOptions:NSApplicationActivateIgnoringOtherApps] ? 1u : 0u;
    }
}
