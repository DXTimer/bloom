// driver.c for macOS: the same commands and answers, with the screen read through ScreenCaptureKit, input sent as
// Quartz events, and CPU and memory from the kernel's per-process counters. Coordinates are 2x pixels from the window's
// top left corner, as on Linux. Needs Screen Recording and Accessibility permission for the terminal that starts it.
#import <AppKit/AppKit.h>
#import <CoreMedia/CoreMedia.h>
#import <CoreVideo/CoreVideo.h>
#import <QuartzCore/QuartzCore.h>
#import <ScreenCaptureKit/ScreenCaptureKit.h>
#include <libproc.h>
#include <mach/mach_time.h>
#include <signal.h>
#include <spawn.h>
#include <sys/proc_info.h>
#include <sys/resource.h>
#include <sys/sysctl.h>
#include <sys/wait.h>

// In the kernel's private half of proc_info.h: thread ids that PROC_PIDTHREADID64INFO accepts.
#ifndef PROC_PIDLISTTHREADIDS
#define PROC_PIDLISTTHREADIDS 28
#endif

extern char **environ;
enum { W = 560, H = 1120, QUIET_MS = 100, START_QUIET_MS = 700, MAX_MS = 20000, MOVING_MS = 3000, PROCS = 256, STEPS = 1024 };
static mach_timebase_info_data_t base;
static pid_t child;
static CGRect box; // where the program's window opens, in points
static bool box_known;
static char box_owner[1024];

static double to_ms(uint64_t ticks) { return (double)ticks * base.numer / base.denom / 1e6; }
static double now_ms(void) { return to_ms(mach_absolute_time()); }

// ---- the screen: every frame whose pixels inside `box` differ from the one before

@interface Watch : NSObject <SCStreamOutput>
@property(nonatomic) dispatch_semaphore_t ready;
@property(nonatomic) NSMutableArray<NSNumber *> *times;
@property(nonatomic) NSMutableArray<NSData *> *pictures; // only while `keeping`
@property(nonatomic) NSData *last;
@property(nonatomic) bool keeping;
@end

@implementation Watch
- (instancetype)init {
    if ((self = [super init])) {
        _ready = dispatch_semaphore_create(0);
        _times = [NSMutableArray new];
        _pictures = [NSMutableArray new];
    }
    return self;
}
- (void)stream:(SCStream *)stream didOutputSampleBuffer:(CMSampleBufferRef)sample ofType:(SCStreamOutputType)type {
    (void)stream;
    if (type != SCStreamOutputTypeScreen || !CMSampleBufferIsValid(sample)) return;
    NSArray *all = (__bridge NSArray *)CMSampleBufferGetSampleAttachmentsArray(sample, false);
    NSDictionary *info = all.firstObject;
    if ([info[SCStreamFrameInfoStatus] integerValue] != SCFrameStatusComplete) return;
    double at = to_ms([info[SCStreamFrameInfoDisplayTime] unsignedLongLongValue]);
    CVPixelBufferRef px = CMSampleBufferGetImageBuffer(sample);
    if (!px) return;
    CVPixelBufferLockBaseAddress(px, kCVPixelBufferLock_ReadOnly);
    size_t w = MIN((size_t)W, CVPixelBufferGetWidth(px)), h = MIN((size_t)H, CVPixelBufferGetHeight(px));
    size_t stride = CVPixelBufferGetBytesPerRow(px);
    const uint8_t *from = CVPixelBufferGetBaseAddress(px);
    NSMutableData *copy = [NSMutableData dataWithLength:W * H * 4];
    for (size_t y = 0; y < h; y++) memcpy((uint8_t *)copy.mutableBytes + y * W * 4, from + y * stride, w * 4);
    CVPixelBufferUnlockBaseAddress(px, kCVPixelBufferLock_ReadOnly);
    @synchronized(self) {
        if (self.last && [self.last isEqualToData:copy]) return;
        self.last = copy;
        [self.times addObject:@(at)];
        if (self.keeping) [self.pictures addObject:copy];
    }
    dispatch_semaphore_signal(self.ready);
}
@end

static Watch *watch;
static SCStream *stream;

static SCStreamConfiguration *looking_at(CGRect r) {
    SCStreamConfiguration *c = [SCStreamConfiguration new];
    c.sourceRect = r;
    c.width = W;
    c.height = H;
    c.pixelFormat = kCVPixelFormatType_32BGRA;
    c.showsCursor = NO;
    c.minimumFrameInterval = CMTimeMake(1, 240);
    c.queueDepth = 8;
    return c;
}

