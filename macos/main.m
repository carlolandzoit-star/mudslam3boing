#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>

@interface LocalAssetServer : NSObject
@property (nonatomic, copy) NSString *rootPath;
@property (nonatomic, assign) int listenFD;
@property (nonatomic, assign) uint16_t port;
@property (nonatomic, assign) BOOL running;
@property (nonatomic, strong) dispatch_queue_t queue;
- (instancetype)initWithRootPath:(NSString *)rootPath;
- (BOOL)startWithPreferredPort:(uint16_t)preferredPort;
- (void)stop;
@end

@implementation LocalAssetServer

- (instancetype)initWithRootPath:(NSString *)rootPath {
    if ((self = [super init])) {
        _rootPath = [[rootPath stringByStandardizingPath] copy];
        _listenFD = -1;
        _port = 0;
        _running = NO;
        _queue = dispatch_queue_create("com.twobrothers.mudslam3boing.server", DISPATCH_QUEUE_CONCURRENT);
    }
    return self;
}

- (BOOL)tryBindPort:(uint16_t)requestedPort {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return NO;

    int yes = 1;
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof(yes));

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_len = sizeof(addr);
    addr.sin_family = AF_INET;
    addr.sin_port = htons(requestedPort);
    addr.sin_addr.s_addr = inet_addr("127.0.0.1");

    if (bind(fd, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
        close(fd);
        return NO;
    }
    if (listen(fd, 64) != 0) {
        close(fd);
        return NO;
    }

    struct sockaddr_in actualAddr;
    socklen_t len = sizeof(actualAddr);
    if (getsockname(fd, (struct sockaddr *)&actualAddr, &len) != 0) {
        close(fd);
        return NO;
    }

    self.listenFD = fd;
    self.port = ntohs(actualAddr.sin_port);
    self.running = YES;

    __weak typeof(self) weakSelf = self;
    dispatch_async(self.queue, ^{
        [weakSelf acceptLoop];
    });
    return YES;
}

- (BOOL)startWithPreferredPort:(uint16_t)preferredPort {
    if ([self tryBindPort:preferredPort]) return YES;
    return [self tryBindPort:0];
}

- (void)stop {
    self.running = NO;
    if (self.listenFD >= 0) {
        close(self.listenFD);
        self.listenFD = -1;
    }
}

- (void)acceptLoop {
    while (self.running) {
        struct sockaddr_in clientAddr;
        socklen_t len = sizeof(clientAddr);
        int clientFD = accept(self.listenFD, (struct sockaddr *)&clientAddr, &len);
        if (clientFD < 0) {
            if (!self.running) break;
            continue;
        }
        int noSigPipe = 1;
        setsockopt(clientFD, SOL_SOCKET, SO_NOSIGPIPE, &noSigPipe, sizeof(noSigPipe));
        __weak typeof(self) weakSelf = self;
        dispatch_async(self.queue, ^{
            @autoreleasepool {
                [weakSelf handleClientFD:clientFD];
            }
        });
    }
}

- (void)sendAllFD:(int)fd bytes:(const void *)bytes length:(size_t)length {
    const uint8_t *ptr = (const uint8_t *)bytes;
    size_t sent = 0;
    while (sent < length) {
        ssize_t n = write(fd, ptr + sent, length - sent);
        if (n <= 0) break;
        sent += (size_t)n;
    }
}

- (void)sendSimpleFD:(int)fd status:(NSString *)status body:(NSString *)body {
    NSData *bodyData = [body dataUsingEncoding:NSUTF8StringEncoding];
    NSString *header = [NSString stringWithFormat:
        @"HTTP/1.1 %@\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: %lu\r\nConnection: close\r\n\r\n",
        status, (unsigned long)bodyData.length];
    NSData *headerData = [header dataUsingEncoding:NSUTF8StringEncoding];
    [self sendAllFD:fd bytes:headerData.bytes length:headerData.length];
    [self sendAllFD:fd bytes:bodyData.bytes length:bodyData.length];
}

