// Watches one X screen and drives whatever program is on it, so both sides are measured from outside alike.
// Reads commands on stdin, answers one JSON line each:
//   spawn CMD...        start a program; time to its first picture, to the one that differs from the final one in
//                       under 1% of its pixels, and to the last change (its complete picture)
//   move X Y | click X Y | wheel TICKS | key NAME     send input, then time the redraw and the CPU it took
//   stream N MS T F     N steps of T wheel ticks, one every MS, turning round every F steps: the time between redraws
//                       and the CPU used in each step
//   idle MS             CPU and redraws while nothing is sent
//   evict PATH...      drop files from the disk cache; answers how many MB would not go
//   shot FILE.ppm | pid | kill | quit
#define _GNU_SOURCE
#include <X11/Xlib.h>
#include <X11/Xatom.h>
#include <X11/Xutil.h>
#include <X11/extensions/XTest.h>
#include <X11/extensions/Xdamage.h>
#include <X11/keysym.h>
#include <dirent.h>
#include <fcntl.h>
#include <ftw.h>
#include <poll.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

enum { W = 560, H = 1120, QUIET_MS = 100, START_QUIET_MS = 700, MAX_MS = 20000, MOVING_MS = 3000, PROCS = 256 };
static Display *dpy;
static Window root;
static Damage damage;
static int damage_event;
static pid_t child;

static double now_ms(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec * 1e3 + t.tv_nsec / 1e6;
}

// Every process below `child`, itself included.
static int tree(pid_t out[PROCS]) {
    static pid_t pid[8192], parent[8192];
    int all = 0, n = 0;
    DIR *d = opendir("/proc");
    for (struct dirent *e; d && (e = readdir(d));) {
        char path[300], line[600];
        pid_t p = atoi(e->d_name);
        if (p <= 0 || all == 8192) continue;
        snprintf(path, sizeof path, "/proc/%d/stat", p);
        FILE *f = fopen(path, "r");
        if (!f) continue;
        if (fgets(line, sizeof line, f)) {
            char *end = strrchr(line, ')');
            if (end) { pid[all] = p; parent[all++] = atoi(end + 4); }
        }
        fclose(f);
    }
    if (d) closedir(d);
    if (child) out[n++] = child;
    for (int i = 0; i < n; i++)
        for (int k = 0; k < all && n < PROCS; k++)
            if (parent[k] == out[i]) out[n++] = pid[k];
    return n;
}

typedef struct { double all, ui; } Cpu; // milliseconds

// `ui` is the thread that runs the program's own code: a renderer's main thread, or the only process's main thread.
static Cpu cpu(void) {
    pid_t p[PROCS];
    Cpu sum = { 0 };
    int n = tree(p);
    for (int i = 0; i < n; i++) {
        char path[300], cmd[4096] = { 0 };
        snprintf(path, sizeof path, "/proc/%d/cmdline", p[i]);
        FILE *f = fopen(path, "r");
        size_t len = f ? fread(cmd, 1, sizeof cmd - 1, f) : 0;
        if (f) fclose(f);
        for (size_t k = 0; k < len; k++) if (!cmd[k]) cmd[k] = ' ';
        bool ui = n == 1 || strstr(cmd, "--type=renderer");
        snprintf(path, sizeof path, "/proc/%d/task", p[i]);
        DIR *d = opendir(path);
        for (struct dirent *e; d && (e = readdir(d));) {
            unsigned long long ns = 0;
            pid_t t = atoi(e->d_name);
            if (t <= 0) continue;
            snprintf(path, sizeof path, "/proc/%d/task/%d/schedstat", p[i], t);
            f = fopen(path, "r");
            if (!f) continue;
            if (fscanf(f, "%llu", &ns) == 1) {
                sum.all += ns / 1e6;
                if (ui && t == p[i]) sum.ui += ns / 1e6;
            }
            fclose(f);
        }
        if (d) closedir(d);
    }
    return sum;
}

static uint32_t seen[W * H]; // the last picture taken