// macOS now and then restarts its capture service, and a question asked at that moment is never answered.
static bool answered(dispatch_semaphore_t done) {
    if (!dispatch_semaphore_wait(done, dispatch_time(DISPATCH_TIME_NOW, 10 * NSEC_PER_SEC))) return true;
    fprintf(stderr, "screen: macOS did not answer within 10 seconds; start the test again\n");
    return false;
}

static bool open_screen(void) {
    dispatch_semaphore_t done = dispatch_semaphore_create(0);
    __block SCShareableContent *content = nil;
    [SCShareableContent getShareableContentWithCompletionHandler:^(SCShareableContent *c, NSError *e) {
        if (e) fprintf(stderr, "screen: %s\n", e.localizedDescription.UTF8String);
        content = c;
        dispatch_semaphore_signal(done);
    }];
    if (!answered(done)) return false;
    SCDisplay *display = nil;
    for (SCDisplay *d in content.displays) if (d.displayID == CGMainDisplayID()) display = d;
    if (!display) return false;
    // Leaving other windows out here would keep macOS busy on a whole core; `backdrop` hides them instead.
    SCContentFilter *filter = [[SCContentFilter alloc] initWithDisplay:display excludingWindows:@[]];
    stream = [[SCStream alloc] initWithFilter:filter configuration:looking_at(CGRectMake(0, 0, W / 2, H / 2)) delegate:nil];
    NSError *e = nil;
    if (![stream addStreamOutput:watch type:SCStreamOutputTypeScreen sampleHandlerQueue:dispatch_queue_create("frames", DISPATCH_QUEUE_SERIAL) error:&e]) return false;
    __block bool ok = false;
    [stream startCaptureWithCompletionHandler:^(NSError *error) {
        if (error) fprintf(stderr, "screen: %s\n", error.localizedDescription.UTF8String);
        ok = !error;
        dispatch_semaphore_signal(done);
    }];
    if (!answered(done)) return false;
    return ok;
}

// Waits up to `ms` for a change; answers when the screen showed it, or -1.
static double redraw(double ms) {
    if (dispatch_semaphore_wait(watch.ready, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(MAX(ms, 0) * 1e6)))) return -1;
    @synchronized(watch) {
        double at = watch.times.firstObject.doubleValue;
        [watch.times removeObjectAtIndex:0];
        return at;
    }
}

static void drain(void) {
    double end = now_ms() + 5 * QUIET_MS;
    while (now_ms() < end && redraw(QUIET_MS) >= 0) {}
}

static void look_at(CGRect r) {
    dispatch_semaphore_t done = dispatch_semaphore_create(0);
    [stream updateConfiguration:looking_at(r) completionHandler:^(NSError *e) {
        if (e) fprintf(stderr, "screen: %s\n", e.localizedDescription.UTF8String);
        dispatch_semaphore_signal(done);
    }];
    dispatch_semaphore_wait(done, DISPATCH_TIME_FOREVER);
    drain();
}

// ---- processes

static int tree(pid_t out[PROCS]) {
    static pid_t all[8192], parent[8192];
    int count = MIN(proc_listallpids(all, sizeof all), 8192), n = 0;
    for (int i = 0; i < count; i++) {
        struct proc_bsdinfo b;
        parent[i] = proc_pidinfo(all[i], PROC_PIDTBSDINFO, 0, &b, sizeof b) == (int)sizeof b ? (pid_t)b.pbi_ppid : -1;
    }
    if (child) out[n++] = child;
    for (int i = 0; i < n; i++)
        for (int k = 0; k < count && n < PROCS; k++)
            if (parent[k] == out[i]) out[n++] = all[k];
    return n;
}

static bool is_renderer(pid_t p) {
    static char args[1 << 20];
    size_t len = sizeof args;
    int name[] = { CTL_KERN, KERN_PROCARGS2, p };
    return !sysctl(name, 3, args, &len, NULL, 0) && memmem(args, len, "--type=renderer", 15);
}

// The first thread a process made is its main thread, and thread ids only go up.
static uint64_t main_thread(pid_t p) {
    uint64_t ids[512];
    int bytes = proc_pidinfo(p, PROC_PIDLISTTHREADIDS, 0, ids, sizeof ids);
    uint64_t least = 0;
    for (int i = 0; i < bytes / (int)sizeof ids[0]; i++) if (!least || ids[i] < least) least = ids[i];
    return least;
}