- (NSString *)mimeTypeForExt:(NSString *)ext {
    static NSDictionary<NSString *, NSString *> *map = nil;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        map = @{
            @"html": @"text/html; charset=utf-8",
            @"htm": @"text/html; charset=utf-8",
            @"js": @"application/javascript; charset=utf-8",
            @"mjs": @"application/javascript; charset=utf-8",
            @"css": @"text/css; charset=utf-8",
            @"json": @"application/json; charset=utf-8",
            @"webmanifest": @"application/manifest+json; charset=utf-8",
            @"png": @"image/png",
            @"jpg": @"image/jpeg",
            @"jpeg": @"image/jpeg",
            @"webp": @"image/webp",
            @"svg": @"image/svg+xml",
            @"ico": @"image/x-icon",
            @"glb": @"model/gltf-binary",
            @"gltf": @"model/gltf+json",
            @"m4a": @"audio/mp4",
            @"mp3": @"audio/mpeg",
            @"wav": @"audio/wav",
            @"ogg": @"audio/ogg",
            @"woff": @"font/woff",
            @"woff2": @"font/woff2"
        };
    });
    return map[ext] ?: @"application/octet-stream";
}

- (void)handleClientFD:(int)fd {
    NSMutableData *reqData = [NSMutableData data];
    uint8_t buf[8192];
    NSData *sep = [@"\r\n\r\n" dataUsingEncoding:NSUTF8StringEncoding];
    while (reqData.length < 65536) {
        ssize_t n = read(fd, buf, sizeof(buf));
        if (n <= 0) break;
        [reqData appendBytes:buf length:(NSUInteger)n];
        if ([reqData rangeOfData:sep options:0 range:NSMakeRange(0, reqData.length)].location != NSNotFound) {
            break;
        }
    }

    NSString *reqText = [[NSString alloc] initWithData:reqData encoding:NSUTF8StringEncoding];
    if (!reqText) {
        close(fd);
        return;
    }

    NSArray<NSString *> *lines = [reqText componentsSeparatedByString:@"\r\n"];
    if (lines.count == 0) {
        close(fd);
        return;
    }
    NSArray<NSString *> *parts = [lines[0] componentsSeparatedByString:@" "];
    if (parts.count < 2) {
        close(fd);
        return;
    }

    NSString *method = [parts[0] uppercaseString];
    if (![method isEqualToString:@"GET"] && ![method isEqualToString:@"HEAD"]) {
        [self sendSimpleFD:fd status:@"405 Method Not Allowed" body:@"Method Not Allowed"];
        close(fd);
        return;
    }

    NSString *rawPath = parts[1];
    NSRange qRange = [rawPath rangeOfString:@"?"];
    if (qRange.location != NSNotFound) {
        rawPath = [rawPath substringToIndex:qRange.location];
    }
    rawPath = [rawPath stringByRemovingPercentEncoding] ?: rawPath;
    if (rawPath.length == 0 || [rawPath isEqualToString:@"/"]) {
        rawPath = @"/index.html";
    }
    while ([rawPath hasPrefix:@"/"]) {
        rawPath = [rawPath substringFromIndex:1];
    }

    NSString *targetPath = [[self.rootPath stringByAppendingPathComponent:rawPath] stringByStandardizingPath];
    if (![targetPath hasPrefix:self.rootPath]) {
        [self sendSimpleFD:fd status:@"403 Forbidden" body:@"Forbidden"];
        close(fd);
        return;
    }

    BOOL isDir = NO;
    if (![[NSFileManager defaultManager] fileExistsAtPath:targetPath isDirectory:&isDir] || isDir) {
        [self sendSimpleFD:fd status:@"404 Not Found" body:@"Not Found"];
        close(fd);
        return;
    }

    NSData *fileData = [NSData dataWithContentsOfFile:targetPath options:NSDataReadingMappedIfSafe error:nil];
    if (!fileData) {
        [self sendSimpleFD:fd status:@"500 Internal Server Error" body:@"Read Error"];
        close(fd);
        return;
    }

    NSUInteger totalLen = fileData.length;
    NSString *mime = [self mimeTypeForExt:[[targetPath pathExtension] lowercaseString]];

    NSString *rangeHeader = nil;
    for (NSUInteger i = 1; i < lines.count; i++) {
        NSString *line = lines[i];
        if ([[line lowercaseString] hasPrefix:@"range:"]) {
            rangeHeader = [[line substringFromIndex:6] stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceCharacterSet]];
            break;
        }
    }

    if (rangeHeader && [rangeHeader hasPrefix:@"bytes="] && totalLen > 0) {
        NSString *spec = [[[rangeHeader substringFromIndex:6] componentsSeparatedByString:@","] firstObject];
        NSArray<NSString *> *bounds = [spec componentsSeparatedByString:@"-"];
        if (bounds.count == 2) {
            NSString *startStr = bounds[0];
            NSString *endStr = bounds[1];
            NSInteger start = 0;
            NSInteger end = (NSInteger)totalLen - 1;
            if (startStr.length == 0 && endStr.length > 0) {
                NSInteger suffix = [endStr integerValue];
                start = MAX(0, (NSInteger)totalLen - suffix);
            } else {
                start = [startStr integerValue];
                if (endStr.length > 0) {
                    end = MIN((NSInteger)totalLen - 1, [endStr integerValue]);
                }
            }
            if (start >= 0 && start <= end && end < (NSInteger)totalLen) {
                NSUInteger sliceLen = (NSUInteger)(end - start + 1);
                NSString *header = [NSString stringWithFormat:
                    @"HTTP/1.1 206 Partial Content\r\n"
                    @"Content-Type: %@\r\n"
                    @"Accept-Ranges: bytes\r\n"
                    @"Content-Range: bytes %ld-%ld/%lu\r\n"
                    @"Content-Length: %lu\r\n"
                    @"Cache-Control: no-cache\r\n"
                    @"Connection: close\r\n\r\n",
                    mime, (long)start, (long)end, (unsigned long)totalLen, (unsigned long)sliceLen];
                NSData *headerData = [header dataUsingEncoding:NSUTF8StringEncoding];
                [self sendAllFD:fd bytes:headerData.bytes length:headerData.length];
                if ([method isEqualToString:@"GET"]) {
                    [self sendAllFD:fd bytes:((const uint8_t *)fileData.bytes) + start length:sliceLen];
                }
                close(fd);
                return;
            }
        }
    }

    NSString *header = [NSString stringWithFormat:
        @"HTTP/1.1 200 OK\r\n"
        @"Content-Type: %@\r\n"
        @"Accept-Ranges: bytes\r\n"
        @"Content-Length: %lu\r\n"
        @"Cache-Control: no-cache\r\n"
        @"Connection: close\r\n\r\n",
        mime, (unsigned long)totalLen];
    NSData *headerData = [header dataUsingEncoding:NSUTF8StringEncoding];
    [self sendAllFD:fd bytes:headerData.bytes length:headerData.length];
    if ([method isEqualToString:@"GET"]) {
        [self sendAllFD:fd bytes:fileData.bytes length:totalLen];
    }
    close(fd);
}