static uint64_t picture(const char *file) {
    XImage *im = XGetImage(dpy, root, 0, 0, W, H, AllPlanes, ZPixmap);
    uint64_t h = 1469598103934665603uLL;
    if (!im) return 0;
    for (int y = 0; y < H; y++)
        for (int x = 0; x < W; x++) {
            seen[y * W + x] = ((uint32_t *)(im->data + y * im->bytes_per_line))[x] & 0xffffff;
            h = (h ^ seen[y * W + x]) * 1099511628211uLL;
        }
    FILE *f = file ? fopen(file, "wb") : NULL;
    if (f) {
        fprintf(f, "P6 %d %d 255\n", W, H);
        for (int y = 0; y < H; y++)
            for (int x = 0; x < W; x++) {
                uint32_t c = seen[y * W + x];
                fputc(c >> 16 & 255, f), fputc(c >> 8 & 255, f), fputc(c & 255, f);
            }
        fclose(f);
    }
    XDestroyImage(im);
    return h;
}

// Waits up to `ms` for a redraw. True when there was one.
static bool redraw(double ms) {
    double end = now_ms() + ms;
    for (;;) {
        while (XPending(dpy)) {
            XEvent e;
            XNextEvent(dpy, &e);
            if (e.type == damage_event + XDamageNotify) {
                XDamageSubtract(dpy, damage, None, None);
                XFlush(dpy);
                return true;
            }
        }
        double left = end - now_ms();
        if (left <= 0) return false;
        struct pollfd p = { ConnectionNumber(dpy), POLLIN, 0 };
        struct timespec t = { (time_t)(left / 1e3), (long)((left - (long)(left / 1e3) * 1e3) * 1e6) };
        ppoll(&p, 1, &t, NULL);
    }
}

// A running spinner never goes quiet, so give up after a while.
static void drain(void) {
    double end = now_ms() + 5 * QUIET_MS;
    while (now_ms() < end && redraw(QUIET_MS)) {}
}

static void spawn(char *line) {
    char *argv[64];
    int n = 0;
    for (char *t = strtok(line, " "); t && n < 63; t = strtok(NULL, " ")) argv[n++] = t;
    argv[n] = NULL;
    uint64_t blank = picture(NULL);
    double t0 = now_ms();
    child = fork();
    if (!child) {
        setpgid(0, 0);
        int null = open("/dev/null", 2);
        dup2(null, 0), dup2(null, 1), dup2(null, 2);
        execv(argv[0], argv);
        _exit(127);
    }
    enum { SHOTS = 48 };
    static uint32_t *shots[SHOTS];
    double at[SHOTS], first = -1, near = -1, done = -1;
    uint64_t last = blank;
    int changes = 0;
    while (now_ms() - t0 < (first < 0 ? MAX_MS : first + MOVING_MS) && redraw(first < 0 ? MAX_MS : START_QUIET_MS)) {
        uint64_t h = picture(NULL);
        double t = now_ms() - t0;
        if (h == last) continue;
        last = h;
        if (first < 0) first = t;
        done = t;
        if (changes < SHOTS) {
            if (!shots[changes]) shots[changes] = malloc(sizeof seen);
            memcpy(shots[changes], seen, sizeof seen);
            at[changes] = t;
        }
        changes++;
    }
    for (int k = (changes < SHOTS ? changes : SHOTS) - 1; k >= 0; k--) {
        int differ = 0;
        for (int i = 0; i < W * H; i++) differ += shots[k][i] != seen[i];
        if (differ > W * H / 100) break;
        near = at[k];
    }
    Cpu c = cpu();
    printf("{\"first\":%.3f,\"near\":%.3f,\"complete\":%.3f,\"changes\":%d,\"cpu\":%.3f}\n", first, near, done, changes, c.all);
}