typedef struct { double all, ui; } Cpu; // milliseconds; ui is -1 when the kernel will not say
static pid_t procs[PROCS], ui_pid;
static uint64_t ui_thread;
static int proc_count;

static void find_processes(void) {
    proc_count = tree(procs);
    ui_pid = 0;
    for (int i = 0; i < proc_count; i++) if (proc_count == 1 || is_renderer(procs[i])) ui_pid = procs[i];
    ui_thread = ui_pid ? main_thread(ui_pid) : 0;
}

static Cpu read_cpu(void) {
    Cpu sum = { 0, -1 };
    for (int i = 0; i < proc_count; i++) {
        struct rusage_info_v4 r;
        if (!proc_pid_rusage(procs[i], RUSAGE_INFO_V4, (rusage_info_t *)&r)) sum.all += to_ms(r.ri_user_time + r.ri_system_time);
    }
    struct proc_threadinfo t;
    if (ui_thread && proc_pidinfo(ui_pid, PROC_PIDTHREADID64INFO, ui_thread, &t, sizeof t) == (int)sizeof t)
        sum.ui = (t.pth_user_time + t.pth_system_time) / 1e6;
    return sum;
}

static Cpu cpu(void) { find_processes(); return read_cpu(); }
static double own(Cpu before, Cpu after) { return before.ui < 0 || after.ui < 0 ? -1 : after.ui - before.ui; }

// Activity Monitor's "Memory". It counts graphics memory the program owns, which Linux's PSS cannot.
static void memory(void) {
    double mb = 0;
    find_processes();
    for (int i = 0; i < proc_count; i++) {
        struct rusage_info_v4 r;
        if (!proc_pid_rusage(procs[i], RUSAGE_INFO_V4, (rusage_info_t *)&r)) mb += r.ri_phys_footprint / 1048576.0;
    }
    printf("{\"mb\":%.1f,\"processes\":%d}\n", mb, proc_count);
}

// ---- starting a program

static bool find_window(CGRect *out) {
    NSArray *all = CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, kCGNullWindowID));
    for (NSDictionary *w in all) {
        CGRect r;
        if ([w[(id)kCGWindowOwnerPID] intValue] != child || !CGRectMakeWithDictionaryRepresentation((__bridge CFDictionaryRef)w[(id)kCGWindowBounds], &r)) continue;
        if (r.size.width < W / 2 || r.size.height < H / 2) continue;
        // The sidebar is the bottom 560 points, below a title bar if there is one.
        *out = CGRectMake(r.origin.x, r.origin.y + r.size.height - H / 2, W / 2, H / 2);
        return true;
    }
    return false;
}

// A plain black window behind the program and a little around it. The program's corners are round, and what moves behind
// them would count as a redraw. It also takes a click that misses the program, so no other window can.
static void backdrop(void) {
    static NSWindow *w;
    double high = CGDisplayBounds(CGMainDisplayID()).size.height; // AppKit counts from the bottom
    NSRect r = NSInsetRect(NSMakeRect(box.origin.x, high - box.origin.y - box.size.height, box.size.width, box.size.height), -100, -100);
    if (!w) {
        w = [[NSWindow alloc] initWithContentRect:r styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO];
        w.backgroundColor = NSColor.blackColor;
        w.hasShadow = NO;
        w.animationBehavior = NSWindowAnimationBehaviorNone;
    }
    [w setFrame:r display:YES];
    [w orderFrontRegardless];
    [CATransaction flush];
    [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.1]];
}

// Whose window takes a click at this point, as macOS itself decides it: see-through windows over the whole screen do not count.
static pid_t owner_at(CGPoint at) {
    double high = CGDisplayBounds(CGMainDisplayID()).size.height;
    NSInteger number = [NSWindow windowNumberAtPoint:NSMakePoint(at.x, high - at.y) belowWindowWithWindowNumber:0];
    if (number <= 0) return 0;
    NSArray *found = CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionIncludingWindow, (CGWindowID)number));
    return [[found.firstObject objectForKey:(id)kCGWindowOwnerPID] intValue];
}

static pid_t front_app(void) {
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
    ProcessSerialNumber psn; // NSWorkspace only keeps up in a program with a run loop
    pid_t p = 0;
    if (!GetFrontProcess(&psn)) GetProcessPID(&psn, &p);
#pragma clang diagnostic pop
    return p;
}