@end

@interface AppDelegate : NSObject <NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, NSWindowDelegate>
@property (nonatomic, strong) NSWindow *window;
@property (nonatomic, strong) WKWebView *webView;
@property (nonatomic, strong) LocalAssetServer *server;
@end

@implementation AppDelegate

- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    NSString *resPath = [[NSBundle mainBundle] resourcePath];
    NSString *distPath = [resPath stringByAppendingPathComponent:@"dist"];
    self.server = [[LocalAssetServer alloc] initWithRootPath:distPath];
    if (![self.server startWithPreferredPort:41743]) {
        NSAlert *alert = [[NSAlert alloc] init];
        alert.messageText = @"Failed to start local game server";
        [alert runModal];
        [NSApp terminate:nil];
        return;
    }

    [self setupMenuBar];

    NSRect screenFrame = [NSScreen mainScreen] ? [[NSScreen mainScreen] visibleFrame] : NSMakeRect(0, 0, 1440, 900);
    CGFloat width = MIN(1520.0, MAX(1160.0, screenFrame.size.width * 0.90));
    CGFloat height = MIN(920.0, MAX(720.0, screenFrame.size.height * 0.90));
    NSRect frame = NSMakeRect(
        NSMidX(screenFrame) - width / 2.0,
        NSMidY(screenFrame) - height / 2.0,
        width,
        height
    );

    self.window = [[NSWindow alloc] initWithContentRect:frame
                                              styleMask:(NSWindowStyleMaskTitled |
                                                         NSWindowStyleMaskClosable |
                                                         NSWindowStyleMaskMiniaturizable |
                                                         NSWindowStyleMaskResizable)
                                                backing:NSBackingStoreBuffered
                                                  defer:NO];
    self.window.title = @"MudSlam 3: The BOING — LEGO 3D Edition (v3.0)";
    self.window.minSize = NSMakeSize(960.0, 600.0);
    self.window.backgroundColor = [NSColor colorWithCalibratedRed:0.04 green:0.02 blue:0.07 alpha:1.0];
    self.window.collectionBehavior = NSWindowCollectionBehaviorFullScreenPrimary;
    self.window.delegate = self;
    [self.window setFrameAutosaveName:@"MudSlam3TheBOINGWindowV3"];

    WKWebViewConfiguration *config = [[WKWebViewConfiguration alloc] init];
    config.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone;
    [config.preferences setValue:@YES forKey:@"developerExtrasEnabled"];
    [config.userContentController addScriptMessageHandler:self name:@"macOSBridge"];

    self.webView = [[WKWebView alloc] initWithFrame:self.window.contentView.bounds configuration:config];
    self.webView.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    self.webView.navigationDelegate = self;
    self.webView.UIDelegate = self;
    [self.webView setValue:@NO forKey:@"drawsBackground"];

    [self.window.contentView addSubview:self.webView];
    [self.window makeKeyAndOrderFront:nil];
    [NSApp activateIgnoringOtherApps:YES];

    NSString *urlString = [NSString stringWithFormat:@"http://127.0.0.1:%u/index.html", self.server.port];
    NSURL *url = [NSURL URLWithString:urlString];
    [self.webView loadRequest:[NSURLRequest requestWithURL:url]];
}

