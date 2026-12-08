// Pont Objective-C vers CoreSimulator (fiche 337). Les sélecteurs et la façon de trouver l'écran
// principal (port IO dont l'état a la classe d'affichage 0, surface `framebufferSurface`, rappels
// « SimScreen ») ont été relevés dans idb (Meta, MIT, voir IDB_REVISION) ; ce code est réécrit.
#import "CSimBridge.h"

#import <dlfcn.h>
#import <objc/message.h>

static NSString *const BSErrorDomain = @"BobineSimHelper";
static NSString *const BSCoreSimulatorPath =
    @"/Library/Developer/PrivateFrameworks/CoreSimulator.framework/CoreSimulator";

static NSError *BSError(NSString *message) {
  return [NSError errorWithDomain:BSErrorDomain code:1 userInfo:@{NSLocalizedDescriptionKey : message}];
}

static NSError *BSExceptionError(NSException *exception) {
  return BSError([NSString stringWithFormat:@"%@: %@", exception.name, exception.reason ?: @""]);
}

// Envois typés (objc_msgSend doit être converti au bon prototype).
static id BSSendObject(id target, SEL selector) {
  return ((id (*)(id, SEL))objc_msgSend)(target, selector);
}

@implementation BSDevice {
  id _device;
  id _mainScreen;
}

+ (nullable NSString *)coreSimulatorVersion {
  NSBundle *bundle =
      [NSBundle bundleWithPath:@"/Library/Developer/PrivateFrameworks/CoreSimulator.framework"];
  return bundle.infoDictionary[@"CFBundleVersion"];
}

+ (BOOL)loadCoreSimulator:(NSError **)error {
  static BOOL loaded = NO;
  static NSString *failure = nil;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    if (dlopen(BSCoreSimulatorPath.fileSystemRepresentation, RTLD_NOW | RTLD_GLOBAL) == NULL) {
      const char *reason = dlerror();
      failure = [NSString stringWithFormat:@"CoreSimulator could not be loaded: %s", reason ?: "unknown"];
      return;
    }
    loaded = NSClassFromString(@"SimServiceContext") != nil;
    if (!loaded) failure = @"CoreSimulator has no SimServiceContext";
  });
  if (!loaded && error) *error = BSError(failure);
  return loaded;
}

+ (nullable instancetype)openUDID:(NSString *)udid
                     developerDir:(NSString *)developerDir
                            error:(NSError **)error {
  if (![self loadCoreSimulator:error]) return nil;
  @try {
    Class contextClass = NSClassFromString(@"SimServiceContext");
    NSError *inner = nil;
    id context = ((id (*)(id, SEL, id, NSError **))objc_msgSend)(
        contextClass, NSSelectorFromString(@"sharedServiceContextForDeveloperDir:error:"), developerDir,
        &inner);
    if (context == nil) {
      if (error) *error = inner ?: BSError(@"No CoreSimulator service context");
      return nil;
    }
    id set = ((id (*)(id, SEL, NSError **))objc_msgSend)(
        context, NSSelectorFromString(@"defaultDeviceSetWithError:"), &inner);
    if (set == nil) {
      if (error) *error = inner ?: BSError(@"No default device set");
      return nil;
    }
    NSArray *devices = BSSendObject(set, NSSelectorFromString(@"devices"));
    for (id device in devices) {
      NSUUID *identifier = BSSendObject(device, NSSelectorFromString(@"UDID"));
      if ([identifier.UUIDString caseInsensitiveCompare:udid] == NSOrderedSame) {
        BSDevice *result = [[BSDevice alloc] init];
        result->_device = device;
        return result;
      }
    }
    if (error) *error = BSError([NSString stringWithFormat:@"No simulator with UDID %@", udid]);
    return nil;
  } @catch (NSException *exception) {
    if (error) *error = BSExceptionError(exception);
    return nil;
  }
}

- (unsigned long long)state {
  @try {
    return ((unsigned long long (*)(id, SEL))objc_msgSend)(_device, NSSelectorFromString(@"state"));
  } @catch (NSException *exception) {
    return 0;
  }
}

- (NSString *)name {
  @try {
    return BSSendObject(_device, NSSelectorFromString(@"name")) ?: @"";
  } @catch (NSException *exception) {
    return @"";
  }
}

- (id)deviceType {
  return BSSendObject(_device, NSSelectorFromString(@"deviceType"));
}

- (CGSize)screenPixels {
  @try {
    return ((CGSize (*)(id, SEL))objc_msgSend)([self deviceType], NSSelectorFromString(@"mainScreenSize"));
  } @catch (NSException *exception) {
    return CGSizeZero;
  }
}

- (float)screenScale {
  @try {
    return ((float (*)(id, SEL))objc_msgSend)([self deviceType], NSSelectorFromString(@"mainScreenScale"));
  } @catch (NSException *exception) {
    return 0;
  }
}