// Input may only reach the program under test. NULL when it would.
static const char *unsafe(CGPoint at) {
    if (!child || kill(child, 0)) return "the program is not running";
    if (front_app() != child) return "another program is in front";
    if (owner_at(at) != child) return "another window covers the program";
    return NULL;
}

static void refuse(const char *why) { printf("{\"error\":\"%s\"}\n", why); }

static void focus(void) {
    double end = now_ms() + 2000;
    if (front_app() != child) [[NSRunningApplication runningApplicationWithProcessIdentifier:child] activateWithOptions:0];
    while (front_app() != child && now_ms() < end) usleep(20000);
    drain();
    const char *why = unsafe(CGPointMake(CGRectGetMidX(box), CGRectGetMidY(box)));
    printf("{\"focused\":%s,\"why\":\"%s\"}\n", why ? "false" : "true", why ?: "");
}

static void launch(char *const argv[]) {
    posix_spawnattr_t attr;
    posix_spawn_file_actions_t quiet;
    posix_spawnattr_init(&attr);
    posix_spawnattr_setflags(&attr, POSIX_SPAWN_SETPGROUP);
    posix_spawn_file_actions_init(&quiet);
    for (int fd = 0; fd < 3; fd++) posix_spawn_file_actions_addopen(&quiet, fd, "/dev/null", O_RDWR, 0);
    if (posix_spawn(&child, argv[0], &quiet, &attr, argv, environ)) child = 0;
    posix_spawn_file_actions_destroy(&quiet);
    posix_spawnattr_destroy(&attr);
}

static void end_child(void) {
    if (!child) return;
    kill(-child, SIGKILL);
    waitpid(child, NULL, 0);
    child = 0;
}

static void split(char *line, char *argv[64]) {
    int n = 0;
    for (char *t = strtok(line, " "); t && n < 63; t = strtok(NULL, " ")) argv[n++] = t;
    argv[n] = NULL;
}

// Starts a program without watching the screen, for measuring the graphics card.
static void start_blind(char *line) {
    char *argv[64];
    split(line, argv);
    launch(argv);
    double end = now_ms() + MAX_MS;
    while (!find_window(&box) && now_ms() < end) usleep(50000);
    printf("{\"x\":%.0f,\"y\":%.0f}\n", box.origin.x, box.origin.y);
}

static void start(char *line) {
    char *argv[64];
    split(line, argv);
    // The first launch of each program only shows where its window opens.
    if (!box_known || strcmp(box_owner, argv[0])) {
        launch(argv);
        double end = now_ms() + MAX_MS;
        CGRect r = CGRectZero, again = CGRectZero;
        // Wait for a place that holds still, past the opening animation.
        while (now_ms() < end) {
            bool found = find_window(&r);
            usleep(500000);
            if (found && find_window(&again) && CGRectEqualToRect(r, again)) break;
        }
        end_child();
        usleep(500000);
        box = again;
        box_known = true;
        strlcpy(box_owner, argv[0], sizeof box_owner);
        look_at(box);
    }
    backdrop();
    drain();
    @synchronized(watch) {
        [watch.pictures removeAllObjects];
        watch.keeping = true;
    }
    double t0 = now_ms(), first = -1, near = -1, done = -1;
    NSMutableArray<NSNumber *> *at = [NSMutableArray new];
    launch(argv);
    while (now_ms() - t0 < (first < 0 ? MAX_MS : first + MOVING_MS)) {
        double t = redraw(first < 0 ? MAX_MS : START_QUIET_MS);
        if (t < 0) break;
        [at addObject:@(t - t0)];
        if (first < 0) first = t - t0;
    }
    NSArray<NSData *> *pictures;
    @synchronized(watch) {
        watch.keeping = false;
        pictures = [watch.pictures copy];
        [watch.pictures removeAllObjects];
    }
    NSData *final = pictures.lastObject;
    bool same = true;
    for (NSInteger k = (NSInteger)MIN(pictures.count, at.count) - 1; k >= 0; k--) {
        const uint8_t *a = pictures[(NSUInteger)k].bytes, *b = final.bytes;
        int differ = 0;
        // macOS tints a window slightly and colors its three buttons when it becomes active; that is not the program's picture.
        for (int i = 0; i < W * H; i++) {
            if (i % W < 140 && i / W < 56) continue;
            bool off = false;
            for (int c = 0; c < 3; c++) off |= abs(a[i * 4 + c] - b[i * 4 + c]) > 8;
            differ += off;
        }
        if (differ > W * H / 100) break;
        near = at[(NSUInteger)k].doubleValue;
        if (differ) same = false;
        if (same) done = near;
    }
    Cpu c = cpu();
    CGRect opened;
    if (!find_window(&opened) || !CGRectEqualToRect(opened, box)) {
        refuse("the window did not open where it was expected");
        return;
    }
    printf("{\"first\":%.3f,\"near\":%.3f,\"complete\":%.3f,\"changes\":%lu,\"cpu\":%.3f}\n", first, near, done, (unsigned long)at.count, c.all);
}