#pragma mark - WKNavigationDelegate & WKUIDelegate

- (void)webView:(WKWebView *)webView didFinishNavigation:(WKNavigation *)navigation {
    [self.window makeFirstResponder:self.webView];
}

- (void)webView:(WKWebView *)webView
    runJavaScriptAlertPanelWithMessage:(NSString *)message
                      initiatedByFrame:(WKFrameInfo *)frame
                     completionHandler:(void (^)(void))completionHandler {
    NSAlert *alert = [[NSAlert alloc] init];
    alert.messageText = @"MudSlam 3: The BOING";
    alert.informativeText = message ?: @"";
    [alert addButtonWithTitle:@"OK"];
    [alert beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse returnCode) {
        (void)returnCode;
        completionHandler();
    }];
}

- (void)webView:(WKWebView *)webView
    runJavaScriptConfirmPanelWithMessage:(NSString *)message
                        initiatedByFrame:(WKFrameInfo *)frame
                       completionHandler:(void (^)(BOOL result))completionHandler {
    NSAlert *alert = [[NSAlert alloc] init];
    alert.messageText = @"MudSlam 3: The BOING";
    alert.informativeText = message ?: @"";
    [alert addButtonWithTitle:@"Confirm"];
    [alert addButtonWithTitle:@"Cancel"];
    [alert beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse returnCode) {
        completionHandler(returnCode == NSAlertFirstButtonReturn);
    }];
}

- (void)webView:(WKWebView *)webView
    runOpenPanelWithParameters:(WKOpenPanelParameters *)parameters
              initiatedByFrame:(WKFrameInfo *)frame
             completionHandler:(void (^)(NSArray<NSURL *> * _Nullable URLs))completionHandler {
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.canChooseFiles = YES;
    panel.canChooseDirectories = NO;
    panel.allowsMultipleSelection = parameters.allowsMultipleSelection;
    if (@available(macOS 11.0, *)) {
        panel.allowedContentTypes = @[UTTypeJSON];
    }
    [panel beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse result) {
        if (result == NSModalResponseOK) {
            completionHandler(panel.URLs);
        } else {
            completionHandler(nil);
        }
    }];
}