static void act(const char *what, char *rest) {
    int x = 0, y = 0;
    char name[32] = "";
    Cpu before = cpu();
    double t0 = now_ms();
    if (!strcmp(what, "move") && sscanf(rest, "%d %d", &x, &y) == 2) {
        XTestFakeMotionEvent(dpy, -1, x, y, 0);
    } else if (!strcmp(what, "click") && sscanf(rest, "%d %d", &x, &y) == 2) {
        XTestFakeMotionEvent(dpy, -1, x, y, 0);
        XTestFakeButtonEvent(dpy, 1, True, 0);
        XTestFakeButtonEvent(dpy, 1, False, 0);
    } else if (!strcmp(what, "wheel") && sscanf(rest, "%d", &x) == 1) {
        for (int i = 0; i < abs(x); i++) {
            XTestFakeButtonEvent(dpy, x < 0 ? 4 : 5, True, 0);
            XTestFakeButtonEvent(dpy, x < 0 ? 4 : 5, False, 0);
        }
    } else if (!strcmp(what, "key") && sscanf(rest, "%31s", name) == 1) {
        KeyCode k = XKeysymToKeycode(dpy, XStringToKeysym(name));
        XTestFakeKeyEvent(dpy, k, True, 0);
        XTestFakeKeyEvent(dpy, k, False, 0);
    }
    XFlush(dpy);
    double first = -1, last = -1;
    int n = 0;
    while (now_ms() - t0 < 3000 && redraw(QUIET_MS)) {
        last = now_ms() - t0;
        if (first < 0) first = last;
        n++;
    }
    Cpu after = cpu();
    printf("{\"first\":%.3f,\"last\":%.3f,\"redraws\":%d,\"cpu\":%.3f,\"ui\":%.3f}\n", first, last, n, after.all - before.all, after.ui - before.ui);
}

enum { THREADS = 512, STEPS = 1024 };
static int fds[THREADS], fd_count, ui_fd;

// Keeps the counters open, so reading them between two frames costs well under a millisecond.
static void open_counters(void) {
    pid_t p[PROCS];
    int n = tree(p);
    fd_count = 0;
    ui_fd = -1;
    for (int i = 0; i < n; i++) {
        char path[300], cmd[4096] = { 0 };
        snprintf(path, sizeof path, "/proc/%d/cmdline", p[i]);
        FILE *f = fopen(path, "r");
        size_t len = f ? fread(cmd, 1, sizeof cmd - 1, f) : 0;
        if (f) fclose(f);
        for (size_t k = 0; k < len; k++) if (!cmd[k]) cmd[k] = ' ';
        bool ui = n == 1 || strstr(cmd, "--type=renderer");
        snprintf(path, sizeof path, "/proc/%d/task", p[i]);
        DIR *d = opendir(path);
        for (struct dirent *e; d && (e = readdir(d)) && fd_count < THREADS;) {
            pid_t t = atoi(e->d_name);
            if (t <= 0) continue;
            snprintf(path, sizeof path, "/proc/%d/task/%d/schedstat", p[i], t);
            int fd = open(path, O_RDONLY);
            if (fd < 0) continue;
            if (ui && t == p[i]) ui_fd = fd_count;
            fds[fd_count++] = fd;
        }
        if (d) closedir(d);
    }
}

static Cpu read_counters(void) {
    Cpu sum = { 0 };
    for (int i = 0; i < fd_count; i++) {
        char b[96] = { 0 };
        double ms = pread(fds[i], b, sizeof b - 1, 0) > 0 ? strtoull(b, NULL, 10) / 1e6 : 0;
        sum.all += ms;
        if (i == ui_fd) sum.ui += ms;
    }
    return sum;
}

static void stream(int n, double every, int ticks, int flip) {
    static double gap[STEPS * 8], all[STEPS], ui[STEPS];
    int frames = 0, gaps = 0;
    if (n > STEPS) n = STEPS;
    open_counters();
    Cpu before = read_counters();
    double t0 = now_ms(), last = -1;
    for (int i = 0; i < n; i++) {
        int button = i / flip % 2 ? 4 : 5;
        for (int k = 0; k < ticks; k++) {
            XTestFakeButtonEvent(dpy, button, True, 0);
            XTestFakeButtonEvent(dpy, button, False, 0);
        }
        XFlush(dpy);
        for (double end = t0 + (i + 1) * every - 0.3; now_ms() < end;) {
            if (!redraw(end - now_ms())) break;
            double t = now_ms();
            if (last >= 0 && gaps < STEPS * 8) gap[gaps++] = t - last;
            last = t;
            frames++;
        }
        Cpu after = read_counters();
        all[i] = after.all - before.all;
        ui[i] = after.ui - before.ui;
        before = after;
        while (now_ms() < t0 + (i + 1) * every) {}
    }
    double span = now_ms() - t0;
    for (int i = 0; i < fd_count; i++) close(fds[i]);
    drain();
    printf("{\"ms\":%.1f,\"redraws\":%d", span, frames);
    const char *name[] = { "gaps", "cpu", "ui" };
    double *list[] = { gap, all, ui };
    for (int l = 0; l < 3; l++) {
        printf(",\"%s\":[", name[l]);
        for (int i = 0; i < (l ? n : gaps); i++) printf("%s%.2f", i ? "," : "", list[l][i]);
        printf("]");
    }
    printf("}\n");
}