// ---- input

static CGPoint point(int x, int y) { return CGPointMake(box.origin.x + x / 2.0, box.origin.y + y / 2.0); }

static void post(CGEventRef e) {
    CGEventPost(kCGHIDEventTap, e);
    CFRelease(e);
}

static CGPoint pointer(void) {
    CGEventRef e = CGEventCreate(NULL);
    CGPoint at = CGEventGetLocation(e);
    CFRelease(e);
    return at;
}

static void wheel(int points) { post(CGEventCreateScrollWheelEvent(NULL, kCGScrollEventUnitPixel, 1, -points)); }

static void act(const char *what, const char *rest) {
    int x = 0, y = 0;
    char name[32] = "";
    // Moving the pointer beside the window is the one thing that may land elsewhere.
    CGPoint at = pointer();
    if (!strcmp(what, "move") || !strcmp(what, "click")) {
        if (sscanf(rest, "%d %d", &x, &y) != 2) return refuse("bad point");
        at = point(x, y);
    } else if (!strcmp(what, "key")) at = CGPointMake(CGRectGetMidX(box), CGRectGetMidY(box));
    if (strcmp(what, "move") || CGRectContainsPoint(box, at)) {
        const char *why = unsafe(at);
        if (why) return refuse(why);
    }
    Cpu before = cpu();
    double t0 = now_ms();
    if (!strcmp(what, "move") && sscanf(rest, "%d %d", &x, &y) == 2) {
        post(CGEventCreateMouseEvent(NULL, kCGEventMouseMoved, point(x, y), kCGMouseButtonLeft));
    } else if (!strcmp(what, "click") && sscanf(rest, "%d %d", &x, &y) == 2) {
        CGEventType kinds[] = { kCGEventLeftMouseDown, kCGEventLeftMouseUp };
        for (int i = 0; i < 2; i++) {
            CGEventRef e = CGEventCreateMouseEvent(NULL, kinds[i], point(x, y), kCGMouseButtonLeft);
            CGEventSetIntegerValueField(e, kCGMouseEventClickState, 1);
            post(e);
        }
    } else if (!strcmp(what, "wheel") && sscanf(rest, "%d", &x) == 1) {
        wheel(x);
    } else if (!strcmp(what, "key") && sscanf(rest, "%31s", name) == 1) {
        CGKeyCode code = !strcmp(name, "F8") ? 100 : 101; // kVK_F8, kVK_F9
        for (int down = 1; down >= 0; down--) {
            CGEventRef e = CGEventCreateKeyboardEvent(NULL, code, down);
            CGEventSetFlags(e, 0);
            post(e);
        }
    }
    double first = -1, last = -1;
    int n = 0;
    while (now_ms() - t0 < 3000) {
        double t = redraw(QUIET_MS);
        if (t < 0) break;
        last = t - t0;
        if (first < 0) first = last;
        n++;
    }
    Cpu after = read_cpu();
    printf("{\"first\":%.3f,\"last\":%.3f,\"redraws\":%d,\"cpu\":%.3f,\"ui\":%.3f}\n", first, last, n, after.all - before.all, own(before, after));
}