#pragma mark - WKScriptMessageHandler (Native Save Export)

- (void)userContentController:(WKUserContentController *)userContentController
      didReceiveScriptMessage:(WKScriptMessage *)message {
    if (![message.name isEqualToString:@"macOSBridge"]) return;
    if (![message.body isKindOfClass:[NSDictionary class]]) return;
    NSDictionary *dict = (NSDictionary *)message.body;
    NSString *action = dict[@"action"];
    if ([action isEqualToString:@"exportSave"]) {
        NSString *filename = [dict[@"filename"] isKindOfClass:[NSString class]] ? dict[@"filename"] : @"mudslam3_boing_save.json";
        NSString *json = [dict[@"json"] isKindOfClass:[NSString class]] ? dict[@"json"] : @"{}";

        NSSavePanel *panel = [NSSavePanel savePanel];
        panel.nameFieldStringValue = filename;
        if (@available(macOS 11.0, *)) {
            panel.allowedContentTypes = @[UTTypeJSON];
        }
        [panel beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse result) {
            if (result == NSModalResponseOK && panel.URL) {
                NSError *err = nil;
                [json writeToURL:panel.URL atomically:YES encoding:NSUTF8StringEncoding error:&err];
                if (!err) {
                    [self.webView evaluateJavaScript:@"window.dispatchEvent(new CustomEvent('mudslam-save-exported'))" completionHandler:nil];
                }
            }
        }];
    }
}

#pragma mark - App Lifecycle & Menu Actions

- (void)applicationWillResignActive:(NSNotification *)notification {
    [self sendNativeCommand:@"autoPause"];
}

- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender {
    return YES;
}

- (void)applicationWillTerminate:(NSNotification *)notification {
    [self.webView.configuration.userContentController removeScriptMessageHandlerForName:@"macOSBridge"];
    [self.server stop];
}

- (void)sendNativeCommand:(NSString *)cmd {
    if (!self.webView || !cmd) return;
    NSString *js = [NSString stringWithFormat:@"window.mudslamNative && window.mudslamNative('%@');", cmd];
    [self.webView evaluateJavaScript:js completionHandler:nil];
}

- (void)reloadGame:(id)sender { [self.webView reload]; }
- (void)toggleFullScreenMode:(id)sender { [self.window toggleFullScreen:nil]; }
- (void)menuPause:(id)sender { [self sendNativeCommand:@"togglePause"]; }
- (void)menuMoves:(id)sender { [self sendNativeCommand:@"toggleMoves"]; }
- (void)menuCycleArena:(id)sender { [self sendNativeCommand:@"cycleArena"]; }
- (void)menuToggleHazards:(id)sender { [self sendNativeCommand:@"toggleHazards"]; }
- (void)menuCycleCamera:(id)sender { [self sendNativeCommand:@"cycleCamera"]; }
- (void)menuOpenDojo:(id)sender { [self sendNativeCommand:@"openDojo"]; }
- (void)menuController:(id)sender { [self sendNativeCommand:@"openController"]; }
- (void)menuToggleMusic:(id)sender { [self sendNativeCommand:@"toggleMusic"]; }
- (void)menuToggleVoice:(id)sender { [self sendNativeCommand:@"toggleVoice"]; }
- (void)menuToggleMute:(id)sender { [self sendNativeCommand:@"toggleMute"]; }