- (mach_port_t)lookupService:(NSString *)service error:(NSError **)error {
  @try {
    NSError *inner = nil;
    mach_port_t port = ((mach_port_t (*)(id, SEL, id, NSError **))objc_msgSend)(
        _device, NSSelectorFromString(@"lookup:error:"), service, &inner);
    if (port == MACH_PORT_NULL && error) *error = inner ?: BSError(@"Service lookup failed");
    return port;
  } @catch (NSException *exception) {
    if (error) *error = BSExceptionError(exception);
    return MACH_PORT_NULL;
  }
}

/// Descripteur de l'écran principal : le premier port IO dont l'état a la classe d'affichage 0.
- (nullable id)mainScreen:(NSError **)error {
  if (_mainScreen != nil) return _mainScreen;
  @try {
    id io = BSSendObject(_device, NSSelectorFromString(@"io"));
    NSArray *ports = io ? BSSendObject(io, NSSelectorFromString(@"ioPorts")) : nil;
    id fallback = nil;
    for (id port in ports) {
      id descriptor = BSSendObject(port, NSSelectorFromString(@"descriptor"));
      if (descriptor == nil ||
          ![descriptor respondsToSelector:NSSelectorFromString(@"framebufferSurface")] ||
          ![descriptor respondsToSelector:NSSelectorFromString(@"state")]) {
        continue;
      }
      id state = BSSendObject(descriptor, NSSelectorFromString(@"state"));
      if (![state respondsToSelector:NSSelectorFromString(@"displayClass")]) continue;
      unsigned short displayClass =
          ((unsigned short (*)(id, SEL))objc_msgSend)(state, NSSelectorFromString(@"displayClass"));
      if (displayClass == 0) {
        _mainScreen = descriptor;
        return descriptor;
      }
      if (fallback == nil) fallback = descriptor;
    }
    if (fallback != nil) {
      _mainScreen = fallback;
      return fallback;
    }
    if (error) *error = BSError(@"The simulator has no display port");
    return nil;
  } @catch (NSException *exception) {
    if (error) *error = BSExceptionError(exception);
    return nil;
  }
}

- (nullable IOSurfaceRef)copyMainSurfaceWithError:(NSError **)error {
  id screen = [self mainScreen:error];
  if (screen == nil) return NULL;
  @try {
    id surface = BSSendObject(screen, NSSelectorFromString(@"framebufferSurface"));
    if (surface == nil) surface = BSSendObject(screen, NSSelectorFromString(@"ioSurface"));
    if (surface == nil) {
      if (error) *error = BSError(@"The display has no surface yet");
      return NULL;
    }
    return (IOSurfaceRef)CFRetain((__bridge CFTypeRef)surface);
  } @catch (NSException *exception) {
    if (error) *error = BSExceptionError(exception);
    return NULL;
  }
}

- (nullable NSUUID *)startFramesOnQueue:(dispatch_queue_t)queue
                                  frame:(void (^)(void))frame
                                surface:(void (^)(IOSurfaceRef _Nullable))surface
                                  error:(NSError **)error {
  id screen = [self mainScreen:error];
  if (screen == nil) return nil;
  NSUUID *token = [NSUUID UUID];
  SEL selector = NSSelectorFromString(
      @"registerScreenCallbacksWithUUID:callbackQueue:frameCallback:surfacesChangedCallback:"
      @"propertiesChangedCallback:");
  @try {
    void (^surfaces)(id, id) = ^(id framebuffer, id masked) {
      surface((__bridge IOSurfaceRef)framebuffer);
    };
    void (^properties)(id) = ^(id value) {
    };
    ((void (*)(id, SEL, id, id, id, id, id))objc_msgSend)(screen, selector, token, queue, frame, surfaces,
                                                          properties);
    return token;
  } @catch (NSException *exception) {
    if (error) *error = BSExceptionError(exception);
    return nil;
  }
}

- (void)stopFrames:(NSUUID *)token {
  if (_mainScreen == nil) return;
  @try {
    ((void (*)(id, SEL, id))objc_msgSend)(_mainScreen,
                                          NSSelectorFromString(@"unregisterScreenCallbacksWithUUID:"), token);
  } @catch (NSException *exception) {
  }
}

- (void)onStateChangeOnQueue:(dispatch_queue_t)queue handler:(void (^)(unsigned long long state))handler {
  __weak BSDevice *weakSelf = self;
  @try {
    ((unsigned long long (*)(id, SEL, id, id))objc_msgSend)(
        _device, NSSelectorFromString(@"registerNotificationHandlerOnQueue:handler:"), queue,
        ^(NSDictionary *info) {
          BSDevice *strong = weakSelf;
          if (strong == nil) return;
          handler(strong.state);
        });
  } @catch (NSException *exception) {
  }
}

- (BOOL)sendAccessibilityRequest:(id)request
                         onQueue:(dispatch_queue_t)queue
                      completion:(void (^)(id _Nullable response))completion
                           error:(NSError **)error {
  @try {
    ((void (*)(id, SEL, id, id, id))objc_msgSend)(
        _device, NSSelectorFromString(@"sendAccessibilityRequestAsync:completionQueue:completionHandler:"),
        request, queue, completion);
    return YES;
  } @catch (NSException *exception) {
    if (error) *error = BSExceptionError(exception);
    return NO;
  }
}

@end
