// Counts how often one X window is redrawn:  redraws WINDOW MS
#include <X11/Xlib.h>
#include <X11/extensions/Xdamage.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

static double now(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec * 1e3 + t.tv_nsec / 1e6;
}

int main(int argc, char **argv) {
    Display *dpy = argc == 3 ? XOpenDisplay(NULL) : NULL;
    int event, error, count = 0;
    if (!dpy || !XDamageQueryExtension(dpy, &event, &error)) return 1;
    Damage damage = XDamageCreate(dpy, strtoul(argv[1], NULL, 0), XDamageReportNonEmpty);
    XDamageSubtract(dpy, damage, None, None);
    XSync(dpy, True);
    double end = now() + atof(argv[2]), last = 0;
    while (now() < end) {
        while (XPending(dpy)) {
            XEvent e;
            XNextEvent(dpy, &e);
            if (e.type != event + XDamageNotify) continue;
            XDamageSubtract(dpy, damage, None, None);
            // One picture can arrive in pieces.
            if (now() - last > 4) count++;
            last = now();
        }
        struct pollfd p = {ConnectionNumber(dpy), POLLIN, 0};
        XFlush(dpy);
        poll(&p, 1, 5);
    }
    printf("%d\n", count);
}