static void scroll_on(int n, double every, int points, int flip) {
    static double gap[STEPS * 8], all[STEPS], ui[STEPS];
    int frames = 0, gaps = 0;
    n = MIN(n, STEPS);
    const char *why = unsafe(pointer());
    if (why) return refuse(why);
    Cpu before = cpu();
    double t0 = now_ms(), last = -1;
    for (int i = 0; i < n; i++) {
        wheel(i / flip % 2 ? -points : points);
        double end = t0 + (i + 1) * every - 0.3;
        while (now_ms() < end) {
            double t = redraw(end - now_ms());
            if (t < 0) break;
            if (last >= 0 && gaps < STEPS * 8) gap[gaps++] = t - last;
            last = t;
            frames++;
        }
        Cpu after = read_cpu();
        all[i] = after.all - before.all;
        ui[i] = own(before, after);
        before = after;
        if (i % flip == flip - 1 && (why = unsafe(pointer()))) return refuse(why);
        while (now_ms() < t0 + (i + 1) * every) {}
    }
    double span = now_ms() - t0;
    drain();
    printf("{\"ms\":%.1f,\"redraws\":%d", span, frames);
    const char *names[] = { "gaps", "cpu", "ui" };
    double *lists[] = { gap, all, ui };
    for (int l = 0; l < 3; l++) {
        printf(",\"%s\":[", names[l]);
        for (int i = 0; i < (l ? n : gaps); i++) printf("%s%.2f", i ? "," : "", lists[l][i]);
        printf("]");
    }
    printf("}\n");
}

static void idle(double ms) {
    Cpu before = cpu();
    double t0 = now_ms();
    int n = 0;
    while (now_ms() - t0 < ms) n += redraw(ms - (now_ms() - t0)) >= 0;
    double span = now_ms() - t0;
    Cpu after = read_cpu();
    printf("{\"ms\":%.1f,\"cpu\":%.3f,\"ui\":%.3f,\"redraws\":%d}\n", span, after.all - before.all, own(before, after), n);
}

static void shot(const char *file) {
    // Never a picture of someone's other windows.
    const char *why = unsafe(CGPointMake(CGRectGetMidX(box), CGRectGetMidY(box)));
    if (why) return refuse(why);
    NSData *d;
    @synchronized(watch) { d = watch.last; }
    FILE *f = d ? fopen(file, "wb") : NULL;
    if (f) {
        const uint8_t *p = d.bytes; // BGRA
        fprintf(f, "P6 %d %d 255\n", W, H);
        for (int i = 0; i < W * H; i++) fputc(p[i * 4 + 2], f), fputc(p[i * 4 + 1], f), fputc(p[i * 4], f);
        fclose(f);
    }
    printf("{}\n");
}

// An interrupted test leaves no program behind.
static void stopped(int sig) {
    if (child) kill(-child, SIGKILL);
    _exit(128 + sig);
}

int main(int argc, char **argv) {
    bool blind = argc > 1 && !strcmp(argv[1], "--blind"); // no screen capture, which would use the graphics card itself
    signal(SIGTERM, stopped);
    @autoreleasepool {
        mach_timebase_info(&base);
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
        bool see = CGPreflightScreenCaptureAccess() || CGRequestScreenCaptureAccess();
        bool touch = CGPreflightPostEventAccess() || CGRequestPostEventAccess();
        if (!see || !touch) {
            fprintf(stderr, "Allow this terminal under System Settings > Privacy & Security > %s, then start it again.\n",
                    see ? "Accessibility" : touch ? "Screen & System Audio Recording" : "Screen & System Audio Recording and Accessibility");
            return 1;
        }
        watch = [Watch new];
        if (!blind && !open_screen()) return 1;
    }
    setvbuf(stdout, NULL, _IOLBF, 0);
    static char line[8192];
    while (fgets(line, sizeof line, stdin)) {
        @autoreleasepool {
            line[strcspn(line, "\n")] = 0;
            char *rest = strchr(line, ' ');
            if (rest) *rest++ = 0; else rest = line + strlen(line);
            if (!strcmp(line, "spawn")) start(rest);
            else if (!strcmp(line, "launch")) start_blind(rest);
            else if (!strcmp(line, "idle")) idle(atof(rest));
            else if (!strcmp(line, "memory")) memory();
            else if (!strcmp(line, "shot")) shot(rest);
            else if (!strcmp(line, "pid")) printf("{\"pid\":%d}\n", child);
            else if (!strcmp(line, "stream")) {
                int n = 0, points = 1, flip = 1;
                double every = 0;
                if (sscanf(rest, "%d %lf %d %d", &n, &every, &points, &flip) == 4) scroll_on(n, every, points, flip);
            } else if (!strcmp(line, "focus")) focus();
            else if (!strcmp(line, "kill")) {
                end_child();
                drain();
                printf("{}\n");
            } else if (!strcmp(line, "quit")) break;
            else act(line, rest);
        }
    }
    end_child();
    return 0;
}
