#import <AVFoundation/AVFoundation.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>

static const uint16_t kPreferredAssetPort = 41740;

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
        _queue = dispatch_queue_create("com.twobrothers.mudslam2.ios.server", DISPATCH_QUEUE_CONCURRENT);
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
    if (self.running && self.listenFD >= 0) return YES;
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
            @"png": @"image/png",
            @"jpg": @"image/jpeg",
            @"jpeg": @"image/jpeg",
            @"webp": @"image/webp",
            @"svg": @"image/svg+xml",
            @"glb": @"model/gltf-binary",
            @"gltf": @"model/gltf+json",
            @"m4a": @"audio/mp4",
            @"mp3": @"audio/mpeg",
            @"wav": @"audio/wav",
            @"ogg": @"audio/ogg",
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
                if (![method isEqualToString:@"HEAD"]) {
                    [self sendAllFD:fd bytes:((const uint8_t *)fileData.bytes + start) length:sliceLen];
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
    if (![method isEqualToString:@"HEAD"] && totalLen > 0) {
        [self sendAllFD:fd bytes:fileData.bytes length:totalLen];
    }
    close(fd);
}

@end

@interface GameViewController : UIViewController <WKNavigationDelegate>
@property (nonatomic, strong) WKWebView *webView;
@property (nonatomic, strong) LocalAssetServer *server;
- (void)ensureServerRunning;
@end

@implementation GameViewController

- (void)viewDidLoad {
    [super viewDidLoad];
    self.view.backgroundColor = [UIColor blackColor];

    NSString *wwwPath = [[[NSBundle mainBundle] resourcePath] stringByAppendingPathComponent:@"www"];
    self.server = [[LocalAssetServer alloc] initWithRootPath:wwwPath];
    BOOL started = [self.server startWithPreferredPort:kPreferredAssetPort];

    WKWebViewConfiguration *config = [[WKWebViewConfiguration alloc] init];
    config.allowsInlineMediaPlayback = YES;
    config.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone;
    config.websiteDataStore = [WKWebsiteDataStore defaultDataStore];

    self.webView = [[WKWebView alloc] initWithFrame:self.view.bounds configuration:config];
    self.webView.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    self.webView.navigationDelegate = self;
    self.webView.opaque = YES;
    self.webView.backgroundColor = [UIColor blackColor];
    self.webView.scrollView.backgroundColor = [UIColor blackColor];
    self.webView.scrollView.bounces = NO;
    self.webView.scrollView.scrollEnabled = NO;
    self.webView.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    self.webView.allowsBackForwardNavigationGestures = NO;

    [self.view addSubview:self.webView];

    if (started) {
        NSURL *url = [NSURL URLWithString:[NSString stringWithFormat:@"http://127.0.0.1:%u/", self.server.port]];
        [self.webView loadRequest:[NSURLRequest requestWithURL:url]];
    } else {
        [self.webView loadHTMLString:@"<body style='background:#000;color:#fff;font-family:sans-serif;padding:40px'><h2>Failed to start local MudSlam 2 server.</h2></body>" baseURL:nil];
    }
}

- (void)ensureServerRunning {
    if (self.server && !self.server.running) {
        [self.server startWithPreferredPort:kPreferredAssetPort];
    }
}

- (void)viewDidLayoutSubviews {
    [super viewDidLayoutSubviews];
    self.webView.frame = self.view.bounds;
    [self.webView evaluateJavaScript:@"window.dispatchEvent(new Event('resize'));" completionHandler:nil];
}

- (void)webView:(WKWebView *)webView didFinishNavigation:(WKNavigation *)navigation {
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.15 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
        [webView evaluateJavaScript:@"window.dispatchEvent(new Event('resize'));" completionHandler:nil];
    });
}

- (BOOL)prefersStatusBarHidden {
    return YES;
}

- (BOOL)prefersHomeIndicatorAutoHidden {
    return YES;
}

- (UIRectEdge)preferredScreenEdgesDeferringSystemGestures {
    return UIRectEdgeAll;
}

- (UIInterfaceOrientationMask)supportedInterfaceOrientations {
    return UIInterfaceOrientationMaskLandscape;
}

- (BOOL)shouldAutorotate {
    return YES;
}

- (void)dealloc {
    [self.server stop];
}

@end

@interface AppDelegate : UIResponder <UIApplicationDelegate>
@property (nonatomic, strong) UIWindow *window;
@property (nonatomic, strong) GameViewController *rootVC;
@end

@implementation AppDelegate

- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)launchOptions {
    application.idleTimerDisabled = YES;

    AVAudioSession *session = [AVAudioSession sharedInstance];
    [session setCategory:AVAudioSessionCategoryPlayback error:nil];
    [session setActive:YES error:nil];

    self.window = [[UIWindow alloc] initWithFrame:[UIScreen mainScreen].bounds];
    self.window.backgroundColor = [UIColor blackColor];
    self.rootVC = [[GameViewController alloc] init];
    self.window.rootViewController = self.rootVC;
    [self.window makeKeyAndVisible];
    return YES;
}

- (void)applicationWillEnterForeground:(UIApplication *)application {
    [[AVAudioSession sharedInstance] setActive:YES error:nil];
    [self.rootVC ensureServerRunning];
}

- (void)applicationWillTerminate:(UIApplication *)application {
    [self.rootVC.server stop];
}

@end

int main(int argc, char *argv[]) {
    @autoreleasepool {
        return UIApplicationMain(argc, argv, nil, NSStringFromClass([AppDelegate class]));
    }
}