static void idle(double ms) {
    Cpu before = cpu();
    double t0 = now_ms();
    int n = 0;
    while (now_ms() - t0 < ms) n += redraw(ms - (now_ms() - t0));
    double span = now_ms() - t0;
    Cpu after = cpu();
    printf("{\"ms\":%.1f,\"cpu\":%.3f,\"ui\":%.3f,\"redraws\":%d}\n", span, after.all - before.all, after.ui - before.ui, n);
}

static long kept, total;

static int evict(const char *path, const struct stat *st, int kind, struct FTW *w) {
    (void)w;
    int fd = kind == FTW_F && st->st_size > 0 ? open(path, O_RDONLY) : -1;
    if (fd < 0) return 0;
    fdatasync(fd);
    posix_fadvise(fd, 0, 0, POSIX_FADV_DONTNEED);
    size_t pages = (st->st_size + 4095) / 4096;
    void *at = mmap(NULL, st->st_size, PROT_READ, MAP_SHARED, fd, 0);
    unsigned char *in = malloc(pages);
    if (at != MAP_FAILED) {
        if (in && !mincore(at, st->st_size, in)) for (size_t i = 0; i < pages; i++) kept += in[i] & 1;
        munmap(at, st->st_size);
    }
    total += pages;
    free(in);
    close(fd);
    return 0;
}

// An interrupted test leaves no program behind.
static void stopped(int sig) {
    if (child) kill(-child, SIGKILL);
    _exit(128 + sig);
}

int main(void) {
    int err;
    signal(SIGTERM, stopped);
    dpy = XOpenDisplay(NULL);
    if (!dpy || !XDamageQueryExtension(dpy, &damage_event, &err)) return 1;
    root = DefaultRootWindow(dpy);
    // Blood reads the display scale here; Electron gets it as a flag.
    const char *dpi = "Xft.dpi:\t192\n";
    XChangeProperty(dpy, root, XA_RESOURCE_MANAGER, XA_STRING, 8, PropModeReplace, (const unsigned char *)dpi, strlen(dpi));
    damage = XDamageCreate(dpy, root, XDamageReportNonEmpty);
    setvbuf(stdout, NULL, _IOLBF, 0);
    char line[8192];
    while (fgets(line, sizeof line, stdin)) {
        line[strcspn(line, "\n")] = 0;
        char *rest = strchr(line, ' ');
        if (rest) *rest++ = 0; else rest = line + strlen(line);
        if (!strcmp(line, "spawn")) spawn(rest);
        else if (!strcmp(line, "idle")) idle(atof(rest));
        else if (!strcmp(line, "stream")) {
            int n = 0, ticks = 1, flip = 1;
            double every = 0;
            if (sscanf(rest, "%d %lf %d %d", &n, &every, &ticks, &flip) == 4) stream(n, every, ticks, flip);
        } else if (!strcmp(line, "shot")) printf("{\"hash\":\"%016llx\"}\n", (unsigned long long)picture(rest));
        else if (!strcmp(line, "evict")) {
            kept = total = 0;
            for (char *t = strtok(rest, " "); t; t = strtok(NULL, " ")) nftw(t, evict, 32, FTW_PHYS);
            printf("{\"kept\":%.1f,\"total\":%.1f}\n", kept / 256.0, total / 256.0);
        } else if (!strcmp(line, "pid")) printf("{\"pid\":%d}\n", child);
        else if (!strcmp(line, "focus")) {
            Window r, p, *kids;
            unsigned n = 0;
            XQueryTree(dpy, root, &r, &p, &kids, &n);
            for (unsigned i = 0; i < n; i++) {
                XWindowAttributes a;
                if (XGetWindowAttributes(dpy, kids[i], &a) && a.map_state == IsViewable) XSetInputFocus(dpy, kids[i], RevertToParent, CurrentTime);
            }
            drain();
            printf("{\"windows\":%u}\n", n);
        } else if (!strcmp(line, "kill")) {
            if (child) { kill(-child, SIGKILL); waitpid(child, NULL, 0); child = 0; }
            drain();
            printf("{}\n");
        } else if (!strcmp(line, "quit")) break;
        else act(line, rest);
    }
    return 0;
}