- (void)setupMenuBar {
    NSMenu *mainMenu = [[NSMenu alloc] init];

    NSMenuItem *appItem = [[NSMenuItem alloc] init];
    [mainMenu addItem:appItem];
    NSMenu *appMenu = [[NSMenu alloc] init];
    [appMenu addItemWithTitle:@"About MudSlam 3: The BOING (LEGO Edition)" action:@selector(orderFrontStandardAboutPanel:) keyEquivalent:@""];
    [appMenu addItem:[NSMenuItem separatorItem]];
    [appMenu addItemWithTitle:@"Hide MudSlam 3" action:@selector(hide:) keyEquivalent:@"h"];
    [appMenu addItem:[NSMenuItem separatorItem]];
    [appMenu addItemWithTitle:@"Quit MudSlam 3" action:@selector(terminate:) keyEquivalent:@"q"];
    appItem.submenu = appMenu;

    NSMenuItem *gameItem = [[NSMenuItem alloc] init];
    [mainMenu addItem:gameItem];
    NSMenu *gameMenu = [[NSMenu alloc] initWithTitle:@"Game"];
    [gameMenu addItemWithTitle:@"Pause / Resume Match" action:@selector(menuPause:) keyEquivalent:@"p"];
    [gameMenu addItemWithTitle:@"Move List & Combos" action:@selector(menuMoves:) keyEquivalent:@"l"];
    [gameMenu addItemWithTitle:@"Cycle Arena Theme" action:@selector(menuCycleArena:) keyEquivalent:@"t"];
    [gameMenu addItemWithTitle:@"Switch Camera Angle" action:@selector(menuCycleCamera:) keyEquivalent:@"e"];
    [gameMenu addItemWithTitle:@"Toggle Arena Hazards & Drops" action:@selector(menuToggleHazards:) keyEquivalent:@"k"];
    [gameMenu addItemWithTitle:@"Enter Practice Dojo" action:@selector(menuOpenDojo:) keyEquivalent:@"d"];
    [gameMenu addItemWithTitle:@"Controller Settings & Remapper" action:@selector(menuController:) keyEquivalent:@"g"];
    [gameMenu addItem:[NSMenuItem separatorItem]];
    NSMenuItem *musicItem = [[NSMenuItem alloc] initWithTitle:@"Toggle B&B Music" action:@selector(menuToggleMusic:) keyEquivalent:@"m"];
    musicItem.keyEquivalentModifierMask = NSEventModifierFlagCommand | NSEventModifierFlagShift;
    [gameMenu addItem:musicItem];
    NSMenuItem *voiceItem = [[NSMenuItem alloc] initWithTitle:@"Toggle B&B Commentary Voice" action:@selector(menuToggleVoice:) keyEquivalent:@"v"];
    voiceItem.keyEquivalentModifierMask = NSEventModifierFlagCommand | NSEventModifierFlagShift;
    [gameMenu addItem:voiceItem];
    NSMenuItem *muteItem = [[NSMenuItem alloc] initWithTitle:@"Mute All Audio" action:@selector(menuToggleMute:) keyEquivalent:@"x"];
    muteItem.keyEquivalentModifierMask = NSEventModifierFlagCommand | NSEventModifierFlagShift;
    [gameMenu addItem:muteItem];
    gameItem.submenu = gameMenu;

    NSMenuItem *viewItem = [[NSMenuItem alloc] init];
    [mainMenu addItem:viewItem];
    NSMenu *viewMenu = [[NSMenu alloc] initWithTitle:@"View"];
    [viewMenu addItemWithTitle:@"Reload Game" action:@selector(reloadGame:) keyEquivalent:@"r"];
    NSMenuItem *fsItem = [[NSMenuItem alloc] initWithTitle:@"Toggle Full Screen" action:@selector(toggleFullScreenMode:) keyEquivalent:@"f"];
    fsItem.keyEquivalentModifierMask = NSEventModifierFlagCommand | NSEventModifierFlagControl;
    [viewMenu addItem:fsItem];
    viewItem.submenu = viewMenu;

    NSMenuItem *windowItem = [[NSMenuItem alloc] init];
    [mainMenu addItem:windowItem];
    NSMenu *windowMenu = [[NSMenu alloc] initWithTitle:@"Window"];
    [windowMenu addItemWithTitle:@"Minimize" action:@selector(performMiniaturize:) keyEquivalent:@"m"];
    [windowMenu addItemWithTitle:@"Zoom" action:@selector(performZoom:) keyEquivalent:@""];
    windowItem.submenu = windowMenu;

    NSApp.mainMenu = mainMenu;
}

@end

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        NSApplication *app = [NSApplication sharedApplication];
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        AppDelegate *delegate = [[AppDelegate alloc] init];
        app.delegate = delegate;
        [app run];
    }
    return 0;
}
