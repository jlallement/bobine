// Pont Objective-C vers CoreSimulator (fiche 337). Les sélecteurs et la façon de trouver l'écran
// principal (port IO dont l'état a la classe d'affichage 0, surface `framebufferSurface`, rappels
// « SimScreen », propriétés `screenProperties`) ont été relevés dans idb (Meta, MIT, voir IDB_REVISION) ; ce code est réécrit.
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
  NSArray<BSScreen *> *_screens;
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

/// Écrans de l'appareil (fiche 343) : les ports IO dont l'état a la classe d'affichage 0 et qui ont
/// une surface, dans l'ordre des ports ; sans aucun, le premier port à surface (comme avant). Un
/// iPhone en a un ; l'iPhone Duo deux (extérieur `LCD`, intérieur `LCD-1`).
- (nullable NSArray<BSScreen *> *)screensWithError:(NSError **)error {
  if (_screens != nil) return _screens;
  @try {
    id io = BSSendObject(_device, NSSelectorFromString(@"io"));
    NSArray *ports = io ? BSSendObject(io, NSSelectorFromString(@"ioPorts")) : nil;
    NSMutableArray<BSScreen *> *main = [NSMutableArray array];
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
        [main addObject:[[BSScreen alloc] initWithDescriptor:descriptor]];
      } else if (fallback == nil) {
        fallback = descriptor;
      }
    }
    if (main.count == 0 && fallback != nil) [main addObject:[[BSScreen alloc] initWithDescriptor:fallback]];
    if (main.count == 0) {
      if (error) *error = BSError(@"The simulator has no display port");
      return nil;
    }
    _screens = [main copy];
    return _screens;
  } @catch (NSException *exception) {
    if (error) *error = BSExceptionError(exception);
    return nil;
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

// MARK: - Écran

@implementation BSScreen {
  id _descriptor;
}

- (instancetype)initWithDescriptor:(id)descriptor {
  if ((self = [super init])) _descriptor = descriptor;
  return self;
}

/// Propriétés de l'écran (proxy ROCK, relu à chaque appel : c'est un instantané).
- (nullable id)properties {
  @try {
    if (![_descriptor respondsToSelector:NSSelectorFromString(@"screenProperties")]) return nil;
    return BSSendObject(_descriptor, NSSelectorFromString(@"screenProperties"));
  } @catch (NSException *exception) {
    return nil;
  }
}

- (NSString *)stringProperty:(NSString *)name {
  id properties = [self properties];
  @try {
    if (properties == nil || ![properties respondsToSelector:NSSelectorFromString(name)]) return @"";
    id value = BSSendObject(properties, NSSelectorFromString(name));
    return [value isKindOfClass:[NSString class]] ? value : @"";
  } @catch (NSException *exception) {
    return @"";
  }
}

- (long long)integerProperty:(NSString *)name {
  id properties = [self properties];
  @try {
    if (properties == nil || ![properties respondsToSelector:NSSelectorFromString(name)]) return -1;
    return ((long long (*)(id, SEL))objc_msgSend)(properties, NSSelectorFromString(name));
  } @catch (NSException *exception) {
    return -1;
  }
}

- (NSString *)name {
  return [self stringProperty:@"name"];
}

- (NSString *)uniqueId {
  return [self stringProperty:@"uniqueId"];
}

- (long long)screenID {
  return [self integerProperty:@"screenID"];
}

- (long long)uiOrientation {
  return [self integerProperty:@"uiOrientation"];
}

- (nullable IOSurfaceRef)copySurfaceWithError:(NSError **)error {
  @try {
    id surface = BSSendObject(_descriptor, NSSelectorFromString(@"framebufferSurface"));
    if (surface == nil && [_descriptor respondsToSelector:NSSelectorFromString(@"ioSurface")]) {
      surface = BSSendObject(_descriptor, NSSelectorFromString(@"ioSurface"));
    }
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

- (nullable NSUUID *)startCallbacksOnQueue:(dispatch_queue_t)queue
                                     frame:(void (^)(void))frame
                                   surface:(void (^)(IOSurfaceRef _Nullable))surface
                                properties:(void (^)(void))properties
                                     error:(NSError **)error {
  NSUUID *token = [NSUUID UUID];
  SEL selector = NSSelectorFromString(
      @"registerScreenCallbacksWithUUID:callbackQueue:frameCallback:surfacesChangedCallback:"
      @"propertiesChangedCallback:");
  @try {
    void (^surfaces)(id, id) = ^(id framebuffer, id masked) {
      surface((__bridge IOSurfaceRef)framebuffer);
    };
    void (^changed)(id) = ^(id value) {
      properties();
    };
    ((void (*)(id, SEL, id, id, id, id, id))objc_msgSend)(_descriptor, selector, token, queue, frame, surfaces,
                                                          changed);
    return token;
  } @catch (NSException *exception) {
    if (error) *error = BSExceptionError(exception);
    return nil;
  }
}

- (void)stopCallbacks:(NSUUID *)token {
  @try {
    ((void (*)(id, SEL, id))objc_msgSend)(_descriptor,
                                          NSSelectorFromString(@"unregisterScreenCallbacksWithUUID:"), token);
  } @catch (NSException *exception) {
  }
}

@end
